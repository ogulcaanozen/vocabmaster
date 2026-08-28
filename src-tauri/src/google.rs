use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine as _};
use rand::{rngs::OsRng, RngCore};
use reqwest::Client;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    fs,
    io::Write,
    path::PathBuf,
    process::Command,
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Manager};
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::{TcpListener, TcpStream},
    time::timeout,
};
use url::Url;

const AUTH_URL: &str = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL: &str = "https://oauth2.googleapis.com/token";
const REVOKE_URL: &str = "https://oauth2.googleapis.com/revoke";
const CLIENT_ID: &str = "889724103055-md9q8em12kits4fo37o77k2h9cpnk765.apps.googleusercontent.com";
const CLIENT_SECRET: Option<&str> = option_env!("VOCABMASTER_GOOGLE_CLIENT_SECRET");
const SHEETS_SCOPE: &str = "https://www.googleapis.com/auth/spreadsheets.readonly";
const DRIVE_SCOPE: &str = "https://www.googleapis.com/auth/drive.metadata.readonly";
const TOKEN_FILE: &str = "google_oauth_token.json";

fn client_secret() -> Result<&'static str, String> {
    CLIENT_SECRET.filter(|secret| !secret.is_empty()).ok_or_else(|| {
        "Google OAuth is not configured in this build. Add the downloaded Desktop OAuth JSON as src-tauri/google_oauth.local.json and rebuild VocabMaster.".to_string()
    })
}

#[derive(Debug, Serialize)]
pub struct GoogleAuthStatus {
    connected: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GoogleSheetFile {
    id: String,
    name: String,
    modified_time: Option<String>,
    web_view_link: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct GoogleSheetData {
    values: Vec<Vec<String>>,
}

#[derive(Debug, Deserialize, Serialize)]
struct StoredOAuthToken {
    client_id: String,
    access_token: String,
    refresh_token: String,
    expires_at: u64,
}

#[derive(Debug, Deserialize)]
struct OAuthTokenResponse {
    access_token: String,
    expires_in: u64,
    refresh_token: Option<String>,
}

#[derive(Debug, Deserialize)]
struct DriveFileList {
    #[serde(default)]
    files: Vec<GoogleDriveFile>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct GoogleDriveFile {
    id: String,
    name: String,
    modified_time: Option<String>,
    web_view_link: Option<String>,
}

#[derive(Debug, Deserialize)]
struct SheetValuesResponse {
    #[serde(default)]
    values: Vec<Vec<serde_json::Value>>,
}

fn unix_timestamp() -> Result<u64, String> {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_secs())
        .map_err(|error| format!("System clock error: {error}"))
}

fn random_url_safe(byte_count: usize) -> String {
    let mut bytes = vec![0_u8; byte_count];
    OsRng.fill_bytes(&mut bytes);
    URL_SAFE_NO_PAD.encode(bytes)
}

fn token_path(app: &AppHandle) -> Result<PathBuf, String> {
    let directory = app
        .path()
        .app_config_dir()
        .map_err(|error| format!("Could not locate the app config directory: {error}"))?;
    fs::create_dir_all(&directory)
        .map_err(|error| format!("Could not create the app config directory: {error}"))?;
    Ok(directory.join(TOKEN_FILE))
}

fn load_token(app: &AppHandle) -> Result<Option<StoredOAuthToken>, String> {
    let path = token_path(app)?;
    if !path.exists() {
        return Ok(None);
    }

    let contents = fs::read_to_string(path)
        .map_err(|error| format!("Could not read the saved Google connection: {error}"))?;
    serde_json::from_str(&contents)
        .map(Some)
        .map_err(|error| format!("The saved Google connection is invalid: {error}"))
}

fn save_token(app: &AppHandle, token: &StoredOAuthToken) -> Result<(), String> {
    let path = token_path(app)?;
    let contents = serde_json::to_vec(token)
        .map_err(|error| format!("Could not serialize the Google connection: {error}"))?;

    #[cfg(unix)]
    {
        use std::os::unix::fs::{OpenOptionsExt, PermissionsExt};

        let mut file = fs::OpenOptions::new()
            .create(true)
            .truncate(true)
            .write(true)
            .mode(0o600)
            .open(&path)
            .map_err(|error| format!("Could not save the Google connection: {error}"))?;
        file.write_all(&contents)
            .map_err(|error| format!("Could not save the Google connection: {error}"))?;
        fs::set_permissions(&path, fs::Permissions::from_mode(0o600))
            .map_err(|error| format!("Could not protect the Google connection: {error}"))?;
    }

    #[cfg(not(unix))]
    fs::write(&path, contents)
        .map_err(|error| format!("Could not save the Google connection: {error}"))?;

    Ok(())
}

fn open_external_url(url: &str) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    let result = Command::new("rundll32.exe")
        .args(["url.dll,FileProtocolHandler", url])
        .spawn();

    #[cfg(target_os = "macos")]
    let result = Command::new("open").arg(url).spawn();

    #[cfg(all(unix, not(target_os = "macos")))]
    let result = Command::new("xdg-open").arg(url).spawn().or_else(|_| {
        // VocabMaster currently runs in WSL. Encode the URL so neither WSL
        // path conversion nor PowerShell can reinterpret OAuth query syntax.
        let encoded_url = URL_SAFE_NO_PAD.encode(url.as_bytes());
        let script = format!(
            "$value='{encoded_url}'.Replace('-','+').Replace('_','/'); while($value.Length % 4){{$value+='='}}; $url=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($value)); Start-Process -FilePath $url"
        );
        Command::new("/mnt/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe")
            .args(["-NoProfile", "-NonInteractive", "-Command", &script])
            .spawn()
    });

    result
        .map(|_| ())
        .map_err(|error| format!("Could not open the system browser: {error}"))
}

fn escape_html(value: &str) -> String {
    value
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#39;")
}

async fn send_browser_response(
    socket: &mut TcpStream,
    success: bool,
    message: &str,
) -> Result<(), String> {
    let color = if success { "#22c55e" } else { "#ef4444" };
    let title = if success {
        "Google connected"
    } else {
        "Connection failed"
    };
    let message = escape_html(message);
    let body = format!(
        "<!doctype html><html><head><meta charset=\"utf-8\"><title>{title}</title></head>\
         <body style=\"margin:0;background:#11111b;color:#cdd6f4;font-family:system-ui;display:grid;place-items:center;min-height:100vh\">\
         <main style=\"text-align:center;max-width:480px;padding:32px\"><h1 style=\"color:{color}\">{title}</h1>\
         <p style=\"overflow-wrap:anywhere\">{message}</p><p style=\"color:#a6adc8\">You can close this tab and return to VocabMaster.</p></main></body></html>"
    );
    let response = format!(
        "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
        body.len(),
        body
    );
    socket
        .write_all(response.as_bytes())
        .await
        .map_err(|error| format!("Could not finish the OAuth callback: {error}"))
}

async fn exchange_authorization_code(
    client_id: &str,
    client_secret: &str,
    code: &str,
    code_verifier: &str,
    redirect_uri: &str,
) -> Result<StoredOAuthToken, String> {
    let response = Client::new()
        .post(TOKEN_URL)
        .form(&[
            ("client_id", client_id),
            ("client_secret", client_secret),
            ("code", code),
            ("code_verifier", code_verifier),
            ("grant_type", "authorization_code"),
            ("redirect_uri", redirect_uri),
        ])
        .send()
        .await
        .map_err(|error| format!("Could not exchange the Google authorization code: {error}"))?;

    let status = response.status();
    let body = response
        .text()
        .await
        .map_err(|error| format!("Could not read Google's token response: {error}"))?;
    if !status.is_success() {
        return Err(format!(
            "Google rejected the authorization request ({status}): {body}"
        ));
    }

    let token: OAuthTokenResponse = serde_json::from_str(&body)
        .map_err(|error| format!("Could not parse Google's token response: {error}"))?;
    let refresh_token = token.refresh_token.ok_or_else(|| {
        "Google did not return a refresh token. Disconnect VocabMaster in your Google Account permissions, then try again."
            .to_string()
    })?;

    Ok(StoredOAuthToken {
        client_id: client_id.to_string(),
        access_token: token.access_token,
        refresh_token,
        expires_at: unix_timestamp()? + token.expires_in,
    })
}

async fn valid_access_token(app: &AppHandle) -> Result<String, String> {
    let mut token = load_token(app)?.ok_or_else(|| "Google is not connected.".to_string())?;
    if token.expires_at > unix_timestamp()? + 60 {
        return Ok(token.access_token);
    }

    let client_secret = client_secret()?;
    let response = Client::new()
        .post(TOKEN_URL)
        .form(&[
            ("client_id", token.client_id.as_str()),
            ("client_secret", client_secret),
            ("refresh_token", token.refresh_token.as_str()),
            ("grant_type", "refresh_token"),
        ])
        .send()
        .await
        .map_err(|error| format!("Could not refresh the Google connection: {error}"))?;

    let status = response.status();
    let body = response
        .text()
        .await
        .map_err(|error| format!("Could not read Google's refresh response: {error}"))?;
    if !status.is_success() {
        return Err(format!(
            "The Google connection has expired or was revoked ({status}). Disconnect and connect again."
        ));
    }

    let refreshed: OAuthTokenResponse = serde_json::from_str(&body)
        .map_err(|error| format!("Could not parse Google's refresh response: {error}"))?;
    token.access_token = refreshed.access_token;
    token.expires_at = unix_timestamp()? + refreshed.expires_in;
    if let Some(refresh_token) = refreshed.refresh_token {
        token.refresh_token = refresh_token;
    }
    let access_token = token.access_token.clone();
    save_token(app, &token)?;
    Ok(access_token)
}

#[tauri::command]
pub async fn google_auth_status(app: AppHandle) -> Result<GoogleAuthStatus, String> {
    Ok(GoogleAuthStatus {
        connected: load_token(&app)?.is_some(),
    })
}

#[tauri::command]
pub async fn google_connect(app: AppHandle) -> Result<GoogleAuthStatus, String> {
    let client_secret = client_secret()?;
    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .map_err(|error| format!("Could not start the local OAuth callback: {error}"))?;
    let port = listener
        .local_addr()
        .map_err(|error| format!("Could not determine the OAuth callback address: {error}"))?
        .port();
    let redirect_uri = format!("http://127.0.0.1:{port}");

    let code_verifier = random_url_safe(64);
    let code_challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(code_verifier.as_bytes()));
    let expected_state = random_url_safe(32);
    let mut authorization_url = Url::parse(AUTH_URL)
        .map_err(|error| format!("Invalid Google authorization URL: {error}"))?;
    authorization_url
        .query_pairs_mut()
        .append_pair("client_id", CLIENT_ID)
        .append_pair("redirect_uri", &redirect_uri)
        .append_pair("response_type", "code")
        .append_pair("scope", &format!("{SHEETS_SCOPE} {DRIVE_SCOPE}"))
        .append_pair("access_type", "offline")
        .append_pair("prompt", "consent")
        .append_pair("code_challenge", &code_challenge)
        .append_pair("code_challenge_method", "S256")
        .append_pair("state", &expected_state);

    open_external_url(authorization_url.as_str())?;

    let (mut socket, _) = timeout(Duration::from_secs(180), listener.accept())
        .await
        .map_err(|_| "Google sign-in timed out. Try connecting again.".to_string())?
        .map_err(|error| format!("Could not receive the OAuth callback: {error}"))?;

    let mut buffer = vec![0_u8; 8192];
    let bytes_read = socket
        .read(&mut buffer)
        .await
        .map_err(|error| format!("Could not read the OAuth callback: {error}"))?;
    let request = String::from_utf8_lossy(&buffer[..bytes_read]);
    let target = request
        .lines()
        .next()
        .and_then(|line| line.split_whitespace().nth(1))
        .ok_or_else(|| "Google returned an invalid OAuth callback.".to_string())?;
    let callback = Url::parse(&format!("http://127.0.0.1{target}"))
        .map_err(|error| format!("Google returned an invalid OAuth callback: {error}"))?;
    let parameters: std::collections::HashMap<_, _> = callback.query_pairs().into_owned().collect();

    if parameters.get("state") != Some(&expected_state) {
        let _ =
            send_browser_response(&mut socket, false, "The security state did not match.").await;
        return Err("Google OAuth security state mismatch.".to_string());
    }
    if let Some(error) = parameters.get("error") {
        let description = parameters
            .get("error_description")
            .map(|value| format!(": {value}"))
            .unwrap_or_default();
        let error = format!("Google sign-in failed: {error}{description}");
        let _ = send_browser_response(&mut socket, false, &error).await;
        return Err(error);
    }

    let code = parameters
        .get("code")
        .ok_or_else(|| "Google did not return an authorization code.".to_string())?;
    let token = match exchange_authorization_code(
        CLIENT_ID,
        client_secret,
        code,
        &code_verifier,
        &redirect_uri,
    )
    .await
    {
        Ok(token) => token,
        Err(error) => {
            let _ = send_browser_response(&mut socket, false, &error).await;
            return Err(error);
        }
    };

    save_token(&app, &token)?;
    send_browser_response(
        &mut socket,
        true,
        "VocabMaster can now read your exported translations.",
    )
    .await?;
    Ok(GoogleAuthStatus { connected: true })
}

#[tauri::command]
pub async fn google_disconnect(app: AppHandle) -> Result<(), String> {
    let path = token_path(&app)?;
    if let Some(token) = load_token(&app)? {
        let _ = Client::new()
            .post(REVOKE_URL)
            .form(&[("token", token.refresh_token)])
            .send()
            .await;
    }
    if path.exists() {
        fs::remove_file(path)
            .map_err(|error| format!("Could not remove the saved Google connection: {error}"))?;
    }
    Ok(())
}

#[tauri::command]
pub async fn google_list_sheets(app: AppHandle) -> Result<Vec<GoogleSheetFile>, String> {
    let access_token = valid_access_token(&app).await?;
    let response = Client::new()
        .get("https://www.googleapis.com/drive/v3/files")
        .bearer_auth(access_token)
        .query(&[
            (
                "q",
                "mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false",
            ),
            ("fields", "files(id,name,modifiedTime,webViewLink)"),
            ("orderBy", "modifiedTime desc"),
            ("pageSize", "100"),
            ("spaces", "drive"),
        ])
        .send()
        .await
        .map_err(|error| format!("Could not list Google Sheets: {error}"))?;

    let status = response.status();
    let body = response
        .text()
        .await
        .map_err(|error| format!("Could not read the Google Drive response: {error}"))?;
    if !status.is_success() {
        return Err(format!("Google Drive returned {status}: {body}"));
    }

    let file_list: DriveFileList = serde_json::from_str(&body)
        .map_err(|error| format!("Could not parse the Google Drive response: {error}"))?;
    Ok(file_list
        .files
        .into_iter()
        .map(|file| GoogleSheetFile {
            id: file.id,
            name: file.name,
            modified_time: file.modified_time,
            web_view_link: file.web_view_link,
        })
        .collect())
}

#[tauri::command]
pub async fn google_fetch_sheet(
    app: AppHandle,
    spreadsheet_id: String,
) -> Result<GoogleSheetData, String> {
    if spreadsheet_id.is_empty()
        || !spreadsheet_id.chars().all(|character| {
            character.is_ascii_alphanumeric() || character == '-' || character == '_'
        })
    {
        return Err("Invalid Google spreadsheet ID.".to_string());
    }

    let access_token = valid_access_token(&app).await?;
    let url = format!("https://sheets.googleapis.com/v4/spreadsheets/{spreadsheet_id}/values/A:Z");
    let response = Client::new()
        .get(url)
        .bearer_auth(access_token)
        .query(&[("majorDimension", "ROWS")])
        .send()
        .await
        .map_err(|error| format!("Could not fetch the translation sheet: {error}"))?;

    let status = response.status();
    let body = response
        .text()
        .await
        .map_err(|error| format!("Could not read the Google Sheets response: {error}"))?;
    if !status.is_success() {
        return Err(format!("Google Sheets returned {status}: {body}"));
    }

    let sheet: SheetValuesResponse = serde_json::from_str(&body)
        .map_err(|error| format!("Could not parse the Google Sheets response: {error}"))?;
    let values = sheet
        .values
        .into_iter()
        .map(|row| {
            row.into_iter()
                .map(|value| match value {
                    serde_json::Value::String(text) => text,
                    serde_json::Value::Null => String::new(),
                    other => other.to_string(),
                })
                .collect()
        })
        .collect();
    Ok(GoogleSheetData { values })
}

#[tauri::command]
pub fn google_open_page(page: String) -> Result<(), String> {
    let url = match page.as_str() {
        "translate" => "https://translate.google.com/",
        "credentials" => "https://console.cloud.google.com/apis/credentials",
        "library" => "https://console.cloud.google.com/apis/library",
        _ => return Err("Unknown Google page.".to_string()),
    };
    open_external_url(url)
}

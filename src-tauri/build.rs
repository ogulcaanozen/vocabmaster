fn main() {
    // The release binary embeds Vite's output. Rebuild whenever that output changes.
    println!("cargo:rerun-if-changed=../dist");
    println!("cargo:rerun-if-changed=resources/tts");
    println!("cargo:rerun-if-changed=google_oauth.local.json");
    println!("cargo:rerun-if-env-changed=VOCABMASTER_GOOGLE_CLIENT_SECRET");

    if let Some(secret) = google_client_secret() {
        println!("cargo:rustc-env=VOCABMASTER_GOOGLE_CLIENT_SECRET={secret}");
    }

    tauri_build::build()
}

fn google_client_secret() -> Option<String> {
    if let Ok(secret) = std::env::var("VOCABMASTER_GOOGLE_CLIENT_SECRET") {
        let secret = secret.trim();
        if !secret.is_empty() && !secret.contains(['\r', '\n']) {
            return Some(secret.to_string());
        }
    }

    let config = std::fs::read_to_string("google_oauth.local.json").ok()?;
    let config: serde_json::Value = serde_json::from_str(&config).ok()?;
    let secret = config
        .get("installed")
        .or_else(|| config.get("web"))?
        .get("client_secret")?
        .as_str()?
        .trim();

    (!secret.is_empty() && !secret.contains(['\r', '\n'])).then(|| secret.to_string())
}

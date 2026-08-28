# Google Translate import setup

VocabMaster reads the spreadsheet created by Google Translate's **Export to
Google Sheets** action. Google does not expose saved Translate entries through
the Cloud Translation API.

## One-time Google Cloud setup

1. Create or select a project in Google Cloud Console.
2. Enable **Google Sheets API** and **Google Drive API**.
3. Configure the OAuth consent screen. While the app is in testing, add your
   Google account as a test user.
4. Create an OAuth client with application type **Desktop app**.
5. Download the Desktop OAuth JSON. For local builds, save it as
   `src-tauri/google_oauth.local.json` (this path is gitignored), or set the
   `VOCABMASTER_GOOGLE_CLIENT_SECRET` build environment variable. The public
   Desktop client ID remains in the OAuth module; the client secret must never
   be committed.

The OAuth credentials are compiled into a distributable build by the developer.
End users only click **Sign in with Google** and do not configure credentials.

VocabMaster requests only these read-only scopes:

- `https://www.googleapis.com/auth/spreadsheets.readonly`
- `https://www.googleapis.com/auth/drive.metadata.readonly`

The refresh token is stored in the app configuration directory in a file that
is restricted to the current OS user on Linux. Disconnecting revokes the token
with Google and removes the local file.

## Importing translations

1. Open Google Translate in a browser and sign in.
2. Open **Saved** and choose **Export to Google Sheets**.
3. Return to VocabMaster's Google Translate page.
4. Select the exported spreadsheet and click **Refresh**.

The newest spreadsheet whose name resembles “Saved translations” is selected
automatically. You can choose a different spreadsheet from the list.

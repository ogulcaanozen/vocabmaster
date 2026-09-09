mod google;
mod ollama;
mod tts;

use std::sync::Mutex;
use tauri::Manager;
use tauri_plugin_sql::{Migration, MigrationKind};

static OLLAMA_PROCESS: Mutex<Option<std::process::Child>> = Mutex::new(None);

fn start_ollama_if_needed() {
    std::thread::spawn(|| {
        // Check if Ollama is already running
        let is_running = reqwest::blocking::Client::new()
            .get("http://localhost:11434/api/tags")
            .timeout(std::time::Duration::from_secs(2))
            .send()
            .is_ok();

        if !is_running {
            log::info!("Ollama not running, attempting to start...");

            // Try native `ollama` first, then Windows `ollama.exe` (for WSL)
            let result = std::process::Command::new("ollama")
                .arg("serve")
                .stdout(std::process::Stdio::null())
                .stderr(std::process::Stdio::null())
                .spawn()
                .or_else(|_| {
                    std::process::Command::new("ollama.exe")
                        .arg("serve")
                        .stdout(std::process::Stdio::null())
                        .stderr(std::process::Stdio::null())
                        .spawn()
                });

            match result {
                Ok(child) => {
                    log::info!("Ollama started (pid: {})", child.id());
                    *OLLAMA_PROCESS.lock().unwrap() = Some(child);
                }
                Err(e) => log::warn!("Failed to start Ollama: {}. Is it installed?", e),
            }
        } else {
            log::info!("Ollama is already running (not managed by us)");
        }
    });
}

fn stop_ollama() {
    if let Some(mut child) = OLLAMA_PROCESS.lock().unwrap().take() {
        log::info!("Stopping Ollama (pid: {})...", child.id());
        let _ = child.kill();
        let _ = child.wait();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let database_migrations = vec![Migration {
        version: 2026082801,
        description: "add_language_pairs_to_vocabulary",
        sql: include_str!("../migrations/2026082801_language_pairs.sql"),
        kind: MigrationKind::Up,
    }];

    tauri::Builder::default()
        .plugin(
            tauri_plugin_sql::Builder::new()
                .add_migrations("sqlite:vocabmaster.db", database_migrations)
                .build(),
        )
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }

            start_ollama_if_needed();

            let model_dir = tts::resolve_model_dir(app.handle());
            app.manage(tts::TtsState::new(model_dir));

            let app_handle = app.handle().clone();
            std::thread::spawn(move || {
                app_handle.state::<tts::TtsState>().preload();
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            google::google_auth_status,
            google::google_connect,
            google::google_disconnect,
            google::google_list_sheets,
            google::google_fetch_sheet,
            google::google_open_page,
            ollama::ollama_health_check,
            ollama::ollama_generate,
            ollama::ollama_generate_sentence,
            ollama::ollama_generate_definition,
            ollama::ollama_generate_learning_content,
            ollama::ollama_generate_discovery_content,
            ollama::ollama_generate_fill_blank,
            tts::tts_synthesize,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");

    stop_ollama();
}

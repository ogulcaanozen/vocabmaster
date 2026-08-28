use base64::{engine::general_purpose::STANDARD, Engine as _};
use serde::Serialize;
use sherpa_onnx::{
    GenerationConfig, OfflineTts, OfflineTtsConfig, OfflineTtsKittenModelConfig,
    OfflineTtsModelConfig,
};
use std::{path::PathBuf, sync::Mutex};
use tauri::{path::BaseDirectory, AppHandle, Manager, State};

const MODEL_FOLDER: &str = "kitten-nano-en-v0_8-int8";
const MODEL_FILE: &str = "model.int8.onnx";
const BELLA_SPEAKER_ID: i32 = 1;

pub struct TtsState {
    engine: Mutex<Option<OfflineTts>>,
    model_dir: PathBuf,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SpeechAudio {
    audio_base64: String,
    mime_type: &'static str,
    duration_ms: u64,
}

impl TtsState {
    pub fn new(model_dir: PathBuf) -> Self {
        Self {
            engine: Mutex::new(None),
            model_dir,
        }
    }

    pub fn preload(&self) {
        match self.lock_engine() {
            Ok(_) => log::info!("KittenTTS Bella voice is ready"),
            Err(error) => log::warn!("Could not preload KittenTTS: {error}"),
        }
    }

    fn lock_engine(&self) -> Result<std::sync::MutexGuard<'_, Option<OfflineTts>>, String> {
        let mut engine = self
            .engine
            .lock()
            .map_err(|_| "The pronunciation engine lock was poisoned".to_string())?;

        if engine.is_none() {
            *engine = Some(create_engine(&self.model_dir)?);
        }

        Ok(engine)
    }
}

pub fn resolve_model_dir(app: &AppHandle) -> PathBuf {
    let bundled = app
        .path()
        .resolve(format!("tts/{MODEL_FOLDER}"), BaseDirectory::Resource)
        .unwrap_or_else(|_| PathBuf::from("tts").join(MODEL_FOLDER));

    if bundled.join(MODEL_FILE).is_file() {
        return bundled;
    }

    // Direct `cargo build` launches do not copy bundle resources. Keep this
    // source-tree fallback for development and the current local launcher.
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("resources")
        .join("tts")
        .join(MODEL_FOLDER)
}

fn required_path(model_dir: &std::path::Path, relative: &str) -> Result<String, String> {
    let path = model_dir.join(relative);
    if !path.exists() {
        return Err(format!(
            "Pronunciation model asset is missing: {}",
            path.display()
        ));
    }
    Ok(path.to_string_lossy().into_owned())
}

fn create_engine(model_dir: &std::path::Path) -> Result<OfflineTts, String> {
    let kitten = OfflineTtsKittenModelConfig {
        model: Some(required_path(model_dir, MODEL_FILE)?),
        voices: Some(required_path(model_dir, "voices.bin")?),
        tokens: Some(required_path(model_dir, "tokens.txt")?),
        data_dir: Some(required_path(model_dir, "espeak-ng-data")?),
        ..Default::default()
    };

    let config = OfflineTtsConfig {
        model: OfflineTtsModelConfig {
            kitten,
            num_threads: 2,
            provider: Some("cpu".to_string()),
            ..Default::default()
        },
        max_num_sentences: 1,
        silence_scale: 0.2,
        ..Default::default()
    };

    OfflineTts::create(&config).ok_or_else(|| {
        format!(
            "KittenTTS could not load its model from {}",
            model_dir.display()
        )
    })
}

fn normalize_speech_text(text: &str) -> Result<String, String> {
    let trimmed = text.trim();
    if trimmed.is_empty() {
        return Err("There is no word to pronounce".to_string());
    }
    if trimmed.chars().count() > 200 {
        return Err("Pronunciation text is too long".to_string());
    }

    let lower = trimmed.to_lowercase();
    let without_infinitive = if lower.starts_with("to ") {
        trimmed[3..].trim()
    } else {
        trimmed
    };

    if without_infinitive.is_empty() {
        return Err("There is no word to pronounce".to_string());
    }

    Ok(without_infinitive.to_string())
}

fn encode_wav(samples: &[f32], sample_rate: i32) -> Result<Vec<u8>, String> {
    let data_size = samples
        .len()
        .checked_mul(2)
        .and_then(|size| u32::try_from(size).ok())
        .ok_or_else(|| "Generated pronunciation is too large".to_string())?;
    let sample_rate = u32::try_from(sample_rate)
        .map_err(|_| "The pronunciation model returned an invalid sample rate".to_string())?;

    let mut wav = Vec::with_capacity(44 + data_size as usize);
    wav.extend_from_slice(b"RIFF");
    wav.extend_from_slice(&(36_u32 + data_size).to_le_bytes());
    wav.extend_from_slice(b"WAVEfmt ");
    wav.extend_from_slice(&16_u32.to_le_bytes());
    wav.extend_from_slice(&1_u16.to_le_bytes());
    wav.extend_from_slice(&1_u16.to_le_bytes());
    wav.extend_from_slice(&sample_rate.to_le_bytes());
    wav.extend_from_slice(&(sample_rate * 2).to_le_bytes());
    wav.extend_from_slice(&2_u16.to_le_bytes());
    wav.extend_from_slice(&16_u16.to_le_bytes());
    wav.extend_from_slice(b"data");
    wav.extend_from_slice(&data_size.to_le_bytes());

    for sample in samples {
        let pcm = (sample.clamp(-1.0, 1.0) * i16::MAX as f32).round() as i16;
        wav.extend_from_slice(&pcm.to_le_bytes());
    }

    Ok(wav)
}

#[tauri::command]
pub async fn tts_synthesize(
    text: String,
    state: State<'_, TtsState>,
) -> Result<SpeechAudio, String> {
    let speech_text = normalize_speech_text(&text)?;
    let engine = state.lock_engine()?;
    let generation = GenerationConfig {
        sid: BELLA_SPEAKER_ID,
        speed: 1.0,
        silence_scale: 0.2,
        ..Default::default()
    };

    let audio = engine
        .as_ref()
        .expect("engine is initialized before generation")
        .generate_with_config::<fn(&[f32], f32) -> bool>(&speech_text, &generation, None)
        .ok_or_else(|| format!("Could not pronounce ‘{speech_text}’"))?;

    let duration_ms =
        ((audio.samples().len() as f64 / audio.sample_rate() as f64) * 1000.0).round() as u64;
    let wav = encode_wav(audio.samples(), audio.sample_rate())?;

    Ok(SpeechAudio {
        audio_base64: STANDARD.encode(wav),
        mime_type: "audio/wav",
        duration_ms,
    })
}

#[cfg(test)]
mod tests {
    use super::{create_engine, encode_wav, normalize_speech_text, GenerationConfig, MODEL_FOLDER};
    use std::path::PathBuf;

    #[test]
    fn removes_import_infinitive_prefix() {
        assert_eq!(normalize_speech_text("to live").unwrap(), "live");
        assert_eq!(normalize_speech_text("  To look up  ").unwrap(), "look up");
    }

    #[test]
    fn preserves_real_word_punctuation() {
        assert_eq!(normalize_speech_text("low-key").unwrap(), "low-key");
        assert_eq!(normalize_speech_text("don't").unwrap(), "don't");
    }

    #[test]
    fn writes_a_pcm_wav_header() {
        let wav = encode_wav(&[0.0, 0.5, -0.5], 24_000).unwrap();
        assert_eq!(&wav[0..4], b"RIFF");
        assert_eq!(&wav[8..12], b"WAVE");
        assert_eq!(&wav[36..40], b"data");
        assert_eq!(wav.len(), 50);
    }

    #[test]
    #[ignore = "loads the bundled 27 MB speech model"]
    fn bundled_bella_model_generates_audio() {
        let model_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("resources")
            .join("tts")
            .join(MODEL_FOLDER);
        let engine = create_engine(&model_dir).expect("the bundled model should load");
        let audio = engine
            .generate_with_config::<fn(&[f32], f32) -> bool>(
                "prevalent",
                &GenerationConfig {
                    sid: super::BELLA_SPEAKER_ID,
                    ..Default::default()
                },
                None,
            )
            .expect("Bella should generate pronunciation audio");

        assert_eq!(audio.sample_rate(), 24_000);
        assert!(!audio.samples().is_empty());
    }
}

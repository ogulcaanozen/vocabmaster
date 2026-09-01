use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize)]
struct OllamaRequest {
    model: String,
    prompt: String,
    stream: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    format: Option<String>,
}

#[derive(Debug, Deserialize)]
struct OllamaResponse {
    response: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct WordInfo {
    pub definition: String,
    pub translation: String,
    pub part_of_speech: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct LearningContent {
    pub definition: String,
    pub translation: String,
    pub part_of_speech: String,
    pub sentences: Vec<String>,
}

fn extract_json(text: &str) -> Option<&str> {
    let start = text.find('{')?;
    let end = text.rfind('}')? + 1;
    Some(&text[start..end])
}

#[tauri::command]
pub async fn ollama_health_check() -> Result<bool, String> {
    let client = reqwest::Client::new();
    Ok(client
        .get("http://localhost:11434/api/tags")
        .send()
        .await
        .is_ok())
}

#[tauri::command]
pub async fn ollama_generate(model: String, prompt: String) -> Result<String, String> {
    request_ollama(model, prompt, None).await
}

async fn request_ollama(
    model: String,
    prompt: String,
    format: Option<String>,
) -> Result<String, String> {
    let client = reqwest::Client::new();
    let request = OllamaRequest {
        model,
        prompt,
        stream: false,
        format,
    };

    let response = client
        .post("http://localhost:11434/api/generate")
        .json(&request)
        .send()
        .await
        .map_err(|e| format!("Failed to connect to Ollama: {}", e))?;

    let status = response.status();
    if !status.is_success() {
        let body = response.text().await.unwrap_or_default();
        return Err(format!("Ollama returned {status}: {body}"));
    }

    let body: OllamaResponse = response
        .json()
        .await
        .map_err(|e| format!("Failed to parse Ollama response: {}", e))?;

    Ok(body.response.trim().to_string())
}

#[tauri::command]
pub async fn ollama_generate_sentence(
    model: String,
    word: String,
    learning_language: String,
) -> Result<String, String> {
    let prompt = format!(
        "Generate a natural {} sentence using the vocabulary term \"{}\". \
         Include the word exactly as provided, with the same spelling and inflection; do not replace it with its lemma or another tense. \
         The sentence should clearly demonstrate the meaning of the word in context. \
         Keep it concise (10-20 words). Return only the sentence, nothing else.",
        learning_language, word
    );
    ollama_generate(model, prompt).await
}

#[tauri::command]
pub async fn ollama_generate_definition(
    model: String,
    word: String,
    learning_language: String,
    translation_language: String,
) -> Result<WordInfo, String> {
    let prompt = format!(
        "For the {} vocabulary term \"{}\":\n\
         1. Give a clear, simple definition in {} (1 sentence)\n\
         2. Translate it to {}\n\
         3. Identify the part of speech (noun, verb, adjective, adverb, etc.)\n\n\
         Return ONLY valid JSON with no extra text: \
         {{\"definition\": \"...\", \"translation\": \"...\", \"part_of_speech\": \"...\"}}",
        learning_language, word, learning_language, translation_language
    );

    let response = request_ollama(model, prompt, Some("json".to_string())).await?;
    let json_str = extract_json(&response).unwrap_or(&response);

    serde_json::from_str::<WordInfo>(json_str)
        .map_err(|e| format!("Failed to parse LLM response: {}. Raw: {}", e, response))
}

#[tauri::command]
pub async fn ollama_generate_learning_content(
    model: String,
    word: String,
    learning_language: String,
    translation_language: String,
) -> Result<LearningContent, String> {
    let prompt = format!(
        "The {} vocabulary term or phrase \"{}\" is the requested learning item. Do not reject it.\n\
         1. Give a clear, simple definition in {} (1 sentence)\n\
         2. Translate it to {}\n\
         3. Identify the part of speech (noun, verb, adjective, adverb, phrase, etc.)\n\
         4. Create exactly 3 distinct, natural {} sentences using the complete term exactly as provided, with the same spelling and inflection. Do not replace it with its lemma or another tense. Each sentence should clearly demonstrate its meaning and be 10-20 words.\n\n\
         Return ONLY valid JSON with no extra text:\n\
         {{\"definition\": \"...\", \"translation\": \"...\", \"part_of_speech\": \"...\", \"sentences\": [\"...\", \"...\", \"...\"]}}",
        learning_language, word, learning_language, translation_language, learning_language
    );

    let response = request_ollama(model, prompt, Some("json".to_string())).await?;
    let json_str = extract_json(&response).unwrap_or(&response);

    serde_json::from_str::<LearningContent>(json_str)
        .map_err(|e| format!("Failed to parse LLM response: {}. Raw: {}", e, response))
}

#[tauri::command]
pub async fn ollama_generate_fill_blank(
    model: String,
    word: String,
    learning_language: String,
) -> Result<String, String> {
    let prompt = format!(
        "Create one natural {} sentence for a vocabulary quiz whose correct answer is exactly \"{}\". \
         Replace the answer with the exact marker ___ (three underscores). \
         The output MUST contain ___ exactly once and MUST NOT contain the answer anywhere else. \
         Return only the sentence, with no quotation marks, label, explanation, or answer.",
        learning_language, word
    );
    ollama_generate(model, prompt).await
}

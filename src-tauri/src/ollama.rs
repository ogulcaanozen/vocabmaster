use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize)]
struct OllamaRequest {
    model: String,
    prompt: String,
    stream: bool,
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
pub struct WordValidation {
    pub is_valid: bool,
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
    let client = reqwest::Client::new();
    let request = OllamaRequest {
        model,
        prompt,
        stream: false,
    };

    let response = client
        .post("http://localhost:11434/api/generate")
        .json(&request)
        .send()
        .await
        .map_err(|e| format!("Failed to connect to Ollama: {}", e))?;

    let body: OllamaResponse = response
        .json()
        .await
        .map_err(|e| format!("Failed to parse Ollama response: {}", e))?;

    Ok(body.response.trim().to_string())
}

#[tauri::command]
pub async fn ollama_generate_sentence(model: String, word: String) -> Result<String, String> {
    let prompt = format!(
        "Generate a natural English sentence using the word \"{}\". \
         The sentence should clearly demonstrate the meaning of the word in context. \
         Keep it concise (10-20 words). Return only the sentence, nothing else.",
        word
    );
    ollama_generate(model, prompt).await
}

#[tauri::command]
pub async fn ollama_generate_definition(
    model: String,
    word: String,
    native_language: String,
) -> Result<WordInfo, String> {
    let prompt = format!(
        "For the English word \"{}\":\n\
         1. Give a clear, simple English definition (1 sentence)\n\
         2. Translate it to {}\n\
         3. Identify the part of speech (noun, verb, adjective, adverb, etc.)\n\n\
         Return ONLY valid JSON with no extra text: \
         {{\"definition\": \"...\", \"translation\": \"...\", \"part_of_speech\": \"...\"}}",
        word, native_language
    );

    let response = ollama_generate(model, prompt).await?;
    let json_str = extract_json(&response).unwrap_or(&response);

    serde_json::from_str::<WordInfo>(json_str)
        .map_err(|e| format!("Failed to parse LLM response: {}. Raw: {}", e, response))
}

#[tauri::command]
pub async fn ollama_validate_word(
    model: String,
    word: String,
    native_language: String,
) -> Result<WordValidation, String> {
    let prompt = format!(
        "I will give you a word. First, determine if \"{}\" is a real English word (not a typo, random letters, or gibberish).\n\
         If it IS a valid English word:\n\
         1. Give a clear, simple English definition (1 sentence)\n\
         2. Translate it to {}\n\
         3. Identify the part of speech (noun, verb, adjective, adverb, etc.)\n\
         4. Create 3 natural English sentences using the word that clearly demonstrate its meaning in context. Each sentence should be 10-20 words.\n\n\
         Return ONLY valid JSON with no extra text:\n\
         {{\"is_valid\": true, \"definition\": \"...\", \"translation\": \"...\", \"part_of_speech\": \"...\", \"sentences\": [\"...\", \"...\", \"...\"]}}\n\n\
         If it is NOT a valid English word, return ONLY:\n\
         {{\"is_valid\": false, \"definition\": \"\", \"translation\": \"\", \"part_of_speech\": \"\", \"sentences\": []}}",
        word, native_language
    );

    let response = ollama_generate(model, prompt).await?;
    let json_str = extract_json(&response).unwrap_or(&response);

    serde_json::from_str::<WordValidation>(json_str)
        .map_err(|e| format!("Failed to parse LLM response: {}. Raw: {}", e, response))
}

#[tauri::command]
pub async fn ollama_generate_fill_blank(model: String, word: String) -> Result<String, String> {
    let prompt = format!(
        "Create a sentence using the word \"{}\" but replace the word with a blank (___). \
         The sentence should make it clear which word fits in the blank. \
         Return only the sentence with the blank, nothing else.",
        word
    );
    ollama_generate(model, prompt).await
}

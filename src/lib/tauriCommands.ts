import { invoke } from '@tauri-apps/api/core';

export interface WordInfo {
  definition: string;
  translation: string;
  part_of_speech: string;
}

export interface WordValidation {
  is_valid: boolean;
  definition: string;
  translation: string;
  part_of_speech: string;
  sentences: string[];
}

export async function checkOllama(): Promise<boolean> {
  return await invoke<boolean>('ollama_health_check');
}

export async function generateSentence(model: string, word: string): Promise<string> {
  return await invoke<string>('ollama_generate_sentence', { model, word });
}

export async function generateDefinition(model: string, word: string, nativeLanguage: string): Promise<WordInfo> {
  return await invoke<WordInfo>('ollama_generate_definition', { model, word, nativeLanguage });
}

export async function validateWord(model: string, word: string, nativeLanguage: string): Promise<WordValidation> {
  return await invoke<WordValidation>('ollama_validate_word', { model, word, nativeLanguage });
}

export async function generateFillBlank(model: string, word: string): Promise<string> {
  return await invoke<string>('ollama_generate_fill_blank', { model, word });
}

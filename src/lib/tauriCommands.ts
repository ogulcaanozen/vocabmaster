import { invoke } from '@tauri-apps/api/core';

export interface WordInfo {
  definition: string;
  translation: string;
  part_of_speech: string;
}

export interface LearningContent {
  definition: string;
  translation: string;
  part_of_speech: string;
  sentences: string[];
}

export interface GoogleAuthStatus {
  connected: boolean;
}

export interface GoogleSheetFile {
  id: string;
  name: string;
  modifiedTime: string | null;
  webViewLink: string | null;
}

export interface GoogleSheetData {
  values: string[][];
}

export interface SpeechAudio {
  audioBase64: string;
  mimeType: string;
  durationMs: number;
}

export async function checkOllama(): Promise<boolean> {
  return await invoke<boolean>('ollama_health_check');
}

export async function generateSentence(
  model: string,
  word: string,
  learningLanguage: string,
): Promise<string> {
  return await invoke<string>('ollama_generate_sentence', { model, word, learningLanguage });
}

export async function generateDefinition(
  model: string,
  word: string,
  learningLanguage: string,
  translationLanguage: string,
): Promise<WordInfo> {
  return await invoke<WordInfo>('ollama_generate_definition', {
    model,
    word,
    learningLanguage,
    translationLanguage,
  });
}

export async function generateLearningContent(
  model: string,
  word: string,
  learningLanguage: string,
  translationLanguage: string,
): Promise<LearningContent> {
  return await invoke<LearningContent>('ollama_generate_learning_content', {
    model,
    word,
    learningLanguage,
    translationLanguage,
  });
}

export async function generateDiscoveryContent(
  model: string,
  word: string,
  learningLanguage: string,
  translationLanguage: string,
  cefrLevel: 'B2' | 'C1' | 'C2',
  partsOfSpeech: string[],
  translationCandidates: string[],
): Promise<LearningContent> {
  return await invoke<LearningContent>('ollama_generate_discovery_content', {
    model,
    word,
    learningLanguage,
    translationLanguage,
    cefrLevel,
    partsOfSpeech,
    translationCandidates,
  });
}

export async function generateFillBlank(
  model: string,
  word: string,
  learningLanguage: string,
): Promise<string> {
  return await invoke<string>('ollama_generate_fill_blank', { model, word, learningLanguage });
}

export async function getGoogleAuthStatus(): Promise<GoogleAuthStatus> {
  return await invoke<GoogleAuthStatus>('google_auth_status');
}

export async function connectGoogle(): Promise<GoogleAuthStatus> {
  return await invoke<GoogleAuthStatus>('google_connect');
}

export async function disconnectGoogle(): Promise<void> {
  await invoke('google_disconnect');
}

export async function listGoogleSheets(): Promise<GoogleSheetFile[]> {
  return await invoke<GoogleSheetFile[]>('google_list_sheets');
}

export async function fetchGoogleSheet(spreadsheetId: string): Promise<GoogleSheetData> {
  return await invoke<GoogleSheetData>('google_fetch_sheet', { spreadsheetId });
}

export async function openGooglePage(page: 'translate' | 'credentials' | 'library'): Promise<void> {
  await invoke('google_open_page', { page });
}

export async function synthesizeSpeech(text: string): Promise<SpeechAudio> {
  return await invoke<SpeechAudio>('tts_synthesize', { text });
}

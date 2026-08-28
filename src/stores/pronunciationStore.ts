import { create } from 'zustand';
import { normalizePronunciationText } from '../lib/englishDictionary';
import { synthesizeSpeech, type SpeechAudio } from '../lib/tauriCommands';

type PronunciationStatus = 'idle' | 'loading' | 'playing' | 'error';

interface PronunciationState {
  activeKey: string | null;
  status: PronunciationStatus;
  error: string | null;
  speak: (word: string) => Promise<void>;
  stop: () => void;
}

const MAX_CACHED_PRONUNCIATIONS = 100;
const audioCache = new Map<string, string>();
let currentAudio: HTMLAudioElement | null = null;
let requestSequence = 0;

export function pronunciationKey(word: string): string {
  return normalizePronunciationText(word).toLocaleLowerCase('en-US');
}

function stopAudio(): void {
  if (!currentAudio) return;
  currentAudio.pause();
  currentAudio.currentTime = 0;
  currentAudio.onended = null;
  currentAudio.onerror = null;
  currentAudio = null;
}

function audioUrlFromResponse(response: SpeechAudio): string {
  const binary = window.atob(response.audioBase64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return URL.createObjectURL(new Blob([bytes], { type: response.mimeType }));
}

function cacheAudio(key: string, response: SpeechAudio): string {
  const existing = audioCache.get(key);
  if (existing) {
    audioCache.delete(key);
    audioCache.set(key, existing);
    return existing;
  }

  const url = audioUrlFromResponse(response);
  audioCache.set(key, url);

  if (audioCache.size > MAX_CACHED_PRONUNCIATIONS) {
    const oldestKey = audioCache.keys().next().value as string | undefined;
    if (oldestKey) {
      const oldestUrl = audioCache.get(oldestKey);
      if (oldestUrl) URL.revokeObjectURL(oldestUrl);
      audioCache.delete(oldestKey);
    }
  }

  return url;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export const usePronunciationStore = create<PronunciationState>((set, get) => ({
  activeKey: null,
  status: 'idle',
  error: null,

  speak: async (word) => {
    const text = normalizePronunciationText(word);
    const key = pronunciationKey(word);
    if (!text || !key) return;

    const current = get();
    if (current.activeKey === key && (current.status === 'loading' || current.status === 'playing')) {
      current.stop();
      return;
    }

    const requestId = ++requestSequence;
    stopAudio();
    set({ activeKey: key, status: 'loading', error: null });

    try {
      let audioUrl = audioCache.get(key);
      if (!audioUrl) {
        const response = await synthesizeSpeech(text);
        audioUrl = cacheAudio(key, response);
      }

      if (requestId !== requestSequence) return;

      const audio = new Audio(audioUrl);
      currentAudio = audio;
      audio.onended = () => {
        if (requestId !== requestSequence || currentAudio !== audio) return;
        currentAudio = null;
        set({ activeKey: null, status: 'idle', error: null });
      };
      audio.onerror = () => {
        if (requestId !== requestSequence || currentAudio !== audio) return;
        currentAudio = null;
        set({ activeKey: key, status: 'error', error: 'The pronunciation audio could not be played.' });
      };

      set({ activeKey: key, status: 'playing', error: null });
      await audio.play();
    } catch (error) {
      if (requestId !== requestSequence) return;
      stopAudio();
      set({ activeKey: key, status: 'error', error: errorMessage(error) });
    }
  },

  stop: () => {
    requestSequence += 1;
    stopAudio();
    set({ activeKey: null, status: 'idle', error: null });
  },
}));

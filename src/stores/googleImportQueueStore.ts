import { create } from 'zustand';
import type { GoogleTranslation } from '../lib/googleTranslate';
import { languagePairKey, normalizeVocabularyTerm, type LanguagePair } from '../lib/languages';
import { useWordStore } from './wordStore';

export type GoogleImportStatus =
  | 'queued'
  | 'adding'
  | 'needs_confirmation'
  | 'failed'
  | 'added';

export interface GoogleImportQueueItem {
  key: string;
  word: string;
  translation?: string;
  allowUnknown: boolean;
  languagePair: LanguagePair;
}

interface GoogleImportQueueState {
  queue: GoogleImportQueueItem[];
  active: GoogleImportQueueItem | null;
  statusByKey: Record<string, GoogleImportStatus>;
  errorByKey: Record<string, string>;
  allowUnknownByKey: Record<string, boolean>;
  enqueueTranslation: (translation: GoogleTranslation, allowUnknown?: boolean) => void;
  processNext: () => Promise<void>;
}

export const useGoogleImportQueueStore = create<GoogleImportQueueState>((set, get) => ({
  queue: [],
  active: null,
  statusByKey: {},
  errorByKey: {},
  allowUnknownByKey: {},

  enqueueTranslation: (translation, allowUnknown = false) => {
    const word = normalizeVocabularyTerm(
      translation.learningText,
      translation.languagePair.learningLanguage,
    );
    const key = googleImportKey(word, translation.languagePair);
    const state = get();
    const isPending = state.active?.key === key
      || state.queue.some((item) => item.key === key);
    if (!word || isPending) return;

    const item: GoogleImportQueueItem = {
      key,
      word,
      translation: translation.appTranslation?.trim() || undefined,
      allowUnknown,
      languagePair: translation.languagePair,
    };
    const nextErrors = { ...state.errorByKey };
    delete nextErrors[key];
    set({
      queue: [...state.queue, item],
      statusByKey: { ...state.statusByKey, [key]: 'queued' },
      errorByKey: nextErrors,
      allowUnknownByKey: { ...state.allowUnknownByKey, [key]: allowUnknown },
    });
    void get().processNext();
  },

  processNext: async () => {
    const state = get();
    if (state.active || state.queue.length === 0) return;

    const [next, ...remaining] = state.queue;
    if (!next) return;
    set({
      active: next,
      queue: remaining,
      statusByKey: { ...state.statusByKey, [next.key]: 'adding' },
    });

    const result = await useWordStore.getState().addWord(next.word, {
      allowUnknown: next.allowUnknown,
      translation: next.translation,
      languagePair: next.languagePair,
    });
    const latest = get();
    const nextErrors = { ...latest.errorByKey };
    let status: GoogleImportStatus;
    if (result === 'needs_confirmation') {
      status = 'needs_confirmation';
      delete nextErrors[next.key];
    } else if (result === 'failed') {
      status = 'failed';
      nextErrors[next.key] = useWordStore.getState().error ?? 'Could not add the word.';
    } else {
      status = 'added';
      delete nextErrors[next.key];
    }

    set({
      active: null,
      statusByKey: { ...latest.statusByKey, [next.key]: status },
      errorByKey: nextErrors,
    });
    void get().processNext();
  },
}));

export function googleImportKey(word: string, pair: LanguagePair): string {
  return `${languagePairKey(pair)}:${normalizeVocabularyTerm(word, pair.learningLanguage)}`;
}

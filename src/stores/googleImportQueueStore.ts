import { create } from 'zustand';
import { normalizeEnglishWord } from '../lib/englishDictionary';
import type { GoogleTranslation } from '../lib/googleTranslate';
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
    if (!translation.englishText) return;

    const word = normalizeEnglishWord(translation.englishText);
    const key = word;
    const state = get();
    const isPending = state.active?.key === key
      || state.queue.some((item) => item.key === key);
    if (!word || isPending) return;

    const item: GoogleImportQueueItem = {
      key,
      word,
      translation: translation.appTranslation?.trim() || undefined,
      allowUnknown,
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

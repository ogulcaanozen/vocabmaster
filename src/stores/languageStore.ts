import { create } from 'zustand';
import { getLanguagePair, updateLanguagePair } from '../lib/database';
import {
  DEFAULT_LANGUAGE_PAIR,
  type LanguagePair,
  sameLanguagePair,
} from '../lib/languages';

interface LanguageState {
  pair: LanguagePair;
  initialized: boolean;
  loading: boolean;
  error: string | null;
  loadPair: () => Promise<void>;
  savePair: (pair: LanguagePair) => Promise<void>;
}

export const useLanguageStore = create<LanguageState>((set, get) => ({
  pair: DEFAULT_LANGUAGE_PAIR,
  initialized: false,
  loading: false,
  error: null,

  loadPair: async () => {
    set({ loading: true, error: null });
    try {
      const pair = await getLanguagePair();
      set({ pair, initialized: true, loading: false });
    } catch (error) {
      set({ error: String(error), initialized: true, loading: false });
    }
  },

  savePair: async (pair) => {
    if (pair.learningLanguage === pair.translationLanguage) {
      set({ error: 'Learning and translation languages must be different.' });
      return;
    }

    set({ loading: true, error: null });
    try {
      await updateLanguagePair(pair);
      if (!sameLanguagePair(get().pair, pair) || !get().initialized) {
        set({ pair, initialized: true, loading: false });
      } else {
        set({ loading: false });
      }
    } catch (error) {
      set({ error: String(error), loading: false });
      throw error;
    }
  },
}));

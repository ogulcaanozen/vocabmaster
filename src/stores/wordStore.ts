import { create } from 'zustand';
import type { Word } from '../lib/database';
import {
  addCustomEnglishWord,
  addWord as dbAddWord,
  deleteWord as dbDeleteWord,
  getCustomEnglishWords,
  getSetting,
  getWordsWithSrs,
  saveGeneratedSentences,
} from '../lib/database';
import { isKnownEnglishWord, normalizeEnglishWord } from '../lib/englishDictionary';
import { generateLearningContentWithRetry } from '../lib/learningContent';

export type AddWordResult = 'added' | 'needs_confirmation' | 'failed';

export interface AddWordOptions {
  allowUnknown?: boolean;
  translation?: string;
}

interface WordState {
  words: (Word & { status?: string; next_review?: string })[];
  loading: boolean;
  error: string | null;
  fetchWords: () => Promise<void>;
  addWord: (word: string, options?: AddWordOptions) => Promise<AddWordResult>;
  deleteWord: (wordId: number) => Promise<void>;
  clearError: () => void;
}

export const useWordStore = create<WordState>((set, get) => ({
  words: [],
  loading: false,
  error: null,

  fetchWords: async () => {
    set({ loading: true, error: null });
    try {
      const words = await getWordsWithSrs();
      set({ words, loading: false });
    } catch (e) {
      set({ error: String(e), loading: false });
    }
  },

  addWord: async (word: string, options = {}) => {
    set({ loading: true, error: null });
    try {
      const { allowUnknown = false, translation } = options;
      const normalizedWord = normalizeEnglishWord(word);
      const [isDictionaryWord, customWords] = await Promise.all([
        isKnownEnglishWord(normalizedWord),
        getCustomEnglishWords(),
      ]);
      const isCustomWord = customWords.some(
        (customWord) => normalizeEnglishWord(customWord) === normalizedWord,
      );

      if (!isDictionaryWord && !isCustomWord && !allowUnknown) {
        set({ loading: false });
        return 'needs_confirmation';
      }

      let generatedContent: Awaited<ReturnType<typeof generateLearningContentWithRetry>> | null = null;

      // Ollama generates learning content only. Dictionary membership is the validity check.
      try {
        const [model, language] = await Promise.all([
          getSetting('ollama_model'),
          getSetting('native_language'),
        ]);

        generatedContent = await generateLearningContentWithRetry(
          model ?? 'llama3.1:8b-instruct-q4_K_M',
          normalizedWord,
          language ?? 'Turkish',
        );
      } catch {
        // The word can still be saved when Ollama is unavailable.
      }

      const wordId = await dbAddWord(
        normalizedWord,
        generatedContent?.definition,
        translation?.trim() || generatedContent?.translation,
        generatedContent?.part_of_speech,
      );

      if (generatedContent) {
        await saveGeneratedSentences(wordId, generatedContent.sentences);
      }

      if (!isDictionaryWord && !isCustomWord && allowUnknown) {
        await addCustomEnglishWord(normalizedWord);
      }

      await get().fetchWords();
      return 'added';
    } catch (e) {
      set({ error: String(e), loading: false });
      return 'failed';
    }
  },

  deleteWord: async (wordId: number) => {
    try {
      await dbDeleteWord(wordId);
      await get().fetchWords();
    } catch (e) {
      set({ error: String(e) });
    }
  },

  clearError: () => set({ error: null }),
}));

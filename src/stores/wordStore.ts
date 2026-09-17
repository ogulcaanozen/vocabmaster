import { create } from 'zustand';
import type { WordWithProgress } from '../lib/database';
import {
  addCustomEnglishWord,
  addWord as dbAddWord,
  deleteWord as dbDeleteWord,
  getCustomEnglishWords,
  getLanguagePair,
  getSetting,
  getWordsWithSrs,
  saveGeneratedSentences,
  updateWordMeanings as dbUpdateWordMeanings,
} from '../lib/database';
import { isKnownEnglishWord, normalizeEnglishWord } from '../lib/englishDictionary';
import { generateLearningContentWithRetry } from '../lib/learningContent';
import type { LearningContent } from '../lib/tauriCommands';
import {
  normalizeVocabularyTerm,
  sameLanguagePair,
  type LanguagePair,
} from '../lib/languages';

export type AddWordResult = 'added' | 'needs_confirmation' | 'failed';

export interface AddWordOptions {
  allowUnknown?: boolean;
  translation?: string;
  languagePair?: LanguagePair;
  learningContent?: LearningContent;
}

interface WordState {
  words: WordWithProgress[];
  loading: boolean;
  error: string | null;
  fetchWords: () => Promise<void>;
  addWord: (word: string, options?: AddWordOptions) => Promise<AddWordResult>;
  updateWordMeanings: (wordId: number, definition: string, translation: string) => Promise<boolean>;
  deleteWord: (wordId: number) => Promise<void>;
  resetForLanguagePair: () => void;
  clearError: () => void;
}

export const useWordStore = create<WordState>((set, get) => ({
  words: [],
  loading: false,
  error: null,

  fetchWords: async () => {
    set({ loading: true, error: null });
    try {
      const requestedPair = await getLanguagePair();
      const words = await getWordsWithSrs(requestedPair);
      const currentPair = await getLanguagePair();
      if (sameLanguagePair(requestedPair, currentPair)) {
        set({ words, loading: false });
      } else {
        set({ loading: false });
      }
    } catch (e) {
      set({ error: String(e), loading: false });
    }
  },

  addWord: async (word: string, options = {}) => {
    set({ loading: true, error: null });
    try {
      const { allowUnknown = false, translation } = options;
      const languagePair = options.languagePair ?? await getLanguagePair();
      const normalizedWord = normalizeVocabularyTerm(word, languagePair.learningLanguage);
      if (!normalizedWord || !/\p{L}/u.test(normalizedWord)) {
        throw new Error('Enter a word or phrase containing letters.');
      }

      const isEnglish = languagePair.learningLanguage === 'English';
      const [isDictionaryWord, customWords] = isEnglish
        ? await Promise.all([
          isKnownEnglishWord(normalizeEnglishWord(normalizedWord)),
          getCustomEnglishWords(),
        ])
        : [true, []];
      const isCustomWord = customWords.some(
        (customWord) => normalizeEnglishWord(customWord) === normalizedWord,
      );

      if (!isDictionaryWord && !isCustomWord && !allowUnknown) {
        set({ loading: false });
        return 'needs_confirmation';
      }

      let generatedContent: LearningContent | null = options.learningContent ?? null;

      // Ollama generates learning content only. Dictionary membership is the validity check.
      if (!generatedContent) {
        try {
          const model = await getSetting('ollama_model');

          generatedContent = await generateLearningContentWithRetry(
            model ?? 'llama3.1:8b-instruct-q4_K_M',
            normalizedWord,
            languagePair,
          );
        } catch {
          // The word can still be saved when Ollama is unavailable.
        }
      }

      const wordId = await dbAddWord(
        normalizedWord,
        generatedContent?.definition,
        translation?.trim() || generatedContent?.translation,
        generatedContent?.part_of_speech,
        languagePair,
      );

      if (generatedContent) {
        await saveGeneratedSentences(wordId, generatedContent.sentences);
      }

      if (isEnglish && !isDictionaryWord && !isCustomWord && allowUnknown) {
        await addCustomEnglishWord(normalizedWord);
      }

      await get().fetchWords();
      return 'added';
    } catch (e) {
      set({ error: String(e), loading: false });
      return 'failed';
    }
  },

  updateWordMeanings: async (wordId, definition, translation) => {
    set({ error: null });
    try {
      await dbUpdateWordMeanings(wordId, definition, translation);
      await get().fetchWords();
      return true;
    } catch (e) {
      set({ error: String(e) });
      return false;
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

  resetForLanguagePair: () => set({ words: [], loading: false, error: null }),

  clearError: () => set({ error: null }),
}));

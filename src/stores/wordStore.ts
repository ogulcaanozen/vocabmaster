import { create } from 'zustand';
import type { Word } from '../lib/database';
import { getWordsWithSrs, addWord as dbAddWord, deleteWord as dbDeleteWord, saveGeneratedSentence } from '../lib/database';
import { validateWord } from '../lib/tauriCommands';
import { getSetting } from '../lib/database';

interface WordState {
  words: (Word & { status?: string; next_review?: string })[];
  loading: boolean;
  error: string | null;
  fetchWords: () => Promise<void>;
  addWord: (word: string) => Promise<void>;
  deleteWord: (wordId: number) => Promise<void>;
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

  addWord: async (word: string) => {
    set({ loading: true, error: null });
    try {
      const model = (await getSetting('ollama_model')) ?? 'llama3.1:8b-instruct-q4_K_M';
      const language = (await getSetting('native_language')) ?? 'Turkish';

      // Validate word and generate definition + sentences in one LLM call
      try {
        const result = await validateWord(model, word, language);

        if (!result.is_valid) {
          set({ error: `"${word}" is not a valid English word.`, loading: false });
          return;
        }

        const wordId = await dbAddWord(word, result.definition, result.translation, result.part_of_speech);

        // Save all 3 generated sentences
        for (const sentence of result.sentences) {
          await saveGeneratedSentence(wordId, sentence);
        }

        await get().fetchWords();
      } catch {
        // Ollama not running — add word without validation/sentences
        await dbAddWord(word);
        await get().fetchWords();
      }
    } catch (e) {
      set({ error: String(e), loading: false });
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
}));

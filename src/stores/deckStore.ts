import { create } from 'zustand';
import {
  createDeck as createDeckInDatabase,
  deleteDeck as deleteDeckInDatabase,
  getDecks,
  renameDeck as renameDeckInDatabase,
  replaceDeckWords,
  type Deck,
} from '../lib/database';

interface DeckState {
  decks: Deck[];
  loading: boolean;
  error: string | null;
  loadDecks: () => Promise<void>;
  createDeck: (name: string, wordIds: number[]) => Promise<number>;
  renameDeck: (deckId: number, name: string) => Promise<void>;
  saveDeckWords: (deckId: number, wordIds: number[]) => Promise<void>;
  deleteDeck: (deckId: number) => Promise<void>;
  clearError: () => void;
  resetForLanguagePair: () => void;
}

function messageFrom(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export const useDeckStore = create<DeckState>((set) => ({
  decks: [],
  loading: false,
  error: null,

  loadDecks: async () => {
    set({ loading: true, error: null });
    try {
      set({ decks: await getDecks(), loading: false });
    } catch (error) {
      set({ loading: false, error: messageFrom(error) });
    }
  },

  createDeck: async (name, wordIds) => {
    set({ error: null });
    try {
      const deckId = await createDeckInDatabase(name, wordIds);
      set({ decks: await getDecks() });
      return deckId;
    } catch (error) {
      const message = messageFrom(error);
      set({ error: message });
      throw new Error(message);
    }
  },

  renameDeck: async (deckId, name) => {
    set({ error: null });
    try {
      await renameDeckInDatabase(deckId, name);
      set({ decks: await getDecks() });
    } catch (error) {
      const message = messageFrom(error);
      set({ error: message });
      throw new Error(message);
    }
  },

  saveDeckWords: async (deckId, wordIds) => {
    set({ error: null });
    try {
      await replaceDeckWords(deckId, wordIds);
      set({ decks: await getDecks() });
    } catch (error) {
      const message = messageFrom(error);
      set({ error: message });
      throw new Error(message);
    }
  },

  deleteDeck: async (deckId) => {
    set({ error: null });
    try {
      await deleteDeckInDatabase(deckId);
      set({ decks: await getDecks() });
    } catch (error) {
      const message = messageFrom(error);
      set({ error: message });
      throw new Error(message);
    }
  },

  clearError: () => set({ error: null }),

  resetForLanguagePair: () => set({ decks: [], loading: false, error: null }),
}));

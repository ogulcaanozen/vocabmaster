import { create } from 'zustand';
import type { DueCard } from '../lib/database';
import { getDueCards, reviewCard, getSetting, saveQuizResult, getGeneratedSentences } from '../lib/database';
import { calculateSrs } from '../lib/srsAlgorithm';
import type { ReviewRating } from '../lib/srsAlgorithm';
import { generateSentence, generateFillBlank } from '../lib/tauriCommands';

export type SessionPhase = 'idle' | 'learning' | 'quiz' | 'results';

export interface QuizQuestion {
  sentence: string;
  correctWord: string;
  options: string[];
  wordId: number;
}

interface SessionState {
  phase: SessionPhase;
  cards: DueCard[];
  currentIndex: number;
  showAnswer: boolean;
  additionalSentences: string[];
  loadingSentences: boolean;

  // Quiz
  quizQuestions: QuizQuestion[];
  quizCurrentIndex: number;
  quizAnswers: { wordId: number; correct: boolean }[];
  quizSessionId: string;

  // Actions
  startSession: () => Promise<void>;
  showCardAnswer: () => Promise<void>;
  rateCard: (rating: ReviewRating) => Promise<void>;
  startQuiz: () => Promise<void>;
  answerQuiz: (selectedWord: string) => void;
  reset: () => void;
}

export const useSessionStore = create<SessionState>((set, get) => ({
  phase: 'idle',
  cards: [],
  currentIndex: 0,
  showAnswer: false,
  additionalSentences: [],
  loadingSentences: false,
  quizQuestions: [],
  quizCurrentIndex: 0,
  quizAnswers: [],
  quizSessionId: '',

  startSession: async () => {
    const sessionSize = parseInt((await getSetting('session_size')) ?? '10');
    const cards = await getDueCards(sessionSize);

    if (cards.length === 0) {
      set({ phase: 'idle' });
      return;
    }

    set({
      phase: 'learning',
      cards,
      currentIndex: 0,
      showAnswer: false,
      additionalSentences: [],
    });
  },

  showCardAnswer: async () => {
    set({ showAnswer: true, loadingSentences: true });

    const { cards, currentIndex } = get();
    const card = cards[currentIndex];

    // Load pre-saved sentences from DB, excluding the one already shown on front
    try {
      const saved = await getGeneratedSentences(card.id);
      if (saved.length > 0) {
        const others = saved
          .map((s) => s.sentence)
          .filter((s) => s !== card.example_sentence);
        set({ additionalSentences: others, loadingSentences: false });
        return;
      }
    } catch {
      // Fall through to LLM generation
    }

    // Fallback: generate sentences on the fly if none were saved
    const model = (await getSetting('ollama_model')) ?? 'llama3.1:8b-instruct-q4_K_M';
    try {
      const sentences: string[] = [];
      for (let i = 0; i < 3; i++) {
        const s = await generateSentence(model, card.word);
        sentences.push(s);
      }
      set({ additionalSentences: sentences, loadingSentences: false });
    } catch {
      set({ loadingSentences: false });
    }
  },

  rateCard: async (rating: ReviewRating) => {
    const { cards, currentIndex } = get();
    const card = cards[currentIndex];

    const update = calculateSrs(rating, card.ease_factor, card.interval_days, card.repetitions);
    await reviewCard(
      card.card_id,
      update.easeFactor,
      update.intervalDays,
      update.repetitions,
      update.nextReview,
      update.status
    );

    const nextIndex = currentIndex + 1;
    if (nextIndex >= cards.length) {
      // Session complete — start quiz
      await get().startQuiz();
    } else {
      set({
        currentIndex: nextIndex,
        showAnswer: false,
        additionalSentences: [],
      });
    }
  },

  startQuiz: async () => {
    const { cards } = get();
    if (cards.length < 2) {
      set({ phase: 'results', quizAnswers: [] });
      return;
    }

    const model = (await getSetting('ollama_model')) ?? 'llama3.1:8b-instruct-q4_K_M';
    const quizSize = Math.min(parseInt((await getSetting('quiz_size')) ?? '30'), cards.length * 3);
    const allWords = cards.map((c) => c.word);
    const questions: QuizQuestion[] = [];

    for (let i = 0; i < quizSize; i++) {
      const card = cards[i % cards.length];
      try {
        const sentence = await generateFillBlank(model, card.word);

        // Generate distractors from other words
        const distractors = allWords
          .filter((w) => w !== card.word)
          .sort(() => Math.random() - 0.5)
          .slice(0, 3);

        const options = [...distractors, card.word].sort(() => Math.random() - 0.5);

        questions.push({
          sentence,
          correctWord: card.word,
          options,
          wordId: card.id,
        });
      } catch {
        // Skip failed questions
      }
    }

    set({
      phase: 'quiz',
      quizQuestions: questions,
      quizCurrentIndex: 0,
      quizAnswers: [],
      quizSessionId: crypto.randomUUID(),
    });
  },

  answerQuiz: (selectedWord: string) => {
    const { quizQuestions, quizCurrentIndex, quizAnswers, quizSessionId } = get();
    const question = quizQuestions[quizCurrentIndex];
    const correct = selectedWord === question.correctWord;

    const newAnswers = [...quizAnswers, { wordId: question.wordId, correct }];
    saveQuizResult(quizSessionId, question.wordId, correct);

    if (quizCurrentIndex + 1 >= quizQuestions.length) {
      set({ phase: 'results', quizAnswers: newAnswers });
    } else {
      set({ quizCurrentIndex: quizCurrentIndex + 1, quizAnswers: newAnswers });
    }
  },

  reset: () => {
    set({
      phase: 'idle',
      cards: [],
      currentIndex: 0,
      showAnswer: false,
      additionalSentences: [],
      quizQuestions: [],
      quizCurrentIndex: 0,
      quizAnswers: [],
    });
  },
}));

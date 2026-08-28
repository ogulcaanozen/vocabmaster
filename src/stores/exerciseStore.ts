import { create } from 'zustand';
import {
  getExerciseWords,
  getSetting,
  saveQuizResult,
  type ExerciseWord,
} from '../lib/database';
import { generateQuizQuestions, type QuizQuestion } from '../lib/quizGeneration';

export type ExercisePhase = 'select' | 'preparing' | 'quiz' | 'results';

interface ExerciseState {
  phase: ExercisePhase;
  words: ExerciseWord[];
  loadingWords: boolean;
  error: string | null;
  selectedWordIds: number[];
  preparationCompleted: number;
  preparationTotal: number;
  questions: QuizQuestion[];
  currentIndex: number;
  answers: { wordId: number; correct: boolean }[];
  sessionId: string;
  selectedAnswer: string | null;
  answerCorrect: boolean | null;
  loadWords: () => Promise<void>;
  toggleWord: (wordId: number) => void;
  clearSelection: () => void;
  startExercise: () => Promise<void>;
  answerQuestion: (answer: string) => void;
  nextQuestion: () => void;
  returnToSelection: () => void;
}

const DEFAULT_MODEL = 'llama3.1:8b-instruct-q4_K_M';

export const useExerciseStore = create<ExerciseState>((set, get) => ({
  phase: 'select',
  words: [],
  loadingWords: false,
  error: null,
  selectedWordIds: [],
  preparationCompleted: 0,
  preparationTotal: 0,
  questions: [],
  currentIndex: 0,
  answers: [],
  sessionId: '',
  selectedAnswer: null,
  answerCorrect: null,

  loadWords: async () => {
    set({ loadingWords: true, error: null });
    try {
      const words = await getExerciseWords();
      const validIds = new Set(words.map((word) => word.id));
      set((state) => ({
        words,
        selectedWordIds: state.selectedWordIds.filter((id) => validIds.has(id)),
        loadingWords: false,
      }));
    } catch (error) {
      set({ loadingWords: false, error: String(error) });
    }
  },

  toggleWord: (wordId) => {
    if (get().phase !== 'select') return;
    set((state) => ({
      selectedWordIds: state.selectedWordIds.includes(wordId)
        ? state.selectedWordIds.filter((id) => id !== wordId)
        : [...state.selectedWordIds, wordId],
      error: null,
    }));
  },

  clearSelection: () => set({ selectedWordIds: [], error: null }),

  startExercise: async () => {
    const state = get();
    const selectedWords = state.words.filter((word) => state.selectedWordIds.includes(word.id));
    if (selectedWords.length < 2) {
      set({ error: 'Select at least two words to start an exercise.' });
      return;
    }

    const defaultTotal = Math.min(30, selectedWords.length * 3);
    set({
      phase: 'preparing',
      error: null,
      questions: [],
      answers: [],
      currentIndex: 0,
      selectedAnswer: null,
      answerCorrect: null,
      preparationCompleted: 0,
      preparationTotal: defaultTotal,
    });

    try {
      const [modelSetting, quizSizeSetting] = await Promise.all([
        getSetting('ollama_model'),
        getSetting('quiz_size'),
      ]);
      const configuredQuizSize = parseInt(quizSizeSetting ?? '30');
      const questionCount = Number.isFinite(configuredQuizSize) && configuredQuizSize > 0
        ? Math.min(configuredQuizSize, selectedWords.length * 3)
        : defaultTotal;
      set({ preparationTotal: questionCount });

      const questions = await generateQuizQuestions(
        modelSetting ?? DEFAULT_MODEL,
        selectedWords,
        questionCount,
        (completed, total) => set({
          preparationCompleted: completed,
          preparationTotal: total,
        }),
      );
      if (questions.length === 0) {
        set({
          phase: 'select',
          error: 'No valid questions could be created. Please try again.',
        });
        return;
      }

      set({
        phase: 'quiz',
        questions,
        currentIndex: 0,
        answers: [],
        sessionId: crypto.randomUUID(),
        selectedAnswer: null,
        answerCorrect: null,
      });
    } catch (error) {
      set({ phase: 'select', error: String(error) });
    }
  },

  answerQuestion: (answer) => {
    const state = get();
    if (state.selectedAnswer !== null) return;
    const question = state.questions[state.currentIndex];
    if (!question) return;
    const correct = answer === question.correctWord;
    void saveQuizResult(state.sessionId, question.wordId, correct);
    set({
      answers: [...state.answers, { wordId: question.wordId, correct }],
      selectedAnswer: answer,
      answerCorrect: correct,
    });
  },

  nextQuestion: () => {
    const state = get();
    if (state.selectedAnswer === null) return;
    if (state.currentIndex + 1 >= state.questions.length) {
      set({ phase: 'results' });
      return;
    }
    set({
      currentIndex: state.currentIndex + 1,
      selectedAnswer: null,
      answerCorrect: null,
    });
  },

  returnToSelection: () => set({
    phase: 'select',
    questions: [],
    answers: [],
    currentIndex: 0,
    selectedAnswer: null,
    answerCorrect: null,
    preparationCompleted: 0,
    preparationTotal: 0,
  }),
}));

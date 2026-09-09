import { create } from 'zustand';
import {
  getDecks,
  getDeckWords,
  getExerciseWords,
  getSetting,
  saveQuizResult,
  type ExerciseWord,
  type Deck,
} from '../lib/database';
import { normalizeVocabularyTerm } from '../lib/languages';
import { generateQuizQuestions, type QuizQuestion } from '../lib/quizGeneration';
import { createSpellingQuestions, type SpellingQuestion } from '../lib/spellingExercise';
import type { RecordedExerciseAnswer } from '../lib/exerciseReview';
import {
  createListeningQuestions,
  isListeningAnswerCorrect,
  type ListeningQuestion,
} from '../lib/listeningExercise';

export type ExerciseType = 'fill_blank' | 'unscramble' | 'listening';
export type ExerciseSelectionSource = 'words' | 'deck';
export type ExerciseQuestion = QuizQuestion | SpellingQuestion | ListeningQuestion;
export type ExercisePhase = 'select' | 'choose_type' | 'preparing' | 'quiz' | 'results';

interface ExerciseState {
  phase: ExercisePhase;
  exerciseType: ExerciseType | null;
  words: ExerciseWord[];
  decks: Deck[];
  loadingWords: boolean;
  error: string | null;
  selectedWordIds: number[];
  selectionSource: ExerciseSelectionSource;
  selectedDeckId: number | null;
  preparationCompleted: number;
  preparationTotal: number;
  questions: ExerciseQuestion[];
  currentIndex: number;
  answers: RecordedExerciseAnswer[];
  sessionId: string;
  selectedAnswer: string | null;
  answerCorrect: boolean | null;
  finishedEarly: boolean;
  loadWords: () => Promise<void>;
  toggleWord: (wordId: number) => void;
  setSelectionSource: (source: ExerciseSelectionSource) => void;
  selectDeck: (deckId: number) => Promise<void>;
  clearSelection: () => void;
  continueToExerciseType: () => void;
  startExercise: (exerciseType: ExerciseType) => Promise<void>;
  answerQuestion: (answer: string) => void;
  nextQuestion: () => void;
  finishExercise: () => void;
  returnToSelection: () => void;
  resetForLanguagePair: () => void;
}

const DEFAULT_MODEL = 'llama3.1:8b-instruct-q4_K_M';

export const useExerciseStore = create<ExerciseState>((set, get) => ({
  phase: 'select',
  exerciseType: null,
  words: [],
  decks: [],
  loadingWords: false,
  error: null,
  selectedWordIds: [],
  selectionSource: 'words',
  selectedDeckId: null,
  preparationCompleted: 0,
  preparationTotal: 0,
  questions: [],
  currentIndex: 0,
  answers: [],
  sessionId: '',
  selectedAnswer: null,
  answerCorrect: null,
  finishedEarly: false,

  loadWords: async () => {
    set({ loadingWords: true, error: null });
    try {
      const [words, decks] = await Promise.all([getExerciseWords(), getDecks()]);
      const validIds = new Set(words.map((word) => word.id));
      const current = get();
      const selectedDeckStillExists = current.selectedDeckId !== null
        && decks.some((deck) => deck.id === current.selectedDeckId);
      const deckWords = selectedDeckStillExists && current.selectedDeckId !== null
        ? await getDeckWords(current.selectedDeckId)
        : [];
      set((state) => ({
        words,
        decks,
        selectedDeckId: selectedDeckStillExists ? state.selectedDeckId : null,
        selectedWordIds: state.selectionSource === 'deck'
          ? deckWords.map((word) => word.id)
          : state.selectedWordIds.filter((id) => validIds.has(id)),
        loadingWords: false,
      }));
    } catch (error) {
      set({ loadingWords: false, error: String(error) });
    }
  },

  toggleWord: (wordId) => {
    if (get().phase !== 'select' || get().selectionSource !== 'words') return;
    set((state) => ({
      selectedWordIds: state.selectedWordIds.includes(wordId)
        ? state.selectedWordIds.filter((id) => id !== wordId)
        : [...state.selectedWordIds, wordId],
      error: null,
    }));
  },

  setSelectionSource: (source) => {
    if (get().phase !== 'select') return;
    set({
      selectionSource: source,
      selectedDeckId: null,
      selectedWordIds: [],
      error: null,
    });
  },

  selectDeck: async (deckId) => {
    if (get().phase !== 'select' || get().selectionSource !== 'deck') return;
    const deck = get().decks.find((item) => item.id === deckId);
    if (!deck) {
      set({ error: 'Deck not found. Refresh the exercise page and try again.' });
      return;
    }
    try {
      const words = await getDeckWords(deckId);
      set({
        selectedDeckId: deckId,
        selectedWordIds: words.map((word) => word.id),
        error: words.length < 2
          ? 'This deck needs at least two words before it can be used for an exercise.'
          : null,
      });
    } catch (error) {
      set({ error: String(error) });
    }
  },

  clearSelection: () => set({ selectedWordIds: [], selectedDeckId: null, error: null }),

  continueToExerciseType: () => {
    if (get().selectedWordIds.length < 2) {
      set({ error: 'Select at least two words to start an exercise.' });
      return;
    }
    set({ phase: 'choose_type', exerciseType: null, error: null });
  },

  startExercise: async (exerciseType) => {
    const state = get();
    if (state.phase !== 'choose_type') return;
    const selectedWords = state.words.filter((word) => state.selectedWordIds.includes(word.id));
    if (selectedWords.length < 2) {
      set({ error: 'Select at least two words to start an exercise.' });
      return;
    }

    if (exerciseType === 'unscramble' || exerciseType === 'listening') {
      if (
        exerciseType === 'listening'
        && selectedWords.some((word) => word.learning_language !== 'English')
      ) {
        set({
          phase: 'choose_type',
          error: 'Listening Dictation currently requires English learning words because Bella is an English voice.',
        });
        return;
      }

      const questions = exerciseType === 'unscramble'
        ? createSpellingQuestions(selectedWords)
        : createListeningQuestions(selectedWords);
      if (questions.length === 0) {
        set({
          phase: 'choose_type',
          error: exerciseType === 'unscramble'
            ? 'No spelling questions could be created from the selected words.'
            : 'No listening questions could be created from the selected words.',
        });
        return;
      }
      set({
        phase: 'quiz',
        exerciseType,
        error: null,
        questions,
        answers: [],
        currentIndex: 0,
        sessionId: crypto.randomUUID(),
        selectedAnswer: null,
        answerCorrect: null,
        finishedEarly: false,
        preparationCompleted: 0,
        preparationTotal: 0,
      });
      return;
    }

    const questionCount = selectedWords.length;
    set({
      phase: 'preparing',
      exerciseType,
      error: null,
      questions: [],
      answers: [],
      currentIndex: 0,
      selectedAnswer: null,
      answerCorrect: null,
      preparationCompleted: 0,
      preparationTotal: questionCount,
      finishedEarly: false,
    });

    try {
      const modelSetting = await getSetting('ollama_model');

      const questions = await generateQuizQuestions(
        modelSetting ?? DEFAULT_MODEL,
        selectedWords,
        (completed, total) => set({
          preparationCompleted: completed,
          preparationTotal: total,
        }),
      );
      if (questions.length === 0) {
        set({
          phase: 'choose_type',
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
      set({ phase: 'choose_type', error: String(error) });
    }
  },

  answerQuestion: (answer) => {
    const state = get();
    if (state.selectedAnswer !== null) return;
    const question = state.questions[state.currentIndex];
    if (!question) return;
    const learningLanguage = state.words.find(
      (word) => word.id === question.wordId,
    )?.learning_language ?? 'English';
    const correct = question.type === 'fill_blank'
      ? answer === question.correctWord
      : question.type === 'listening'
        ? isListeningAnswerCorrect(answer, question.correctWord, learningLanguage)
        : normalizeVocabularyTerm(answer, learningLanguage)
          === normalizeVocabularyTerm(question.correctWord, learningLanguage);
    void saveQuizResult(state.sessionId, question.wordId, correct, question.type);
    set({
      answers: [...state.answers, {
        questionIndex: state.currentIndex,
        wordId: question.wordId,
        selectedAnswer: answer,
        correct,
      }],
      selectedAnswer: answer,
      answerCorrect: correct,
    });
  },

  nextQuestion: () => {
    const state = get();
    if (state.selectedAnswer === null) return;
    if (state.currentIndex + 1 >= state.questions.length) {
      set({ phase: 'results', finishedEarly: false });
      return;
    }
    set({
      currentIndex: state.currentIndex + 1,
      selectedAnswer: null,
      answerCorrect: null,
    });
  },

  finishExercise: () => {
    if (get().phase !== 'quiz') return;
    set({ phase: 'results', finishedEarly: true });
  },

  returnToSelection: () => set({
    phase: 'select',
    exerciseType: null,
    questions: [],
    answers: [],
    currentIndex: 0,
    selectedAnswer: null,
    answerCorrect: null,
    preparationCompleted: 0,
    preparationTotal: 0,
    finishedEarly: false,
  }),

  resetForLanguagePair: () => set({
    phase: 'select',
    exerciseType: null,
    words: [],
    decks: [],
    loadingWords: false,
    error: null,
    selectedWordIds: [],
    selectionSource: 'words',
    selectedDeckId: null,
    preparationCompleted: 0,
    preparationTotal: 0,
    questions: [],
    currentIndex: 0,
    answers: [],
    sessionId: '',
    selectedAnswer: null,
    answerCorrect: null,
    finishedEarly: false,
  }),
}));

import { create } from 'zustand';
import type { DueCard } from '../lib/database';
import {
  fillMissingWordLearningContent,
  getDueCards,
  getGeneratedSentences,
  getSetting,
  reviewCard,
  saveGeneratedSentences,
  saveQuizResult,
} from '../lib/database';
import {
  generateExampleSentencesWithRetry,
  generateLearningContentWithRetry,
} from '../lib/learningContent';
import { calculateSrs } from '../lib/srsAlgorithm';
import type { ReviewRating } from '../lib/srsAlgorithm';
import type { LearningContent } from '../lib/tauriCommands';
import { generateQuizQuestions, type QuizQuestion } from '../lib/quizGeneration';

export type SessionPhase = 'idle' | 'learning' | 'preparing_quiz' | 'quiz' | 'results';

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
  quizPreparationCompleted: number;
  quizPreparationTotal: number;
  quizSelectedAnswer: string | null;
  quizAnswerCorrect: boolean | null;

  // Actions
  startSession: () => Promise<void>;
  showCardAnswer: () => Promise<void>;
  rateCard: (rating: ReviewRating) => Promise<void>;
  startQuiz: () => Promise<void>;
  answerQuiz: (selectedWord: string) => void;
  nextQuizQuestion: () => void;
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
  quizPreparationCompleted: 0,
  quizPreparationTotal: 0,
  quizSelectedAnswer: null,
  quizAnswerCorrect: null,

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
      quizQuestions: [],
      quizAnswers: [],
      quizSelectedAnswer: null,
      quizAnswerCorrect: null,
    });
  },

  showCardAnswer: async () => {
    set({ showAnswer: true, loadingSentences: true });

    const { cards, currentIndex } = get();
    const card = cards[currentIndex];
    if (!card) {
      set({ loadingSentences: false });
      return;
    }
    let savedSentences: string[] = [];
    let generatedContent: LearningContent | null = null;

    try {
      const saved = await getGeneratedSentences(card.id);
      savedSentences = [...new Set(saved.map((item) => item.sentence.trim()).filter(Boolean))];
    } catch {
      // Generate and persist replacements below when saved content cannot be read.
    }

    const model = (await getSetting('ollama_model')) ?? 'llama3.1:8b-instruct-q4_K_M';
    const nativeLanguage = await getSetting('native_language');
    const missingExamples = Math.max(0, 3 - savedSentences.length);
    if (missingExamples > 0 || !card.definition || !card.translation || !card.part_of_speech) {
      let newlyGenerated: string[] = [];
      if (nativeLanguage) {
        try {
          generatedContent = await generateLearningContentWithRetry(
            model,
            card.word,
            nativeLanguage,
          );
          await fillMissingWordLearningContent(
            card.id,
            generatedContent.definition,
            generatedContent.translation,
            generatedContent.part_of_speech,
          );
          newlyGenerated = generatedContent.sentences
            .filter((sentence) => !savedSentences.includes(sentence))
            .slice(0, missingExamples);
        } catch {
          // Fall back to independently generated sentences below.
        }
      }

      if (newlyGenerated.length < missingExamples) {
        try {
          const excluded = [...savedSentences, ...newlyGenerated];
          newlyGenerated.push(
            ...(await generateExampleSentencesWithRetry(
              model,
              card.word,
              missingExamples - newlyGenerated.length,
              excluded,
            )),
          );
        } catch {
          // Keep any content that was generated successfully.
        }
      }

      if (newlyGenerated.length > 0) {
        try {
          await saveGeneratedSentences(card.id, newlyGenerated);
          savedSentences = [...new Set([...savedSentences, ...newlyGenerated])];
        } catch {
          // Still display generated examples when persistence temporarily fails.
          savedSentences = [...new Set([...savedSentences, ...newlyGenerated])];
        }
      }
    }

    const exampleSentence = card.example_sentence ?? savedSentences[0] ?? null;
    const updatedCards = [...cards];
    updatedCards[currentIndex] = {
      ...card,
      definition: card.definition || generatedContent?.definition || null,
      translation: card.translation || generatedContent?.translation || null,
      part_of_speech: card.part_of_speech || generatedContent?.part_of_speech || null,
      example_sentence: exampleSentence,
    };
    set({
      cards: updatedCards,
      additionalSentences: savedSentences.filter((sentence) => sentence !== exampleSentence),
      loadingSentences: false,
    });
  },

  rateCard: async (rating: ReviewRating) => {
    const { cards, currentIndex, phase } = get();
    if (phase !== 'learning') return;
    const card = cards[currentIndex];
    if (!card) return;

    const nextIndex = currentIndex + 1;
    const finishingReview = nextIndex >= cards.length;
    if (finishingReview) {
      set({
        phase: 'preparing_quiz',
        quizPreparationCompleted: 0,
        quizPreparationTotal: cards.length * 3,
      });
    }

    const update = calculateSrs(rating, card.ease_factor, card.interval_days, card.repetitions);
    await reviewCard(
      card.card_id,
      update.easeFactor,
      update.intervalDays,
      update.repetitions,
      update.nextReview,
      update.status
    );

    if (finishingReview) {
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

    set({
      phase: 'preparing_quiz',
      quizQuestions: [],
      quizAnswers: [],
      quizPreparationCompleted: 0,
      quizPreparationTotal: cards.length * 3,
      quizSelectedAnswer: null,
      quizAnswerCorrect: null,
    });
    const model = (await getSetting('ollama_model')) ?? 'llama3.1:8b-instruct-q4_K_M';
    const configuredQuizSize = parseInt((await getSetting('quiz_size')) ?? '30');
    const quizSize = Number.isFinite(configuredQuizSize) && configuredQuizSize > 0
      ? Math.min(configuredQuizSize, cards.length * 3)
      : Math.min(30, cards.length * 3);
    set({ quizPreparationTotal: quizSize });
    const questions = await generateQuizQuestions(model, cards, quizSize, (completed) => {
      set({ quizPreparationCompleted: completed });
    });

    if (questions.length === 0) {
      set({ phase: 'results', quizAnswers: [] });
      return;
    }

    set({
      phase: 'quiz',
      quizQuestions: questions,
      quizCurrentIndex: 0,
      quizAnswers: [],
      quizSessionId: crypto.randomUUID(),
      quizSelectedAnswer: null,
      quizAnswerCorrect: null,
    });
  },

  answerQuiz: (selectedWord: string) => {
    const {
      quizQuestions,
      quizCurrentIndex,
      quizAnswers,
      quizSessionId,
      quizSelectedAnswer,
    } = get();
    if (quizSelectedAnswer !== null) return;
    const question = quizQuestions[quizCurrentIndex];
    if (!question) return;
    const correct = selectedWord === question.correctWord;

    const newAnswers = [...quizAnswers, { wordId: question.wordId, correct }];
    void saveQuizResult(quizSessionId, question.wordId, correct);
    set({
      quizAnswers: newAnswers,
      quizSelectedAnswer: selectedWord,
      quizAnswerCorrect: correct,
    });
  },

  nextQuizQuestion: () => {
    const { quizQuestions, quizCurrentIndex, quizSelectedAnswer } = get();
    if (quizSelectedAnswer === null) return;
    if (quizCurrentIndex + 1 >= quizQuestions.length) {
      set({ phase: 'results' });
    } else {
      set({
        quizCurrentIndex: quizCurrentIndex + 1,
        quizSelectedAnswer: null,
        quizAnswerCorrect: null,
      });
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
      quizPreparationCompleted: 0,
      quizPreparationTotal: 0,
      quizSelectedAnswer: null,
      quizAnswerCorrect: null,
    });
  },
}));

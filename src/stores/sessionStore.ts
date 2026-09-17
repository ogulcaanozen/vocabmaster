import { create } from 'zustand';
import type { DueCard } from '../lib/database';
import {
  fillMissingWordLearningContent,
  getDueCards,
  getGeneratedSentences,
  getLanguagePair,
  getLearningAvailability,
  getSetting,
  reviewCard,
  saveGeneratedSentences,
} from '../lib/database';
import {
  generateExampleSentencesWithRetry,
  generateLearningContentWithRetry,
} from '../lib/learningContent';
import { sentenceContainsVocabularyTerm } from '../lib/vocabularyTermMatching';
import { calculateSrs } from '../lib/srsAlgorithm';
import type { ReviewRating } from '../lib/srsAlgorithm';
import type { LearningContent } from '../lib/tauriCommands';

export type SessionPhase = 'idle' | 'loading' | 'learning' | 'empty' | 'complete';

interface SessionState {
  phase: SessionPhase;
  cards: DueCard[];
  currentIndex: number;
  reviewedCount: number;
  showAnswer: boolean;
  additionalSentences: string[];
  loadingSentences: boolean;
  ratingCard: boolean;
  totalWords: number;
  dueCardCount: number;
  nextReview: string | null;
  error: string | null;

  // Actions
  startSession: () => Promise<void>;
  showCardAnswer: () => Promise<void>;
  rateCard: (rating: ReviewRating) => Promise<void>;
  reset: () => void;
}

export const useSessionStore = create<SessionState>((set, get) => ({
  phase: 'idle',
  cards: [],
  currentIndex: 0,
  reviewedCount: 0,
  showAnswer: false,
  additionalSentences: [],
  loadingSentences: false,
  ratingCard: false,
  totalWords: 0,
  dueCardCount: 0,
  nextReview: null,
  error: null,

  startSession: async () => {
    set({ phase: 'loading', error: null, ratingCard: false });
    try {
      const languagePair = await getLanguagePair();
      const cards = await getDueCards(languagePair);

      if (cards.length === 0) {
        const availability = await getLearningAvailability(languagePair);
        set({
          phase: 'empty',
          cards: [],
          currentIndex: 0,
          reviewedCount: 0,
          showAnswer: false,
          additionalSentences: [],
          totalWords: availability.total_words,
          dueCardCount: availability.due_cards,
          nextReview: availability.next_review,
        });
        return;
      }

      set({
        phase: 'learning',
        cards,
        currentIndex: 0,
        reviewedCount: 0,
        showAnswer: false,
        additionalSentences: [],
        totalWords: Math.max(get().totalWords, cards.length),
        dueCardCount: cards.length,
        nextReview: null,
      });
    } catch (error) {
      set({ phase: 'idle', error: String(error) });
    }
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
      savedSentences = [...new Set(saved.map((item) => item.sentence.trim()).filter(Boolean))]
        .filter((sentence) => sentenceContainsVocabularyTerm(
          sentence,
          card.word,
          card.learning_language,
        ));
    } catch {
      // Generate and persist replacements below when saved content cannot be read.
    }

    const model = (await getSetting('ollama_model')) ?? 'llama3.1:8b-instruct-q4_K_M';
    const languagePair = {
      learningLanguage: card.learning_language,
      translationLanguage: card.translation_language,
    };
    const missingExamples = Math.max(0, 3 - savedSentences.length);
    if (missingExamples > 0 || !card.definition || !card.translation || !card.part_of_speech) {
      let newlyGenerated: string[] = [];
      try {
        generatedContent = await generateLearningContentWithRetry(
          model,
          card.word,
          languagePair,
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

      if (newlyGenerated.length < missingExamples) {
        try {
          const excluded = [...savedSentences, ...newlyGenerated];
          newlyGenerated.push(
            ...(await generateExampleSentencesWithRetry(
              model,
              card.word,
              missingExamples - newlyGenerated.length,
              excluded,
              card.learning_language,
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

    const currentExample = card.example_sentence?.trim();
    const exampleSentence = currentExample && sentenceContainsVocabularyTerm(
      currentExample,
      card.word,
      card.learning_language,
    )
      ? currentExample
      : savedSentences[0] ?? null;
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
    const { cards, currentIndex, phase, ratingCard, reviewedCount } = get();
    if (phase !== 'learning' || ratingCard) return;
    const card = cards[currentIndex];
    if (!card) return;

    set({ ratingCard: true, error: null });
    try {
      const update = calculateSrs(
        rating,
        card.ease_factor,
        card.interval_days,
        card.repetitions,
        card.status,
      );
      await reviewCard(
        card.card_id,
        update.easeFactor,
        update.intervalDays,
        update.repetitions,
        update.nextReview,
        update.status,
        rating,
      );

      const nextIndex = currentIndex + 1;
      const nextReviewedCount = reviewedCount + 1;
      if (nextIndex < cards.length) {
        set({
          currentIndex: nextIndex,
          reviewedCount: nextReviewedCount,
          showAnswer: false,
          additionalSentences: [],
          loadingSentences: false,
          ratingCard: false,
        });
        return;
      }

      const languagePair = {
        learningLanguage: card.learning_language,
        translationLanguage: card.translation_language,
      };
      const refreshedCards = await getDueCards(languagePair);
      if (refreshedCards.length > 0) {
        set({
          phase: 'learning',
          cards: refreshedCards,
          currentIndex: 0,
          reviewedCount: nextReviewedCount,
          showAnswer: false,
          additionalSentences: [],
          loadingSentences: false,
          ratingCard: false,
          dueCardCount: refreshedCards.length,
          nextReview: null,
        });
        return;
      }

      const availability = await getLearningAvailability(languagePair);
      set({
        phase: 'complete',
        cards: [],
        currentIndex: 0,
        reviewedCount: nextReviewedCount,
        showAnswer: false,
        additionalSentences: [],
        loadingSentences: false,
        ratingCard: false,
        totalWords: availability.total_words,
        dueCardCount: availability.due_cards,
        nextReview: availability.next_review,
      });
    } catch (error) {
      set({ ratingCard: false, error: String(error) });
    }
  },

  reset: () => {
    set({
      phase: 'idle',
      cards: [],
      currentIndex: 0,
      reviewedCount: 0,
      showAnswer: false,
      additionalSentences: [],
      loadingSentences: false,
      ratingCard: false,
      dueCardCount: 0,
      nextReview: null,
      error: null,
    });
  },
}));

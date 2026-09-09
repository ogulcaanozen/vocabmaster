import { normalizeVocabularyTerm, type SupportedLanguage } from './languages.ts';
import type { ListeningQuestion } from './listeningExercise';
import type { QuizQuestion } from './quizGeneration';

export interface RecordedExerciseAnswer {
  questionIndex: number;
  wordId: number;
  selectedAnswer: string;
  correct: boolean;
}

export interface ExerciseReviewWord {
  id: number;
  word: string;
  definition: string | null;
  translation: string | null;
  part_of_speech: string | null;
  learning_language: SupportedLanguage;
}

export interface AnswerMeaning {
  word: string;
  definition: string | null;
  translation: string | null;
  partOfSpeech: string | null;
}

export interface MultipleChoiceReviewItem {
  questionNumber: number;
  sentence: string;
  correct: boolean;
  selected: AnswerMeaning;
  correctAnswer: AnswerMeaning;
}

export interface ListeningReviewItem {
  questionNumber: number;
  correct: boolean;
  selectedAnswer: string;
  correctAnswer: AnswerMeaning;
}

function unavailableMeaning(word: string): AnswerMeaning {
  return {
    word,
    definition: null,
    translation: null,
    partOfSpeech: null,
  };
}

function toAnswerMeaning(word: ExerciseReviewWord | undefined, fallback: string): AnswerMeaning {
  if (!word) return unavailableMeaning(fallback);
  return {
    word: word.word,
    definition: word.definition,
    translation: word.translation,
    partOfSpeech: word.part_of_speech,
  };
}

function findAnswerWord(
  words: ExerciseReviewWord[],
  answer: string,
  language: SupportedLanguage,
): ExerciseReviewWord | undefined {
  const exactMatch = words.find((word) => word.word === answer);
  if (exactMatch) return exactMatch;

  const normalizedAnswer = normalizeVocabularyTerm(answer, language);
  return words.find(
    (word) => normalizeVocabularyTerm(word.word, word.learning_language) === normalizedAnswer,
  );
}

export function buildMultipleChoiceReview(
  questions: QuizQuestion[],
  answers: RecordedExerciseAnswer[],
  words: ExerciseReviewWord[],
): MultipleChoiceReviewItem[] {
  return answers.flatMap((answer) => {
    const question = questions[answer.questionIndex];
    if (!question || question.type !== 'fill_blank') return [];

    const correctWord = words.find((word) => word.id === question.wordId);
    const language = correctWord?.learning_language ?? 'English';
    const selectedWord = findAnswerWord(words, answer.selectedAnswer, language);

    return [{
      questionNumber: answer.questionIndex + 1,
      sentence: question.sentence,
      correct: answer.correct,
      selected: toAnswerMeaning(selectedWord, answer.selectedAnswer),
      correctAnswer: toAnswerMeaning(correctWord, question.correctWord),
    }];
  });
}

export function buildListeningReview(
  questions: ListeningQuestion[],
  answers: RecordedExerciseAnswer[],
  words: ExerciseReviewWord[],
): ListeningReviewItem[] {
  return answers.flatMap((answer) => {
    const question = questions[answer.questionIndex];
    if (!question || question.type !== 'listening') return [];
    const correctWord = words.find((word) => word.id === question.wordId);

    return [{
      questionNumber: answer.questionIndex + 1,
      correct: answer.correct,
      selectedAnswer: answer.selectedAnswer,
      correctAnswer: toAnswerMeaning(correctWord, question.correctWord),
    }];
  });
}

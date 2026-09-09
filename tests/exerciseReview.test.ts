import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildListeningReview,
  buildMultipleChoiceReview,
} from '../src/lib/exerciseReview.ts';

const words = [
  {
    id: 1,
    word: 'meticulous',
    definition: 'Very careful and precise.',
    translation: 'titiz',
    part_of_speech: 'adjective',
    learning_language: 'English' as const,
  },
  {
    id: 2,
    word: 'ambiguous',
    definition: 'Open to more than one interpretation.',
    translation: 'belirsiz',
    part_of_speech: 'adjective',
    learning_language: 'English' as const,
  },
];

const questions = [
  {
    type: 'fill_blank' as const,
    sentence: 'Her ___ notes documented every small detail.',
    correctWord: 'meticulous',
    options: ['ambiguous', 'meticulous'],
    wordId: 1,
  },
  {
    type: 'fill_blank' as const,
    sentence: 'The final paragraph remained ___.',
    correctWord: 'ambiguous',
    options: ['ambiguous', 'meticulous'],
    wordId: 2,
  },
];

test('multiple-choice review retains both meanings for an incorrect answer', () => {
  const review = buildMultipleChoiceReview(questions, [{
    questionIndex: 0,
    wordId: 1,
    selectedAnswer: 'ambiguous',
    correct: false,
  }], words);

  assert.equal(review.length, 1);
  assert.equal(review[0]?.selected.word, 'ambiguous');
  assert.equal(review[0]?.selected.translation, 'belirsiz');
  assert.equal(review[0]?.correctAnswer.word, 'meticulous');
  assert.equal(review[0]?.correctAnswer.translation, 'titiz');
  assert.equal(review[0]?.correct, false);
});

test('multiple-choice review includes only answered questions after an early finish', () => {
  const review = buildMultipleChoiceReview(questions, [{
    questionIndex: 0,
    wordId: 1,
    selectedAnswer: 'meticulous',
    correct: true,
  }], words);

  assert.equal(review.length, 1);
  assert.equal(review[0]?.questionNumber, 1);
  assert.equal(review[0]?.correct, true);
});

test('listening review preserves typed answers and marks revealed answers incorrect', () => {
  const listeningQuestions = [{
    type: 'listening' as const,
    correctWord: 'meticulous',
    wordId: 1,
    definition: 'Very careful and precise.',
    translation: 'titiz',
    partOfSpeech: 'adjective',
  }];
  const review = buildListeningReview(listeningQuestions, [{
    questionIndex: 0,
    wordId: 1,
    selectedAnswer: 'meticulus',
    correct: false,
  }], words);

  assert.equal(review.length, 1);
  assert.equal(review[0]?.selectedAnswer, 'meticulus');
  assert.equal(review[0]?.correct, false);
  assert.equal(review[0]?.correctAnswer.word, 'meticulous');
  assert.equal(review[0]?.correctAnswer.translation, 'titiz');
});

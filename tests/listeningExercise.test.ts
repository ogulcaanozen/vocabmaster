import assert from 'node:assert/strict';
import test from 'node:test';
import {
  correctListeningLetterPositions,
  createListeningQuestions,
  isListeningAnswerCorrect,
} from '../src/lib/listeningExercise.ts';

test('listening answers are not case sensitive', () => {
  assert.equal(isListeningAnswerCorrect('METICULOUS', 'meticulous', 'English'), true);
  assert.equal(isListeningAnswerCorrect('  Meticulous  ', 'meticulous', 'English'), true);
  assert.equal(isListeningAnswerCorrect('ambiguous', 'meticulous', 'English'), false);
});

test('correctly positioned listening letters are detected case-insensitively', () => {
  assert.deepEqual(
    correctListeningLetterPositions('MeXiculous', 'meticulous', 'English'),
    [0, 1, 3, 4, 5, 6, 7, 8, 9],
  );
});

test('listening questions retain saved meanings without revealing them in the prompt data', () => {
  const questions = createListeningQuestions([{
    id: 4,
    word: 'meticulous',
    definition: 'Very careful and precise.',
    translation: 'titiz',
    part_of_speech: 'adjective',
  }], () => 0.5);

  assert.equal(questions.length, 1);
  assert.deepEqual(questions[0], {
    type: 'listening',
    correctWord: 'meticulous',
    wordId: 4,
    definition: 'Very careful and precise.',
    translation: 'titiz',
    partOfSpeech: 'adjective',
  });
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applySpellingClue,
  assembleSpellingAnswer,
  createJumbledLetters,
} from '../src/lib/spellingExercise.ts';

test('a spelling clue reveals the requested correct letter position', () => {
  const letters = createJumbledLetters('letter', () => 0.25);
  const correctOrder = [...letters].sort(
    (first, second) => first.sourceIndex - second.sourceIndex,
  );
  const placed = [
    correctOrder[1],
    correctOrder[0],
    null,
    null,
    null,
    null,
  ];

  const revealed = applySpellingClue(letters, placed, 0);
  assert.equal(revealed[0]?.id, correctOrder[0]?.id);
  assert.equal(revealed[1], null, 'the revealed tile is removed from its previous slot');
});

test('successive spelling clues can build the answer from left to right', () => {
  const letters = createJumbledLetters('low-key', () => 0.75);
  let placed = Array.from({ length: letters.length }, () => null);
  for (let index = 0; index < letters.length; index += 1) {
    placed = applySpellingClue(letters, placed, index);
  }
  assert.equal(assembleSpellingAnswer('low-key', placed), 'low-key');
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { isWordLearned } from '../src/lib/wordMastery.ts';

const completeProgress = {
  fillBlankCompletions: 1,
  unscrambleCompletions: 1,
  listeningCompletions: 1,
  easyEver: true,
};

test('a word is learned after every exercise type and Easy are completed', () => {
  assert.equal(isWordLearned(completeProgress), true);
});

test('Easy alone never marks a word as learned', () => {
  assert.equal(isWordLearned({
    ...completeProgress,
    fillBlankCompletions: 0,
  }), false);
});

test('all exercises alone never mark a word as learned', () => {
  assert.equal(isWordLearned({
    ...completeProgress,
    easyEver: false,
  }), false);
});

test('additional successful completions preserve learned state', () => {
  assert.equal(isWordLearned({
    fillBlankCompletions: 4,
    unscrambleCompletions: 2,
    listeningCompletions: 7,
    easyEver: true,
  }), true);
});

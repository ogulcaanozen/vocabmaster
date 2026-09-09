import assert from 'node:assert/strict';
import test from 'node:test';
import {
  discoverySelectionWeight,
  selectDiscoveryWord,
  type DiscoveryHistory,
} from '../src/lib/discoverySelection.ts';

test('display frequency lowers selection weight without reaching zero', () => {
  const unseen = discoverySelectionWeight(undefined, undefined);
  const seenOnce = discoverySelectionWeight({ shownCount: 1, lastShownAt: null }, undefined);
  const seenOften = discoverySelectionWeight({ shownCount: 12, lastShownAt: null }, undefined);

  assert.ok(unseen > seenOnce);
  assert.ok(seenOnce > seenOften);
  assert.ok(seenOften > 0);
});
test('words become equally likely again when their display counts catch up', () => {
  const first = discoverySelectionWeight({ shownCount: 7, lastShownAt: null }, undefined);
  const second = discoverySelectionWeight({ shownCount: 7, lastShownAt: null }, undefined);
  assert.equal(first, second);
});

test('recent words retain a small nonzero probability', () => {
  const regular = discoverySelectionWeight({ shownCount: 2, lastShownAt: null }, undefined);
  const previous = discoverySelectionWeight({ shownCount: 2, lastShownAt: null }, 0);
  assert.ok(previous > 0);
  assert.ok(previous < regular);
});

test('selection never returns a word already saved by the user', () => {
  const history: DiscoveryHistory = {};
  const selected = selectDiscoveryWord(
    ['achieve', 'relevant', 'negotiate'],
    history,
    new Set(['achieve', 'relevant']),
    () => 0,
  );
  assert.equal(selected, 'negotiate');
});

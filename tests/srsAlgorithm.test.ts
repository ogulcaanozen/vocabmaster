import assert from 'node:assert/strict';
import test from 'node:test';
import { getReviewCountdown, getSrsOptions } from '../src/lib/srsAlgorithm.ts';

test('mature review options are strictly ordered at minimum ease', () => {
  const options = getSrsOptions(1.3, 1, 3, 'review', new Date('2026-09-01T00:00:00Z'));

  assert.equal(options.hard.intervalDays, 2);
  assert.equal(options.good.intervalDays, 3);
  assert.equal(options.easy.intervalDays, 4);
  assert.ok(options.hard.intervalDays < options.good.intervalDays);
  assert.ok(options.good.intervalDays < options.easy.intervalDays);
});

test('normal-ease reviews use the reduced interval growth', () => {
  const examples = [
    { previous: 1, hard: 2, good: 3, easy: 4 },
    { previous: 5, hard: 6, good: 10, easy: 12 },
    { previous: 10, hard: 11, good: 20, easy: 24 },
    { previous: 30, hard: 33, good: 60, easy: 72 },
  ];

  for (const example of examples) {
    const options = getSrsOptions(2.5, example.previous, 5, 'review');
    assert.equal(options.hard.intervalDays, example.hard);
    assert.equal(options.good.intervalDays, example.good);
    assert.equal(options.easy.intervalDays, example.easy);
  }
});

test('Hard remains shorter than Good across mature review states', () => {
  const intervals = [1, 2, 5, 30, 365];
  const easeFactors = [1.3, 1.7, 2.5, 3.2];

  for (const interval of intervals) {
    for (const ease of easeFactors) {
      const options = getSrsOptions(ease, interval, 5, 'review');
      assert.ok(
        options.hard.intervalDays < options.good.intervalDays,
        `Expected Hard < Good for interval=${interval}, ease=${ease}`,
      );
      assert.ok(
        options.good.intervalDays < options.easy.intervalDays,
        `Expected Good < Easy for interval=${interval}, ease=${ease}`,
      );
    }
  }
});

test('learning steps retain their approved ordering', () => {
  const options = getSrsOptions(2.5, 0, 0, 'new');

  assert.ok(options.again.intervalDays < options.hard.intervalDays);
  assert.ok(options.hard.intervalDays < options.good.intervalDays);
  assert.ok(options.good.intervalDays < options.easy.intervalDays);
});

test('review countdown reports days, live minutes, seconds, and due state', () => {
  const now = Date.parse('2026-09-17T12:00:00Z');
  assert.equal(
    getReviewCountdown('2026-09-19T15:00:00Z', now).label,
    'Review in 2 days 3 hours',
  );
  assert.equal(
    getReviewCountdown('2026-09-17T12:07:09Z', now).label,
    'Review in 7 min 9 sec',
  );
  assert.equal(
    getReviewCountdown('2026-09-17T12:00:42Z', now).label,
    'Review in 42 sec',
  );
  assert.deepEqual(
    getReviewCountdown('2026-09-17T11:59:59Z', now),
    {
      due: true,
      label: 'Due now',
      reviewTimestamp: Date.parse('2026-09-17T11:59:59Z'),
    },
  );
});

test('review countdown treats legacy SQLite timestamps as UTC', () => {
  const now = Date.parse('2026-09-17T12:00:00Z');
  assert.equal(
    getReviewCountdown('2026-09-17 13:05:00', now).label,
    'Review in 1 hour 5 min',
  );
});

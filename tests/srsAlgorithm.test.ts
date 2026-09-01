import assert from 'node:assert/strict';
import test from 'node:test';
import { getSrsOptions } from '../src/lib/srsAlgorithm.ts';

test('mature review options are strictly ordered at minimum ease', () => {
  const options = getSrsOptions(1.3, 1, 3, 'review', new Date('2026-09-01T00:00:00Z'));

  assert.equal(options.hard.intervalDays, 2);
  assert.equal(options.good.intervalDays, 3);
  assert.equal(options.easy.intervalDays, 5);
  assert.ok(options.hard.intervalDays < options.good.intervalDays);
  assert.ok(options.good.intervalDays < options.easy.intervalDays);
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

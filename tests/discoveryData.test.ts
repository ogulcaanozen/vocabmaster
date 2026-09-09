import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

interface DiscoveryEntry {
  word: string;
  level: 'B2' | 'C1' | 'C2';
  partsOfSpeech: string[];
  translationCandidates: string[];
  source: 'profile' | 'academic' | 'elevated';
}

const entries = JSON.parse(
  readFileSync(new URL('../src/assets/english-discovery-b2-c2.json', import.meta.url), 'utf8'),
) as DiscoveryEntry[];
const firstNgslRanks = readFileSync(
  new URL('../src/assets/ngsl-1.2-ranked.txt', import.meta.url),
  'utf8',
).split(/\r?\n/).map((word) => word.trim()).filter(Boolean).slice(0, 1_499);

test('discovery pool contains a substantial B2-C2 collection', () => {
  assert.ok(entries.length >= 4_000);
  assert.ok(entries.every((entry) => ['B2', 'C1', 'C2'].includes(entry.level)));
  assert.ok(entries.filter((entry) => entry.level === 'C1').length >= 1_100);
  assert.ok(entries.filter((entry) => entry.level === 'C2').length >= 1_000);
  assert.ok(entries.every((entry) => entry.partsOfSpeech.length > 0));
  assert.ok(entries.every((entry) => entry.translationCandidates.length > 0));
  assert.ok(entries.filter((entry) => entry.source === 'academic').length >= 20);
  assert.ok(entries.filter((entry) => entry.source === 'elevated').length >= 900);
});

test('beginner examples are excluded from discovery', () => {
  const words = new Set(entries.map(({ word }) => word));
  assert.ok(firstNgslRanks.every((word) => !words.has(word)));
  for (const beginner of ['i', 'he', 'go', 'study', 'very', 'of', 'at', 'will', 'time', 'user']) {
    assert.equal(words.has(beginner), false, `${beginner} should not be in Discover`);
  }
});

test('dictionary candidates contain known Turkish equivalents', () => {
  const byWord = new Map(entries.map((entry) => [entry.word, entry]));
  assert.ok(byWord.get('relevant')?.translationCandidates.includes('ilgili'));
  assert.ok(byWord.get('abolish')?.translationCandidates.includes('kaldırmak'));
  assert.equal(byWord.get('aberration')?.level, 'C2');
});

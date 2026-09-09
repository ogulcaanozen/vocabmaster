import assert from 'node:assert/strict';
import test from 'node:test';
import {
  normalizeDiscoveryLevels,
  parseDiscoveryLevelsSetting,
} from '../src/lib/discoveryLevels.ts';

test('new and invalid settings default to C1 and C2', () => {
  assert.deepEqual(parseDiscoveryLevelsSetting(null), ['C1', 'C2']);
  assert.deepEqual(parseDiscoveryLevelsSetting('{broken'), ['C1', 'C2']);
  assert.deepEqual(parseDiscoveryLevelsSetting('[]'), ['C1', 'C2']);
});

test('enabled levels are validated, deduplicated, and kept in level order', () => {
  assert.deepEqual(normalizeDiscoveryLevels(['C2', 'B2', 'C2', 'unknown']), ['B2', 'C2']);
  assert.deepEqual(parseDiscoveryLevelsSetting('["B2"]'), ['B2']);
});

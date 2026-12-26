import test from 'node:test';
import assert from 'node:assert/strict';
import { generationsConfig, MAX_POKEMON, typeDefenses } from '../js/config.js';
import { typeNames } from '../js/i18n.js';

test('as gerações cobrem os IDs sem sobreposição', () => {
  const generations = Object.values(generationsConfig);
  assert.equal(generations[0].offset, 0);
  for (let index = 1; index < generations.length; index++) {
    assert.equal(generations[index].offset, generations[index - 1].limit);
  }
  assert.equal(generations.at(-1).limit, MAX_POKEMON);
});

test('a tabela de tipos só cita tipos existentes', () => {
  const types = Object.keys(typeNames.pt);
  assert.deepEqual(Object.keys(typeDefenses).sort(), [...types].sort());
  for (const { weak, resist, immune } of Object.values(typeDefenses)) {
    const all = [...weak, ...resist, ...immune];
    assert.equal(new Set(all).size, all.length);
    assert.ok(all.every(type => types.includes(type)));
  }
});

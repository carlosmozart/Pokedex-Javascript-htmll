import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyForm, displayName, findForms, formatHash, parseHash, resolveSearch, searchAll } from '../js/utils.js';
import { formGenerations, typeDefenses } from '../js/config.js';
import { formNames, typeNames } from '../js/i18n.js';

const data = new URL('../data/', import.meta.url);
const load = path => JSON.parse(readFileSync(new URL(path, data), 'utf8'));
const forms = load('shared/forms.json');
const chains = load('shared/form-evolutions.json');

test('parseHash e formatHash entendem Pokémon e forma', () => {
  assert.deepEqual(parseHash('#52'), { id: 52, form: null });
  assert.deepEqual(parseHash('#128-paldea-aqua'), { id: 128, form: 'paldea-aqua' });
  ['', '#', '#0', '#1026', '#abc', '#52-<b>'].forEach(hash => assert.equal(parseHash(hash), null, hash));
  assert.equal(formatHash({ id: 52, form: 'galar' }), '#52-galar');
  assert.equal(formatHash({ id: 52 }), '#52');
});

test('displayName escreve o nome da forma', () => {
  assert.equal(displayName({ name: 'meowth' }), 'Meowth');
  assert.equal(displayName({ name: 'meowth', form: 'galar' }), 'Meowth de Galar');
  assert.equal(displayName({ name: 'lycanroc', form: 'midnight' }), 'Lycanroc Noturno');
});

test('applyForm troca tipos, status, golpes e locais', () => {
  const base = { id: 52, name: 'meowth', types: [{ type: { name: 'normal' } }], localEvolutions: [] };
  const galar = applyForm(base, forms[52].find(f => f.forma === 'galar'), {});
  assert.deepEqual(galar.types, [{ type: { name: 'steel' } }]);
  assert.equal(galar.id, 52);
  assert.equal(galar.spriteId, 10161);
  assert.equal(galar.stats.find(s => s.stat.name === 'attack').base_stat, 65);
  assert.ok(galar.movesByVersion['scarlet-violet'].some(m => m.m === 'level-up' && m.l > 0));

  const places = { sun: {
    'Route 1': { grass: { min: 1, max: 2, forma: 'alola' }, sos: { min: 1, max: 2 } },
    'Route 2': { grass: { min: 1, max: 2 } }
  } };
  const alola = applyForm(base, forms[52].find(f => f.forma === 'alola'), places);
  assert.deepEqual(alola.locations, { sun: { 'Route 1': { grass: { min: 1, max: 2, forma: 'alola' } } } });
});

test('a base de formas está completa e combina com as evoluções', () => {
  for (const [id, list] of Object.entries(forms)) {
    for (const form of list) {
      const label = `#${id} ${form.forma}`;
      assert.ok(formNames.pt[form.forma], label);
      assert.ok(formGenerations[form.forma], label);
      assert.ok(form.id > 10000 && form.altura > 0 && form.peso > 0, label);
      assert.ok(form.tipos.length && form.tipos.every(type => typeDefenses[type]), label);
      assert.ok(form.stats.length === 6 && form.stats.every(value => value > 0), label);
      assert.ok(form.habilidades.length && form.golpes['level-up'].length, label);
    }
  }
  // Tocar em uma forma na aba Evoluções precisa ter uma página para abrir.
  const missing = chains.flatMap(({ links }) => links)
    .flatMap(l => [[l.de, l.deForma], [l.para, l.paraForma]])
    .filter(([id, form]) => form && form !== 'midday' && !forms[id]?.some(f => f.forma === form));
  assert.deepEqual(missing, []);
});

const names = load('gen7/pokedex.json').map(({ id, nome }) => ({ id, name: nome.toLowerCase() }));
const entries = Object.entries(forms).flatMap(([id, list]) => list.map(f => (
  { id: Number(id), name: names.find(p => p.id === Number(id)).name, form: f.forma, spriteId: f.id }
)));

test('a busca acha as formas em qualquer ordem e idioma', () => {
  const found = text => {
    const result = resolveSearch(names, entries, text);
    return result && formatHash(result);
  };
  ['Meowth de Galar', 'meowth galar', 'galarian meowth', 'meowth-galar', 'MEOWTH GAL'].forEach(text =>
    assert.equal(found(text), '#52-galar', text));
  assert.equal(found('mr. mime galar'), '#122-galar');
  assert.equal(found('lycanroc noturno'), '#745-midnight');
  assert.equal(found('lycanroc midnight'), '#745-midnight');
  assert.equal(found('tauros água'), '#128-paldea-aqua');
  assert.equal(found('darmanitan galar zen'), '#555-galar-zen');
  // Sem a forma no texto, continua abrindo o Pokémon comum.
  assert.equal(found('meowth'), '#52');
  assert.equal(found('52'), '#52');
  assert.equal(found('meowth hisui'), null);
});

test('as sugestões trazem o comum antes das formas', () => {
  const list = text => searchAll(names, entries, text).map(formatHash);
  assert.deepEqual(list('meowth'), ['#52', '#52-alola', '#52-galar']);
  assert.equal(list('galar').length, 10);
  assert.ok(list('galar').every(hash => hash.includes('galar')));
  assert.deepEqual(findForms(entries, ' '), []);
  assert.deepEqual(findForms(entries, 'de'), []);
});

test('todo Pokémon tem tipos válidos para o filtro da galeria', () => {
  const read = path => JSON.parse(readFileSync(new URL(`../data/${path}`, import.meta.url), 'utf8'));
  const types = { ...Object.fromEntries(read('gen7/pokedex.json').map(p => [p.id, p.tipos])), ...read('shared/types-extra.json') };
  for (let id = 1; id <= 1025; id++) {
    assert.ok(types[id]?.length >= 1 && types[id].length <= 2, `#${id}`);
    assert.ok(types[id].every(type => typeNames.pt[type]), `#${id}`);
  }
});

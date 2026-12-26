import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { formNames, itemNames, messages, methodNames, t, typeName, typeNames } from '../js/i18n.js';
import { describeEvolution } from '../js/utils.js';
import { state } from '../js/state.js';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const placeholders = text => (text.match(/\{\w+\}/g) || []).sort();
const keys = object => Object.keys(object).sort();

test('as três línguas têm as mesmas chaves e os mesmos valores a preencher', () => {
  for (const lang of ['es', 'en']) {
    assert.deepEqual(keys(messages[lang]), keys(messages.pt));
    assert.deepEqual(keys(typeNames[lang]), keys(typeNames.pt));
    for (const [key, text] of Object.entries(messages.pt)) {
      assert.ok(messages[lang][key].trim(), `${lang}.${key} está vazio`);
      assert.deepEqual(placeholders(messages[lang][key]), placeholders(text), `${lang}.${key}`);
    }
  }
  assert.deepEqual(keys(itemNames.es), keys(itemNames.pt));
  assert.deepEqual(keys(formNames.es), keys(formNames.pt));
  assert.deepEqual(keys(formNames.en), keys(formNames.pt));
  assert.deepEqual(keys(methodNames.es), keys(methodNames.pt));
  assert.deepEqual(keys(methodNames.en), keys(methodNames.pt));
});

test('toda chave usada no HTML e no JS existe', () => {
  const used = [...read('index.html').matchAll(/data-i18n(?:-\w+)?="(\w+)"/g)].map(m => m[1]);
  for (const file of ['ui', 'main', 'utils', 'locations', 'compare', 'team', 'dex']) {
    for (const [, args] of read(`js/${file}.js`).matchAll(/\bt\(([^()]*)/g)) {
      const key = args.match(/^'(\w+)'/);
      if (key) used.push(key[1]);
      const choice = args.match(/\? '(\w+)' : '(\w+)'/);
      if (choice) used.push(choice[1], choice[2]);
    }
  }
  assert.ok(used.length > 60);
  assert.deepEqual(used.filter(key => !(key in messages.pt)), []);
});

test('textos, tipos e evoluções acompanham o idioma', () => {
  const expected = {
    pt: ['Grama', 'Usar Pedra da Água', 'Nível 20, à noite'],
    es: ['Planta', 'Usar Piedra Agua', 'Nivel 20, de noche'],
    en: ['Grass', 'Use Water Stone', 'Level 20, at night']
  };
  try {
    for (const [lang, [type, item, level]] of Object.entries(expected)) {
      state.currentLang = lang;
      assert.equal(typeName('grass'), type);
      assert.equal(describeEvolution({ gatilho: 'use-item', item: 'water-stone' }), item);
      assert.equal(describeEvolution({ gatilho: 'level-up', nivel: 20, turno: 'night' }), level);
      assert.match(t('notFound', { text: 'xyz', max: 1025 }), /xyz.*1025/);
    }
  } finally {
    state.currentLang = 'pt';
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fetchDetails } from '../js/api.js';
import { state } from '../js/state.js';

// Serve data/ do disco e simula a PokéAPI, sem usar a rede.
const remoteMove = {
  type: { name: 'electric' }, damage_class: { name: 'special' }, power: 40, accuracy: 100, pp: 30,
  flavor_text_entries: [
    { flavor_text: 'Texto\nantiguo.', language: { name: 'es' }, version_group: { name: 'sun-moon' } },
    { flavor_text: 'Old text.', language: { name: 'en' } },
    { flavor_text: 'Texto nuevo.', language: { name: 'es' }, version_group: { name: 'scarlet-violet' } }
  ]
};
let online = true;
globalThis.fetch = async (url) => {
  if (url.startsWith('./')) {
    return { ok: true, json: async () => JSON.parse(readFileSync(new URL(`../${url}`, import.meta.url), 'utf8')) };
  }
  if (!online) throw new Error('sem rede');
  return { ok: !url.endsWith('/inexistente'), json: async () => remoteMove };
};

const withLang = async (lang, run) => {
  state.currentLang = lang;
  try { return await run(); } finally { state.currentLang = 'pt'; }
};

test('detalhes locais usam a geração e o idioma escolhidos', async () => {
  const pt = await withLang('pt', () => fetchDetails('move', 'pound', 7));
  assert.deepEqual([pt.type, pt.damageClass, pt.power, pt.accuracy, pt.pp], ['normal', 'physical', 40, 100, 35]);
  assert.match(pt.description, /^O alvo é golpeado/);
  const en = await withLang('en', () => fetchDetails('ability', 'stench', 3));
  assert.match(en.description, /^Helps repel/);
});

test('espanhol vem da PokéAPI e cai para o texto local sem internet', async () => {
  online = false;
  const offline = await withLang('es', () => fetchDetails('move', 'thunder-shock', 7));
  assert.equal(offline.type, 'electric');
  assert.ok(offline.description);
  online = true;
  assert.equal((await withLang('es', () => fetchDetails('move', 'thunder-shock', 7))).description, 'Texto antiguo.');
});

test('gerações 8 e 9 usam o texto mais novo e avisam quando falta', async () => {
  assert.equal((await withLang('es', () => fetchDetails('move', 'golpe-novo', undefined))).description, 'Texto nuevo.');
  assert.equal(await withLang('en', () => fetchDetails('move', 'inexistente', undefined)), null);
});

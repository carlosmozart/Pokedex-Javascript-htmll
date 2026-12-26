import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { describeEncounter, formatPlace, groupLocations, locationsByGeneration } from '../js/locations.js';
import { messages, methodNames } from '../js/i18n.js';

const data = new URL('../data/', import.meta.url);
const load = (gen, file) => JSON.parse(readFileSync(new URL(`gen${gen}/pokemon/${file}`, data), 'utf8'));

test('formatPlace limpa os nomes e traduz as rotas', () => {
  assert.equal(formatPlace('hoenn route 101 area'), 'Rota 101 · Hoenn');
  assert.equal(formatPlace('kanto sea route 19 area'), 'Rota Marítima 19 · Kanto');
  assert.equal(formatPlace('cave of origin b3f'), 'Cave of Origin B3F');
  assert.equal(formatPlace('frost cavern unknown area 316'), 'Frost Cavern');
  assert.equal(formatPlace("Route 1 — Trainers' School"), "Rota 1 — Trainers' School");
});

test('describeEncounter explica nível, horário, clima e condição', () => {
  const details = (method, value) => describeEncounter(method, value).details;
  assert.equal(details('walk', { min: 3, max: 5, chance: 5 }), 'Nv. 3–5 · 5%');
  assert.equal(details('gift', { min: 40, max: 40, chance: 100 }), 'Nv. 40 · 100%');
  assert.equal(details('sos', { min: 3, max: 5 }), 'Nv. 3–5');
  assert.equal(details('grass', { min: 1, max: 2, chance: 20, dia: 0, noite: 20 }), 'Nv. 1–2 · 20% à noite');
  assert.equal(details('grass', { min: 1, max: 2, chance: 5, dia: 5, noite: 5 }), 'Nv. 1–2 · 5%');
  assert.equal(details('sos-weather', { min: 1, max: 2, chance: 1, clima: { rain: 1, hail: 11 } }), 'Nv. 1–2 · chuva 1%, granizo 11%');
  assert.equal(details('walk', { min: 13, max: 13, chance: 4, condicao: 'slot2-firered' }), 'Nv. 13 · 4% · com FireRed no slot de GBA');
});

test('groupLocations junta versões iguais e ordena pela chance', () => {
  const place = chance => ({ walk: { min: 1, max: 1, chance } });
  const groups = groupLocations({
    a: { 'x area': place(5), 'y area': place(50) },
    b: { 'y area': place(50), 'x area': place(5) },
    c: { 'x area': place(9) },
    d: {}
  });
  assert.deepEqual(groups.map(g => g.games), [['a', 'b'], ['c']]);
  assert.deepEqual(groups[0].places.map(p => p.name), ['Y', 'X']);
  assert.deepEqual(groupLocations(undefined), []);
});

test('toda a base usa métodos, climas e condições com tradução', () => {
  const missing = new Set();
  let places = 0;
  for (const gen of [3, 4, 5, 6, 7]) {
    for (const file of readdirSync(new URL(`gen${gen}/pokemon/`, data)).filter(name => name.endsWith('.json'))) {
      const locations = load(gen, file).locais || {};
      for (const byPlace of Object.values(locations)) {
        for (const methods of Object.values(byPlace)) {
          for (const [method, value] of Object.entries(methods)) {
            if (!methodNames.pt[method]) missing.add(method);
            Object.keys(value.clima || {}).forEach(w => messages.pt[w] || missing.add(w));
            if (value.condicao && !/^(slot2-(ruby|sapphire|emerald|firered|leafgreen)|poke-radar|swarm)$/.test(value.condicao)) missing.add(value.condicao);
          }
        }
      }
      for (const group of groupLocations(locations)) {
        places += group.places.length;
        assert.ok(group.places.every(p => p.name && !/undefined|NaN/.test(JSON.stringify(p))), file);
      }
    }
  }
  assert.deepEqual([...missing], []);
  assert.ok(places > 5000);
});

test('os jogos das gerações 1, 2 e 8 têm locais com métodos traduzidos', () => {
  const extra = JSON.parse(readFileSync(new URL('shared/locations-extra.json', data), 'utf8'));
  const found = new Set();
  for (const [id, locations] of Object.entries(extra)) {
    const generations = locationsByGeneration(locations);
    const listed = generations.flatMap(({ groups }) => groups.flatMap(group => group.games));
    // Nenhum jogo do arquivo pode ficar fora da lista da aba.
    assert.deepEqual(listed.sort(), Object.keys(locations).sort(), id);
    generations.forEach(({ gen }) => found.add(gen));
    for (const byPlace of Object.values(locations)) {
      for (const [method, value] of Object.values(byPlace).flatMap(Object.entries)) {
        assert.ok(methodNames.pt[method], method);
        assert.ok(value.min > 0 && value.min <= value.max && (value.chance ?? 1) <= 100, `${id} ${method}`);
      }
    }
  }
  assert.deepEqual([...found].sort(), [1, 2, 7, 8]);
});

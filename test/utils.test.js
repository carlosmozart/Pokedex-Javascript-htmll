import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  compareStats, describeEvolution, findPokemon, formatPokemonName, generationOf, getSpriteCandidates,
  getTypeMultipliers, localEvolutionLinks, parseEvolutionLinks, resolveQuery, teamMatchups
} from '../js/utils.js';
import { localGenerationFor } from '../js/api.js';
import { cleanTeam, isFavorite, state, toggleFavorite } from '../js/state.js';

const species = id => ({ name: `pokemon-${id}`, url: `https://pokeapi.co/api/v2/pokemon-species/${id}/` });

// Mesma lista que o app usa no autocomplete.
const names = JSON.parse(readFileSync(new URL('../data/gen7/pokedex.json', import.meta.url), 'utf8'))
  .map(({ id, nome }) => ({ id, name: nome }));

test('parseEvolutionLinks converte uma cadeia simples', () => {
  const links = parseEvolutionLinks({
    species: species(1),
    evolves_to: [{
      species: species(2),
      evolution_details: [{ trigger: { name: 'level-up' }, min_level: 16 }],
      evolves_to: []
    }]
  });

  assert.deepEqual(links.map(link => ({ fromId: link.fromId, toId: link.toId, method: link.method })), [
    { fromId: 1, toId: 2, method: 'Nível 16' }
  ]);
});

test('parseEvolutionLinks trata cadeia vazia', () => {
  assert.deepEqual(parseEvolutionLinks(null), []);
  assert.deepEqual(parseEvolutionLinks({ evolves_to: [] }), []);
});

test('describeEvolution explica itens, trocas e condições', () => {
  assert.equal(describeEvolution({ gatilho: 'use-item', item: 'water-stone' }), 'Usar Pedra da Água');
  assert.equal(describeEvolution({ gatilho: 'trade', itemSegurado: 'metal-coat' }), 'Troca segurando Metal Coat');
  assert.equal(describeEvolution({ gatilho: 'level-up', felicidade: 160, turno: 'night' }), 'Amizade alta, à noite');
});

test('localEvolutionLinks remove evoluções repetidas', () => {
  const link = { de: 236, para: 106, gatilho: 'level-up', nivel: 20 };
  assert.equal(localEvolutionLinks([link, { ...link }]).length, 1);
});

test('a busca aceita nome parcial, acentos, pontuação e número', () => {
  assert.equal(resolveQuery(names, 'pika'), 25);
  assert.equal(resolveQuery(names, ' PIKACHÚ '), 25);
  assert.equal(resolveQuery(names, 'Mr. Mime'), 122);
  assert.equal(resolveQuery(names, 'nidoran♀'), 29);
  assert.equal(resolveQuery(names, '#025'), 25);
  assert.equal(resolveQuery(names, 'mew'), 151); // Nome exato vence o prefixo
  assert.equal(resolveQuery(names, 'naoexiste'), null);
  assert.equal(resolveQuery(names, '0'), null);
  assert.equal(resolveQuery(names, '9999'), null);
  assert.equal(findPokemon(names, 'char')[0].name, 'charmander');
  assert.deepEqual(findPokemon(names, '  '), []);
});

test('formatPokemonName mostra o nome da espécie', () => {
  assert.equal(formatPokemonName('deoxys-normal'), 'Deoxys');
  assert.equal(formatPokemonName('mr-mime'), 'Mr. Mime');
  assert.equal(formatPokemonName('tapu-koko'), 'Tapu Koko');
  assert.equal(formatPokemonName('pikachu'), 'Pikachu');
});

test('getTypeMultipliers combina os dois tipos', () => {
  const charizard = getTypeMultipliers(['fire', 'flying']);
  assert.equal(charizard.rock, 4);
  assert.equal(charizard.ground, 0);
  assert.equal(charizard.grass, 0.25);
  assert.equal(charizard.fire, 0.5);
  assert.equal(charizard.normal, 1);
});

test('cada geração usa uma base local que contém o Pokémon', () => {
  assert.equal(localGenerationFor(25, 1), 7);
  assert.equal(localGenerationFor(25, 3), 3);
  assert.equal(localGenerationFor(500, 3), 5);
  assert.equal(localGenerationFor(808, 7), null);
  assert.equal(generationOf(151), 1);
  assert.equal(generationOf(152), 2);
});

test('getSpriteCandidates sempre termina em sprites genéricos', () => {
  const old = getSpriteCandidates(25, { mode: 'classic', gen: 2, shiny: true });
  assert.match(old[0], /crystal\/transparent\/shiny\/25\.png$/);
  const animated = getSpriteCandidates(25, { mode: '3d', gen: 1 });
  assert.match(animated[0], /showdown\/25\.gif$/);
  assert.match(getSpriteCandidates(900, { gen: 8 })[0], /pokemon\/900\.png$/);
});

test('compareStats alinha os status e soma os totais', () => {
  const stat = (name, value) => ({ stat: { name }, base_stat: value });
  const { rows, total } = compareStats(
    [stat('speed', 90), stat('hp', 35)],
    [stat('hp', 60), stat('speed', 40), stat('attack', 10)]
  );
  assert.deepEqual(rows[0], { key: 'hp', left: 35, right: 60 });
  assert.deepEqual(rows.at(-1), { key: 'speed', left: 90, right: 40 });
  assert.deepEqual(total, { left: 125, right: 110 });
});

test('teamMatchups soma fraquezas, resistências e imunidades da equipe', () => {
  // Charizard, Gyarados e Pikachu
  const rows = teamMatchups([['fire', 'flying'], ['water', 'flying'], ['electric']]);
  const row = type => rows.find(item => item.type === type);
  assert.equal(rows.length, 18);
  assert.deepEqual(row('rock'), { type: 'rock', weak: 2, resist: 0, immune: 0 });
  assert.deepEqual(row('ground'), { type: 'ground', weak: 1, resist: 0, immune: 2 });
  assert.deepEqual(row('electric'), { type: 'electric', weak: 2, resist: 1, immune: 0 });
  assert.equal(rows[0].type, 'rock');
});

test('cleanTeam descarta dados inválidos e limita a 6', () => {
  assert.deepEqual(cleanTeam({ id: 1 }), []);
  assert.deepEqual(cleanTeam([null, { id: '<b>' }, { id: 0 }, { id: 1026 }, { id: 52, form: 'galar' }, { id: 25 }]),
    [{ id: 52, form: 'galar' }, { id: 25, form: null }]);
  assert.equal(cleanTeam(Array.from({ length: 9 }, (_, i) => ({ id: i + 1 }))).length, 6);
});

test('favoritos separam a forma do Pokémon comum e aceitam a lista antiga', () => {
  state.favoriteList = [25, 52]; // Lista salva antes das formas
  assert.ok(isFavorite({ id: 52 }));
  assert.ok(!isFavorite({ id: 52, form: 'galar' }));
  toggleFavorite({ id: 52, form: 'galar' });
  toggleFavorite({ id: 52, form: null });
  assert.deepEqual(state.favoriteList, [25, '52-galar']);
  toggleFavorite({ id: 52, form: 'galar' });
  assert.deepEqual(state.favoriteList, [25]);
});

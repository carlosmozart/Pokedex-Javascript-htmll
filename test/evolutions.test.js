import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { describeEvolution, formEvolutionGroups } from '../js/utils.js';
import { formNames } from '../js/i18n.js';

const data = new URL('../data/', import.meta.url);
const load = path => JSON.parse(readFileSync(new URL(path, data), 'utf8'));
const chains = load('shared/form-evolutions.json');
const summary = id => formEvolutionGroups(chains, id).map(({ region, links }) =>
  [region, ...links.map(l => `${l.fromName}>${l.toName}: ${l.method}`)]);

test('formEvolutionGroups separa as formas regionais da comum', () => {
  assert.deepEqual(summary(52), [
    ['', 'meowth>persian: Nível 28'],
    ['alola', 'meowth>persian: Amizade alta'],
    ['galar', 'meowth>perrserker: Nível 28']
  ]);
  assert.deepEqual(summary(20)[0], ['', 'rattata>raticate: Nível 20']);
  assert.deepEqual(summary(122).at(-1), ['galar', 'mime-jr>mr-mime: Sabendo Mimic, em Galar', 'mr-mime>mr-rime: Nível 42']);
  assert.equal(formEvolutionGroups(chains, 1), null);
  assert.equal(formEvolutionGroups(null, 52), null);
});

test('as quatro regiões aparecem e toda etapa tem texto e nome de forma', () => {
  const regions = new Set();
  const seen = new Set();
  for (const { ids, links } of chains) {
    ids.forEach(id => { assert.ok(!seen.has(id), `#${id} repetido`); seen.add(id); });
    links.forEach(link => {
      assert.doesNotMatch(describeEvolution(link), /undefined|null|NaN|\{|Condição especial/);
      [link.deForma, link.paraForma].filter(Boolean).forEach(form => {
        assert.ok(formNames.pt[form], form);
        regions.add(form);
      });
      assert.ok(ids.includes(link.de) && ids.includes(link.para));
    });
  }
  ['alola', 'galar', 'hisui', 'paldea'].forEach(region => assert.ok(regions.has(region), region));
});

test('nenhuma evolução da base local se perde no arquivo de formas', () => {
  for (const file of readdirSync(new URL('gen7/pokemon/', data)).filter(name => name.endsWith('.json'))) {
    const pokemon = load(`gen7/pokemon/${file}`);
    const chain = chains.find(({ ids }) => ids.includes(pokemon.id));
    if (!chain) continue;
    (pokemon.evolucoes || []).forEach(local => assert.ok(
      chain.links.some(link => link.de === local.de && link.para === local.para),
      `${pokemon.nome}: ${local.de} > ${local.para}`
    ));
  }
});

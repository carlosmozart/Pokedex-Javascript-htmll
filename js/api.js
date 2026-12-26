import { state } from './state.js';
import { applyForm } from './utils.js';
import { generationsConfig, MAX_LOCAL_POKEMON } from './config.js';

const API = 'https://pokeapi.co/api/v2';
const cache = new Map();

export let allPokemonNames = [];
// Formas pesquisáveis: { id, name, form, spriteId }, em ordem de Pokédex.
export let allForms = [];
export const nameOf = (id) => allPokemonNames.find(p => p.id === Number(id))?.name;

// Tipos de cada Pokémon, por número: { 25: ['electric'], ... }.
export const fetchAllTypes = async () => {
    const [local, extra] = await Promise.all([
        fetchJson('./data/gen7/pokedex.json'), fetchJson('./data/shared/types-extra.json')
    ]);
    return { ...Object.fromEntries((local || []).map(({ id, tipos }) => [id, tipos])), ...extra };
};

// Guarda a promise, então pedidos simultâneos à mesma URL viram um só.
// Falhas saem do cache para que uma nova tentativa possa dar certo.
export const fetchJson = (url) => {
    if (!cache.has(url)) {
        const request = fetch(url)
            .then(response => (response.ok ? response.json() : null))
            .catch(() => null)
            .then(data => {
                if (data === null) cache.delete(url);
                return data;
            });
        cache.set(url, request);
    }
    return cache.get(url);
};

// A base local cobre as gerações 3–7: usa a selecionada quando ela contém o
// Pokémon, ou a primeira que o contenha.
export const localGenerationFor = (id, selectedGen) => {
    if (id > MAX_LOCAL_POKEMON) return null;
    let gen = selectedGen < 3 || selectedGen > 7 ? 7 : selectedGen;
    while (gen < 7 && id > generationsConfig[gen].limit) gen++;
    return gen;
};

const adaptLocalPokemon = (local, gen) => {
    const stats = local.stats || {};
    return {
        id: local.id,
        name: local.nome,
        height: local.altura,
        weight: local.peso,
        types: (local.tipos || []).map(name => ({ type: { name } })),
        stats: ['hp', 'attack', 'defense', 'special-attack', 'special-defense', 'speed']
            .map(name => ({ base_stat: stats[name] || 0, stat: { name } })),
        abilities: (local.habilidades || []).map(h => ({ is_hidden: h.oculta, ability: { name: h.nome } })),
        cries: local.cries || null,
        localEvolutions: local.evolucoes || [],
        movesByVersion: local.golpes || {},
        locations: local.locais || {},
        gen
    };
};

// A PokéAPI mistura as versões; fica só o registro mais novo de cada golpe.
export const LATEST_VERSION = 'latest';

const adaptApiMoves = (moves) => {
    const list = (moves || []).flatMap(({ move, version_group_details: details }) => {
        const latest = details?.at(-1);
        return latest ? [{ n: move.name, m: latest.move_learn_method.name, l: latest.level_learned_at }] : [];
    });
    return list.length ? { [LATEST_VERSION]: list } : {};
};

const pickByLang = (entries, languages) => {
    for (const lang of languages) {
        const found = entries?.find(entry => entry.language?.name === lang);
        if (found) return found;
    }
    return null;
};

const apiLanguages = { pt: ['pt-br', 'pt-BR', 'es', 'en'], es: ['es', 'en'], en: ['en'] };

const textFromApi = async (id, lang) => {
    const species = await fetchJson(`${API}/pokemon-species/${id}`);
    if (!species) return null;
    const languages = apiLanguages[lang] || apiLanguages.en;
    return {
        genus: pickByLang(species.genera, languages)?.genus,
        description: pickByLang(species.flavor_text_entries, languages)?.flavor_text.replace(/[\n\f\r]+/g, ' '),
        evolutionUrl: species.evolution_chain?.url
    };
};

export const fetchPokemonData = async (id) => {
    const gen = localGenerationFor(id, state.currentGenId);
    if (gen) {
        const local = await fetchJson(`./data/gen${gen}/pokemon/${id}.json`);
        if (local?.id && local.nome) return adaptLocalPokemon(local, gen);
    }
    const data = await fetchJson(`${API}/pokemon/${id}`);
    if (!data) return null;
    return { ...data, name: data.species?.name || data.name, movesByVersion: adaptApiMoves(data.moves) };
};

// Formas com dados próprios de um Pokémon (lista vazia quando não há nenhuma).
export const fetchForms = async (id) => (await fetchJson('./data/shared/forms.json'))?.[id] || [];

// Pokémon com a forma aplicada. Uma forma desconhecida abre o Pokémon comum.
export const fetchPokemonForm = async (id, formName) => {
    const [base, forms] = await Promise.all([fetchPokemonData(id), fetchForms(id)]);
    if (!base) return null;
    const form = forms.find(({ forma }) => forma === formName);
    if (!form) return { ...base, forms };
    const gen7 = await fetchJson(`./data/gen7/pokemon/${id}.json`);
    return { ...applyForm(base, form, gen7?.locais), forms };
};

// Locais em todos os jogos: gerações 3 a 7 na base de cada geração, as outras em
// locations-extra.json. Uma forma usa só os registros dela.
export const fetchLocations = async ({ id, form, spriteId, locations }) => {
    const generations = form ? [] : [3, 4, 5, 6, 7].filter(gen => id <= generationsConfig[gen].limit);
    const [extra, ...local] = await Promise.all([
        fetchJson('./data/shared/locations-extra.json'),
        ...generations.map(gen => fetchJson(`./data/gen${gen}/pokemon/${id}.json`))
    ]);
    return Object.assign({}, form ? locations : null, ...local.map(data => data?.locais), extra?.[spriteId || id]);
};

export const fetchPokemonText = async (id) => {
    const lang = state.currentLang;
    const gen = localGenerationFor(id, state.currentGenId);

    // A base local só tem português e inglês; espanhol vem da PokéAPI.
    if (gen && lang === 'es') {
        const spanish = await textFromApi(id, lang);
        if (spanish?.description) return spanish;
    }
    if (gen) {
        const [local, i18n] = await Promise.all([
            fetchJson(`./data/gen${gen}/pokemon/${id}.json`),
            fetchJson(`./data/gen${gen}/i18n/${lang === 'pt' ? 'pt' : 'en'}.json`)
        ]);
        if (local) {
            return {
                genus: i18n?.genera?.[local.categoria] || local.categoria,
                description: i18n?.pokedex?.[id] || local.descricao
            };
        }
    }
    return textFromApi(id, lang);
};

const gen7Games = ['ultra-sun-ultra-moon', 'sun-moon', 'omega-ruby-alpha-sapphire', 'x-y'];

// Detalhes de um golpe ('move') ou habilidade ('ability'). gen é a geração local
// do Pokémon aberto; fica vazia nas gerações 8 e 9, que vêm da PokéAPI.
export const fetchDetails = async (kind, name, gen) => {
    const lang = state.currentLang;
    const file = kind === 'move' ? 'moves' : 'abilities';
    const [localData, portuguese] = await Promise.all([
        gen ? fetchJson(`./data/gen${gen}/${file}.json`) : null,
        lang === 'pt' ? fetchJson(`./data/gen${gen || 7}/i18n/pt.json`) : null
    ]);
    const local = localData?.[name];
    const translated = portuguese?.[file]?.[name];

    if (local && lang !== 'es') {
        return {
            type: local.tipo, damageClass: local.classe,
            power: local.poder, accuracy: local.precisao, pp: local.pp,
            description: translated || local.desc
        };
    }

    const remote = await fetchJson(`${API}/${kind}/${name}`);
    if (!remote && !local) return null;
    // Do mais novo para o mais antigo. Nas gerações locais, os jogos até a sétima
    // vêm antes: os recentes às vezes só dizem que o golpe não pode mais ser usado.
    const newestFirst = [...(remote?.flavor_text_entries || [])].reverse();
    const isOlderGame = (entry) => gen7Games.includes(entry.version_group?.name);
    const entries = gen
        ? [...newestFirst.filter(isOlderGame), ...newestFirst.filter(entry => !isOlderGame(entry))]
        : newestFirst;
    const text = pickByLang(entries, apiLanguages[lang] || apiLanguages.en)?.flavor_text;
    return {
        type: local?.tipo ?? remote?.type?.name,
        damageClass: local?.classe ?? remote?.damage_class?.name,
        power: local ? local.poder : remote.power,
        accuracy: local ? local.precisao : remote.accuracy,
        pp: local ? local.pp : remote.pp,
        description: translated || text?.replace(/\s+/g, ' ') || local?.desc
    };
};

export let remoteNamesReady = Promise.resolve();

const loadAllPokemon = async () => {
    // O arquivo da geração 7 já traz todos os nomes de 1 a 807.
    const [local, forms] = await Promise.all([
        fetchJson('./data/gen7/pokedex.json'), fetchJson('./data/shared/forms.json')
    ]);
    const localNames = (Array.isArray(local) ? local : []).map(p => ({ id: p.id, name: p.nome.toLowerCase() }));
    allPokemonNames = localNames;
    allForms = Object.entries(forms || {}).flatMap(([id, list]) => list.map(({ forma, id: spriteId, tipos }) => (
        { id: Number(id), name: nameOf(id) || '', form: forma, spriteId, types: tipos }
    )));

    // Os demais nomes chegam em segundo plano, sem atrasar a busca.
    remoteNamesReady = fetchJson(`${API}/pokemon-species?offset=${MAX_LOCAL_POKEMON}&limit=300`).then(remote => {
        const remoteNames = (remote?.results || []).map(p => ({
            id: Number(p.url.split('/').filter(Boolean).pop()),
            name: p.name
        }));
        allPokemonNames = [...localNames, ...remoteNames];
    });
};

export const namesReady = typeof window === 'undefined' ? Promise.resolve() : loadAllPokemon();

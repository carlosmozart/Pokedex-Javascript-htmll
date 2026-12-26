import { state } from './state.js';
import { generationsConfig, MAX_LOCAL_POKEMON } from './config.js';

const API = 'https://pokeapi.co/api/v2';
const cache = new Map();

export let allPokemonNames = [];
export const nameOf = (id) => allPokemonNames.find(p => p.id === Number(id))?.name;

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

export let remoteNamesReady = Promise.resolve();

const loadAllPokemon = async () => {
    // O arquivo da geração 7 já traz todos os nomes de 1 a 807.
    const local = await fetchJson('./data/gen7/pokedex.json');
    const localNames = (Array.isArray(local) ? local : []).map(p => ({ id: p.id, name: p.nome.toLowerCase() }));
    allPokemonNames = localNames;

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

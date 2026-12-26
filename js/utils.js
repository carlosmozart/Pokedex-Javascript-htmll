import { generationsConfig, MAX_POKEMON, REGIONS, typeDefenses } from './config.js';
import { formNames, t, tForm, translatedItem } from './i18n.js';

/* ---------- Nomes e busca ---------- */

const specialNames = {
    'nidoran-f': 'Nidoran ♀', 'nidoran-m': 'Nidoran ♂', 'mr-mime': 'Mr. Mime', 'mime-jr': 'Mime Jr.',
    'mr-rime': 'Mr. Rime', 'ho-oh': 'Ho-Oh', 'porygon-z': 'Porygon-Z', 'type-null': 'Type: Null',
    'jangmo-o': 'Jangmo-o', 'hakamo-o': 'Hakamo-o', 'kommo-o': 'Kommo-o',
    'wo-chien': 'Wo-Chien', 'chien-pao': 'Chien-Pao', 'ting-lu': 'Ting-Lu', 'chi-yu': 'Chi-Yu'
};

// Na base local estes nomes trazem a forma padrão junto ("deoxys-normal").
const speciesWithForm = new Set([
    'deoxys', 'wormadam', 'giratina', 'shaymin', 'basculin', 'darmanitan', 'frillish', 'jellicent',
    'tornadus', 'thundurus', 'landorus', 'keldeo', 'meloetta', 'pyroar', 'meowstic', 'aegislash',
    'pumpkaboo', 'gourgeist', 'zygarde', 'oricorio', 'lycanroc', 'wishiwashi', 'minior', 'mimikyu'
]);

export const humanize = (slug) => String(slug ?? '')
    .split('-')
    .filter(Boolean)
    .map(word => word[0].toUpperCase() + word.slice(1))
    .join(' ');

export const formatPokemonName = (name) => {
    const slug = String(name ?? '').toLowerCase();
    if (specialNames[slug]) return specialNames[slug];
    const base = slug.split('-')[0];
    return humanize(speciesWithForm.has(base) ? base : slug);
};

export const formatNumber = (id) => `#${String(id).padStart(3, '0')}`;

// "Mr. Mime", "mr mime" e "MR-MIME" viram a mesma chave.
export const normalizeQuery = (text) => String(text ?? '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/♀/g, '-f').replace(/♂/g, '-m')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

export const findPokemon = (list, text, max = 10) => {
    const query = normalizeQuery(text);
    if (!query) return [];
    if (/^\d+$/.test(query)) {
        const number = String(Number(query));
        return list.filter(p => String(p.id).startsWith(number)).slice(0, max);
    }
    const starts = list.filter(p => p.name.startsWith(query));
    const contains = list.filter(p => !p.name.startsWith(query) && p.name.includes(query));
    return [...starts, ...contains].slice(0, max);
};

export const resolveQuery = (list, text) => {
    const query = normalizeQuery(text);
    if (/^\d+$/.test(query)) {
        const id = Number(query);
        return id >= 1 && id <= MAX_POKEMON ? id : null;
    }
    const exact = list.find(p => p.name === query);
    return (exact || findPokemon(list, query, 1)[0])?.id ?? null;
};

const regionAdjectives = { alola: 'alolan', galar: 'galarian', hisui: 'hisuian', paldea: 'paldean' };
const ignoredWords = new Set(['de', 'da', 'do', 'of', 'form', 'forma']);

// Palavras que encontram uma forma: o nome do Pokémon e o da forma nas três línguas.
const formWords = ({ name, form }) => normalizeQuery([
    formatPokemonName(name), form, regionAdjectives[form.split('-')[0]] || '',
    ...Object.values(formNames).map(names => names[form])
].join(' ')).split('-');

// "meowth galar", "galarian meowth" e "Meowth de Galar" acham a mesma forma:
// cada palavra digitada precisa ser o começo de alguma palavra da forma.
export const findForms = (forms, text) => {
    const query = normalizeQuery(text);
    if (/^\d+$/.test(query)) return forms.filter(({ id }) => id === Number(query));
    const typed = query.split('-').filter(word => word && !ignoredWords.has(word));
    if (!typed.length) return [];
    return forms.filter(entry => {
        const words = formWords(entry);
        return typed.every(part => words.some(word => word.startsWith(part)));
    });
};

// Sugestões da busca: primeiro os Pokémon, depois as formas.
export const searchAll = (list, forms, text, max = 10) =>
    [...findPokemon(list, text, max), ...findForms(forms, text)].slice(0, max);

// Resultado de quem aperta Enter sem escolher uma sugestão.
export const resolveSearch = (list, forms, text) => {
    const id = resolveQuery(list, text);
    return id ? { id } : findForms(forms, text)[0] || null;
};

export const generationOf = (id) => Number(
    Object.keys(generationsConfig).find(gen => id <= generationsConfig[gen].limit)
);

/* ---------- Tipos ---------- */

export const getTypeMultipliers = (types) => {
    const result = {};
    Object.keys(typeDefenses).forEach(attacker => {
        result[attacker] = types.reduce((total, defender) => {
            const table = typeDefenses[defender];
            if (!table) return total;
            if (table.immune.includes(attacker)) return 0;
            if (table.weak.includes(attacker)) return total * 2;
            if (table.resist.includes(attacker)) return total * 0.5;
            return total;
        }, 1);
    });
    return result;
};

// Soma a equipe: para cada tipo de ataque, quantos são fracos, resistentes e imunes.
// Os tipos mais perigosos vêm primeiro.
export const teamMatchups = (team) => {
    const multipliers = team.map(getTypeMultipliers);
    const count = (type, test) => multipliers.filter(member => test(member[type])).length;
    return Object.keys(typeDefenses).map(type => ({
        type,
        weak: count(type, m => m > 1),
        resist: count(type, m => m > 0 && m < 1),
        immune: count(type, m => m === 0)
    })).sort((a, b) => (b.weak - b.resist - b.immune) - (a.weak - a.resist - a.immune) || b.weak - a.weak);
};

/* ---------- Formas ---------- */

// O endereço "#52" abre o Meowth comum e "#52-galar", a forma de Galar.
export const parseHash = (hash) => {
    const match = /^#(\d+)(?:-([a-z-]+))?$/.exec(hash);
    const id = Number(match?.[1]);
    return id >= 1 && id <= MAX_POKEMON ? { id, form: match[2] || null } : null;
};

export const formatHash = ({ id, form }) => `#${id}${form ? `-${form}` : ''}`;

// Nome mostrado na página: "Meowth de Galar", "Lycanroc Noturno".
export const displayName = ({ name, form }) => {
    const base = formatPokemonName(name);
    if (!form) return base;
    const isRegional = REGIONS.some(region => form.startsWith(region));
    return t(isRegional ? 'regionalName' : 'formName', { name: base, form: tForm(form) });
};

const keepForm = (locations, form) => {
    const result = {};
    for (const [game, places] of Object.entries(locations || {})) {
        for (const [place, methods] of Object.entries(places)) {
            const kept = Object.entries(methods).filter(([, data]) => data.forma === form);
            if (kept.length) (result[game] ??= {})[place] = Object.fromEntries(kept);
        }
    }
    return result;
};

const statNames = ['hp', 'attack', 'defense', 'special-attack', 'special-defense', 'speed'];

// Troca no Pokémon comum tudo o que muda na forma (dados de data/shared/forms.json).
export const applyForm = (base, form, gen7Locations) => ({
    ...base,
    form: form.forma,
    spriteId: form.id,
    types: form.tipos.map(name => ({ type: { name } })),
    stats: form.stats.map((value, index) => ({ base_stat: value, stat: { name: statNames[index] } })),
    height: form.altura,
    weight: form.peso,
    abilities: form.habilidades.map(([name, hidden]) => ({ is_hidden: hidden, ability: { name } })),
    cries: { latest: `https://raw.githubusercontent.com/PokeAPI/cries/main/cries/pokemon/latest/${form.id}.ogg` },
    movesByVersion: {
        [form.versao]: Object.entries(form.golpes).flatMap(([method, moves]) => moves.map(move =>
            (Array.isArray(move) ? { n: move[0], m: method, l: move[1] } : { n: move, m: method, l: 0 })))
    },
    locations: keepForm(gen7Locations, form.forma),
    gen: 7
});

/* ---------- Comparação ---------- */

// Cada par é [chave do texto em i18n.js, nome do status nos dados].
const statKeys = [
    ['hp', 'hp'], ['attack', 'attack'], ['defense', 'defense'],
    ['spAttack', 'special-attack'], ['spDefense', 'special-defense'], ['speed', 'speed']
];

export const compareStats = (leftStats, rightStats) => {
    const valueOf = (stats, name) => stats.find(s => s.stat.name === name)?.base_stat || 0;
    const rows = statKeys.map(([key, name]) => ({
        key, left: valueOf(leftStats, name), right: valueOf(rightStats, name)
    }));
    const sum = (side) => rows.reduce((total, row) => total + row[side], 0);
    return { rows, total: { left: sum('left'), right: sum('right') } };
};

/* ---------- Sprites ---------- */

const SPRITES = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon';

const classicSprites = {
    1: { normal: 'generation-i/yellow/transparent' }, // Shiny só existe a partir da geração II
    2: { normal: 'generation-ii/crystal/transparent', shiny: 'generation-ii/crystal/transparent/shiny' },
    3: { normal: 'generation-iii/emerald', shiny: 'generation-iii/emerald/shiny' },
    4: { normal: 'generation-iv/platinum', shiny: 'generation-iv/platinum/shiny' },
    5: { normal: 'generation-v/black-white', shiny: 'generation-v/black-white/shiny' },
    6: { normal: 'generation-vi/x-y', shiny: 'generation-vi/x-y/shiny' }
};

export const defaultSprite = (id) => `${SPRITES}/${id}.png`;

// Lista de URLs em ordem de preferência; setSprite tenta a próxima quando uma falha.
export const getSpriteCandidates = (id, { shiny = false, mode = 'classic', gen = 9 } = {}) => {
    const variant = shiny ? 'shiny/' : '';
    const candidates = [];
    if (mode === '3d') {
        candidates.push(`${SPRITES}/other/showdown/${variant}${id}.gif`);
    } else if (classicSprites[gen] && id <= generationsConfig[gen].limit) {
        const directory = classicSprites[gen][shiny ? 'shiny' : 'normal'];
        if (directory) candidates.push(`${SPRITES}/versions/${directory}/${id}.png`);
    }
    candidates.push(`${SPRITES}/${variant}${id}.png`);
    candidates.push(`${SPRITES}/other/official-artwork/${variant}${id}.png`);
    return candidates;
};

export const setSprite = (img, candidates) => {
    const queue = [...candidates, './images/miss.png'];
    const next = () => {
        const url = queue.shift();
        if (url) img.src = url;
        else img.onerror = null;
    };
    img.onerror = next;
    next();
};

/* ---------- Áudio ---------- */

let currentCry = null;

export const stopCry = () => {
    currentCry?.pause();
    currentCry = null;
};

export const playCry = async (data) => {
    if (!data) return false;
    stopCry();
    const base = 'https://raw.githubusercontent.com/PokeAPI/cries/main/cries/pokemon';
    const urls = [data.cries?.latest || `${base}/latest/${data.id}.ogg`, data.cries?.legacy].filter(Boolean);
    for (const url of urls) {
        const audio = new Audio(url);
        audio.volume = 0.4;
        currentCry = audio;
        try {
            await audio.play();
            return true;
        } catch (e) {
            // Outro som começou no meio do caminho: não toca o antigo por cima.
            if (currentCry !== audio) return true;
        }
    }
    return false;
};

/* ---------- Evoluções ---------- */

const itemName = (slug) => translatedItem(slug) || humanize(slug);

const genderName = (gender) => t(Number(gender) === 1 ? 'female' : 'male');

// Condições que valem junto com o gatilho: horário, chuva e região do jogo.
const extraConditions = (link) => [
    link.turno && t(link.turno === 'full-moon' ? 'fullMoon' : link.turno),
    link.chuva && t('evoRain'),
    link.regiao && t('evoRegion', { region: humanize(link.regiao) })
].filter(Boolean);

// Gatilhos que exigem uma ação em batalha.
const battleTriggers = {
    'three-critical-hits': () => t('evoCriticalHits'),
    'three-defeated-bisharp': () => t('evoDefeatBisharp'),
    'take-damage': (link) => t('evoDamage', { damage: link.dano }),
    'recoil-damage': (link) => t('evoRecoil', { damage: link.dano }),
    'use-move': (link) => t('evoUseMove', { move: humanize(link.golpeUsado), count: link.vezes }),
    'agile-style-move': (link) => t('evoAgileMove', { move: humanize(link.golpeUsado), count: link.vezes }),
    'strong-style-move': (link) => t('evoStrongMove', { move: humanize(link.golpeUsado), count: link.vezes })
};

// Recebe o formato da base local (gatilho, nivel, item...) e devolve um texto curto.
export const describeEvolution = (link) => {
    if (link.gatilho === 'use-item' && link.item) {
        const gender = link.genero ? ` (${genderName(link.genero)})` : '';
        return [t('evoUse', { item: itemName(link.item) }) + gender, ...extraConditions(link)].join(', ');
    }
    if (link.gatilho === 'trade') {
        if (link.itemSegurado) return t('evoTradeHolding', { item: itemName(link.itemSegurado) });
        if (link.troca) return t('evoTradeFor', { pokemon: formatPokemonName(link.troca) });
        return t('evoTrade');
    }
    if (link.gatilho === 'shed') return t('evoShed');

    const details = [];
    if (battleTriggers[link.gatilho]) details.push(battleTriggers[link.gatilho](link));
    if (link.nivel) details.push(t('evoLevel', { level: link.nivel }));
    if (link.felicidade) details.push(t('evoHappiness'));
    if (link.beleza) details.push(t('evoBeauty'));
    if (link.golpeConhecido) details.push(t('evoMove', { move: humanize(link.golpeConhecido) }));
    if (link.itemSegurado) details.push(t('evoHolding', { item: itemName(link.itemSegurado) }));
    if (link.local) details.push(t('evoPlace', { place: humanize(link.local) }));
    if (link.naEquipe) details.push(t('evoParty', { pokemon: formatPokemonName(link.naEquipe) }));
    if (link.genero) details.push(genderName(link.genero));
    if (link.statsRelativos !== undefined && link.statsRelativos !== null) {
        details.push(t({ '1': 'atkGreater', '-1': 'atkLower', '0': 'atkEqual' }[link.statsRelativos]));
    }
    details.push(...extraConditions(link));
    return details.join(', ') || (link.gatilho && link.gatilho !== 'level-up' ? humanize(link.gatilho) : t('evoSpecial'));
};

// Converte a condição da PokéAPI para o formato da base local.
export const adaptApiEvolution = (details) => ({
    gatilho: details.trigger?.name,
    nivel: details.min_level,
    item: details.item?.name,
    itemSegurado: details.held_item?.name,
    felicidade: details.min_happiness,
    beleza: details.min_beauty,
    golpeConhecido: details.known_move?.name,
    golpeUsado: details.used_move?.name,
    vezes: details.min_move_count,
    dano: details.min_damage_taken,
    local: details.location?.name,
    naEquipe: details.party_species?.name,
    troca: details.trade_species?.name,
    genero: details.gender,
    statsRelativos: details.relative_physical_stats,
    turno: details.time_of_day,
    chuva: details.needs_overworld_rain,
    regiao: details.region?.name
});

const idFromUrl = (url) => Number(url.split('/').filter(Boolean).pop());

export const parseEvolutionLinks = (node) => {
    if (!node?.evolves_to?.length) return [];
    return node.evolves_to.flatMap(evo => {
        const details = evo.evolution_details?.[0] || {};
        return [{
            fromId: idFromUrl(node.species.url), fromName: node.species.name,
            toId: idFromUrl(evo.species.url), toName: evo.species.name,
            method: describeEvolution(adaptApiEvolution(details))
        }, ...parseEvolutionLinks(evo)];
    });
};

// A base repete a mesma evolução quando ela vale para mais de uma forma.
export const localEvolutionLinks = (evolutions) => {
    const seen = new Set();
    return (evolutions || []).flatMap(link => {
        const method = describeEvolution(link);
        const key = `${link.de}-${link.para}-${method}`;
        if (seen.has(key)) return [];
        seen.add(key);
        return [{ fromId: link.de, toId: link.para, method }];
    });
};

// Evoluções que dependem da forma (Alola, Galar, Hisui, Paldea...), de
// data/shared/form-evolutions.json. Cada grupo reúne as etapas de uma região;
// o primeiro, sem região, é o das formas comuns.
export const formEvolutionGroups = (chains, id) => {
    const chain = chains?.find(({ ids }) => ids.includes(Number(id)));
    if (!chain) return null;
    const groups = new Map();
    for (const link of chain.links) {
        const region = [link.deForma, link.paraForma, link.regiao].find(name => REGIONS.includes(name)) || '';
        if (!groups.has(region)) groups.set(region, []);
        groups.get(region).push({
            fromId: link.de, fromName: link.deNome, fromForm: link.deForma, fromSprite: link.deSprite,
            toId: link.para, toName: link.paraNome, toForm: link.paraForma, toSprite: link.paraSprite,
            method: describeEvolution(link)
        });
    }
    return ['', ...REGIONS].filter(region => groups.has(region))
        .map(region => ({ region, links: groups.get(region) }));
};

export const debounce = (func, wait) => {
    let timeout;
    return (...args) => {
        clearTimeout(timeout);
        timeout = setTimeout(() => func(...args), wait);
    };
};

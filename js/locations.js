import { t, tMethod } from './i18n.js';
import { humanize } from './utils.js';

/* Prepara os locais de captura da base local, que vêm neste formato:
   { jogo: { local: { metodo: { min, max, chance, dia, noite, clima, condicao, forma } } } } */

const gameNames = {
    firered: 'FireRed', leafgreen: 'LeafGreen', heartgold: 'HeartGold', soulsilver: 'SoulSilver',
    'lets-go-pikachu': "Let's Go, Pikachu!", 'lets-go-eevee': "Let's Go, Eevee!",
    'the-isle-of-armor-sword': 'Sword (Isle of Armor)', 'the-isle-of-armor-shield': 'Shield (Isle of Armor)',
    'the-crown-tundra-sword': 'Sword (Crown Tundra)', 'the-crown-tundra-shield': 'Shield (Crown Tundra)'
};

const gamesByGeneration = {
    1: ['red', 'blue', 'yellow'],
    2: ['gold', 'silver', 'crystal'],
    3: ['ruby', 'sapphire', 'emerald', 'firered', 'leafgreen'],
    4: ['diamond', 'pearl', 'platinum', 'heartgold', 'soulsilver'],
    5: ['black', 'white', 'black-2', 'white-2'],
    6: ['x', 'y', 'omega-ruby', 'alpha-sapphire'],
    7: ['sun', 'moon', 'ultra-sun', 'ultra-moon', 'lets-go-pikachu', 'lets-go-eevee'],
    8: ['sword', 'shield', 'the-isle-of-armor-sword', 'the-isle-of-armor-shield',
        'the-crown-tundra-sword', 'the-crown-tundra-shield']
};
export const formatGame = (slug) => gameNames[slug] || humanize(slug);

const lowercaseWords = new Set(['of', 'the', 'and', 'to', 'towards', 'near', 'from', 'after']);
const regionPattern = /^(kanto|johto|hoenn|sinnoh|unova|kalos|galar) (.+)$/;

const titleCase = (text) => text.split(' ').map((word, index) => {
    if (/^b?\d+f$/.test(word)) return word.toUpperCase(); // Andares: 1F, B2F
    if (word === 'mt') return 'Mt.';
    if (index > 0 && lowercaseWords.has(word)) return word;
    return word.charAt(0).toUpperCase() + word.slice(1);
}).join(' ');

// "hoenn route 101 area" vira "Rota 101 · Hoenn". Os nomes da geração 7 já vêm prontos.
export const formatPlace = (raw) => {
    let name = raw;
    let region = '';
    if (raw === raw.toLowerCase()) {
        name = raw.replace(/ unknown area \d+$/, '').replace(/ area$/, '');
        const match = name.match(regionPattern);
        if (match) [, region, name] = match;
        name = titleCase(name);
    }
    name = name
        .replace(/\bSea Route (\d+)/, (_, number) => t('seaRoute', { number }))
        .replace(/\bRoute (\d+)/, (_, number) => t('route', { number }));
    return region ? `${name} · ${titleCase(region)}` : name;
};

const chanceText = ({ chance, dia, noite, clima }) => {
    if (clima) {
        return Object.entries(clima).map(([weather, value]) => `${t(weather)} ${value}%`).join(', ');
    }
    if (dia !== undefined && dia !== noite) {
        if (!noite) return `${dia}% ${t('day')}`;
        if (!dia) return `${noite}% ${t('night')}`;
        return `${dia}% ${t('day')}, ${noite}% ${t('night')}`;
    }
    return chance ? `${chance}%` : '';
};

const conditionText = (condition) => {
    if (!condition) return '';
    if (condition.startsWith('slot2-')) return t('withGbaGame', { game: formatGame(condition.slice(6)) });
    return t({ 'poke-radar': 'withRadar', swarm: 'duringSwarm' }[condition] || condition);
};

export const describeEncounter = (method, data) => ({
    method: tMethod(method) || humanize(method),
    details: [
        t('levelShort', { level: data.min === data.max ? data.min : `${data.min}–${data.max}` }),
        chanceText(data),
        conditionText(data.condicao),
        data.porClima ? t('byWeather') : '',
        data.forma === 'alola' ? t('alolaForm') : ''
    ].filter(Boolean).join(' · ')
});

const listPlaces = (locations) => {
    const places = new Map();
    for (const [raw, methods] of Object.entries(locations)) {
        const name = formatPlace(raw);
        if (!places.has(name)) places.set(name, { name, best: 0, encounters: [] });
        const place = places.get(name);
        for (const [method, data] of Object.entries(methods)) {
            place.best = Math.max(place.best, data.chance || 0);
            const encounter = describeEncounter(method, data);
            const repeated = place.encounters.some(e =>
                e.method === encounter.method && e.details === encounter.details);
            if (!repeated) place.encounters.push(encounter);
        }
    }
    return [...places.values()].sort((a, b) =>
        b.best - a.best || a.name.localeCompare(b.name, undefined, { numeric: true }));
};

// Versões com exatamente os mesmos locais (FireRed e LeafGreen) viram um grupo só.
export const groupLocations = (locationsByGame) => {
    const groups = new Map();
    for (const [game, locations] of Object.entries(locationsByGame || {})) {
        if (!Object.keys(locations).length) continue;
        const sorted = Object.entries(locations).sort(([a], [b]) => (a < b ? -1 : 1));
        const key = JSON.stringify(sorted);
        if (!groups.has(key)) groups.set(key, { games: [], places: listPlaces(locations) });
        groups.get(key).games.push(game);
    }
    return [...groups.values()];
};

// Todos os jogos com registro, em ordem de geração: [{ gen, groups }].
export const locationsByGeneration = (locationsByGame) => Object.entries(gamesByGeneration)
    .map(([gen, games]) => ({
        gen: Number(gen),
        groups: groupLocations(Object.fromEntries(
            games.filter(game => locationsByGame?.[game]).map(game => [game, locationsByGame[game]])
        ))
    }))
    .filter(({ groups }) => groups.length);

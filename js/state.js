import { MAX_POKEMON } from './config.js';

const safeGetItem = (key, defaultValue) => {
    try {
        return localStorage.getItem(key) || defaultValue;
    } catch (e) {
        return defaultValue;
    }
};

const safeGetJSON = (key, defaultValue) => {
    try {
        const val = localStorage.getItem(key);
        return val ? JSON.parse(val) : defaultValue;
    } catch (e) {
        return defaultValue;
    }
};

const safeSetItem = (key, value) => {
    try {
        localStorage.setItem(key, value);
    } catch (e) {
        // Ignora no modo anônimo
    }
};

export const TEAM_SIZE = 6;

// O que vem do navegador pode ter sido alterado: só passa quem tem número válido.
export const cleanTeam = (saved) => (Array.isArray(saved) ? saved : [])
    .filter(member => Number.isInteger(member?.id) && member.id >= 1 && member.id <= MAX_POKEMON)
    .map(({ id, form }) => ({ id, form: typeof form === 'string' ? form : null }))
    .slice(0, TEAM_SIZE);

const savedFavorites = safeGetJSON('pokedex-favorites', []);

export const state = {
    searchPokemon: 1,
    currentGenId: 1,
    isShiny: false,
    currentPokemonData: null,
    currentLang: safeGetItem('pokedex-lang', 'pt'),
    spriteMode: safeGetItem('pokedex-sprite-mode', 'classic'),
    autoCry: safeGetItem('pokedex-auto-cry', 'on') === 'on',
    favoriteList: Array.isArray(savedFavorites) ? savedFavorites : [],
    team: cleanTeam(safeGetJSON('pokedex-team', []))
};

export const saveLang = (lang) => {
    state.currentLang = lang;
    safeSetItem('pokedex-lang', lang);
};

export const saveSpriteMode = (mode) => {
    state.spriteMode = mode;
    safeSetItem('pokedex-sprite-mode', mode);
};

export const saveAutoCry = (enabled) => {
    state.autoCry = enabled;
    safeSetItem('pokedex-auto-cry', enabled ? 'on' : 'off');
};

export const saveTheme = (theme) => safeSetItem('pokedex-theme', theme);

export const saveTeam = (team) => {
    state.team = team;
    safeSetItem('pokedex-team', JSON.stringify(team));
};

// O Pokémon comum é guardado pelo número (25) e a forma, com o nome dela ('52-galar').
const favoriteKey = ({ id, form }) => (form ? `${id}-${form}` : id);

export const isFavorite = (pokemon) => state.favoriteList.includes(favoriteKey(pokemon));

export const toggleFavorite = (pokemon) => {
    const key = favoriteKey(pokemon);
    if (isFavorite(pokemon)) {
        state.favoriteList = state.favoriteList.filter(f => f !== key);
    } else {
        state.favoriteList.push(key);
    }
    safeSetItem('pokedex-favorites', JSON.stringify(state.favoriteList));
};

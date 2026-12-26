import { state } from './state.js';
import { typeTranslations, generationsConfig } from './config.js';
import {
    defaultSprite, formatNumber, formatPokemonName, generationOf, getSpriteCandidates,
    getTypeMultipliers, humanize, localEvolutionLinks, parseEvolutionLinks, playCry, setSprite, stopCry
} from './utils.js';
import { fetchJson, fetchPokemonData, fetchPokemonText, nameOf, namesReady } from './api.js';

const $ = (selector) => document.querySelector(selector);

export const dom = {
    card: $('.pokemon-card'),
    pokemonName: $('.pokemon-name'),
    pokemonNumber: $('.pokemon-number'),
    pokemonImage: $('.pokemon-image'),
    badge1: $('.badge1'),
    badge2: $('.badge2'),
    pokemonDesc: $('.pokemon-description'),
    pokemonCategory: $('.pokemon-category'),
    pokemonHeight: $('.pokemon-height'),
    pokemonWeight: $('.pokemon-weight'),
    pokemonAbility: $('.pokemon-ability'),

    form: $('.search-form'),
    input: $('.input-search'),
    autocompleteList: $('#autocomplete-list'),
    btnPrev: $('.btn-prev'),
    btnNext: $('.btn-next'),
    btnRandom: $('.btn-random'),
    btnShiny: $('#btn-shiny'),
    btnVoice: $('#btn-voice'),
    btnCry: $('#btn-cry'),
    btnFav: $('#btn-fav'),
    genSelect: $('#generation-select'),
    themeToggle: $('#theme-toggle'),
    soundToggle: $('#sound-toggle'),
    langSelect: $('#lang-select'),
    spriteSelect: $('#sprite-select'),
    dynamicBg: $('#dynamic-bg'),

    btnOpenGrid: $('#btn-open-grid'),
    btnCloseGrid: $('#btn-close-grid'),
    gridModal: $('#grid-modal'),
    gridTitle: $('#grid-title'),
    gridContainer: $('#grid-container'),
    gridFilter: $('#grid-filter'),
    gridFavorites: $('#grid-favorites'),

    toast: $('#toast'),

    statsContainer: $('.pokemon-stats-radar'),
    matchupsContainer: $('.matchups-container'),
    evolutionContainer: $('.evolution-container'),
    movesContainer: $('.moves-container'),
    tabBtns: document.querySelectorAll('.tab-btn'),
    tabContents: document.querySelectorAll('.tab-content')
};

const escapeHtml = (value) => String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');

let renderRequestId = 0;

/* ---------- Avisos e botões ---------- */

let toastTimer;
export const showToast = (message) => {
    clearTimeout(toastTimer);
    dom.toast.textContent = message;
    dom.toast.classList.remove('hidden');
    toastTimer = setTimeout(() => dom.toast.classList.add('hidden'), 4000);
};

export const updateThemeButton = () => {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    dom.themeToggle.textContent = isDark ? '☀️' : '🌙';
    dom.themeToggle.title = isDark ? 'Usar tema claro' : 'Usar tema escuro';
    dom.themeToggle.setAttribute('aria-label', dom.themeToggle.title);
};

export const updateSoundButton = () => {
    dom.soundToggle.textContent = state.autoCry ? '🔔' : '🔕';
    dom.soundToggle.title = `Som automático ao trocar de Pokémon: ${state.autoCry ? 'ligado' : 'desligado'}`;
    dom.soundToggle.setAttribute('aria-pressed', String(state.autoCry));
};

export const updateFavButton = (id) => {
    const isFavorite = state.favoriteList.includes(id);
    dom.btnFav.textContent = isFavorite ? '❤️' : '🤍';
    dom.btnFav.title = isFavorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos';
    dom.btnFav.setAttribute('aria-pressed', String(isFavorite));
};

export const updateNavButtons = () => {
    dom.btnPrev.disabled = state.searchPokemon <= 1;
    dom.btnNext.disabled = state.searchPokemon >= generationsConfig[state.currentGenId].limit;
};

export const updateSprite = () => {
    const data = state.currentPokemonData;
    if (!data) return;
    dom.pokemonImage.alt = `${formatPokemonName(data.name)}${state.isShiny ? ' shiny' : ''}`;
    dom.pokemonImage.classList.toggle('is-3d', state.spriteMode === '3d');
    dom.btnShiny.setAttribute('aria-pressed', String(state.isShiny));
    setSprite(dom.pokemonImage, getSpriteCandidates(data.id, {
        shiny: state.isShiny, mode: state.spriteMode, gen: state.currentGenId
    }));
};

/* ---------- Abas ---------- */

// Radar em SVG: segue o tema pelo CSS e não depende de biblioteca externa.
const RADAR_MAX = 180; // Poucos status passam disso; acima, a ponta encosta na borda.

const radarPoint = (index, ratio) => {
    const angle = (Math.PI / 3) * index - Math.PI / 2;
    return [Math.cos(angle) * 100 * ratio, Math.sin(angle) * 100 * ratio];
};

const radarPolygon = (ratios) => ratios
    .map((ratio, index) => radarPoint(index, ratio).map(n => n.toFixed(1)).join(','))
    .join(' ');

const renderStats = (stats, mainType) => {
    const value = Object.fromEntries(stats.map(s => [s.stat.name, s.base_stat]));
    const axes = [
        ['HP', value.hp], ['Ataque', value.attack], ['Defesa', value.defense],
        ['Velocidade', value.speed], ['Defesa Esp.', value['special-defense']], ['Ataque Esp.', value['special-attack']]
    ].map(([label, number]) => [label, number || 0]);
    const total = axes.reduce((sum, [, number]) => sum + number, 0);
    const ratios = axes.map(([, number]) => Math.min(number / RADAR_MAX, 1));

    const rings = [0.25, 0.5, 0.75, 1]
        .map(r => `<polygon class="radar-grid" points="${radarPolygon(Array(6).fill(r))}"/>`).join('');
    const spokes = axes.map((_, i) => {
        const [x, y] = radarPoint(i, 1);
        return `<line class="radar-grid" x1="0" y1="0" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`;
    }).join('');
    const dots = ratios.map((ratio, i) => {
        const [x, y] = radarPoint(i, ratio);
        return `<circle class="radar-dot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3"/>`;
    }).join('');
    const labels = axes.map(([label, number], i) => {
        const [x, y] = radarPoint(i, 1.12);
        const anchor = Math.abs(x) < 1 ? 'middle' : x > 0 ? 'start' : 'end';
        const top = y < -50 && anchor === 'middle' ? y - 14 : y;
        return `<text class="radar-label" x="${x.toFixed(1)}" y="${top.toFixed(1)}" text-anchor="${anchor}">${label}` +
            `<tspan class="radar-value" x="${x.toFixed(1)}" dy="15">${number}</tspan></text>`;
    }).join('');

    dom.statsContainer.innerHTML = `
        <svg viewBox="-190 -142 380 284" role="img" style="--radar-color: var(--type-${escapeHtml(mainType)})"
             aria-label="Status base. ${axes.map(([label, number]) => `${label}: ${number}`).join(', ')}">
            ${rings}${spokes}
            <polygon class="radar-area" points="${radarPolygon(ratios)}"/>
            ${dots}${labels}
        </svg>
        <p class="stats-total">Total <strong>${total}</strong></p>`;
};

const renderTypeMatchups = (types) => {
    const multipliers = Object.entries(getTypeMultipliers(types));
    const groups = [
        ['Fraquezas', multipliers.filter(([, m]) => m > 1).sort((a, b) => b[1] - a[1])],
        ['Resistências', multipliers.filter(([, m]) => m > 0 && m < 1).sort((a, b) => a[1] - b[1])],
        ['Imunidades', multipliers.filter(([, m]) => m === 0)]
    ];
    const symbols = { 0.5: '½', 0.25: '¼' };

    dom.matchupsContainer.innerHTML = groups.filter(([, list]) => list.length).map(([title, list]) => `
        <section>
            <h3 class="section-title">${title}</h3>
            <ul class="matchup-list" role="list">
                ${list.map(([type, mult]) => `
                    <li class="matchup-item badge-${type}">
                        ${typeTranslations[type]} <span class="matchup-mult">×${symbols[mult] || mult}</span>
                    </li>`).join('')}
            </ul>
        </section>`).join('');
};

const evolutionButton = (id, name) => `
    <button type="button" class="evo-item" data-id="${id}">
        <img src="${defaultSprite(id)}" alt="" class="evo-img" width="72" height="72" loading="lazy" crossorigin="anonymous">
        <span class="evo-name">${escapeHtml(formatPokemonName(name || nameOf(id) || `pokémon ${id}`))}</span>
    </button>`;

const renderEvolutions = async (data, evolutionUrl, requestId) => {
    const container = dom.evolutionContainer;
    let links = [];

    if (data.localEvolutions) {
        await namesReady;
        links = localEvolutionLinks(data.localEvolutions);
    } else if (evolutionUrl) {
        container.innerHTML = '<div class="spinner"></div>';
        const chain = await fetchJson(evolutionUrl);
        if (requestId !== renderRequestId) return;
        if (!chain) {
            container.innerHTML = '<p class="empty">Não foi possível carregar as evoluções. Verifique sua conexão.</p>';
            return;
        }
        links = parseEvolutionLinks(chain.chain);
    }
    if (requestId !== renderRequestId) return;

    container.innerHTML = links.length ? links.map(link => `
        <div class="evolution-card">
            ${evolutionButton(link.fromId, link.fromName)}
            <div class="evolution-method"><span aria-hidden="true">➔</span>${escapeHtml(link.method)}</div>
            ${evolutionButton(link.toId, link.toName)}
        </div>`).join('') : '<p class="empty">Este Pokémon não evolui.</p>';
};

const moveMethods = { machine: 'TM / HM', tutor: 'Tutor', egg: 'Ovo' };

const renderMoves = (movesByVersion) => {
    const versions = Object.keys(movesByVersion);
    const version = versions.at(-1);
    const moves = movesByVersion[version] || [];
    if (!moves.length) {
        dom.movesContainer.innerHTML = '<p class="empty">Nenhum golpe encontrado.</p>';
        return;
    }

    const levelUp = moves.filter(m => m.m === 'level-up').sort((a, b) => a.l - b.l);
    const others = Object.entries(moveMethods)
        .map(([method, title]) => [title, moves.filter(m => m.m === method)])
        .filter(([, list]) => list.length);

    dom.movesContainer.innerHTML = `
        <p class="moves-version">${escapeHtml(humanize(version))}</p>
        <div class="moves-scroll" tabindex="0" role="region" aria-label="Lista de golpes">
            ${levelUp.length ? `
                <table class="moves-table">
                    <caption class="section-title">Por nível</caption>
                    <thead><tr><th scope="col">Nível</th><th scope="col">Golpe</th></tr></thead>
                    <tbody>${levelUp.map(m => `
                        <tr><td>${m.l > 0 ? escapeHtml(m.l) : 'Evolução'}</td><td>${escapeHtml(humanize(m.n))}</td></tr>`).join('')}
                    </tbody>
                </table>` : ''}
            ${others.map(([title, list]) => `
                <h3 class="section-title">${title}</h3>
                <ul class="moves-list" role="list">${list.map(m => `<li>${escapeHtml(humanize(m.n))}</li>`).join('')}</ul>`).join('')}
        </div>`;
};

/* ---------- Cartão principal ---------- */

const updateTypes = (types) => {
    const [primary, secondary] = types;
    dom.dynamicBg.style.backgroundImage =
        `var(--pattern-dots), linear-gradient(135deg, var(--type-${primary}) 0%, var(--type-${secondary || primary}) 100%)`;

    [[dom.badge1, primary], [dom.badge2, secondary]].forEach(([badge, type], index) => {
        badge.hidden = !type;
        badge.className = `pokemon-type-badge badge${index + 1} badge-${type}`;
        badge.textContent = typeTranslations[type] || type || '';
    });
};

const updateInfo = (data, text) => {
    dom.pokemonName.textContent = formatPokemonName(data.name);
    dom.pokemonNumber.textContent = formatNumber(data.id);
    dom.pokemonCategory.textContent = text?.genus || 'Pokémon';
    dom.pokemonDesc.textContent = text?.description || 'Descrição indisponível.';
    const locale = { pt: 'pt-BR', es: 'es', en: 'en' }[state.currentLang];
    const measure = (value) => (value / 10).toLocaleString(locale, { minimumFractionDigits: 1 });
    dom.pokemonHeight.textContent = `${measure(data.height)} m`;
    dom.pokemonWeight.textContent = `${measure(data.weight)} kg`;
    const ability = data.abilities.find(a => !a.is_hidden) || data.abilities[0];
    dom.pokemonAbility.textContent = ability ? humanize(ability.ability.name) : '—';
    document.title = `${dom.pokemonName.textContent} ${dom.pokemonNumber.textContent} · Pokédex`;
};

export const renderPokemon = async (id, { sound = true } = {}) => {
    const pokemonId = Number(id);
    const requestId = ++renderRequestId;
    const previousGen = state.currentGenId;

    // Um Pokémon mais novo que a geração selecionada leva o seletor até a geração dele.
    if (pokemonId > generationsConfig[state.currentGenId].limit) {
        state.currentGenId = generationOf(pokemonId);
    }
    dom.genSelect.value = String(state.currentGenId);
    dom.card.setAttribute('aria-busy', 'true');
    window.speechSynthesis?.cancel();

    const [data, text] = await Promise.all([fetchPokemonData(pokemonId), fetchPokemonText(pokemonId)]);

    // Ignora respostas antigas quando o usuário navega rapidamente.
    if (requestId !== renderRequestId) return;
    dom.card.setAttribute('aria-busy', 'false');

    if (!data) {
        // Mantém o Pokémon atual na tela; só avisa que o novo não veio.
        state.currentGenId = state.currentPokemonData
            ? Math.max(previousGen, generationOf(state.searchPokemon))
            : previousGen;
        dom.genSelect.value = String(state.currentGenId);
        if (!state.currentPokemonData) {
            dom.pokemonName.textContent = 'Sem conexão';
            dom.pokemonDesc.textContent = 'Não foi possível carregar os dados. Tente novamente.';
        }
        showToast(`Não foi possível carregar o Pokémon ${formatNumber(pokemonId)}. Verifique sua conexão.`);
        return;
    }

    const isNewPokemon = state.currentPokemonData?.id !== data.id;
    if (isNewPokemon) state.isShiny = false;
    state.currentPokemonData = data;
    state.searchPokemon = data.id;
    history.replaceState(null, '', `#${data.id}`);

    const types = data.types.map(t => t.type.name);
    updateInfo(data, text);
    updateTypes(types);
    updateSprite();
    updateFavButton(data.id);
    updateNavButtons();
    renderStats(data.stats, types[0]);
    renderTypeMatchups(types);
    renderMoves(data.movesByVersion);
    renderEvolutions(data, text?.evolutionUrl, requestId);

    if (isNewPokemon) {
        dom.pokemonImage.classList.remove('pop-in');
        void dom.pokemonImage.offsetWidth; // Reinicia a animação
        dom.pokemonImage.classList.add('pop-in');
        stopCry();
        if (sound && state.autoCry) playCry(data);
    }
};

import { state } from './state.js';
import { generationsConfig } from './config.js';
import { getLocale, t, tForm, translatePage, typeName } from './i18n.js';
import { formatGame, locationsByGeneration } from './locations.js';
import {
    defaultSprite, displayName, formatHash, formatNumber, formatPokemonName, generationOf, getSpriteCandidates,
    formEvolutionGroups, getTypeMultipliers, humanize, localEvolutionLinks, parseEvolutionLinks, playCry, setSprite, stopCry
} from './utils.js';
import {
    fetchDetails, fetchJson, fetchPokemonForm, fetchPokemonText, LATEST_VERSION, nameOf, namesReady, fetchLocations } from './api.js';

const $ = (selector) => document.querySelector(selector);

export const dom = {
    card: $('.pokemon-card'),
    pokemonName: $('.pokemon-name'),
    pokemonNumber: $('.pokemon-number'),
    pokemonImage: $('.pokemon-image'),
    badge1: $('.badge1'),
    badge2: $('.badge2'),
    formPicker: $('.form-picker'),
    pokemonDesc: $('.pokemon-description'),
    pokemonCategory: $('.pokemon-category'),
    pokemonHeight: $('.pokemon-height'),
    pokemonWeight: $('.pokemon-weight'),
    pokemonAbilities: $('.pokemon-abilities dd'),

    form: $('.search-form'),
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
    gridType: $('#grid-type'),

    detailModal: $('#detail-modal'),
    detailTitle: $('#detail-title'),
    detailBody: $('#detail-body'),
    btnCloseDetail: $('#btn-close-detail'),

    btnCompare: $('#btn-compare'),
    compareModal: $('#compare-modal'),
    compareForm: $('#compare-form'),
    compareBody: $('#compare-body'),
    btnCloseCompare: $('#btn-close-compare'),

    btnTeam: $('#btn-team'),
    teamModal: $('#team-modal'),
    teamForm: $('#team-form'),
    teamBody: $('#team-body'),
    teamCount: $('#team-count'),
    teamMessage: $('#team-message'),
    btnTeamAdd: $('#btn-team-add'),
    btnCloseTeam: $('#btn-close-team'),

    toast: $('#toast'),

    statsContainer: $('.pokemon-stats-radar'),
    matchupsContainer: $('.matchups-container'),
    evolutionContainer: $('.evolution-container'),
    movesContainer: $('.moves-container'),
    locationsContainer: $('.locations-container'),
    tabBtns: document.querySelectorAll('.tab-btn'),
    tabContents: document.querySelectorAll('.tab-content')
};

export const escapeHtml = (value) => String(value ?? '')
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
    dom.themeToggle.title = t(isDark ? 'useLight' : 'useDark');
    dom.themeToggle.setAttribute('aria-label', dom.themeToggle.title);
};

export const updateSoundButton = () => {
    dom.soundToggle.textContent = state.autoCry ? '🔔' : '🔕';
    dom.soundToggle.title = t(state.autoCry ? 'soundOnTitle' : 'soundOffTitle');
    dom.soundToggle.setAttribute('aria-pressed', String(state.autoCry));
};

export const updateFavButton = (id) => {
    const isFavorite = state.favoriteList.includes(id);
    dom.btnFav.textContent = isFavorite ? '❤️' : '🤍';
    dom.btnFav.title = t(isFavorite ? 'removeFavorite' : 'addFavorite');
    dom.btnFav.setAttribute('aria-pressed', String(isFavorite));
};

// Textos que não dependem do Pokémon aberto; o cartão é refeito por renderPokemon.
export const updateInterfaceLanguage = () => {
    translatePage();
    updateThemeButton();
    updateSoundButton();
    if (!state.currentPokemonData) {
        dom.pokemonName.textContent = t('loading');
        dom.pokemonDesc.textContent = t('loading');
    }
};

export const updateNavButtons = () => {
    dom.btnPrev.disabled = state.searchPokemon <= 1;
    dom.btnNext.disabled = state.searchPokemon >= generationsConfig[state.currentGenId].limit;
};

export const updateSprite = () => {
    const data = state.currentPokemonData;
    if (!data) return;
    dom.pokemonImage.alt = `${displayName(data)}${state.isShiny ? ' shiny' : ''}`;
    dom.pokemonImage.classList.toggle('is-3d', state.spriteMode === '3d');
    dom.btnShiny.setAttribute('aria-pressed', String(state.isShiny));
    setSprite(dom.pokemonImage, getSpriteCandidates(data.spriteId || data.id, {
        shiny: state.isShiny, mode: state.spriteMode, gen: state.currentGenId
    }));
};

/* ---------- Abas ---------- */

// Radar em SVG: segue o tema pelo CSS e não depende de biblioteca externa.
export const STAT_MAX = 180; // Poucos status passam disso; acima, a ponta encosta na borda.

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
        ['hp', value.hp], ['attack', value.attack], ['defense', value.defense],
        ['speed', value.speed], ['spDefense', value['special-defense']], ['spAttack', value['special-attack']]
    ].map(([key, number]) => [t(key), number || 0]);
    const total = axes.reduce((sum, [, number]) => sum + number, 0);
    const ratios = axes.map(([, number]) => Math.min(number / STAT_MAX, 1));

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
             aria-label="${t('statsLabel')}. ${axes.map(([label, number]) => `${label}: ${number}`).join(', ')}">
            ${rings}${spokes}
            <polygon class="radar-area" points="${radarPolygon(ratios)}"/>
            ${dots}${labels}
        </svg>
        <p class="stats-total">${t('total')} <strong>${total}</strong></p>`;
};

export const matchupsHtml = (types) => {
    const multipliers = Object.entries(getTypeMultipliers(types));
    const groups = [
        [t('weaknesses'), multipliers.filter(([, m]) => m > 1).sort((a, b) => b[1] - a[1])],
        [t('resistances'), multipliers.filter(([, m]) => m > 0 && m < 1).sort((a, b) => a[1] - b[1])],
        [t('immunities'), multipliers.filter(([, m]) => m === 0)]
    ];
    const symbols = { 0.5: '½', 0.25: '¼' };

    return groups.filter(([, list]) => list.length).map(([title, list]) => `
        <section>
            <h3 class="section-title">${title}</h3>
            <ul class="matchup-list" role="list">
                ${list.map(([type, mult]) => `
                    <li class="matchup-item badge-${type}">
                        ${typeName(type)} <span class="matchup-mult">×${symbols[mult] || mult}</span>
                    </li>`).join('')}
            </ul>
        </section>`).join('');
};

const evolutionButton = (id, name, form, sprite) => `
    <button type="button" class="evo-item" data-id="${id}" data-form="${form || ''}">
        <img src="${defaultSprite(sprite || id)}" alt="" class="evo-img" width="72" height="72" loading="lazy" crossorigin="anonymous">
        <span class="evo-name">${escapeHtml(formatPokemonName(name || nameOf(id) || `pokémon ${id}`))}</span>
        ${form ? `<span class="evo-form">${escapeHtml(tForm(form))}</span>` : ''}
    </button>`;

const evolutionCard = (link) => `
    <div class="evolution-card">
        ${evolutionButton(link.fromId, link.fromName, link.fromForm, link.fromSprite)}
        <div class="evolution-method"><span aria-hidden="true">➔</span>${escapeHtml(link.method)}</div>
        ${evolutionButton(link.toId, link.toName, link.toForm, link.toSprite)}
    </div>`;

const renderEvolutions = async (data, evolutionUrl, requestId) => {
    const container = dom.evolutionContainer;
    let links = [];

    // As bases por geração e a PokéAPI misturam as formas; este arquivo as separa.
    const chains = await fetchJson('./data/shared/form-evolutions.json');
    if (requestId !== renderRequestId) return;
    const groups = formEvolutionGroups(chains, data.id);
    if (groups) {
        container.innerHTML = groups.map(({ region, links: groupLinks }) => {
            const title = region ? t('regionalForm', { region: tForm(region) }) : t('commonForm');
            const heading = groups.length > 1 || region ? `<h3 class="section-title">${escapeHtml(title)}</h3>` : '';
            return heading + groupLinks.map(evolutionCard).join('');
        }).join('');
        return;
    }

    if (data.localEvolutions) {
        await namesReady;
        links = localEvolutionLinks(data.localEvolutions);
    } else if (evolutionUrl) {
        container.innerHTML = '<div class="spinner"></div>';
        const chain = await fetchJson(evolutionUrl);
        if (requestId !== renderRequestId) return;
        if (!chain) {
            container.innerHTML = `<p class="empty">${t('evolutionError')}</p>`;
            return;
        }
        links = parseEvolutionLinks(chain.chain);
    }
    if (requestId !== renderRequestId) return;

    container.innerHTML = links.length
        ? links.map(evolutionCard).join('')
        : `<p class="empty">${t('noEvolution')}</p>`;
};

const moveButton = (name) => `
    <button type="button" class="move-button" data-detail="move" data-name="${escapeHtml(name)}">${escapeHtml(humanize(name))}</button>`;

const moveMethods = ['machine', 'tutor', 'egg'];

const renderMoves = (movesByVersion) => {
    const versions = Object.keys(movesByVersion);
    const version = versions.at(-1);
    const moves = movesByVersion[version] || [];
    if (!moves.length) {
        dom.movesContainer.innerHTML = `<p class="empty">${t('noMoves')}</p>`;
        return;
    }

    const levelUp = moves.filter(m => m.m === 'level-up').sort((a, b) => a.l - b.l);
    const others = moveMethods
        .map(method => [t(method), moves.filter(m => m.m === method)])
        .filter(([, list]) => list.length);

    dom.movesContainer.innerHTML = `
        <p class="moves-version">${version === LATEST_VERSION ? t('latestVersion') : escapeHtml(humanize(version))} · ${t('seeDetails')}</p>
        <div class="moves-scroll" tabindex="0" role="region" aria-label="${t('moveList')}">
            ${levelUp.length ? `
                <table class="moves-table">
                    <caption class="section-title">${t('byLevel')}</caption>
                    <thead><tr><th scope="col">${t('level')}</th><th scope="col">${t('move')}</th></tr></thead>
                    <tbody>${levelUp.map(m => `
                        <tr><td>${m.l > 0 ? escapeHtml(m.l) : t('onEvolution')}</td><td>${moveButton(m.n)}</td></tr>`).join('')}
                    </tbody>
                </table>` : ''}
            ${others.map(([title, list]) => `
                <h3 class="section-title">${title}</h3>
                <ul class="moves-list" role="list">${list.map(m => `<li>${moveButton(m.n)}</li>`).join('')}</ul>`).join('')}
        </div>`;
};

// Lembra o jogo escolhido ao passar de um Pokémon para outro.
let selectedGame = null;
const roman = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'];

const renderPlaces = (places) => `
    <ul class="place-list" role="list">
        ${places.map(place => `
            <li class="place">
                <strong>${escapeHtml(place.name)}</strong>
                ${place.encounters.map(encounter => `
                    <span class="encounter">${escapeHtml(encounter.method)}
                        <span class="encounter-details">${escapeHtml(encounter.details)}</span>
                    </span>`).join('')}
            </li>`).join('')}
    </ul>`;

const renderLocations = async (data, requestId) => {
    const container = dom.locationsContainer;
    const generations = locationsByGeneration(await fetchLocations(data));
    if (requestId !== renderRequestId) return;
    if (!generations.length) {
        container.innerHTML = `<p class="empty">${t(data.form ? 'noFormLocations' : 'noLocations')}</p>`;
        return;
    }

    // Mantém o jogo escolhido; sem ele, abre na geração selecionada no topo.
    const groups = generations.flatMap(generation => generation.groups);
    const current = groups.find(group => group.games.includes(selectedGame)) ||
        generations.find(({ gen }) => gen === state.currentGenId)?.groups[0] || groups[0];
    container.innerHTML = `
        <label class="game-field">
            <span>${t('game')}</span>
            <select class="input-select" id="game-select" autocomplete="off">
                ${generations.map(({ gen, groups }) => `
                    <optgroup label="${t('generation')} ${roman[gen]}">
                        ${groups.map(group => `
                            <option value="${escapeHtml(group.games[0])}" ${group === current ? 'selected' : ''}>
                                ${escapeHtml(group.games.map(formatGame).join(' / '))}
                            </option>`).join('')}
                    </optgroup>`).join('')}
            </select>
        </label>
        <p class="moves-version">${t('locationsHint')}</p>
        <div class="moves-scroll" tabindex="0" role="region" aria-label="${t('tabLocations')}"></div>`;

    const list = container.querySelector('.moves-scroll');
    list.innerHTML = renderPlaces(current.places);
    container.querySelector('#game-select').addEventListener('change', (event) => {
        selectedGame = event.target.value;
        list.innerHTML = renderPlaces(groups.find(group => group.games[0] === selectedGame).places);
        list.scrollTop = 0;
    });
};

let detailRequestId = 0;

export const showDetails = async (kind, name) => {
    const requestId = ++detailRequestId;
    dom.detailTitle.textContent = humanize(name);
    dom.detailBody.innerHTML = '<div class="spinner"></div>';
    dom.detailModal.showModal();

    const details = await fetchDetails(kind, name, state.currentPokemonData?.gen);
    if (requestId !== detailRequestId) return;
    if (!details) {
        dom.detailBody.innerHTML = `<p class="empty">${t('detailError')}</p>`;
        return;
    }

    const numbers = [
        ['power', details.power || '—'],
        ['accuracy', details.accuracy ? `${details.accuracy}%` : '—'],
        ['pp', details.pp || '—']
    ];
    dom.detailBody.innerHTML = `
        ${kind === 'move' ? `
            <div class="detail-tags">
                <span class="pokemon-type-badge badge-${escapeHtml(details.type)}">${escapeHtml(typeName(details.type))}</span>
                <span class="detail-class">${details.damageClass ? t(details.damageClass) : ''}</span>
            </div>` : ''}
        <p>${escapeHtml(details.description || t('noDescription'))}</p>
        ${kind === 'move' ? `
            <dl class="pokemon-info">
                ${numbers.map(([key, value]) => `<div><dt>${t(key)}</dt><dd>${escapeHtml(value)}</dd></div>`).join('')}
            </dl>` : ''}`;
};

/* ---------- Cartão principal ---------- */

const updateTypes = (types) => {
    const [primary, secondary] = types;
    dom.dynamicBg.style.backgroundImage =
        `var(--pattern-dots), linear-gradient(135deg, var(--type-${primary}) 0%, var(--type-${secondary || primary}) 100%)`;

    [[dom.badge1, primary], [dom.badge2, secondary]].forEach(([badge, type], index) => {
        badge.hidden = !type;
        badge.className = `pokemon-type-badge badge${index + 1} badge-${type}`;
        badge.textContent = typeName(type);
    });
};

const updateFormPicker = ({ forms, form }) => {
    const hadFocus = dom.formPicker.contains(document.activeElement);
    dom.formPicker.hidden = !forms.length;
    dom.formPicker.innerHTML = forms.length ? [null, ...forms.map(({ forma }) => forma)].map(name => `
        <button type="button" class="form-button" data-form="${name || ''}" aria-pressed="${name === (form || null)}">
            ${escapeHtml(name ? tForm(name) : t('common'))}
        </button>`).join('') : '';
    if (hadFocus) dom.formPicker.querySelector('[aria-pressed="true"]')?.focus();
};

const updateInfo = (data, text) => {
    dom.pokemonName.textContent = displayName(data);
    dom.pokemonNumber.textContent = formatNumber(data.id);
    dom.pokemonCategory.textContent = text?.genus || 'Pokémon';
    // Os dados não têm descrição por forma, então o texto avisa de qual delas está falando.
    const description = text?.description || t('noDescription');
    dom.pokemonDesc.textContent = data.form ? t('commonDescription', { text: description }) : description;
    const measure = (value) => (value / 10).toLocaleString(getLocale(), { minimumFractionDigits: 1 });
    dom.pokemonHeight.textContent = `${measure(data.height)} m`;
    dom.pokemonWeight.textContent = `${measure(data.weight)} kg`;
    // As comuns primeiro; a oculta, que só existe da geração 5 em diante, por último.
    const abilities = [...data.abilities].sort((a, b) => a.is_hidden - b.is_hidden);
    dom.pokemonAbilities.innerHTML = abilities.map(({ ability, is_hidden: hidden }) => `
        <span>
            <button type="button" class="pokemon-ability" data-detail="ability" data-name="${escapeHtml(ability.name)}">${escapeHtml(humanize(ability.name))}</button>
            ${hidden ? `<small>(${t('hiddenAbility')})</small>` : ''}
        </span>`).join('') || '—';
    document.title = `${dom.pokemonName.textContent} ${dom.pokemonNumber.textContent} · Pokédex`;
};

export const renderPokemon = async (id, { sound = true, form = null } = {}) => {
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

    const [data, text] = await Promise.all([fetchPokemonForm(pokemonId, form), fetchPokemonText(pokemonId)]);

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
            dom.pokemonName.textContent = t('offline');
            dom.pokemonDesc.textContent = t('loadError');
        }
        showToast(t('pokemonError', { number: formatNumber(pokemonId) }));
        return;
    }

    const isNewPokemon = state.currentPokemonData?.id !== data.id ||
        state.currentPokemonData.form !== data.form;
    if (isNewPokemon) state.isShiny = false;
    state.currentPokemonData = data;
    state.searchPokemon = data.id;
    history.replaceState(null, '', formatHash(data));

    const types = data.types.map(t => t.type.name);
    updateInfo(data, text);
    updateTypes(types);
    updateFormPicker(data);
    updateSprite();
    updateFavButton(data.id);
    updateNavButtons();
    renderStats(data.stats, types[0]);
    dom.matchupsContainer.innerHTML = matchupsHtml(types);
    renderMoves(data.movesByVersion);
    renderLocations(data, requestId);
    renderEvolutions(data, text?.evolutionUrl, requestId);

    if (isNewPokemon) {
        dom.pokemonImage.classList.remove('pop-in');
        void dom.pokemonImage.offsetWidth; // Reinicia a animação
        dom.pokemonImage.classList.add('pop-in');
        stopCry();
        if (sound && state.autoCry) playCry(data);
    }
};

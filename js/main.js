import { isFavorite, state, saveAutoCry, saveLang, saveSpriteMode, saveTheme, toggleFavorite } from './state.js';
import { formGenerations, generationsConfig, MAX_POKEMON } from './config.js';
import { t, typeName, typeNames } from './i18n.js';
import { allForms, namesReady, nameOf, remoteNamesReady, fetchAllTypes } from './api.js';
import { setupCompare } from './compare.js';
import { playIntro, setupReader } from './dex.js';
import { setupSearch } from './search.js';
import { setupTeam } from './team.js';
import {
    debounce, defaultSprite, displayName, findForms, formatHash, formatNumber, normalizeQuery,
    parseHash, playCry, stopCry
} from './utils.js';
import {
    dom, renderPokemon, showDetails, showToast, updateFavButton, updateInterfaceLanguage, updateSoundButton,
    updateSprite, updateThemeButton
} from './ui.js';

/* ---------- Preferências ---------- */

dom.langSelect.value = state.currentLang;
dom.spriteSelect.value = state.spriteMode;

// Forma aberta na tela; antes do primeiro Pokémon carregar, vale a do endereço.
const getCurrentForm = () => (state.currentPokemonData || parseHash(location.hash))?.form;

dom.langSelect.addEventListener('change', () => {
    saveLang(dom.langSelect.value);
    window.speechSynthesis?.cancel();
    updateInterfaceLanguage();
    renderPokemon(state.searchPokemon, { form: getCurrentForm() });
});

dom.spriteSelect.addEventListener('change', () => {
    saveSpriteMode(dom.spriteSelect.value);
    updateSprite();
});

dom.genSelect.addEventListener('change', () => {
    state.currentGenId = Number(dom.genSelect.value);
    const { offset, limit } = generationsConfig[state.currentGenId];
    renderPokemon(state.searchPokemon > limit ? offset + 1 : state.searchPokemon);
});

dom.themeToggle.addEventListener('click', () => {
    const newTheme = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', newTheme);
    saveTheme(newTheme);
    updateThemeButton();
});

dom.soundToggle.addEventListener('click', () => {
    saveAutoCry(!state.autoCry);
    if (!state.autoCry) stopCry();
    updateSoundButton();
    showToast(t(state.autoCry ? 'soundOn' : 'soundOff'));
});

/* ---------- Ações do Pokémon ---------- */

dom.btnCry.addEventListener('click', async () => {
    if (!state.currentPokemonData) return;
    if (!await playCry(state.currentPokemonData)) showToast(t('noCry'));
});

dom.btnShiny.addEventListener('click', () => {
    if (!state.currentPokemonData) return;
    state.isShiny = !state.isShiny;
    updateSprite();
    if (!state.isShiny) return;
    const container = dom.pokemonImage.parentElement;
    for (let i = 0; i < 7; i++) {
        const sparkle = document.createElement('div');
        sparkle.className = 'sparkle';
        sparkle.style.left = `${Math.random() * 80 + 10}%`;
        sparkle.style.top = `${Math.random() * 80 + 10}%`;
        sparkle.style.animationDelay = `${Math.random() * 0.2}s`;
        container.appendChild(sparkle);
        setTimeout(() => sparkle.remove(), 1400);
    }
});

dom.btnFav.addEventListener('click', () => {
    if (!state.currentPokemonData) return;
    toggleFavorite(state.currentPokemonData);
    updateFavButton(state.currentPokemonData);
});

dom.btnPrev.addEventListener('click', () => {
    if (state.searchPokemon > 1) renderPokemon(state.searchPokemon - 1);
});

dom.btnNext.addEventListener('click', () => {
    if (state.searchPokemon < generationsConfig[state.currentGenId].limit) renderPokemon(state.searchPokemon + 1);
});

dom.btnRandom.addEventListener('click', () => {
    renderPokemon(Math.floor(Math.random() * generationsConfig[state.currentGenId].limit) + 1);
});

document.querySelector('.evolution-container').addEventListener('click', (event) => {
    const item = event.target.closest('.evo-item');
    if (item) renderPokemon(item.dataset.id, { form: item.dataset.form });
});

dom.formPicker.addEventListener('click', (event) => {
    const button = event.target.closest('.form-button');
    if (button) renderPokemon(state.searchPokemon, { form: button.dataset.form });
});

/* ---------- Abas ---------- */

const selectTab = (tab) => {
    dom.tabBtns.forEach(btn => {
        const selected = btn === tab;
        btn.classList.toggle('active', selected);
        btn.setAttribute('aria-selected', String(selected));
        btn.tabIndex = selected ? 0 : -1;
    });
    dom.tabContents.forEach(panel => panel.classList.toggle('active', panel.id === tab.dataset.target));
};

dom.tabBtns.forEach((btn, index) => {
    btn.addEventListener('click', () => selectTab(btn));
    btn.addEventListener('keydown', (event) => {
        const last = dom.tabBtns.length - 1;
        const target = {
            ArrowRight: index === last ? 0 : index + 1,
            ArrowLeft: index === 0 ? last : index - 1,
            Home: 0,
            End: last
        }[event.key];
        if (target === undefined) return;
        event.preventDefault();
        selectTab(dom.tabBtns[target]);
        dom.tabBtns[target].focus();
    });
});

/* ---------- Busca, comparação e equipe ---------- */

setupSearch({
    form: dom.form,
    onChoose: (id, form) => renderPokemon(id, { form }),
    onNotFound: (text) => showToast(t('notFound', { text, max: MAX_POKEMON }))
});
setupCompare();
setupTeam();
setupReader();

/* ---------- Galeria ---------- */

const createGridCard = ({ id, name, form, spriteId }) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'grid-card';
    card.dataset.id = id;
    card.dataset.form = form || '';

    const number = document.createElement('span');
    number.className = 'grid-card-id';
    number.textContent = `${formatNumber(id)}${isFavorite({ id, form }) ? ' ❤️' : ''}`;

    const image = document.createElement('img');
    image.crossOrigin = 'anonymous';
    image.loading = 'lazy';
    image.width = 72;
    image.height = 72;
    image.alt = '';
    image.addEventListener('error', () => { image.src = './images/miss.png'; }, { once: true });
    image.src = defaultSprite(spriteId || id);

    const label = document.createElement('span');
    label.className = 'grid-card-name';
    label.textContent = displayName({ name: name || '???', form });

    card.append(number, image, label);
    return card;
};

let typesById = {}; // Carregado ao abrir a galeria

// Sem filtro, a galeria mostra as formas que estrearam na geração aberta. Com filtro,
// também as dos Pokémon dela: "meowth" em Kanto acha o de Alola e o de Galar.
// Em "Só favoritos", as formas favoritas de qualquer geração.
const visibleForms = (filter, type) => {
    const gen = state.currentGenId;
    const { offset, limit } = generationsConfig[gen];
    const onlyFavorites = dom.gridFavorites.checked;
    const debuted = ({ form }) => formGenerations[form] === gen;
    const named = normalizeQuery(filter) ? findForms(allForms, filter) : allForms;
    if (named === allForms && !type && !onlyFavorites) return allForms.filter(debuted);
    return named.filter(entry => (!type || entry.types.includes(type)) &&
        (onlyFavorites ? isFavorite(entry) : debuted(entry) || (entry.id > offset && entry.id <= limit)));
};

const renderGrid = () => {
    const { offset, limit, region } = generationsConfig[state.currentGenId];
    const onlyFavorites = dom.gridFavorites.checked;
    const ids = onlyFavorites
        ? state.favoriteList.filter(Number.isInteger).sort((a, b) => a - b)
        : Array.from({ length: limit - offset }, (_, i) => offset + 1 + i);
    const query = normalizeQuery(dom.gridFilter.value);
    const type = dom.gridType.value;
    const visible = ids.map(id => ({ id, name: nameOf(id) }))
        .filter(({ id, name }) => (name || '').includes(query) || String(id) === query)
        .filter(({ id }) => !type || typesById[id]?.includes(type));
    const forms = visibleForms(dom.gridFilter.value, type);

    dom.gridTitle.textContent = onlyFavorites ? t('favorites') : `${t('gallery')} · ${region}`;
    const content = visible.map(createGridCard);
    if (forms.length) {
        const heading = document.createElement('h3');
        heading.className = 'grid-heading';
        heading.textContent = t('forms');
        content.push(heading, ...forms.map(createGridCard));
    }
    if (!content.length) {
        const empty = document.createElement('p');
        empty.className = 'empty';
        empty.textContent = onlyFavorites && !state.favoriteList.length
            ? t('noFavorites')
            : t('noFilterResults');
        content.push(empty);
    }
    dom.gridContainer.replaceChildren(...content);
    dom.gridContainer.scrollTop = 0;
};

// Refeito a cada abertura, porque o idioma pode ter mudado.
const fillTypeFilter = () => {
    const options = Object.keys(typeNames.pt)
        .map(type => new Option(typeName(type), type))
        .sort((a, b) => a.text.localeCompare(b.text));
    dom.gridType.replaceChildren(new Option(t('allTypes'), ''), ...options);
};

dom.btnOpenGrid.addEventListener('click', async () => {
    [typesById] = await Promise.all([fetchAllTypes(), namesReady]);
    dom.gridFilter.value = '';
    fillTypeFilter();
    renderGrid();
    dom.gridModal.showModal();
    remoteNamesReady.then(() => {
        if (dom.gridModal.open && state.currentGenId > 7) renderGrid();
    });
});

dom.gridFilter.addEventListener('input', debounce(renderGrid, 120));
dom.gridType.addEventListener('change', renderGrid);
dom.gridFavorites.addEventListener('change', renderGrid);
dom.btnCloseGrid.addEventListener('click', () => dom.gridModal.close());

dom.gridContainer.addEventListener('click', (event) => {
    const card = event.target.closest('.grid-card');
    if (!card) return;
    dom.gridModal.close();
    renderPokemon(card.dataset.id, { form: card.dataset.form });
});

/* ---------- Detalhes de golpes e habilidades ---------- */

dom.card.addEventListener('click', (event) => {
    const button = event.target.closest('[data-detail]');
    if (button) showDetails(button.dataset.detail, button.dataset.name);
});
dom.btnCloseDetail.addEventListener('click', () => dom.detailModal.close());

// Navegadores sem suporte a closedby="any" (Safari): fecha ao clicar fora.
if (!('closedBy' in HTMLDialogElement.prototype)) {
    [dom.gridModal, dom.detailModal, dom.compareModal, dom.teamModal].forEach(dialog => dialog.addEventListener('click', (event) => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        const inside = event.clientX >= rect.left && event.clientX <= rect.right &&
            event.clientY >= rect.top && event.clientY <= rect.bottom;
        if (!inside) dialog.close();
    }));
}

/* ---------- Teclado e toque ---------- */

document.addEventListener('keydown', (event) => {
    // Alt + seta é o "voltar" do navegador; nas abas e campos as setas têm outra função.
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.target.closest?.('input, textarea, select, dialog, [role="tab"]')) return;
    if (event.key === 'ArrowLeft') dom.btnPrev.click();
    if (event.key === 'ArrowRight') dom.btnNext.click();
});

let touchStart = null;

dom.card.addEventListener('touchstart', (event) => {
    touchStart = event.touches.length === 1 && !event.target.closest('.app-header')
        ? { x: event.touches[0].clientX, y: event.touches[0].clientY }
        : null;
}, { passive: true });

dom.card.addEventListener('touchend', (event) => {
    if (!touchStart) return;
    const dx = event.changedTouches[0].clientX - touchStart.x;
    const dy = event.changedTouches[0].clientY - touchStart.y;
    touchStart = null;
    // Só conta como troca se o gesto for claramente horizontal, não uma rolagem.
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 2) return;
    (dx < 0 ? dom.btnNext : dom.btnPrev).click();
}, { passive: true });

/* ---------- Inicialização ---------- */

window.addEventListener('hashchange', () => {
    const target = parseHash(location.hash);
    const current = state.currentPokemonData;
    if (target && (!current || formatHash(target) !== formatHash(current))) {
        renderPokemon(target.id, { form: target.form });
    }
});

updateInterfaceLanguage();
if ('intro' in document.documentElement.dataset) playIntro();
document.querySelector('#btn-intro').addEventListener('click', playIntro);
// O navegador bloqueia áudio antes do primeiro clique, então a abertura é silenciosa.
const initial = parseHash(location.hash);
state.searchPokemon = initial?.id || state.searchPokemon;
renderPokemon(state.searchPokemon, { sound: false, form: initial?.form });

// Avisa js/theme.js que o app iniciou bem.
document.documentElement.dataset.ready = '';
try { sessionStorage.removeItem('pokedex-recover'); } catch (error) { /* sem armazenamento */ }

if ('serviceWorker' in navigator) {
    window.addEventListener('load', async () => {
        try {
            await navigator.serviceWorker.register('./sw.js');
            const registration = await navigator.serviceWorker.ready;
            // A base completa (~19 MB) baixa depois, sem competir com a página,
            // e é dispensada quando o usuário pede economia de dados.
            if (!navigator.connection?.saveData) {
                setTimeout(() => registration.active?.postMessage('cache-offline-data'), 5000);
            }
        } catch (error) {
            console.warn('Modo offline indisponível:', error);
        }
    });
}

import { state, saveAutoCry, saveLang, saveSpriteMode, saveTheme, toggleFavorite } from './state.js';
import { generationsConfig, MAX_POKEMON } from './config.js';
import { getLocale, t } from './i18n.js';
import { allPokemonNames, namesReady, nameOf, remoteNamesReady } from './api.js';
import {
    debounce, defaultSprite, findPokemon, formatNumber, formatPokemonName, normalizeQuery,
    playCry, resolveQuery, stopCry
} from './utils.js';
import {
    dom, renderPokemon, showDetails, showToast, updateFavButton, updateInterfaceLanguage, updateSoundButton,
    updateSprite, updateThemeButton
} from './ui.js';

/* ---------- Preferências ---------- */

dom.langSelect.value = state.currentLang;
dom.spriteSelect.value = state.spriteMode;

dom.langSelect.addEventListener('change', () => {
    saveLang(dom.langSelect.value);
    window.speechSynthesis?.cancel();
    updateInterfaceLanguage();
    renderPokemon(state.searchPokemon);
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

dom.btnVoice.addEventListener('click', () => {
    if (!state.currentPokemonData) return;
    if (!('speechSynthesis' in window)) {
        showToast(t('noVoice'));
        return;
    }
    // Um segundo clique interrompe a leitura.
    if (window.speechSynthesis.speaking) {
        window.speechSynthesis.cancel();
        return;
    }
    const utterance = new SpeechSynthesisUtterance(
        `${dom.pokemonName.textContent}. ${dom.pokemonCategory.textContent}. ${dom.pokemonDesc.textContent}`
    );
    utterance.lang = getLocale();
    utterance.rate = 1.05;
    utterance.pitch = 0.95;
    window.speechSynthesis.speak(utterance);
});

dom.btnFav.addEventListener('click', () => {
    if (!state.currentPokemonData) return;
    toggleFavorite(state.currentPokemonData.id);
    updateFavButton(state.currentPokemonData.id);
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
    if (item) renderPokemon(item.dataset.id);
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

/* ---------- Busca com sugestões ---------- */

let activeOption = -1;

const closeSuggestions = () => {
    activeOption = -1;
    dom.autocompleteList.classList.add('hidden');
    dom.autocompleteList.replaceChildren();
    dom.input.setAttribute('aria-expanded', 'false');
    dom.input.removeAttribute('aria-activedescendant');
};

const choosePokemon = (id) => {
    updateSuggestions.cancelled = true;
    closeSuggestions();
    dom.input.value = '';
    dom.input.blur(); // Fecha o teclado do celular e libera as setas para navegar
    renderPokemon(id);
};

const updateSuggestions = () => {
    if (updateSuggestions.cancelled) return;
    const matches = findPokemon(allPokemonNames, dom.input.value);
    closeSuggestions();
    if (!matches.length) return;

    dom.autocompleteList.append(...matches.map((match, index) => {
        const option = document.createElement('li');
        option.className = 'autocomplete-item';
        option.id = `suggestion-${index}`;
        option.setAttribute('role', 'option');
        option.setAttribute('aria-selected', 'false');
        const number = document.createElement('span');
        number.className = 'autocomplete-number';
        number.textContent = formatNumber(match.id);
        option.append(number, formatPokemonName(match.name));
        option.addEventListener('click', () => choosePokemon(match.id));
        return option;
    }));
    dom.autocompleteList.classList.remove('hidden');
    dom.input.setAttribute('aria-expanded', 'true');
};

const moveOption = (step) => {
    const options = [...dom.autocompleteList.children];
    if (!options.length) return;
    activeOption = activeOption === -1 && step < 0
        ? options.length - 1
        : (activeOption + step + options.length) % options.length;
    options.forEach((option, index) => {
        option.classList.toggle('autocomplete-active', index === activeOption);
        option.setAttribute('aria-selected', String(index === activeOption));
    });
    options[activeOption].scrollIntoView({ block: 'nearest' });
    dom.input.setAttribute('aria-activedescendant', options[activeOption].id);
};

const debouncedSuggestions = debounce(updateSuggestions, 120);
dom.input.addEventListener('input', () => {
    updateSuggestions.cancelled = false;
    debouncedSuggestions();
});

dom.input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        moveOption(event.key === 'ArrowDown' ? 1 : -1);
    } else if (event.key === 'Enter' && activeOption > -1) {
        event.preventDefault();
        dom.autocompleteList.children[activeOption]?.click();
    } else if (event.key === 'Escape' && dom.autocompleteList.children.length) {
        event.preventDefault(); // Fecha a lista sem apagar o que foi digitado
        closeSuggestions();
    }
});

dom.form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const text = dom.input.value.trim();
    if (!text) return;
    await namesReady;
    let id = resolveQuery(allPokemonNames, text);
    if (!id && !/^#?\d+$/.test(text)) {
        await remoteNamesReady;
        id = resolveQuery(allPokemonNames, text);
    }
    if (id) {
        choosePokemon(id);
    } else {
        closeSuggestions();
        dom.input.select();
        showToast(t('notFound', { text, max: MAX_POKEMON }));
    }
});

document.addEventListener('click', (event) => {
    if (!event.target.closest('.search-input-wrapper')) closeSuggestions();
});

/* ---------- Galeria ---------- */

const createGridCard = (id) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'grid-card';
    card.dataset.id = id;

    const number = document.createElement('span');
    number.className = 'grid-card-id';
    number.textContent = `${formatNumber(id)}${state.favoriteList.includes(id) ? ' ❤️' : ''}`;

    const image = document.createElement('img');
    image.crossOrigin = 'anonymous';
    image.loading = 'lazy';
    image.width = 72;
    image.height = 72;
    image.alt = '';
    image.addEventListener('error', () => { image.src = './images/miss.png'; }, { once: true });
    image.src = defaultSprite(id);

    const name = document.createElement('span');
    name.className = 'grid-card-name';
    name.textContent = formatPokemonName(nameOf(id) || '???');

    card.append(number, image, name);
    return card;
};

const renderGrid = () => {
    const { offset, limit, region } = generationsConfig[state.currentGenId];
    const onlyFavorites = dom.gridFavorites.checked;
    const ids = onlyFavorites
        ? [...state.favoriteList].sort((a, b) => a - b)
        : Array.from({ length: limit - offset }, (_, i) => offset + 1 + i);
    const query = normalizeQuery(dom.gridFilter.value);
    const visible = ids.filter(id => (nameOf(id) || '').includes(query) || String(id) === query);

    dom.gridTitle.textContent = onlyFavorites ? t('favorites') : `${t('gallery')} · ${region}`;
    if (visible.length) {
        dom.gridContainer.replaceChildren(...visible.map(createGridCard));
    } else {
        const empty = document.createElement('p');
        empty.className = 'empty';
        empty.textContent = onlyFavorites && !ids.length
            ? t('noFavorites')
            : t('noFilterResults');
        dom.gridContainer.replaceChildren(empty);
    }
    dom.gridContainer.scrollTop = 0;
};

dom.btnOpenGrid.addEventListener('click', async () => {
    await namesReady;
    dom.gridFilter.value = '';
    renderGrid();
    dom.gridModal.showModal();
    remoteNamesReady.then(() => {
        if (dom.gridModal.open && state.currentGenId > 7) renderGrid();
    });
});

dom.gridFilter.addEventListener('input', debounce(renderGrid, 120));
dom.gridFavorites.addEventListener('change', renderGrid);
dom.btnCloseGrid.addEventListener('click', () => dom.gridModal.close());

dom.gridContainer.addEventListener('click', (event) => {
    const card = event.target.closest('.grid-card');
    if (!card) return;
    dom.gridModal.close();
    renderPokemon(card.dataset.id);
});

/* ---------- Detalhes de golpes e habilidades ---------- */

dom.card.addEventListener('click', (event) => {
    const button = event.target.closest('[data-detail]');
    if (button) showDetails(button.dataset.detail, button.dataset.name);
});
dom.btnCloseDetail.addEventListener('click', () => dom.detailModal.close());

// Navegadores sem suporte a closedby="any" (Safari): fecha ao clicar fora.
if (!('closedBy' in HTMLDialogElement.prototype)) {
    [dom.gridModal, dom.detailModal].forEach(dialog => dialog.addEventListener('click', (event) => {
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
    touchStart = event.touches.length === 1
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

const idFromHash = () => {
    const id = Number(location.hash.slice(1));
    return Number.isInteger(id) && id >= 1 && id <= MAX_POKEMON ? id : null;
};

window.addEventListener('hashchange', () => {
    const id = idFromHash();
    if (id && id !== state.searchPokemon) renderPokemon(id);
});

updateInterfaceLanguage();
// O navegador bloqueia áudio antes do primeiro clique, então a abertura é silenciosa.
state.searchPokemon = idFromHash() || state.searchPokemon;
renderPokemon(state.searchPokemon, { sound: false });

// Inclinação 3D: só com mouse, em telas maiores e sem redução de movimento.
const tiltQuery = window.matchMedia(
    '(hover: hover) and (pointer: fine) and (min-width: 768px) and (prefers-reduced-motion: no-preference)'
);
const updateCardTilt = () => {
    if (typeof VanillaTilt === 'undefined') return;
    if (tiltQuery.matches && !dom.card.vanillaTilt) {
        VanillaTilt.init(dom.card, { max: 2, speed: 400, glare: true, 'max-glare': 0.12 });
    } else if (!tiltQuery.matches) {
        dom.card.vanillaTilt?.destroy();
    }
};
updateCardTilt();
tiltQuery.addEventListener('change', updateCardTilt);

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

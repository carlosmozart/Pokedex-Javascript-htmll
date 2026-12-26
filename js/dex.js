import { getLocale, t, typeName } from './i18n.js';
import { state } from './state.js';
import { dom, renderPokemon, STAT_MAX } from './ui.js';
import { displayName, formatNumber, getSpriteCandidates, setSprite } from './utils.js';

/* Leitor animado: abre, liga a tela, escreve a descrição e lê em voz alta. */

const $ = (selector) => document.querySelector(selector);
const modal = $('#dex-modal');
const device = modal.querySelector('.dex');
const nameLabel = modal.querySelector('.dex-name');
const facts = modal.querySelector('.dex-facts');
const typed = modal.querySelector('.dex-typed');
const spoken = $('#dex-spoken'); // Texto completo para leitores de tela
const btnPrev = $('#dex-prev');
const btnNext = $('#dex-next');

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const wait = (ms) => new Promise(resolve => setTimeout(resolve, reducedMotion.matches ? 0 : ms));

// Cada abertura, troca ou fechamento ganha um número; etapas antigas param sozinhas.
let run = 0;
let typing = null;
let audio = null;

const beep = (notes) => {
    if (!state.autoCry) return;
    try {
        audio ??= new AudioContext();
        notes.forEach((frequency, index) => {
            const start = audio.currentTime + index * 0.11;
            const oscillator = audio.createOscillator();
            const volume = audio.createGain();
            oscillator.type = 'square';
            oscillator.frequency.value = frequency;
            volume.gain.setValueAtTime(0.04, start);
            volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.1);
            oscillator.connect(volume).connect(audio.destination);
            oscillator.start(start);
            oscillator.stop(start + 0.1);
        });
    } catch (error) {
        // Sem suporte a áudio: a animação segue em silêncio.
    }
};

const silence = () => {
    clearInterval(typing);
    window.speechSynthesis?.cancel();
    delete modal.dataset.talking;
};

const typeText = (text) => {
    clearInterval(typing);
    if (reducedMotion.matches) {
        typed.textContent = text;
        return;
    }
    let length = 0;
    typed.textContent = '';
    typing = setInterval(() => {
        typed.textContent = text.slice(0, ++length);
        typed.parentElement.scrollTop = typed.parentElement.scrollHeight;
        if (length >= text.length) clearInterval(typing);
    }, 35);
};

const currentTypes = () => state.currentPokemonData.types.map(entry => typeName(entry.type.name)).join(' / ');

const speak = () => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(t('dexSpeech', {
        name: dom.pokemonName.textContent,
        category: dom.pokemonCategory.textContent,
        types: currentTypes(),
        text: dom.pokemonDesc.textContent
    }));
    utterance.lang = getLocale();
    utterance.rate = 1;
    utterance.pitch = 0.5; // Voz grave e reta, de aparelho
    const thisRun = run;
    const stop = () => { if (thisRun === run) delete modal.dataset.talking; };
    utterance.addEventListener('start', () => { if (thisRun === run) modal.dataset.talking = ''; });
    utterance.addEventListener('end', stop);
    utterance.addEventListener('error', stop);
    window.speechSynthesis.speak(utterance);
};

const showPokemon = () => {
    const data = state.currentPokemonData;
    const number = document.createElement('small');
    number.textContent = formatNumber(data.id);
    nameLabel.replaceChildren(displayName(data), number);
    facts.textContent = `${currentTypes()} · ${dom.pokemonHeight.textContent} · ${dom.pokemonWeight.textContent}`;
    // O sprite 3D é animado; se faltar, setSprite usa a imagem parada.
    setSprite(modal.querySelector('.dex-picture img'),
        getSpriteCandidates(data.spriteId || data.id, { shiny: state.isShiny, mode: '3d' }));
    modal.querySelectorAll('.dex-stats i').forEach((bar, index) => {
        bar.style.transform = `scaleX(${Math.min(1, data.stats[index].base_stat / STAT_MAX)})`;
    });
    btnPrev.disabled = dom.btnPrev.disabled;
    btnNext.disabled = dom.btnNext.disabled;
    device.dataset.state = 'ready';
    typeText(dom.pokemonDesc.textContent);
    spoken.textContent = `${displayName(data)}. ${facts.textContent}. ${dom.pokemonDesc.textContent}`;
    if (state.autoCry) speak();
};

// Fechada > aberta > tela ligando. Devolve false se algo interrompeu no caminho.
const powerOn = async (mode) => {
    const thisRun = ++run;
    modal.dataset.mode = mode;
    delete modal.dataset.leaving;
    device.dataset.state = 'closed';
    [typed, facts, nameLabel, spoken].forEach(element => { element.textContent = ''; });
    modal.showModal();
    await wait(550);
    if (thisRun !== run) return false;
    device.dataset.state = 'open';
    if (mode === 'use') beep([660, 880]);
    await wait(800);
    if (thisRun !== run) return false;
    device.dataset.state = 'on';
    if (mode === 'use') beep([880, 1175, 1568]);
    await wait(700);
    return thisRun === run;
};

const openDex = async () => {
    if (!state.currentPokemonData || modal.open) return;
    if (await powerOn('use')) showPokemon();
};

const closeDex = async () => {
    const thisRun = ++run;
    silence();
    if (modal.dataset.mode === 'use') {
        device.dataset.state = 'closed';
        await wait(750);
    }
    if (thisRun !== run) return;
    modal.dataset.leaving = '';
    await wait(420);
    if (thisRun === run) modal.close();
};

const changePokemon = async (step) => {
    if (device.dataset.state !== 'ready' || (step < 0 ? btnPrev : btnNext).disabled) return;
    const thisRun = ++run;
    silence();
    typed.textContent = '';
    device.dataset.state = 'on';
    beep([988]);
    await Promise.all([renderPokemon(state.searchPokemon + step, { sound: false }), wait(350)]);
    if (thisRun === run) showPokemon();
};

export const setupDex = () => {
    $('#btn-dex').addEventListener('click', openDex);
    $('#dex-close').addEventListener('click', closeDex);
    btnPrev.addEventListener('click', () => changePokemon(-1));
    btnNext.addEventListener('click', () => changePokemon(1));
    $('#dex-voice').addEventListener('click', () => {
        if (device.dataset.state !== 'ready') return;
        if ('talking' in modal.dataset) silence();
        else speak();
    });
    modal.addEventListener('click', (event) => {
        // Um toque pula a abertura; depois, só o toque fora do aparelho fecha.
        if (modal.dataset.mode === 'intro' || event.target === modal) closeDex();
    });
    modal.addEventListener('keydown', (event) => {
        if (modal.dataset.mode === 'intro') closeDex();
        else if (event.key === 'ArrowLeft') changePokemon(-1);
        else if (event.key === 'ArrowRight') changePokemon(1);
    });
    modal.addEventListener('cancel', (event) => { // Esc ou "voltar" do Android
        event.preventDefault();
        closeDex();
    });
    modal.addEventListener('close', () => {
        run++;
        silence();
    });
};

// Abertura curta, uma vez por visita. js/theme.js decide se ela deve tocar.
export const playIntro = async () => {
    const root = document.documentElement;
    if (!('intro' in root.dataset)) return;
    const opening = powerOn('intro');
    delete root.dataset.intro; // O aparelho já cobre a página
    if (await opening) closeDex();
};

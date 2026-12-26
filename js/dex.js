import { getLocale, t, typeName } from './i18n.js';
import { state } from './state.js';
import { dom, showToast } from './ui.js';

/* O aparelho: abertura animada ao entrar no site e leitura em voz alta. */

const modal = document.querySelector('#dex-modal');
const device = modal.querySelector('.dex');
const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));

/* ---------- Leitura ---------- */

let audio = null;
let current = null; // Guardar a fala evita que o navegador a descarte no meio
let timer = null;

const beep = (notes) => {
    try {
        audio ??= new AudioContext();
        audio.resume(); // No celular, o áudio começa pausado até um toque
        notes.forEach((frequency, index) => {
            const start = audio.currentTime + 0.02 + index * 0.1;
            const oscillator = audio.createOscillator();
            const volume = audio.createGain();
            oscillator.type = 'square';
            oscillator.frequency.value = frequency;
            volume.gain.setValueAtTime(0.18, start);
            volume.gain.exponentialRampToValueAtTime(0.001, start + 0.09);
            oscillator.connect(volume).connect(audio.destination);
            oscillator.start(start);
            oscillator.stop(start + 0.1);
        });
    } catch (error) {
        // Sem suporte a áudio: segue só com a voz.
    }
};

// O Android escreve "pt_BR"; os outros sistemas, "pt-BR".
const findVoice = (locale) => {
    const code = (voice) => voice.lang.replace('_', '-').toLowerCase();
    const voices = window.speechSynthesis.getVoices();
    const wanted = locale.toLowerCase();
    return voices.find(voice => code(voice) === wanted) ||
        voices.find(voice => code(voice).startsWith(wanted.slice(0, 2)));
};

const stopReading = () => {
    clearInterval(timer);
    current = null;
    dom.card.classList.remove('is-reading');
    dom.btnVoice.setAttribute('aria-pressed', 'false');
    window.speechSynthesis.cancel();
};

const startReading = () => {
    const utterance = new SpeechSynthesisUtterance(t('dexSpeech', {
        name: dom.pokemonName.textContent,
        category: dom.pokemonCategory.textContent,
        types: state.currentPokemonData.types.map(entry => typeName(entry.type.name)).join(', '),
        text: dom.pokemonDesc.textContent
    }));
    const voice = findVoice(getLocale());
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang || getLocale();
    utterance.pitch = 0.7; // Voz grave, de aparelho

    let started = false;
    const fail = () => {
        if (current !== utterance) return;
        stopReading();
        showToast(t('voiceFailed'));
    };
    utterance.addEventListener('start', () => { started = true; });
    utterance.addEventListener('end', () => {
        // Terminar sem ter começado também é falha: nada foi falado.
        if (!started) fail();
        else if (current === utterance) stopReading();
    });
    utterance.addEventListener('error', (event) => {
        if (event.error === 'canceled' || event.error === 'interrupted') {
            if (current === utterance) stopReading();
        } else {
            fail();
        }
    });

    current = utterance;
    dom.card.classList.add('is-reading');
    dom.btnVoice.setAttribute('aria-pressed', 'true');
    beep([880, 1175]);
    // Precisa ser chamado dentro do toque: com atraso, o Android pode ignorar a fala.
    window.speechSynthesis.speak(utterance);

    // Nem todo aparelho avisa quando a voz falha ou é interrompida.
    const begin = Date.now();
    timer = setInterval(() => {
        const { speaking, pending } = window.speechSynthesis;
        if (!started && Date.now() - begin > 5000) fail();
        else if (started && !speaking && !pending) stopReading();
    }, 400);
};

export const setupReader = () => {
    // Pede a lista de vozes cedo: no Android ela só chega depois da primeira consulta.
    window.speechSynthesis?.getVoices();
    dom.btnVoice.addEventListener('click', () => {
        if (!state.currentPokemonData) return;
        if (!('speechSynthesis' in window)) showToast(t('noVoice'));
        else if (current) stopReading();
        else startReading();
    });
};

/* ---------- Abertura ---------- */

// Uma vez por visita: o aparelho abre, liga e a página aparece dentro dele.
// js/theme.js decide se ela deve tocar.
export const playIntro = async () => {
    const root = document.documentElement;
    if (!('intro' in root.dataset)) return;

    let leaving = false;
    const leave = async () => {
        if (leaving) return;
        leaving = true;
        modal.dataset.leaving = '';
        await wait(420);
        modal.close();
    };
    // Qualquer toque ou tecla pula.
    modal.addEventListener('click', leave);
    modal.addEventListener('keydown', leave);
    modal.addEventListener('cancel', (event) => {
        event.preventDefault();
        leave();
    });

    modal.showModal();
    delete root.dataset.intro; // O aparelho já cobre a página
    await wait(550);
    if (!leaving) device.dataset.state = 'open';
    await wait(800);
    if (!leaving) device.dataset.state = 'on';
    await wait(700);
    leave();
};

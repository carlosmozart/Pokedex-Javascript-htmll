import { fetchPokemonForm } from './api.js';
import { MAX_POKEMON } from './config.js';
import { t, typeName } from './i18n.js';
import { setupSearch } from './search.js';
import { state } from './state.js';
import { dom, escapeHtml, matchupsHtml, STAT_MAX } from './ui.js';
import { compareStats, displayName, formatNumber, getSpriteCandidates, setSprite } from './utils.js';

let rival = null; // { id, form }. Fica lembrado para comparar o mesmo rival com outros Pokémon
let requestId = 0;

const typesOf = (pokemon) => pokemon.types.map(entry => entry.type.name);

const showMessage = (text) => {
    dom.compareBody.innerHTML = `<p class="empty">${escapeHtml(text)}</p>`;
};

const headHtml = (pokemon) => `
    <div class="compare-head">
        <img class="compare-image" alt="" crossorigin="anonymous">
        <span class="pokemon-number">${formatNumber(pokemon.id)}</span>
        <h3>${escapeHtml(displayName(pokemon))}</h3>
        <div class="compare-types">
            ${typesOf(pokemon).map(type =>
                `<span class="pokemon-type-badge badge-${escapeHtml(type)}">${escapeHtml(typeName(type))}</span>`).join('')}
        </div>
    </div>`;

const statCell = (value, wins, type) => `
    <td class="${wins ? 'stat-wins' : ''}">
        <span class="stat-number">${value}</span>
        <span class="stat-bar"><span style="width: ${Math.min(value / STAT_MAX, 1) * 100}%; background: var(--type-${escapeHtml(type)})"></span></span>
    </td>`;

const statsHtml = (left, right) => {
    const { rows, total } = compareStats(left.stats, right.stats);
    const [leftType] = typesOf(left);
    const [rightType] = typesOf(right);
    return `
        <table class="compare-stats">
            <caption class="section-title">${t('statsLabel')}</caption>
            <thead class="visually-hidden"><tr>
                <th scope="col">${t('tabStats')}</th>
                <th scope="col">${escapeHtml(displayName(left))}</th>
                <th scope="col">${escapeHtml(displayName(right))}</th>
            </tr></thead>
            <tbody>
                ${rows.map(row => `
                    <tr>
                        <th scope="row">${t(row.key)}</th>
                        ${statCell(row.left, row.left > row.right, leftType)}
                        ${statCell(row.right, row.right > row.left, rightType)}
                    </tr>`).join('')}
                <tr class="compare-total">
                    <th scope="row">${t('total')}</th>
                    <td class="${total.left > total.right ? 'stat-wins' : ''}"><span class="stat-number">${total.left}</span></td>
                    <td class="${total.right > total.left ? 'stat-wins' : ''}"><span class="stat-number">${total.right}</span></td>
                </tr>
            </tbody>
        </table>`;
};

const renderComparison = async () => {
    const current = state.currentPokemonData;
    const thisRequest = ++requestId;
    if (!rival) {
        showMessage(t('comparePrompt', { name: displayName(current) }));
        return;
    }
    // Duas formas do mesmo Pokémon podem ser comparadas entre si.
    if (rival.id === current.id && rival.form === (current.form || null)) {
        showMessage(t('compareSame', { name: displayName(current) }));
        return;
    }

    dom.compareBody.innerHTML = '<div class="spinner"></div>';
    const { id, form } = rival;
    const rivalData = await fetchPokemonForm(id, form);
    if (thisRequest !== requestId) return;
    if (!rivalData) {
        showMessage(t('pokemonError', { number: formatNumber(id) }));
        return;
    }

    const pair = [current, rivalData];
    dom.compareBody.innerHTML = `
        <div class="compare-columns">${pair.map(headHtml).join('')}</div>
        ${statsHtml(current, rivalData)}
        <div class="compare-columns">
            ${pair.map(pokemon => `
                <div class="matchups-container" role="group" aria-label="${escapeHtml(displayName(pokemon))}">
                    ${matchupsHtml(typesOf(pokemon))}
                </div>`).join('')}
        </div>`;
    dom.compareBody.querySelectorAll('.compare-image').forEach((image, index) => {
        image.classList.toggle('is-3d', state.spriteMode === '3d');
        setSprite(image, getSpriteCandidates(pair[index].spriteId || pair[index].id, { mode: state.spriteMode, gen: state.currentGenId }));
    });
};

export const setupCompare = () => {
    setupSearch({
        form: dom.compareForm,
        onChoose: (id, form) => {
            rival = { id, form };
            renderComparison();
        },
        // Os avisos aparecem dentro da janela, porque ela cobre o resto da página.
        onNotFound: (text) => {
            requestId++;
            showMessage(t('notFound', { text, max: MAX_POKEMON }));
        }
    });
    dom.btnCompare.addEventListener('click', () => {
        if (!state.currentPokemonData) return;
        dom.compareModal.showModal();
        dom.compareModal.scrollTop = 0;
        renderComparison();
    });
    dom.btnCloseCompare.addEventListener('click', () => dom.compareModal.close());
};

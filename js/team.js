import { allForms, fetchAllTypes, namesReady, nameOf, remoteNamesReady } from './api.js';
import { MAX_POKEMON } from './config.js';
import { t, typeName } from './i18n.js';
import { setupSearch } from './search.js';
import { saveTeam, state, TEAM_SIZE } from './state.js';
import { dom, escapeHtml, renderPokemon } from './ui.js';
import { defaultSprite, displayName, formatNumber, teamMatchups } from './utils.js';

let typesById = {};

const isSame = (a, b) => a.id === b.id && (a.form || null) === (b.form || null);

// Junta o que está salvo ({ id, form }) com nome, tipos e imagem.
const describeMember = ({ id, form }) => {
    const entry = form && allForms.find(item => isSame(item, { id, form }));
    return {
        id,
        form: entry ? form : null,
        name: nameOf(id) || `pokémon ${id}`,
        types: (entry ? entry.types : typesById[id]) || [],
        sprite: defaultSprite(entry ? entry.spriteId : id)
    };
};

const memberHtml = (member, index) => {
    const name = escapeHtml(displayName(member));
    return `
        <li class="team-member">
            <button type="button" class="team-open" data-open="${index}">
                <img src="${member.sprite}" alt="" width="72" height="72" crossorigin="anonymous">
                <span class="team-name">${name}</span>
                <span class="team-types">${member.types.map(type =>
                    `<span class="pokemon-type-badge badge-${escapeHtml(type)}">${escapeHtml(typeName(type))}</span>`).join('')}</span>
            </button>
            <button type="button" class="btn-icon team-remove" data-remove="${index}" aria-label="${escapeHtml(t('teamRemove', { name: displayName(member) }))}">✕</button>
        </li>`;
};

const summaryHtml = (members) => {
    const rows = teamMatchups(members.map(member => member.types));
    const exposed = rows.filter(row => row.weak > row.resist + row.immune);
    const cell = (count) => `<td class="${count ? '' : 'is-zero'}">${count}</td>`;
    const alert = exposed.length
        ? `<ul class="matchup-list" role="list">${exposed.map(row => `
            <li class="matchup-item badge-${row.type}">${escapeHtml(typeName(row.type))} <span class="matchup-mult">${row.weak}/${members.length}</span></li>`).join('')}
           </ul>`
        : `<p>${t('teamBalanced')}</p>`;
    return `
        <section>
            <h3 class="section-title">${t('teamExposed')}</h3>
            <p class="team-hint">${t('teamExposedHint')}</p>
            ${alert}
        </section>
        <table class="team-table">
            <caption class="section-title">${t('teamByType')}</caption>
            <thead><tr>
                <th scope="col">${t('teamAttack')}</th>
                <th scope="col">${t('teamWeak')}</th>
                <th scope="col">${t('teamResist')}</th>
                <th scope="col">${t('teamImmune')}</th>
            </tr></thead>
            <tbody>${rows.map(row => `
                <tr class="${row.weak > row.resist + row.immune ? 'is-exposed' : ''}">
                    <th scope="row"><span class="pokemon-type-badge badge-${row.type}">${escapeHtml(typeName(row.type))}</span></th>
                    ${cell(row.weak)}${cell(row.resist)}${cell(row.immune)}
                </tr>`).join('')}
            </tbody>
        </table>`;
};

const renderTeam = (message = '') => {
    const members = state.team.map(describeMember);
    const current = state.currentPokemonData;
    const full = members.length >= TEAM_SIZE;
    const canAdd = current && !full && !state.team.some(member => isSame(member, current));

    dom.teamCount.textContent = `${members.length}/${TEAM_SIZE}`;
    dom.teamMessage.textContent = message;
    dom.btnTeamAdd.hidden = !canAdd;
    if (canAdd) dom.btnTeamAdd.textContent = t('teamAddCurrent', { name: displayName(current) });
    dom.teamBody.innerHTML = members.length
        ? `<ul class="team-members" role="list">${members.map(memberHtml).join('')}</ul>${summaryHtml(members)}`
        : `<p class="empty">${t('teamEmpty')}</p>`;
};

const addMember = (id, form = null) => {
    const member = { id: Number(id), form: form || null };
    const name = displayName(describeMember(member));
    if (state.team.some(other => isSame(other, member))) {
        renderTeam(t('teamRepeated', { name }));
    } else if (state.team.length >= TEAM_SIZE) {
        renderTeam(t('teamFull', { max: TEAM_SIZE }));
    } else {
        saveTeam([...state.team, member]);
        renderTeam(t('teamAdded', { name }));
    }
};

export const setupTeam = () => {
    setupSearch({
        form: dom.teamForm,
        onChoose: addMember,
        onNotFound: (text) => renderTeam(t('notFound', { text, max: MAX_POKEMON }))
    });

    dom.btnTeam.addEventListener('click', async () => {
        [typesById] = await Promise.all([fetchAllTypes(), namesReady]);
        renderTeam();
        if (!dom.teamModal.open) dom.teamModal.showModal();
        dom.teamModal.scrollTop = 0;
        // Os nomes a partir de #808 chegam depois; sem eles, apareceria só o número.
        if (state.team.some(({ id }) => !nameOf(id))) {
            remoteNamesReady.then(() => { if (dom.teamModal.open) renderTeam(); });
        }
    });

    dom.btnTeamAdd.addEventListener('click', () => {
        const { id, form } = state.currentPokemonData;
        addMember(id, form);
        dom.btnCloseTeam.focus(); // O botão some depois de adicionar
    });

    dom.teamBody.addEventListener('click', (event) => {
        const { open, remove } = event.target.closest('button')?.dataset || {};
        if (open !== undefined) {
            const { id, form } = state.team[open];
            dom.teamModal.close();
            renderPokemon(id, { form });
        } else if (remove !== undefined) {
            const name = displayName(describeMember(state.team[remove]));
            saveTeam(state.team.filter((_, index) => index !== Number(remove)));
            renderTeam(t('teamRemoved', { name }));
            (dom.teamBody.querySelector('.team-remove') || dom.btnCloseTeam).focus();
        }
    });

    dom.btnCloseTeam.addEventListener('click', () => dom.teamModal.close());
};

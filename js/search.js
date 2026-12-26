import { allForms, allPokemonNames, namesReady, remoteNamesReady } from './api.js';
import { debounce, displayName, formatNumber, resolveSearch, searchAll } from './utils.js';

// Liga um campo de busca com sugestões. Usado no topo da página e na comparação.
export const setupSearch = ({ form, onChoose, onNotFound }) => {
    const input = form.querySelector('.input-search');
    const list = form.querySelector('.autocomplete-list');
    let activeOption = -1;
    let paused = false; // Evita que um debounce atrasado reabra a lista após a escolha

    const close = () => {
        activeOption = -1;
        list.classList.add('hidden');
        list.replaceChildren();
        input.setAttribute('aria-expanded', 'false');
        input.removeAttribute('aria-activedescendant');
    };

    const choose = ({ id, form = null }) => {
        paused = true;
        close();
        input.value = '';
        input.blur(); // Fecha o teclado do celular e libera as setas para navegar
        onChoose(id, form);
    };

    const createOption = (match, index) => {
        const option = document.createElement('li');
        option.className = 'autocomplete-item';
        option.id = `${list.id}-${index}`;
        option.setAttribute('role', 'option');
        option.setAttribute('aria-selected', 'false');
        const number = document.createElement('span');
        number.className = 'autocomplete-number';
        number.textContent = formatNumber(match.id);
        option.append(number, displayName(match));
        option.addEventListener('click', () => choose(match));
        return option;
    };

    const update = debounce(() => {
        if (paused) return;
        const matches = searchAll(allPokemonNames, allForms, input.value);
        close();
        if (!matches.length) return;
        list.append(...matches.map(createOption));
        list.classList.remove('hidden');
        input.setAttribute('aria-expanded', 'true');
    }, 120);

    const move = (step) => {
        const options = [...list.children];
        if (!options.length) return;
        activeOption = activeOption === -1 && step < 0
            ? options.length - 1
            : (activeOption + step + options.length) % options.length;
        options.forEach((option, index) => {
            option.classList.toggle('autocomplete-active', index === activeOption);
            option.setAttribute('aria-selected', String(index === activeOption));
        });
        options[activeOption].scrollIntoView({ block: 'nearest' });
        input.setAttribute('aria-activedescendant', options[activeOption].id);
    };

    input.addEventListener('input', () => {
        paused = false;
        update();
    });

    input.addEventListener('keydown', (event) => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            move(event.key === 'ArrowDown' ? 1 : -1);
        } else if (event.key === 'Enter' && activeOption > -1) {
            event.preventDefault();
            list.children[activeOption]?.click();
        } else if (event.key === 'Escape' && list.children.length) {
            event.preventDefault(); // Fecha a lista sem apagar o texto nem fechar a janela
            close();
        }
    });

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const text = input.value.trim();
        if (!text) return;
        await namesReady;
        let found = resolveSearch(allPokemonNames, allForms, text);
        if (!found && !/^#?\d+$/.test(text)) {
            await remoteNamesReady;
            found = resolveSearch(allPokemonNames, allForms, text);
        }
        if (found) {
            choose(found);
        } else {
            paused = true;
            close();
            input.select();
            onNotFound(text);
        }
    });

    document.addEventListener('click', (event) => {
        if (!form.contains(event.target)) close();
    });
};

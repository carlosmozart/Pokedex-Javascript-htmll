// Cada geração vai de offset + 1 até limit na Pokédex Nacional.
export const generationsConfig = {
    1: { offset: 0, limit: 151, region: 'Kanto' },
    2: { offset: 151, limit: 251, region: 'Johto' },
    3: { offset: 251, limit: 386, region: 'Hoenn' },
    4: { offset: 386, limit: 493, region: 'Sinnoh' },
    5: { offset: 493, limit: 649, region: 'Unova' },
    6: { offset: 649, limit: 721, region: 'Kalos' },
    7: { offset: 721, limit: 809, region: 'Alola' },
    8: { offset: 809, limit: 905, region: 'Galar / Hisui' },
    9: { offset: 905, limit: 1025, region: 'Paldea' }
};

export const MAX_POKEMON = 1025;

// Último Pokémon com arquivo próprio em data/ (Meltan e Melmetal vêm da PokéAPI).
export const MAX_LOCAL_POKEMON = 807;

export const typeTranslations = {
    normal: "Normal", fire: "Fogo", water: "Água", electric: "Elétrico",
    grass: "Grama", ice: "Gelo", fighting: "Lutador", poison: "Venenoso",
    ground: "Terrestre", flying: "Voador", psychic: "Psíquico", bug: "Inseto",
    rock: "Pedra", ghost: "Fantasma", dragon: "Dragão", dark: "Sombrio",
    steel: "Metal", fairy: "Fada"
};

// Dano recebido por cada tipo defensor (tabela atual, geração VI em diante).
// Fica local para que a aba de fraquezas funcione sem internet.
export const typeDefenses = {
    normal: { weak: ['fighting'], resist: [], immune: ['ghost'] },
    fire: { weak: ['water', 'ground', 'rock'], resist: ['fire', 'grass', 'ice', 'bug', 'steel', 'fairy'], immune: [] },
    water: { weak: ['electric', 'grass'], resist: ['fire', 'water', 'ice', 'steel'], immune: [] },
    electric: { weak: ['ground'], resist: ['electric', 'flying', 'steel'], immune: [] },
    grass: { weak: ['fire', 'ice', 'poison', 'flying', 'bug'], resist: ['water', 'electric', 'grass', 'ground'], immune: [] },
    ice: { weak: ['fire', 'fighting', 'rock', 'steel'], resist: ['ice'], immune: [] },
    fighting: { weak: ['flying', 'psychic', 'fairy'], resist: ['bug', 'rock', 'dark'], immune: [] },
    poison: { weak: ['ground', 'psychic'], resist: ['grass', 'fighting', 'poison', 'bug', 'fairy'], immune: [] },
    ground: { weak: ['water', 'grass', 'ice'], resist: ['poison', 'rock'], immune: ['electric'] },
    flying: { weak: ['electric', 'ice', 'rock'], resist: ['grass', 'fighting', 'bug'], immune: ['ground'] },
    psychic: { weak: ['bug', 'ghost', 'dark'], resist: ['fighting', 'psychic'], immune: [] },
    bug: { weak: ['fire', 'flying', 'rock'], resist: ['grass', 'fighting', 'ground'], immune: [] },
    rock: { weak: ['water', 'grass', 'fighting', 'ground', 'steel'], resist: ['normal', 'fire', 'poison', 'flying'], immune: [] },
    ghost: { weak: ['ghost', 'dark'], resist: ['poison', 'bug'], immune: ['normal', 'fighting'] },
    dragon: { weak: ['ice', 'dragon', 'fairy'], resist: ['fire', 'water', 'electric', 'grass'], immune: [] },
    dark: { weak: ['fighting', 'bug', 'fairy'], resist: ['ghost', 'dark'], immune: ['psychic'] },
    steel: { weak: ['fire', 'fighting', 'ground'], resist: ['normal', 'grass', 'ice', 'flying', 'psychic', 'bug', 'rock', 'dragon', 'steel', 'fairy'], immune: ['poison'] },
    fairy: { weak: ['poison', 'steel'], resist: ['fighting', 'bug', 'dark'], immune: ['dragon'] }
};

export const itemTranslations = {
    'water-stone': 'Pedra da Água', 'fire-stone': 'Pedra do Fogo', 'thunder-stone': 'Pedra do Trovão',
    'leaf-stone': 'Pedra da Folha', 'moon-stone': 'Pedra da Lua', 'sun-stone': 'Pedra do Sol',
    'shiny-stone': 'Pedra do Brilho', 'dusk-stone': 'Pedra do Crepúsculo',
    'dawn-stone': 'Pedra da Alvorada', 'ice-stone': 'Pedra do Gelo'
};

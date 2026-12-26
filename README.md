# Pokédex JavaScript

Uma Pokédex web feita com HTML, CSS e JavaScript usando módulos ES6. O projeto combina dados locais traduzidos das gerações 3–7 com a PokéAPI para oferecer busca, sprites por geração, descrições, evoluções, golpes, favoritos, áudio e suporte a instalação como PWA.

## Funcionalidades

- Busca por nome (parcial, com ou sem acento) ou número, com sugestões navegáveis pelo teclado.
- Modo clássico com sprites correspondentes à geração selecionada.
- Modo 3D, sprites shiny, áudio e leitura por voz.
- Dados locais traduzidos para as gerações 3–7.
- Cache e suporte offline para a interface e dados JSON locais.
- Galeria por geração, com filtro por nome e tipo e lista de favoritos salvos no navegador.
- Link direto para cada Pokémon (por exemplo, `#25`).
- Som automático que pode ser desligado.
- Estatísticas, fraquezas, evoluções e golpes.
- Comparação de dois Pokémon lado a lado, com status e fraquezas.
- Equipe de até 6 Pokémon, salva no navegador, com as fraquezas somadas.
- A página é o próprio aparelho: abre ao entrar no site e lê o Pokémon em voz alta.
- Busca, galeria e comparação também encontram as formas, como "Meowth de Galar".
- Página própria para cada forma regional, com tipos, status, habilidades e golpes.
- Evoluções das formas de Alola, Galar, Hisui e Paldea.
- Locais de captura por jogo nas gerações 1–8, com método, nível e chance.
- Descrição, tipo, poder, precisão e PP ao tocar em um golpe, e descrição das habilidades.
- Interface em português, espanhol e inglês.
- Tema claro/escuro e layout responsivo.

## Desenvolvimento

O código principal está organizado em módulos:

- `js/api.js`: carregamento, adaptação e cache de dados;
- `js/state.js`: estado persistente da aplicação;
- `js/ui.js`: renderização da interface;
- `js/utils.js`: sprites, áudio e utilitários;
- `js/config.js`: gerações, tipos e tabela de fraquezas;
- `js/i18n.js`: textos da interface nos três idiomas;
- `js/search.js`: campo de busca com sugestões;
- `js/dex.js` e `css/dex.css`: aparelho, abertura e leitura em voz alta;
- `js/compare.js`: comparação de dois Pokémon;
- `js/team.js`: equipe e soma das fraquezas;
- `js/locations.js`: organiza os locais de captura;
- `js/theme.js`: aplica o tema antes de a página aparecer;
- `js/main.js`: eventos e inicialização;
- `data/`: base local por geração;
- `test/`: testes automatizados.

Para validar o projeto:

```bash
npm test
npm run check
```

O GitHub roda os dois comandos a cada envio, pelo arquivo `.github/workflows/testes.yml`.

Para abrir localmente é preciso um servidor HTTP, porque módulos ES6 não carregam por `file://`:

```bash
python -m http.server 8000
```

O modo offline depende do Service Worker. A interface é salva na primeira visita e os dados das gerações 3–7 são baixados em segundo plano logo depois, exceto quando o navegador está em economia de dados. Os sprites ficam disponíveis offline depois de vistos; os sons precisam de internet. As gerações 8 e 9 e as descrições em espanhol dependem da PokéAPI.

## Demonstração

[Acessar a Pokédex](https://carlosmozart.github.io/Pokedex-Javascript-htmll/)

---

Versão atual: **3.0**.


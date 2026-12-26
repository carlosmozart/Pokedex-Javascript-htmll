const CACHE_NAME = 'pokedex-cache-v3';
const APP_SHELL = [
    './index.html',
    './css/style.css',
    './css/dex.css',
    './js/theme.js',
    './js/main.js',
    './js/api.js',
    './js/ui.js',
    './js/config.js',
    './js/i18n.js',
    './js/search.js',
    './js/compare.js',
    './js/team.js',
    './js/dex.js',
    './js/locations.js',
    './js/state.js',
    './js/utils.js',
    './manifest.json',
    './images/miss.png',
    './favicons/favicon-16x16.png',
    './data/shared/form-evolutions.json',
    './data/shared/forms.json',
    './data/shared/locations-extra.json',
    './data/shared/types-extra.json',
    './data/gen7/pokedex.json',
    './data/gen7/i18n/pt.json',
    './data/gen7/pokemon/1.json'
];

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(APP_SHELL.map(url => new Request(url, { cache: 'no-cache' }))))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(names => Promise.all(names.filter(name => name !== CACHE_NAME).map(name => caches.delete(name))))
            .then(() => self.clients.claim())
    );
});

/* ---------- Base completa para uso offline ---------- */

const listOfflineData = manifest => Object.values(manifest.geracoes || {})
    .flatMap(generation => Object.values(generation))
    .flatMap(section => Object.entries(section.arquivos || {}))
    .flatMap(([directory, files]) => files.map(file => `./${directory}/${file}`))
    // O app só usa estes JSON; mapas, guias e ginásios ficam de fora.
    .filter(url => /\/(pokemon\/\d+|i18n\/(pt|en))\.json$/.test(url));

// Golpes e habilidades não constam do manifesto offline.
const DETAIL_FILES = [3, 4, 5, 6, 7]
    .flatMap(gen => [`./data/gen${gen}/moves.json`, `./data/gen${gen}/abilities.json`]);

const cacheOfflineData = async () => {
    const cache = await caches.open(CACHE_NAME);
    const response = await fetch('./data/shared/offline-manifest.json');
    if (!response.ok) return;
    const saved = new Set((await cache.keys()).map(request => request.url));
    const pending = [...DETAIL_FILES, ...listOfflineData(await response.json())]
        .filter(url => !saved.has(new URL(url, self.location).href));

    // Em lotes pequenos. Se a conexão cair, para na hora: insistir encheria a fila
    // do navegador e travaria a página. A próxima visita continua daqui.
    for (let i = 0; i < pending.length; i += 20) {
        await Promise.all(pending.slice(i, i + 20).map(async url => {
            const response = await fetch(url); // Sem conexão, o erro encerra o download
            if (response.ok) await cache.put(url, response);
        }));
    }
};

let offlineDownload = null;
self.addEventListener('message', event => {
    if (event.data !== 'cache-offline-data') return;
    offlineDownload ??= cacheOfflineData().catch(() => {}).finally(() => { offlineDownload = null; });
    event.waitUntil(offlineDownload);
});

/* ---------- Requisições ---------- */

const save = (request, response) => {
    if (response.ok && response.status === 200) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(request, copy)).catch(() => {});
    }
    return response;
};

const cacheFirst = async request =>
    (await caches.match(request)) || save(request, await fetch(request));

// Garante que HTML, CSS e JS novos cheguem ao usuário sem trocar CACHE_NAME.
// O app tem uma página só, então todos os endereços dela usam a mesma entrada do cache.
// Guardar uma cópia por endereço (./, ./index.html, ./?x=1) deixaria HTML velho
// ser aberto offline junto com JS novo.
// 'no-cache' confere cada arquivo com o servidor: sem isso, o navegador podia usar
// por até 10 minutos um JS antigo junto com os novos, e o app não iniciava.
const networkFirst = async (request, isAppFile) => {
    const isAppPage = request.mode === 'navigate' && /\/(index\.html)?$/.test(new URL(request.url).pathname);
    const key = isAppPage ? './index.html' : request;
    const network = (isAppFile ? fetch(request.url, { cache: 'no-cache' }) : fetch(request))
        .then(response => save(key, response));
    // Rede lenta demais: depois de 4 segundos, usa a cópia salva, se houver.
    const slow = new Promise(resolve => setTimeout(resolve, 4000)).then(() => caches.match(key));
    try {
        return (await Promise.race([network, slow])) || (await network);
    } catch (error) {
        return (await caches.match(key)) || Response.error();
    }
};

self.addEventListener('fetch', event => {
    const { request } = event;
    if (request.method !== 'GET' || request.headers.has('range')) return;
    const url = new URL(request.url);
    if (!url.protocol.startsWith('http')) return;

    const isAppFile = url.origin === self.location.origin && !url.pathname.includes('/data/');
    const isApi = url.hostname === 'pokeapi.co';
    event.respondWith(isAppFile || isApi ? networkFirst(request, isAppFile) : cacheFirst(request));
});

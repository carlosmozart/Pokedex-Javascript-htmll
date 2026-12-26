// Carregado no <head>, antes do CSS, para a página não piscar no tema errado.
(function () {
    var theme = null;
    try { theme = localStorage.getItem('pokedex-theme'); } catch (e) {}
    if (theme !== 'dark' && theme !== 'light') {
        theme = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    }
    document.documentElement.setAttribute('data-theme', theme);

    // Fonte do Google: inserida por aqui, ela não segura a página quando a rede está lenta.
    var font = document.createElement('link');
    font.rel = 'stylesheet';
    font.crossOrigin = 'anonymous';
    font.href = 'https://fonts.googleapis.com/css2?family=Oxanium:wght@400..800&display=swap';
    document.head.appendChild(font);

    // Abertura animada: só para quem aceita animações.
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        document.documentElement.setAttribute('data-intro', '');
    }

    // Socorro: logo após uma publicação, arquivos novos e antigos podem se misturar
    // e o app não inicia. Aqui eles são baixados de novo e a página recarrega.
    // js/main.js marca data-ready quando tudo começou bem.
    var recover = function () {
        if (document.documentElement.hasAttribute('data-ready') || !navigator.onLine) return;
        var tries = 0;
        try {
            tries = Number(sessionStorage.getItem('pokedex-recover')) || 0;
            sessionStorage.setItem('pokedex-recover', String(tries + 1));
        } catch (e) { return; }
        if (tries >= 20) return;
        var files = performance.getEntriesByType('resource')
            .map(function (entry) { return entry.name; })
            .filter(function (url) { return url.indexOf(location.origin) === 0 && /\.(js|css)(\?|$)/.test(url); });
        // A primeira tentativa é imediata; as outras esperam o servidor se atualizar.
        setTimeout(function () {
            Promise.all(files.map(function (url) { return fetch(url, { cache: 'reload' }); }))
                .catch(function () {})
                .then(function () { location.reload(); });
        }, tries ? 30000 : 0);
    };
    window.addEventListener('load', function () { setTimeout(recover, 4000); });
})();

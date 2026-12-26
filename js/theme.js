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

    // Abertura animada: uma vez por visita e só para quem aceita animações.
    try {
        if (!sessionStorage.getItem('pokedex-intro') &&
            !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            sessionStorage.setItem('pokedex-intro', 'seen');
            document.documentElement.setAttribute('data-intro', '');
        }
    } catch (e) {}
})();

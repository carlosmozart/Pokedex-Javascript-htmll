// Carregado no <head>, antes do CSS, para a página não piscar no tema errado.
(function () {
    var theme = null;
    try { theme = localStorage.getItem('pokedex-theme'); } catch (e) {}
    if (theme !== 'dark' && theme !== 'light') {
        theme = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    }
    document.documentElement.setAttribute('data-theme', theme);
})();

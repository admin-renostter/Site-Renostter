/* =========================================================
   RENOSTTER — HOME "ETIQUETA"
   Entrada das secoes: cada bloco [data-reveal] sobe em
   sequencia quando entra na tela. Sem JS, ou com movimento
   reduzido, tudo ja aparece pronto (o CSS so esconde sob
   html.js-reveal e prefers-reduced-motion: no-preference).
   ========================================================= */
(function entradaDasSecoes() {
    if (!('IntersectionObserver' in window)) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const alvos = document.querySelectorAll('[data-reveal], .os-output');
    if (!alvos.length) return;

    document.documentElement.classList.add('js-reveal');

    const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            entry.target.classList.add('is-in');
            observer.unobserve(entry.target);
        });
    }, { threshold: 0.15, rootMargin: '0px 0px -8% 0px' });

    alvos.forEach((el) => observer.observe(el));
})();

/* Vídeo de "Trabalhos feitos": só carrega e toca quando a seção aparece na tela
   (economiza dados no celular). Com movimento reduzido fica só a imagem. */
(function videoDosTrabalhos() {
    const video = document.querySelector('.os-work__video');
    if (!video) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (entry.isIntersecting) {
                if (video.preload === 'none') { video.preload = 'auto'; video.load(); }
                const tocar = video.play();
                if (tocar && tocar.catch) tocar.catch(() => {});
            } else {
                video.pause();
            }
        });
    }, { threshold: 0.25 });
    observer.observe(video);
})();

/* ════════════════════════════════════════════════════════════════════
   O FLUTUANTE DO WHATSAPP NAO DISPUTA ESPACO COM UM CTA DE WHATSAPP
   Medido no site no ar: em 390px de largura o botao flutuante cobria
   40x35 pixels do "Pedir orcamento no WhatsApp", justamente sobre a
   palavra WhatsApp. Em 360 e 414 nao acontece, e por isso passou.
   Em vez de empurrar o flutuante para outro canto (onde colidiria com
   outra coisa em outra largura), ele se recolhe enquanto um botao de
   WhatsApp da propria pagina esta visivel, que e quando ele nao serve
   para nada mesmo.
   ════════════════════════════════════════════════════════════════════ */
(function flutuanteNaoAtrapalha() {
    const flutuante = document.querySelector('.floating-whatsapp');
    if (!flutuante || !('IntersectionObserver' in window)) return;

    /* So contam os botoes que fazem parte do conteudo da pagina. Os que
       vivem em elementos fixos ou grudados - a barra de navegacao, o
       widget do chat, o modal de confirmacao - estao sempre na tela, e
       incluir qualquer um deles manteria o flutuante escondido o tempo
       todo, que foi exatamente o que aconteceu na primeira tentativa. */
    const dentroDeAlgoFixo = (el) => {
        for (let n = el; n && n !== document.body; n = n.parentElement) {
            const pos = getComputedStyle(n).position;
            if (pos === 'fixed' || pos === 'sticky') return true;
        }
        return false;
    };

    const ctas = [...document.querySelectorAll('a[href*="wa.me"]:not(.floating-whatsapp)')]
        .filter((c) => !dentroDeAlgoFixo(c));
    if (!ctas.length) return;

    const visiveis = new Set();
    const observador = new IntersectionObserver((entradas) => {
        entradas.forEach((e) => {
            if (e.isIntersecting) visiveis.add(e.target);
            else visiveis.delete(e.target);
        });
        flutuante.classList.toggle('esta-recolhido', visiveis.size > 0);
    }, { threshold: 0.35 });

    ctas.forEach((c) => observador.observe(c));
})();

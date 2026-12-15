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

/* Vídeos de fundo: o do topo e o de "Trabalhos feitos".
   Nenhum dos dois baixa nada antes de aparecer na tela, e os dois param
   quando saem — no celular isso e a diferenca entre gastar 1 MB ou zero,
   e entre a GPU desenhar ou descansar.
   O do topo entra por cima da foto e so fica visivel quando ja tem quadro;
   se o navegador recusar o autoplay, a foto continua la e ninguem ve falha.
   Com movimento reduzido ou economia de dados ligada, nenhum dos dois toca:
   video de fundo em loop e movimento que a pessoa nao pediu. */
(function videosDeFundo() {
    const videos = document.querySelectorAll('.os-hero__video, .os-work__video');
    if (!videos.length || !('IntersectionObserver' in window)) return;

    const con = navigator.connection || {};
    const economizar = con.saveData === true
        || /(^|-)2g$/.test(con.effectiveType || '')
        || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (economizar) return;

    const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            const video = entry.target;
            if (entry.isIntersecting) {
                if (video.preload === 'none') {
                    /* Celular: video vertical, mais leve e com a legenda na faixa livre abaixo do cartao. */
                    const origem = video.querySelector('source');
                    if (origem && video.dataset.srcAndroid && window.matchMedia('(max-width: 760px)').matches) {
                        origem.src = video.dataset.srcAndroid;
                    }
                    video.preload = 'auto';
                    video.load();
                }
                const tocar = video.play();
                if (tocar && tocar.catch) tocar.catch(() => {
                    video.classList.remove('esta-tocando');
                });
            } else {
                video.pause();
            }
        });
    }, { threshold: 0.25 });

    videos.forEach((video) => {
        /* So revela depois que ha quadro: antes disso a foto e que esta a vista. */
        video.addEventListener('playing', () => video.classList.add('esta-tocando'));
        observer.observe(video);
    });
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
        atualizar();
    }, { threshold: 0.35 });

    /* Um botao dentro da etiqueta do topo so conta enquanto ela esta visivel:
       com o cartao esmaecido, o botao esta na tela mas ninguem o ve. */
    function atualizar() {
        const contam = [...visiveis].filter((c) => !c.closest('.os-label.esta-oculta'));
        flutuante.classList.toggle('esta-recolhido', contam.length > 0);
    }
    document.addEventListener('etiqueta-mudou', atualizar);

    ctas.forEach((c) => observador.observe(c));
})();

/* ════════════════════════════════════════════════════════════════════
   A ETIQUETA DO TOPO SO APARECE NO FINAL DO VIDEO
   Enquanto o video toca, o quadro e dele: o cartao esmaece e o video ocupa
   o topo inteiro. Nos ultimos segundos do loop o cartao volta, e some de
   novo quando o video recomeca. Sem video tocando (carregando, economia de
   dados, 2G, autoplay recusado, movimento reduzido) o cartao fica sempre a
   vista, que e o que o fundo de foto parada pede.
   O cartao tambem fica a vista quando a pessoa esta usando ele: cursor em
   cima, foco do teclado dentro, ou toque/clique/tecla na secao (segura por
   12 s). Fora do topo da pagina, ou com a aba em segundo plano, ele nao some.
   ════════════════════════════════════════════════════════════════════ */
(function etiquetaSoNoFinalDoVideo() {
    const secao = document.querySelector('.os-hero');
    const etiqueta = secao && secao.querySelector('.os-label');
    const video = secao && secao.querySelector('.os-hero__video');
    if (!etiqueta || !video) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const FIM = 4.5;       /* segundos finais do video em que o cartao aparece */
    const SEGURAR = 12000; /* ms que o cartao fica a vista depois de um toque ou tecla */
    let oculta = false;
    let noTopo = true;
    let sobCursor = false;
    let segurarAte = 0;

    const noFinal = () => {
        const d = video.duration;
        return Number.isFinite(d) && d > FIM && video.currentTime >= d - FIM;
    };
    const deveMostrar = () => !video.classList.contains('esta-tocando')
        || !noTopo || document.hidden || sobCursor
        || Date.now() < segurarAte
        || etiqueta.contains(document.activeElement)
        || noFinal();

    const atualizar = () => {
        const ocultar = !deveMostrar();
        if (ocultar === oculta) return;
        oculta = ocultar;
        etiqueta.classList.toggle('esta-oculta', ocultar);
        document.dispatchEvent(new CustomEvent('etiqueta-mudou'));
    };
    const segurar = () => {
        segurarAte = Date.now() + SEGURAR;
        atualizar();
        setTimeout(atualizar, SEGURAR + 50);
    };

    ['playing', 'timeupdate', 'seeked', 'pause'].forEach((tipo) => video.addEventListener(tipo, atualizar));
    document.addEventListener('visibilitychange', atualizar);
    ['pointerdown', 'touchstart', 'keydown', 'focusin'].forEach((tipo) => {
        secao.addEventListener(tipo, segurar, { passive: true });
    });
    etiqueta.addEventListener('pointerenter', () => { sobCursor = true; atualizar(); });
    etiqueta.addEventListener('pointerleave', () => { sobCursor = false; atualizar(); });

    if ('IntersectionObserver' in window) {
        new IntersectionObserver((entradas) => {
            noTopo = entradas[entradas.length - 1].isIntersecting;
            atualizar();
        }, { threshold: 0.3 }).observe(secao);
    }
    atualizar();
})();

/* O logo do menu volta a ser o video de antes, so no computador. A decisao (largura,
   movimento reduzido, economia de dados) e tomada no <head>, com a classe logo-video.
   Se o video nao tocar, a classe sai e o PNG volta. */
(function logoAnimado() {
    const raiz = document.documentElement;
    const video = document.querySelector('.os-logo__video');
    if (!video || !raiz.classList.contains('logo-video')) return;
    const desistir = () => raiz.classList.remove('logo-video');
    video.addEventListener('error', desistir);
    const fonte = video.querySelector('source');
    if (fonte) fonte.addEventListener('error', desistir);
    const tocar = video.play();
    if (tocar && tocar.catch) tocar.catch(desistir);
})();

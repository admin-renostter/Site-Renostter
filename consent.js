/* Consentimento de cookies de medição (LGPD).
 *
 * O Google Analytics (GA4) e o Google Tag Manager só carregam depois que a pessoa clica em "Aceitar".
 * Sem escolha, ou com "Recusar", nada é enviado ao Google e nenhum cookie de medição é criado.
 * A escolha fica no navegador (localStorage, chave rn_cookies_v1) e pode ser mudada pelo link
 * "Preferências de cookies" do rodapé (window.RnCookies.abrir()).
 *
 * Este arquivo precisa ser o PRIMEIRO script de cada página: ele também define window.gtag,
 * que os outros scripts do site usam para registrar eventos (sem consentimento, não faz nada).
 */
(function () {
    'use strict';

    var GA_ID = 'G-205BZSF5SZ';
    var GTM_ID = 'GTM-NKMTQP6S';
    var CHAVE = 'rn_cookies_v1';
    var consentido = false;

    window.dataLayer = window.dataLayer || [];
    window.gtag = function () {
        if (consentido) window.dataLayer.push(arguments);
    };

    /* A página de confirmação chega com nome, e-mail e telefone na URL (redirecionamento do Cal.com).
       Guarda o texto para a própria página ler e limpa a barra de endereço antes de qualquer
       medição, para esses dados não irem para o histórico, nem para o Google. */
    if (/confirmacao-agendamento/.test(location.pathname) && location.search) {
        window.__RN_QUERY = location.search;
        try { history.replaceState(null, '', location.pathname); } catch (e) { /* segue sem limpar */ }
    }

    function ler() {
        try { return localStorage.getItem(CHAVE); } catch (e) { return null; }
    }
    function gravar(valor) {
        try { localStorage.setItem(CHAVE, valor); } catch (e) { /* sem armazenamento: pergunta de novo na próxima visita */ }
    }

    function carregarMedicao() {
        if (consentido) return;
        consentido = true;

        var ga = document.createElement('script');
        ga.async = true;
        ga.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
        document.head.appendChild(ga);
        window.gtag('js', new Date());
        window.gtag('config', GA_ID);

        window.dataLayer.push({ 'gtm.start': new Date().getTime(), event: 'gtm.js' });
        var gtm = document.createElement('script');
        gtm.async = true;
        gtm.src = 'https://www.googletagmanager.com/gtm.js?id=' + GTM_ID;
        document.head.appendChild(gtm);
    }

    function apagarCookiesDeMedicao() {
        var dominios = [location.hostname, '.' + location.hostname.replace(/^www\./, '')];
        document.cookie.split(';').forEach(function (par) {
            var nome = par.split('=')[0].trim();
            if (!/^(_ga|_gid|_gat|_gcl_)/.test(nome)) return;
            dominios.forEach(function (d) {
                document.cookie = nome + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; domain=' + d;
            });
            document.cookie = nome + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
        });
    }

    var observadorAviso = null;

    /* Guarda a altura do aviso (mais os 16px de respiro) para o CSS erguer os botoes flutuantes. */
    function medirAviso(banner) {
        document.documentElement.style.setProperty('--rn-cookie-h', (banner.offsetHeight + 16) + 'px');
    }

    function fecharBanner() {
        var banner = document.getElementById('rnCookieBanner');
        if (banner) banner.remove();
        if (observadorAviso) { observadorAviso.disconnect(); observadorAviso = null; }
        document.documentElement.classList.remove('rn-cookie-aberto');
        document.documentElement.style.removeProperty('--rn-cookie-h');
    }

    function escolher(valor) {
        var tinhaAceitado = ler() === 'aceito';
        gravar(valor);
        fecharBanner();
        if (valor === 'aceito') {
            carregarMedicao();
        } else if (tinhaAceitado || consentido) {
            apagarCookiesDeMedicao();
            location.reload();
        }
    }

    function abrir() {
        if (document.getElementById('rnCookieBanner')) return;
        var estilo = document.getElementById('rnCookieEstilo');
        if (!estilo) {
            estilo = document.createElement('style');
            estilo.id = 'rnCookieEstilo';
            estilo.textContent =
                '#rnCookieBanner{position:fixed;left:16px;right:16px;bottom:16px;z-index:10000;max-width:560px;margin:0 auto;' +
                'background:#0A0E1A;color:#fff;border-radius:16px;padding:16px 18px;box-shadow:0 12px 40px rgba(0,0,0,.35);' +
                'font:14px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}' +
                '#rnCookieBanner p{margin:0 0 12px}' +
                '#rnCookieBanner a{color:#7DD3FC;text-decoration:underline}' +
                '#rnCookieBanner .rn-cookie-acoes{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end}' +
                '#rnCookieBanner button{font:inherit;font-weight:600;padding:10px 18px;border-radius:999px;cursor:pointer;min-height:44px;' +
                'border:1px solid #fff;background:transparent;color:#fff}' +
                '#rnCookieBanner button[data-acao="aceito"]{background:#00AEEF;border-color:#00AEEF;color:#04111c}' +
                '#rnCookieBanner button:focus-visible{outline:3px solid #7DD3FC;outline-offset:2px}' +
                /* Ate 739px o aviso (560px, centralizado) chega aos botoes flutuantes: eles sobem a altura dele.
                   Ate 1375px ele tambem cobre o canto da janela do chat aberta: ela sobe e encolhe. */
                '@media (max-width:739px){' +
                'html.rn-cookie-aberto .floating-whatsapp,html.rn-cookie-aberto .chat-toggle-btn,' +
                'html.rn-cookie-aberto .chat-welcome-popup{margin-bottom:var(--rn-cookie-h,0px)}}' +
                '@media (max-width:1375px){' +
                'html.rn-cookie-aberto .chat-widget{margin-bottom:var(--rn-cookie-h,0px);' +
                'max-height:min(580px,72vh,calc(100vh - 124px - var(--rn-cookie-h,0px)))}}';
            document.head.appendChild(estilo);
        }
        var banner = document.createElement('div');
        banner.id = 'rnCookieBanner';
        banner.setAttribute('role', 'region');
        banner.setAttribute('aria-label', 'Preferências de cookies');
        banner.innerHTML =
            '<p>Usamos cookies de medição (Google Analytics e Google Tag Manager) para entender como o site é usado. ' +
            'Eles só ligam se você aceitar. Saiba mais na <a href="/privacidade">Política de Privacidade</a>.</p>' +
            '<div class="rn-cookie-acoes">' +
            '<button type="button" data-acao="recusado">Recusar</button>' +
            '<button type="button" data-acao="aceito">Aceitar</button></div>';
        banner.addEventListener('click', function (e) {
            var acao = e.target && e.target.getAttribute && e.target.getAttribute('data-acao');
            if (acao) escolher(acao);
        });
        document.body.appendChild(banner);
        document.documentElement.classList.add('rn-cookie-aberto');
        medirAviso(banner);
        if (window.ResizeObserver) {
            observadorAviso = new ResizeObserver(function () { medirAviso(banner); });
            observadorAviso.observe(banner);
        }
    }

    window.RnCookies = { abrir: abrir, estado: function () { return ler() || 'sem-escolha'; } };

    if (ler() === 'aceito') carregarMedicao();
    function iniciar() {
        if (!ler()) abrir();
        var botoes = document.querySelectorAll('[data-rn-cookies]');
        for (var i = 0; i < botoes.length; i++) botoes[i].addEventListener('click', abrir);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
    else iniciar();
})();

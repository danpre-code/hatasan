(() => {
    // Public website key. Preserve Guestplan's language and native dark theme.
    window._gstpln = {
        accessKey: '5e42c765dd198a17b2ee377dd77a114fcfbfb812',
        useHtmlLanguage: true,
        color: '#191919',
    };
    const themeUrl = new URL('booking.css', document.currentScript.src).href;
    const english = document.documentElement.lang.startsWith('en');
    const label = english ? 'Reserve a Table' : 'Prenota un tavolo';
    const launcher = document.createElement('button');
    launcher.type = 'button';
    launcher.className = 'booking-launcher';
    launcher.setAttribute('data-booking-trigger', '');
    launcher.setAttribute('aria-label', label);
    // Same table symbol and label as Guestplan's floating control.
    launcher.innerHTML = '<svg viewBox="0 0 500 500" aria-hidden="true"><path fill="currentColor" d="M437.5 112.5v275h21.26C484.8 348.05 500 300.81 500 250s-15.2-98.05-41.24-137.5zM112.5 62.5h275V41.24C348.05 15.2 300.81 0 250 0s-98.05 15.2-137.5 41.24zM112.5 112.5h275v275h-275zM387.5 437.5h-275v21.26C151.95 484.8 199.19 500 250 500s98.05-15.2 137.5-41.24zM62.5 387.5v-275H41.24C15.2 151.95 0 199.19 0 250s15.2 98.05 41.24 137.5z"/></svg><span></span>';
    launcher.querySelector('span').textContent = label;
    const status = document.createElement('div');
    status.className = 'booking-status';
    status.setAttribute('role', 'status');
    status.hidden = true;
    document.body.append(launcher, status);
    let loading;
    let opening = false;
    function loadWidget() {
        if (loading) return loading;
        loading = new Promise((resolve, reject) => {
            let script = document.querySelector('[data-guestplan-loader]');
            const started = Date.now();
            let timer;
            const fail = () => { clearTimeout(timer); reject(new Error('Guestplan unavailable')); };
            const check = () => {
                const root = document.getElementById('gstpln-widget-host')?.shadowRoot;
                if (root && !root.querySelector('[data-hatasan-theme]')) {
                    // Optional overrides depend on Guestplan's internal selectors.
                    const theme = document.createElement('link');
                    theme.rel = 'stylesheet';
                    theme.href = themeUrl;
                    theme.setAttribute('data-hatasan-theme', '');
                    root.appendChild(theme);
                }
                // Guestplan exposes openWidget before restaurant preload finishes;
                // an early call is ignored. Its native controls mark readiness.
                const ready = typeof window._gstpln.openWidget === 'function' && root?.querySelector('.gp-widget--fab, .gp-widget--body');
                if (ready && root.querySelector('[data-hatasan-theme]')?.sheet) {
                    resolve(); return;
                }
                // Keep the native dark theme if the optional stylesheet fails.
                if (ready && Date.now() - started > 5000) {
                    resolve(); return;
                }
                if (Date.now() - started > 30000) { fail(); return; }
                timer = setTimeout(check, 100);
            };
            if (!script) {
                script = document.createElement('script');
                script.async = true;
                script.src = 'https://cdn.guestplan.com/widget.js';
                script.setAttribute('data-guestplan-loader', '');
                script.addEventListener('error', () => { script.remove(); fail(); }, {once:true});
                document.head.appendChild(script);
            }
            check();
        }).catch(error => { loading = undefined; throw error; });
        return loading;
    }
    async function openWidget() {
        if (opening) return;
        opening = true;
        launcher.setAttribute('aria-busy', 'true');
        status.hidden = false;
        status.textContent = english ? 'Loading reservations…' : 'Caricamento prenotazioni…';
        try {
            await loadWidget();
            window._gstpln.openWidget();
            launcher.hidden = true;
            status.hidden = true;
        } catch {
            status.replaceChildren(document.createTextNode(english ? 'Reservations unavailable. Retry or ' : 'Prenotazioni non disponibili. Riprova oppure '));
            const contact = document.createElement('a');
            contact.href = 'https://wa.me/393758067748';
            contact.textContent = english ? 'contact us on WhatsApp' : 'contattaci su WhatsApp';
            status.appendChild(contact);
        } finally {
            opening = false;
            launcher.removeAttribute('aria-busy');
        }
    }
    document.addEventListener('click', event => {
        if (!event.target.closest('a[href*="#gstpln_openWidget"], [data-booking-trigger]')) return;
        event.preventDefault();
        // One handler covers the first click and subsequent openings.
        event.stopImmediatePropagation();
        openWidget();
    }, true);
    if (location.hash.includes('gstpln_openWidget')) openWidget();
})();

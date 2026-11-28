# Hata San

Sito statico italiano/inglese. Non richiede Node.js o Tailwind nel browser.

```sh
npm ci
npm run build
npm run serve
```

La build precompila le utility Tailwind 3.4.17 e prepara `dist/`, escludendo documentazione e dipendenze di sviluppo. Il server di verifica risponde su <http://127.0.0.1:4173>. Per verificare esattamente il pacchetto di produzione:

```sh
node docs/performance/optimized-site/scripts/serve.mjs dist
```

`wrangler.jsonc` indica `dist/` come directory Cloudflare Workers Static Assets. Nessun comando di build esegue un deploy. I percorsi `.html` delle due lingue sono mantenuti tramite `html_handling: "none"`; `_redirects` indirizza `/` e `/en/` verso i rispettivi index. La configurazione temporanea esclude il sito dai motori di ricerca; prima del collegamento al dominio vanno aggiornati `_headers` e `robots.txt`.

Dopo modifiche a classi HTML o JavaScript, eseguire `npm run build`. La scansione include anche i template delle schede e del carrello generati dagli script inline. Usare classi complete nei template, senza concatenarne frammenti.

Le varianti responsive sono già versionate in `assets/`. Per rigenerarle dagli originali in `img/` e `video/hero.mp4`:

```sh
npm run media
npm run build
```

Se l'installazione locale blocca gli script di installazione di ffmpeg-static, abilitarne lo script secondo la configurazione npm locale o eseguire `npm rebuild ffmpeg-static` prima di `npm run media`. Le versioni degli strumenti sono fissate nel lockfile. Font Cinzel/Montserrat e AOS conservano le relative licenze in `assets/`.

Guestplan resta configurato in `booking.js`; il tema nel suo shadow root resta in `booking.css`. Viene caricato alla prima richiesta di prenotazione, con controllo flottante locale, stato di caricamento e retry. Il CSS personalizzato e il rilevamento del completamento inizializzazione dipendono da selettori interni di Guestplan: verificarli quando il fornitore aggiorna il widget.

Solo i due MP4 passano nel piccolo Worker `workers/video-range.mjs`, per supportare richieste Range e Safari: il serving Static Assets puro non risponde con 206. Le altre richieste rimangono statiche. Per verificare il runtime senza pubblicare: `WRANGLER_SEND_METRICS=false npx wrangler dev --local`.

Il checkout prepara il messaggio per WhatsApp. Le prove automatiche intercettano `window.open` e bloccano la navigazione WhatsApp: non inviano ordini. Non verificano il completamento di una prenotazione o l'invio effettivo di un messaggio.

Relazione e procedure: [docs/performance/optimized-site/README.md](docs/performance/optimized-site/README.md).

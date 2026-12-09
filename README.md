# Hata San

Sito italiano/inglese con asset statici e sistema ordini su Cloudflare Worker + D1. Non richiede Node.js o Tailwind nel browser.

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

Guestplan resta configurato in `booking.js`; il tema nel suo shadow root resta in `booking.css`. Viene caricato alla prima richiesta di prenotazione, con stato di caricamento e retry. Il controllo flottante è nascosto; i pulsanti di prenotazione aprono direttamente il pannello. Il CSS personalizzato e il rilevamento del completamento inizializzazione dipendono da selettori interni di Guestplan: verificarli quando il fornitore aggiorna il widget.

Il Worker `workers/video-range.mjs` mantiene il supporto Range per i due MP4 (necessario per Safari) e inoltra API ordini, area staff e nuove foto ai moduli dedicati. Le altre pagine rimangono statiche. Per verificare il runtime senza pubblicare: `WRANGLER_SEND_METRICS=false npx wrangler dev --local`.

Il checkout salva gli ordini direttamente in D1, senza account cliente. WhatsApp serve solo per informazioni e assistenza. Menu bilingue, disponibilità, calendario e chiusure sono gestiti in `/staff/`, protetto da Cloudflare Access. Gli ordini inizialmente restano disabilitati finché lo staff conferma i parametri.

Configurazione iniziale e GitHub: [docs/orders/SETUP.md](docs/orders/SETUP.md). Uso del tablet, menu, chiusure e recupero: [docs/orders/USO.md](docs/orders/USO.md). Quote e costi verificati: [docs/orders/QUOTE.md](docs/orders/QUOTE.md). Prove locali e configurazioni reali ancora necessarie: [docs/orders/VERIFICA.md](docs/orders/VERIFICA.md).

`npm run test:orders` esegue le prove API; `npm run test:orders:browser` include smartphone/tablet in Chrome e provider simulati. Per provare le API usare `npm run db:migrate:local`, `npm run build` e `npm run dev:orders`: il solo server statico non fornisce il database. Le vecchie prove performance del checkout WhatsApp restano una testimonianza della versione precedente, non verificano il nuovo flusso.

La prima pubblicazione Cloudflare è riuscita l’8 dicembre 2026: il catalogo online e i reindirizzamenti Access sono stati verificati. L’accesso interattivo staff è stato confermato. Dal 9 dicembre è online la modalità DEMO, inizialmente con solo ritiro, ed email di prova concordata; il primo ordine italiano è stato salvato e visualizzato nell’area staff, con due email ricevute e relativi eventi Resend verificati. Il primo messaggio Telegram è stato ricevuto dopo il recupero dall’area staff. Un successivo ordine inglese ha verificato l’invio automatico di due email e Telegram, con un tentativo per canale e stati di consegna Resend confermati. Anche un ordine demo con consegna entro raggio è stato verificato, con geocodifica e tutte le notifiche; anche i blocchi fuori raggio e per indirizzo incompleto sono stati confermati dall’utente, con carrello e dati conservati. Sono stati verificati anche Visto fra due schede, chiusure e ripristino, foto e archiviazione piatti, logout e accesso al dettaglio dal link Telegram. Prima dell’uso con clienti reali restano dominio/mittente definitivo, configurazione operativa e prova sul tablet effettivo. Il workflow controlla account e accesso D1 prima delle migrazioni.

Relazione e procedure: [docs/performance/optimized-site/README.md](docs/performance/optimized-site/README.md).

# Ottimizzazione del nuovo sito Hata San

Data: 25 novembre 2026, fuso Europe/Rome. Il lavoro riguarda il nuovo sito statico in questo checkout. I precedenti documenti in `../current-site/`, relativi al vecchio sito pubblico, sono stati conservati e **non** costituiscono la baseline di questo confronto.

## Stato iniziale e conservazione

Commit iniziale `fc9b4b8`; branch e remote verificati localmente, remote `https://github.com/danpre-code/hatasan.git`. Nessun `AGENTS.md` trovato nel progetto o negli antenati applicabili. `initial-status.txt` e `initial-tracked.diff` registrano le modifiche già presenti: dieci HTML modificati, Guestplan e relativo tema, favicon, video locale e documentazione non committati.

`baseline-source.tar.gz` conserva il sito **con quelle modifiche locali** prima degli interventi. `baseline-manifest.json` permette di verificarne l'integrità. I file originali di immagini, PDF, favicon, `video/hero.mp4` e `booking.css` sono rimasti identici. Nessun commit, push, deploy o intervento DNS effettuato.

## Risultati misurati

Vedere [RESULTS.md](RESULTS.md): mediane, intervalli delle tre esecuzioni, metriche e confronto prima/dopo. I dati di ogni esecuzione e i parametri effettivi sono in `measurements.json`; `after/execution-classified.json` distingue gli audit finali dagli ordini intermedi. I risultati sono di laboratorio locale e non sono promesse di punteggio in produzione.

La baseline della home mostrava circa 1,26 MB di JavaScript Guestplan trasferito già alla navigazione, oltre al compilatore Tailwind (circa 127 KB compressi), sette fotografie caricate senza lazy loading e il video desktop da circa 2,65 MB anche su mobile. Il primo audit mobile riportava 3,23 s di TBT; le tre esecuzioni mostrano variabilità, riportata nei risultati. Nella pagina ordini il catalogo/categorie venivano inseriti al `DOMContentLoaded`, talvolta dopo il primo disegno, producendo CLS molto elevato. Il primo giro dopo gli altri interventi mostrava ancora il problema in modo intermittente: i sei report intermedi sono conservati separatamente. L'avvio finale renderizza subito, riserva l'altezza della barra categorie e una viewport minima prima della compilazione del catalogo, e precarica anche Cinzel. Le sei misure degli ordini sono state ripetute dopo questa correzione; quelle delle altre pagine riguardano gli stessi file finali. La misura successiva verifica l'effetto combinato degli interventi; non è un esperimento che isola il contributo causale di ciascuna modifica.

## Interventi

- **Tailwind precompilato 3.4.17**, stessa versione osservata nel CDN. Circa 26 KB di CSS minificato, circa 6 KB trasferiti con gzip sul server di prova. Scansione limitata a HTML e JS del sito, inclusi template inline dinamici di ordini e carrello; nessuna compilazione o MutationObserver Tailwind nel browser. Il link CSS è posto dopo gli stili della pagina per conservare la cascata del vecchio runtime: il controllo geometrico ha rilevato e corretto un pulsante desktop altrimenti visibile.
- **Font locali Cinzel e Montserrat**, WOFF2 variabili latin/latin-ext, `font-display: swap`, preload del Montserrat latin. Restano famiglie, pesi usati, caratteri accentati e licenze SIL OFL. Niente chiamate a Google Fonts da parte dell'interfaccia del sito; l'iframe Google Maps può caricare i propri font esterni.
- **AOS 2.3.1 locale e differito** insieme a `home.js`, conservando le animazioni delle sezioni. Logo e testi della hero sono immediatamente visibili nella posizione finale originale, senza il precedente ingresso animato da 1,5 s. È un cambiamento intenzionale della sola transizione iniziale. Le preferenze di movimento ridotto disattivano AOS e l'auto scorrimento del carosello.
- **Foto WebP responsive**, qualità 82, `srcset`, `sizes` coerenti con il carosello e con le altre posizioni, dimensioni intrinseche e decodifica asincrona. Le foto della home sotto la prima schermata sono lazy; la foto principale di menu/eventi resta eager. Gli originali sono conservati. Il caricamento effettivo di tutte le immagini è stato verificato a quattro larghezze.
- **Video:** desktop mantiene l'originale locale; mobile usa una derivazione H.264 da 960×540, circa 427 KB, audio rimosso e faststart. Poster WebP locale circa 21 KB precaricato ad alta priorità. Video e carosello lavorano solo quando visibili e la pagina è attiva. Con Save-Data o movimento ridotto il video non viene richiesto e resta il poster; con autoplay negato dal browser resta il poster. La variante mobile introduce una ricompressione e una risoluzione inferiore, mantenendo soggetto, durata e rapporto d'aspetto.
- **Guestplan su richiesta:** stessa chiave, lingua HTML e configurazione scura in `booking.js`, stesso `booking.css`. I link di prenotazione e un controllo flottante locale aprono il widget al primo clic, con stato accessibile, timeout e retry; il link diretto `#gstpln_openWidget` è supportato. L'API di Guestplan compare prima che il ristorante sia pronto: l'apertura attende i controlli nativi, evitando il primo clic ignorato. Il tema viene applicato dentro lo shadow root prima dell'apertura, con fallback al tema scuro nativo. In assenza del servizio si mostra anche il contatto WhatsApp. Non si precarica automaticamente il grosso runtime dopo un semplice timer.
- **Vecchio hosting rimosso:** tutti i fallback `onerror` al dominio WordPress sono stati eliminati dopo la verifica dei corrispondenti file locali. `assets-check.json`: 422 riferimenti validi, zero mancanti e zero riferimenti al vecchio dominio nel codice attivo.
- **Compatibilità video Workers/Safari:** il test con Wrangler ha confermato che Static Assets ignora `Range`. `workers/video-range.mjs` gestisce soltanto i due MP4, mediante `run_worker_first` su due percorsi esatti: restituisce `206`, `Content-Range`, range aperti/suffix e `416` per intervalli non soddisfacibili. Nessun framework aggiunto; le altre richieste sono servite direttamente da Static Assets. I file completi vengono letti dal binding (massimo circa 2,65 MB per richiesta) prima del taglio; le richieste ai video passano quindi nel conteggio richieste/limiti Workers. È il compromesso per mantenere il video su browser che richiedono risposte parziali. Test unitari su 13 casi e risposta 206 verificata nell’emulatore ufficiale. Riferimento: [limite Range di Static Assets e soluzione ufficiale](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/).
- **Build statica per Workers:** `npm run build` prepara soltanto i file pubblici in `dist/`; niente documentazione, test, dipendenze o dati Git. `wrangler.jsonc` mantiene gli URL `.html` mediante `html_handling: "none"`; `_redirects` serve `/` e `/en/` dai rispettivi index con risposta 200, senza un redirect del browser. `_headers` propone cache browser di un giorno per gli asset non versionati, con revalidazione a scadenza; non usa `immutable` su nomi mutabili. Il server di laboratorio usa invece `no-store` in entrambe le fasi.

## Funzioni e layout verificati

`baseline/qa/results.json` e `after/qa/results.json` coprono tutte le dieci pagine, italiano/inglese, a 390×900 e 1440×900. Gli screenshot iniziali, del widget e delle sezioni home sono nelle relative directory `qa/`. Il test aspetta font e transizioni prima del confronto.

`layout-comparison.json` confronta posizione e dimensioni di hero, titoli, contenitori principali e prime schede: tolleranza 1 px. `content-comparison.json` verifica che il testo statico di tutte le pagine sia identico. Il confronto geometrico è un campionamento mirato, non una garanzia che ogni pixel animato sia identico.

Controlli effettuati:

- menu mobile aperto/chiuso anche con Escape, attributi accessibili, cambio lingua conservando l'ancora;
- schede generate dinamicamente, aggiunta e quantità carrello, nota piatto, prezzo/totale, checkout ritiro, passaggio a consegna e ricerca senza risultati/ripristino;
- stesso URL WhatsApp generato e stesso risultato del flusso di ordine fra baseline e versione finale, con `window.open` sostituito e richieste WhatsApp bloccate;
- apertura reale **del solo widget** Guestplan in IT/EN, desktop/mobile, colori antracite e oro; nessun passaggio di conferma né prenotazione;
- errore di rete Guestplan, riprova, doppio clic, accesso tramite hash in inglese;
- tutte le foto decodificate e PDF raggiungibili, nessun overflow orizzontale a 320, 768, 1024 e 1440 px;
- video non richiesto con movimento ridotto/Save-Data, pausa e ripresa del video/carousel fuori/dentro viewport, nelle due lingue;
- nessun errore JavaScript nelle 20 navigazioni QA finali; sintassi JS, riferimenti asset e `git diff --check` verificati; dipendenze di sviluppo aggiornate, `npm audit` con zero vulnerabilità al momento dell'installazione.

I 44 casi aggiuntivi sono in `edge-cases.json`; le due verifiche di movimento sono in `motion-checks.json`. Mappe, contatti, collegamenti social, eventi, menu PDF, catalogo e codice di preparazione ordine sono conservati. I test non verificano invii reali né il completamento delle prenotazioni.

## Condizioni di misura e limiti

- Apple M1, 8 CPU logiche, 8 GiB RAM; macOS Darwin 25.6.0 arm64; Node 26.7.0; Chrome 158.0.8127.37; Lighthouse 13.6.0. Versioni rilevate anche in `baseline/environment.json` e `after/environment.json`.
- Server `serve.mjs` su `http://127.0.0.1:4173`, medesimo codice nelle due fasi, gzip per HTML/CSS/JS/SVG, richieste Range per MP4 e `Cache-Control: no-store`. La baseline serve la copia immutabile; dopo viene cambiata soltanto la directory servita.
- 3 ripetizioni × 3 pagine × 2 profili = 18 audit per fase, 36 audit usati nel confronto, più 6 audit intermedi degli ordini esclusi dal risultato finale. Profili intercalati e 5 s fra navigazioni. Ogni audit avvia Chrome con un profilo nuovo; storage/browser cache azzerati. Nessun altro audit o test browser in parallelo. Il computer non è un host dedicato: processi di sistema, cache DNS e cache dei servizi esterni restano non controllati; durante parte della prima fase sono stati preparati asset locali.
- Mobile: Lighthouse simulated throttling, viewport 412×823, DPR 1,75; RTT 150 ms, throughput 1638,4 Kbps e CPU slowdown 4. Desktop: viewport 1350×940, DPR 1; RTT 40 ms, throughput 10240 Kbps e CPU slowdown 1. I valori effettivi di tutti gli audit sono anche in `measurements.json`. Il profilo QA dei layout è distinto dal profilo Lighthouse.
- Audit di sola navigazione, nessuno scroll o clic; i costi del widget al clic e delle immagini lazy durante lo scroll sono quindi esclusi dalla navigazione finale. Il costo viene spostato al momento dell'uso, non eliminato. La prima prenotazione richiede il download del servizio: caricamento visibile e retry gestiscono l'attesa, senza una promessa di tempo su reti reali.
- Peso: audit Lighthouse `total-byte-weight`, byte HTTP ricevuti incluse intestazioni; MB decimali. Esclude i font `data:` incorporati nel runtime Guestplan, che altrimenti sarebbero contati due volte. I numeri informali iniziali ottenuti dalla somma di tutte le righe network comprendevano tali font: per la home erano circa 8,17 MB invece di circa 7,94 MB HTTP. I risultati finali usano sempre la stessa definizione corretta.
- Safari/iOS fisici non sono stati testati: il problema di trasporto video è verificato tramite risposte HTTP e documentazione ufficiale, non mediante un test Safari reale.
- Dati **locali**, non PageSpeed Insights/CrUX e non misure su dispositivi fisici. Non misurano latenza del dominio pubblico, comportamento CDN Cloudflare, compressione Brotli, headers su Cloudflare pubblico, warm cache o INP sul campo. Il peso del video in un audit può riflettere un trasferimento parziale al momento in cui termina la cattura, non il download completo del file. Per INP servono interazioni reali e dati di campo: TBT non è INP. In produzione andranno ricontrollati cache, routing, font, servizi e disponibilità del widget dopo la pubblicazione autorizzata.
- Mappa Google già lazy, mantenuta; su schermi desktop può comunque entrare nella soglia di caricamento dell'iframe. Rimangono i servizi esterni funzionali Guestplan/Google Maps e i link WhatsApp/social. Il tema e il rilevamento di inizializzazione di Guestplan dipendono da selettori interni e vanno rivisti agli aggiornamenti del fornitore. Non è stato forzato un vecchio bundle Guestplan.
- La pagina rimane intenzionalmente animata e usa blur/backdrop-filter; i relativi costi grafici dipendono dal dispositivo e non sono esauriti dai soli valori Lighthouse.

## Ripetere i controlli

Dalla radice del repository, con Node compatibile e Chrome installato:

```sh
npm ci
npm run build
npm run serve
# In un altro terminale:
npm run test:site
node docs/performance/optimized-site/scripts/edge-cases.mjs
node docs/performance/optimized-site/scripts/motion-smoke.mjs
python3 docs/performance/optimized-site/scripts/check-assets.py
node docs/performance/optimized-site/scripts/test-video-range.mjs
```

Per verificare routing, header e richieste video sul runtime Workers locale:

```sh
WRANGLER_SEND_METRICS=false npx wrangler dev --local --ip 127.0.0.1 --port 4175 --inspector-port 9231
# In un altro terminale:
node docs/performance/optimized-site/scripts/check-workers.mjs
```

Per non sovrascrivere le evidenze della sessione, generare piani con directory di output nuove. Con lo stesso indirizzo del server:

```sh
python3 - <<'PY'
import json,pathlib
root=pathlib.Path('docs/performance/optimized-site').resolve()
for phase in ['baseline','after']:
    plan=json.loads((root/f'{phase}-plan.json').read_text())
    plan['outputRoot']=str(root/f'rerun-{phase}')
    (root/f'rerun-{phase}-plan.json').write_text(json.dumps(plan,indent=2)+'\n')
PY
mkdir -p /tmp/hatasan-baseline-repro
tar -xzf docs/performance/optimized-site/baseline-source.tar.gz -C /tmp/hatasan-baseline-repro
```

Fermare il server corrente, quindi:

```sh
node docs/performance/optimized-site/scripts/serve.mjs /tmp/hatasan-baseline-repro
# In un altro terminale, attendere il completamento:
node docs/performance/optimized-site/scripts/run-lighthouse.mjs docs/performance/optimized-site/rerun-baseline-plan.json
```

Fermare il server baseline e avviare lo stesso server sul sito finale; non eseguire build, conversioni media o test browser durante gli audit:

```sh
node docs/performance/optimized-site/scripts/serve.mjs .
# In un altro terminale:
node docs/performance/optimized-site/scripts/run-lighthouse.mjs docs/performance/optimized-site/rerun-after-plan.json
```

`CHROME_PATH` cambia l'eseguibile Chrome; `HATASAN_TOOLS` cambia la directory contenente `node_modules/lighthouse`. Il runner ora usa le dipendenze locali del progetto per default. Gli audit originali usavano la stessa versione installata in `/private/tmp/hatasan-perf-tools`, come registrato nei log. Gli esiti iniziali falliti per le limitazioni del sandbox sono nel registro `baseline/execution.jsonl`; sono esclusi dalle 18 esecuzioni valide, con exit code 0 e report senza runtime error.

Tutti i 36 report JSON/HTML e i relativi log network sono conservati compressi; per contenere il peso del repository sono incluse due tracce complete per fase (home mobile e ordini mobile), mentre le altre tracce sono elencate in `evidence-index.json`. Gli archivi integrali originali, facoltativi per il confronto, sono anche conservati localmente in `/private/tmp/hatasan-performance-full-evidence/`. I sei audit intermedi degli ordini sono archiviati separatamente senza tracce. Consultare `evidence-index.json` e `SHA256SUMS.txt`. Per estrarre i report prima di usare `summarize.mjs`:

```sh
# Questi archivi ripristinano originals/lighthouse nella rispettiva fase.
tar -xzf docs/performance/optimized-site/baseline/lighthouse-evidence.tar.gz -C docs/performance/optimized-site/baseline
tar -xzf docs/performance/optimized-site/after/lighthouse-evidence.tar.gz -C docs/performance/optimized-site/after
node docs/performance/optimized-site/scripts/summarize.mjs
node docs/performance/optimized-site/scripts/render-results.mjs
```

Riferimenti primari: [scansione contenuti e classi dinamiche Tailwind 3](https://v3.tailwindcss.com/docs/content-configuration), [headers di Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/headers/), [routing HTML Workers](https://developers.cloudflare.com/workers/static-assets/routing/advanced/html-handling/). La configurazione Workers è verificata localmente con Wrangler 4.168.0 (21 controlli in `workers-local-checks.json`), ma non è stata pubblicata né misurata sul servizio pubblico.

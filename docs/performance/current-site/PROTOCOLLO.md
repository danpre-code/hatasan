# Protocollo di confronto delle prestazioni Hata San

La baseline misura il sito pubblico WordPress all'indirizzo `https://www.hatasanrestaurant.it/`. Il progetto locale è esclusivamente la destinazione dei report. Nessuna misura del nuovo sito è stata eseguita in questa raccolta.

## Ambiente e condizioni

I dettagli effettivi sono in [environment.json](environment.json), [plan.json](plan.json), [execution.jsonl](execution.jsonl) e [tables/run-metadata.json](tables/run-metadata.json). Ogni JSON Lighthouse riporta data UTC, URL richiesto e finale, versioni, benchmark CPU, user agent, impostazioni, avvisi e metriche. `runs.csv` aggiunge l'orario Europe/Rome. Le prove iniziano nella notte tra il 24 e il 25 novembre 2026 in Italia; le date UTC restano il 24 novembre finché non scatta mezzanotte UTC.

| Condizione | Mobile | Desktop |
|---|---|---|
| Lighthouse | 13.6.0, categoria performance | 13.6.0, categoria performance |
| Browser reale | Chrome 158.0.8127.37 headless | Chrome 158.0.8127.37 headless |
| Dispositivo simulato | Moto G Power 2022, Android 11 | Desktop macOS |
| User agent di rete effettivo | Chrome 158.0.0.0 Mobile | Chrome 158.0.0.0 |
| Viewport CSS | 412 × 823, DPR 1,75 | 1350 × 940, DPR 1 |
| Metodo | `simulate` | `simulate` |
| RTT del modello | 150 ms | 40 ms |
| Throughput del modello | 1638,4 Kbit/s | 10240 Kbit/s |
| Rallentamento CPU del modello | 4× | 1× |
| Cache browser | Fredda, profilo Chrome nuovo per ogni prova | Fredda, profilo Chrome nuovo per ogni prova |

Host Apple M1, 8 CPU logiche, 8 GiB RAM, macOS 26.6.2, Node 26.7.0. Il sistema operativo usa Darwin 25.6.0. La località fisica del dispositivo e dell'uscita Internet non è stata verificata: il fuso Europe/Rome non prova una località di test. Tipo di connessione, VPN, DNS del sistema, cache TLS e cache server/CDN non sono controllati. Non vengono svuotate cache del sito online. È quindi essenziale conservare lo stesso host e accesso Internet per un confronto locale successivo; se non è possibile, va costruita una nuova coppia di baseline in condizioni comuni.

Il metodo `simulate` raccoglie una traccia sulla connessione disponibile e modella rete e CPU successivamente. Non equivale a trasferire realmente tutti i byte a 1,6 Mbit/s. I campi `requestLatencyMs`, `downloadThroughputKbps` e `uploadThroughputKbps` nel JSON sono impostazioni Lighthouse aggiuntive: il modello usa `rttMs`, `throughputKbps` e `cpuSlowdownMultiplier`. Non applicare anche un throttling esterno, che cambierebbe il metodo.

Lighthouse conserva anche `emulatedUserAgent` con Chrome 136 nella configurazione predefinita; l'UA effettivamente inviato è quello con Chrome 158 in `environment.networkUserAgent`. Per riprodurre il test verificare entrambi i campi, senza attribuire al browser la versione del solo UA configurato.

## Navigazione e numerosità

Cinque URL, tre tentativi per URL e profilo, trenta navigazioni Lighthouse nella serie iniziale e una sola prova sostitutiva mobile sull'ingresso, per **31 navigazioni complessive**. Le cinque pagine sono intercalate, prima mobile e poi desktop per pagina, e l'intero giro viene ripetuto tre volte. Un solo Chrome di misura per volta; pausa di cinque secondi tra navigazioni della serie. La prima prova `root-mobile-1` è stata lanciata singolarmente per verificare il protocollo ed è stata riutilizzata senza ripeterla; gli argomenti sono gli stessi del runner per quel profilo. Le esecuzioni singole sono documentate in `supplemental-executions.json` e nei log.

Le quattro pagine dirette hanno tutte tre prove valide per profilo, per 24 risultati utilizzabili nel confronto. Tre tentativi dell'ingresso (`root-mobile-2`, `root-mobile-3`, `root-desktop-3`) non hanno FCP/LCP validi. La sostituzione `root-mobile-4` è valida, ma lascia solo due risultati validi per profilo dell'ingresso: la serie root rimane diagnostica ed è esclusa dal confronto quantitativo. Non sono state effettuate ulteriori ripetizioni per inseguire un punteggio valido. I timestamp della richiesta del documento finale restano osservabili nelle prime tre prove per profilo in `root-navigation.csv`.

Ogni prova parte senza cookie o consenso conservato, con reset storage e pulizia cache Lighthouse. Non vengono premuti pulsanti, compilati moduli, effettuati ordini o prenotazioni. Non si scorre la pagina. Il JavaScript del sito può autonomamente navigare, caricare widget, inviare telemetria o spostare lo scroll; fa parte del comportamento osservato. Le risorse lazy fuori schermo e i PDF non aperti non sono necessariamente inclusi nei byte della pagina. Una visita completa potrebbe trasferire di più.

`root` è il percorso di ingresso `/` che tramite JavaScript porta a `/Home/`. I report contengono un avviso di cambio URL: conservare queste prove come scenario di ingresso, senza assimilarle al caricamento diretto di `/home/` o interpretare la loro differenza come il costo esatto del reindirizzamento. Per verificare il nuovo ingresso usare il nuovo URL iniziale equivalente, annotando il comportamento finale.

## Ripetizione

1. Scegliere una finestra senza altre attività intensive, stesso host, stessa rete, stessa alimentazione e stesse versioni. Annotare eventuali differenze. La baseline documenta le condizioni disponibili; non attesta un host isolato o CPU termicamente calibrata. Confrontare anche i `benchmarkIndex` nei report.
2. Installare gli strumenti fuori dal codice del progetto. Copiare `scripts/tools.package.json` come `package.json` e `scripts/tools.package-lock.json` come `package-lock.json` in una cartella temporanea dedicata ed eseguire `npm ci --prefix <cartella> --no-audit --no-fund`. Il lock conserva le dipendenze effettive. Se Chrome non è più la stessa versione, ripetere anche il vecchio sito con il browser comune, in una nuova cartella.
3. Creare un piano JSON con `outputRoot` nuovo, `repeats: 3` e `pages: [{"id":"home","url":"https://nuovo-dominio/home/"}, ...]`. Mantenere gli ID e associare pagine con la stessa funzione. Non usare questa cartella come destinazione di nuove prove: è una baseline da conservare. Il runner salta i nomi già esistenti e non li sovrascrive.
4. Eseguire `HATASAN_TOOLS=<cartella> CHROME_PATH=<eseguibile Chrome> node docs/performance/current-site/scripts/run-lighthouse.mjs <piano.json>`. Il runner usa esclusivamente gli URL del piano, con richieste pubbliche e navigazione iniziale. Non eseguirlo su carrello o checkout.
5. Verificare tre JSON validi per ciascuna coppia pagina/profilo, assenza di `runtimeError`, schermate effettive, URL finali e avvisi. Conservare anche le prove fallite e motivare un'eventuale sostituzione; niente selezione dei risultati migliori. Se la pagina cambia contenuto durante la raccolta, separare le serie.
6. Copiare `summarize.py` nella sottocartella `scripts` della nuova destinazione ed eseguirlo da lì. Non punta a URL e rigenera solo tabelle e schermate dai JSON adiacenti. Calcola mediana, minimo, massimo, ampiezza e MAD. Con tre valori, MAD è la mediana degli scarti assoluti dalla mediana; non è un intervallo di confidenza.
7. Compilare le celle vuote del [confronto](tables/confronto-attuale-nuovo.csv) solo dopo aver verificato metodo, versioni, cache, rete, CPU, contenuto e funzione della pagina. Annotare configurazione consenso, widget e risorse eventualmente diverse. Un sito locale o di sviluppo non è direttamente confrontabile con quello pubblico online: misurare il nuovo sito pubblicato o uno staging rappresentativo nella stessa postazione, mantenendo esplicite le differenze di hosting.

Comando della singola prova mobile, con versione e strumenti installati come sopra:

```sh
CHROME_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' \
node <cartella>/node_modules/lighthouse/cli/index.js 'https://www.hatasanrestaurant.it/home/' \
  --only-categories=performance --form-factor=mobile --throttling-method=simulate \
  --locale=it --output=json --output=html --output-path=<nuova-cartella>/home-mobile-1 \
  --save-assets --chrome-flags='--headless=new --no-first-run --no-default-browser-check'
```

Per desktop aggiungere `--preset=desktop` e impostare `--form-factor=desktop`. Non mischiare i due profili per calcolare una mediana unica.

## Definizioni delle misure

| Campo | Interpretazione |
|---|---|
| LCP, FCP, TBT, Speed Index, TTI | Risultati di laboratorio del modello Lighthouse; millisecondi nel CSV, secondi nelle tabelle dove indicato. TTI è conservato come diagnostica disponibile, non come Core Web Vital. |
| CLS | Stabilità visiva nella finestra di caricamento osservata. Non copre l'intera permanenza sulla pagina. |
| TBT | Somma delle parti bloccanti dei long task nella finestra Lighthouse; non misura INP. |
| INP | Non disponibile dalla sola navigazione. Nessuna interazione misurata e nessun valore sostituito con TBT o max-potential-FID. |
| `ttfb_simulated_ms` | `audits.metrics.details.items[0].timeToFirstByte`, valore del modello Lighthouse. |
| `server_response_observed_ms` | `server-response-time.numericValue`, attesa di risposta del documento principale riportata da Lighthouse; non include tutto il caricamento e non equivale al tempo di elaborazione PHP. |
| Campi `observed` | Valori dalla traccia raccolta sulla rete disponibile, senza la simulazione delle metriche pubblicate. Non confrontarli con metriche simulate. |
| `transfer_bytes` | `total-byte-weight.numericValue`: byte di trasferimento contabilizzati da Lighthouse entro la sua raccolta. Non è la dimensione decompressa né il costo dell'intera sessione. |
| `http_requests` | Numero di righe HTTP(S) in `network-requests`; include richieste fallite o non finite e navigazioni intermedie, esclude data URL. `diagnostics.numRequests` può includere uno scope diverso. |
| `resources.csv` | URL, stato, tipo, byte trasferiti e decompressi, cache, protocollo e tempi osservati di ogni richiesta. Le durate includono attesa, rete e download; non rappresentano il solo server. |
| Performance | Punteggio sintetico Lighthouse /100; dipende dalla versione e non è una percentuale di velocità o di clienti soddisfatti. |

La mediana è calcolata separatamente per ogni metrica: i valori mediani di una riga possono appartenere a prove diverse. Con due valori validi nella sola diagnostica root, la mediana è la loro media aritmetica e non identifica una prova rappresentativa. Le stime di risparmio degli audit non sono miglioramenti realizzati, non vanno sommate e richiedono una nuova misura dopo gli interventi.

## Dati reali e fonti metodologiche

Conservare separatamente i risultati PageSpeed/CrUX in `originals/field`. Un errore API non prova che il dominio abbia traffico insufficiente. In presenza di dati distinguere URL da origine, desktop da mobile, p75 da mediana di laboratorio e finestra di raccolta da data del test. I Core Web Vitals sul campo si valutano al p75: LCP ≤ 2,5 s, CLS ≤ 0,1 e INP ≤ 200 ms. Queste soglie non trasformano una singola prova Lighthouse in una valutazione dei visitatori reali.

Fonti ufficiali consultate il 25 novembre 2026, fuso Europe/Rome:

- [Lighthouse e variabilità del punteggio](https://developer.chrome.com/docs/lighthouse/performance/performance-scoring).
- [PageSpeed Insights API e distinzione tra Lighthouse e CrUX](https://developers.google.com/speed/docs/insights/v5/get-started).
- [Web Vitals e soglie al percentile 75](https://web.dev/articles/vitals).

I controlli PageSpeed remoti, quando producono risultati di laboratorio, restano una serie separata: località, hardware, versioni e rete possono differire dalla baseline locale.

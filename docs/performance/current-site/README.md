# Baseline delle prestazioni del sito attuale Hata San

Raccolta del 24 e 25 novembre 2026, orari Europe/Rome. Tutte le navigazioni misurate riguardano il sito pubblico `www.hatasanrestaurant.it`. Il codice del nuovo sito non fa parte della misurazione e questa cartella è la sola destinazione nel progetto.

| Documento | Contenuto |
|---|---|
| [Sintesi per il committente](SINTESI.md) | Risultati principali e conseguenze sulla visita |
| [Tabella delle misurazioni](tables/riepilogo.md) | Mediane e intervalli separati per mobile e desktop |
| [Analisi tecnica](ANALISI-TECNICA.md) | Pagine, problemi osservati, ipotesi e limiti |
| [Protocollo ripetibile](PROTOCOLLO.md) | Ambiente, impostazioni, comandi, cache e regole di confronto |
| [Dati sul campo](DATI-SUL-CAMPO.md) | Consultazione PageSpeed Insights e disponibilità CrUX |
| [Confronto attuale e nuovo](tables/confronto-attuale-nuovo.md) | Valori attuali e celle del nuovo sito vuote |
| [Ambiente](environment.json) e [piano](plan.json) | Metadati tecnici e URL testati |
| [Validazione](validation.json) | Completezza, validità e uniformità delle serie |
| [Manifest SHA256](SHA256SUMS.txt) | Integrità dei file alla consegna |

## CSV e prove originali

- [runs.csv](tables/runs.csv): una riga per tentativo, orario UTC e italiano, URL finale, metriche, avvisi ed errori. Nessuno zero sostituisce un dato mancante.
- [summary.csv](tables/summary.csv): campioni validi, mediana, minimo, massimo, ampiezza e MAD per ogni metrica.
- [resources.csv](tables/resources.csv): richieste HTTP(S), tipo, stato, byte e tempi osservati.
- [documents.csv](tables/documents.csv): header cache e tempi CDP delle risposte HTML. `receive_headers_start_ms` è il tempo da `requestTime` all'inizio degli header, distinto dall'attesa server dopo l'invio. `-1` indica una fase non applicabile/non riportata, ad esempio connessione riutilizzata.
- [root-navigation.csv](tables/root-navigation.csv): differimento osservato della richiesta `/Home/` nelle tre visite iniziali per profilo, indipendente dalle metriche di paint.
- [linked-documents.csv](tables/linked-documents.csv): URL finali, dimensioni e GET esplorative dei PDF del menu.
- [audits.csv](tables/audits.csv) ed [evidence.json](tables/evidence.json): diagnostica e risorse principali.
- [confronto-attuale-nuovo.csv](tables/confronto-attuale-nuovo.csv): tutte le metriche attuali, con le colonne del nuovo sito vuote.

`originals/lighthouse/<pagina>-<profilo>-<prova>.report.html` è il report leggibile; il file `.report.json` contiene i risultati originali completi. I log CLI sono `.log.txt`. Tracce e log CDP sono conservati senza perdita come `.trace.json.gz` e `.devtoolslog.json.gz`; decomprimerli in una cartella temporanea per un'ispezione con Chrome DevTools o altri strumenti. JSON e HTML non sono stati riscritti.

Gli screenshot `screenshots/*-final.jpg` sono estratti dalla stessa navigazione Lighthouse, senza ulteriori visite al sito. Sono immagini ridotte del viewport, non fotografie di dispositivi reali. Le catture `*-full.webp` provengono dal rilevamento della prima prova e possono contenere sezioni lazy non caricate: la cattura non dimostra una visita completa con scroll. Nei report HTML è disponibile anche la sequenza temporale delle schermate.

`originals/discovery/` contiene le risposte HTML e i documenti pubblici selezionati, header, inventari e sitemap; `originals/field/` conserva le risposte PageSpeed, anche quando non producono misure. Gli script in `scripts/` consentono di ripetere raccolta ed estrazione senza installare dipendenze nel progetto.

Per verificare l'integrità dalla cartella di questo README eseguire `shasum -a 256 -c SHA256SUMS.txt`. La verifica non genera traffico sul sito.

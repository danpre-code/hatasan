# Disponibilità dei dati reali PageSpeed e CrUX

**I dati sul campo non sono stati ottenuti.** La consultazione di PageSpeed Insights è stata effettuata tramite API e interfaccia pubblica, ma entrambi i canali hanno restituito errori. Non è possibile stabilire da queste risposte se il sito disponga di un campione CrUX sufficiente.

| Consultazione | Esito | Evidenza originale |
|---|---|---|
| PSI API v5, URL radice, mobile | HTTP 429 `RESOURCE_EXHAUSTED`, quota giornaliera del servizio esaurita/non disponibile per il consumer usato senza chiave. Non è una risposta CrUX con assenza di campioni. | [Richiesta](originals/field/psi-mobile.request.json), [risposta](originals/field/psi-mobile.json) |
| PSI API v5, URL radice, desktop | Stesso errore HTTP 429. | [Richiesta](originals/field/psi-desktop.request.json), [risposta](originals/field/psi-desktop.json) |
| Interfaccia PSI pubblica, URL radice, parametro mobile | Pagina caricata, ma chiamata applicativa `batchexecute` con HTTP 429. L'interfaccia mostra «Impossibile aprire» l'URL; la risposta sottostante segnala richieste automatiche dalla rete. Non è una prova di indisponibilità del sito Hata San. | [Sessione e stati HTTP](originals/field/psi-ui-session.json), [risposta 429](originals/field/psi-ui-response-13.txt), [testo visibile](originals/field/psi-ui-text.txt), [screenshot](screenshots/psi-mobile.png) |

Gli orari esatti UTC sono nei metadati delle richieste e della sessione. La sessione pubblica è iniziata il 25 novembre 2026 alle 00:14:54 Europe/Rome ed è stata acquisita alle 00:15:54. Non sono state aggirate le limitazioni né ripetute richieste in modo insistente. Non era disponibile una chiave autorizzata per una consultazione indipendente della CrUX API; non è stato creato un account o un progetto esterno.

| Dato sul campo | URL | Origine | Finestra | Stato |
|---|---|---|---|---|
| LCP p75 | | | | Non ottenuto |
| CLS p75 | | | | Non ottenuto |
| INP p75 | | | | Non ottenuto |
| FCP o TTFB sul campo | | | | Non ottenuti |
| Valutazione Core Web Vitals | | | | Non determinabile |

Le celle vuote non significano zero e non certificano assenza di traffico. Non viene dichiarato che il sito superi o fallisca i Core Web Vitals sul campo. Le mediane di laboratorio sono esclusivamente quelle dei report Lighthouse locali; TBT non viene sostituito a INP.

Per completare la parte sul campo in futuro, consultare [PageSpeed Insights per l'URL](https://pagespeed.web.dev/analysis?url=https%3A%2F%2Fwww.hatasanrestaurant.it%2F) o la CrUX API con un accesso autorizzato. Se la limitazione di rete permane, usare una postazione autorizzata dalla quale il servizio sia disponibile. Salvare la risposta, il periodo di raccolta, il fattore di forma e l'indicazione URL oppure origine. Un eventuale risultato riferito all'origine non va attribuito a ogni singola pagina, e una finestra CrUX di 28 giorni non è la stessa cosa della data di una misura Lighthouse.

La [documentazione ufficiale PSI](https://developers.google.com/speed/docs/insights/v5/get-started) distingue i risultati Lighthouse dai dati CrUX e segnala la prevista rimozione dei dati reali dall'API PSI. Perciò, anche una futura risposta API valida andrà verificata nei suoi campi effettivi: non si deve presumere che contenga automaticamente dati sul campo.

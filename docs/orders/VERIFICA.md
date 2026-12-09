# Verifica e stato della consegna

Aggiornato al 9 dicembre 2026. **Implementazione e prove locali completate; pubblicazione Cloudflare e ordini demo italiano e inglese verificati con due email e un messaggio Telegram ricevuti per ciascun ordine.** Nessun account cliente è richiesto. WhatsApp rimane solo assistenza, con riferimento al numero dopo il salvataggio.

Il popup iniziale con prevalidazione dell’indirizzo e modifica delle preferenze è coperto dalle prove locali descritte sotto. La prevalidazione non crea ordini né invia notifiche.

## Riprodurre le prove

```sh
npm run test:orders
npm run test:orders:browser
node docs/performance/optimized-site/scripts/test-video-range.mjs
npm run build
npx wrangler d1 migrations apply hatasan-orders --local
npx wrangler deploy --dry-run
```

Il test API usa lo stesso handler Worker, WebCrypto per JWT/HMAC e SQLite con transazioni, foreign key e trigger. Il test browser usa Chrome con viewport smartphone da 320×700, desktop 1440×900 e tablet 1024×1366, il Worker reale collegato a SQLite locale, orologio di prova controllato a mezzogiorno e richieste provider intercettate. Le foto usano un adattatore R2 in memoria. I test non costituiscono una misura di latenza, quote o recapito dei servizi Cloudflare/Resend/Telegram/Geoapify. Per salvare le schermate fuori dal repository, impostare `ORDER_EVIDENCE_DIR` prima di eseguire il test browser.

## Copertura locale

- Popup iniziale in italiano e inglese a 320, 390 e 1440 px: consultazione senza preferenze, prevalidazione fuori raggio, conservazione di indirizzo/giorno/orario alla ricarica e nel checkout, modifiche senza perdere carrello/contatti, annullamento, navigazione da tastiera e consultazione offline. Risposte tardive e controlli annullati non sovrascrivono le scelte; un orario scaduto richiede una nuova conferma. L’ordine di consegna completo conserva i dati selezionati nel popup. L’API di prevalidazione controlla origine, formato, disponibilità e raggio senza creare ordini o notifiche.
- Importazione di 133 piatti/16 categorie, nomi/descrizioni IT/EN e prezzi originali; migrazioni ripetibili senza perdere ordini.
- Checkout completo da smartphone in italiano (ritiro) e inglese (consegna), programmato e “Il prima possibile”; conferma con numero e riepilogo. La scelta ASAP e la stima assente sono salvate separatamente.
- Calendario settimanale con più servizi, chiusure ed eccezioni, minimo anticipo distinto, scadenza della fascia, conversione Europe/Rome in inverno/estate e ore mancanti/ripetute ai cambi DST.
- Prezzi/totali/quantità manipolati, piatti esauriti, revisioni obsolete e righe duplicate respinti; ritentativi e cinque invii concorrenti con la stessa chiave creano un solo ordine/outbox.
- Errore transazionale simulato: rollback di ordine, righe e notifiche. Errore di rete nel checkout: carrello/campi mantenuti e nuovo tentativo sicuro.
- Modifica menu da UI staff riflessa nelle due lingue, prezzi storici stabili e conflitti tra modifiche rilevati; caricamento foto con controllo formato e URL R2 immutabile.
- Tablet: comparsa automatica, stato Visto condiviso su due pagine/dispositivi simulati, prima attribuzione persistente, feed incrementale e recupero dopo offline.
- Chiusura di un periodo di tre giorni salvata dall'interfaccia, menu valido conservato per lettura offline, nessun errore JavaScript nei flussi browser.
- Accesso negato a pagina/API staff senza JWT, con firma alterata, scadenza, audience o email non autorizzate; controllo Origin per le scritture. Le API menu non includono dati cliente.
- Simulazioni 429, errore di rete, processo interrotto e lease scaduta: email/Telegram indipendenti; chiave Resend stabile; Telegram incerto sospeso per evitare doppioni.
- Webhook Resend firmato, evento duplicato, ritardo e consegna fuori ordine; “delivered” distinto da “Visto”.
- Regressione delle otto pagine statiche IT/EN (home, menu, eventi, contatti) a 390 e 1440 px, senza overflow, con apertura/chiusura della navigazione mobile. Il widget prenotazioni non è stato completato né verificato sul servizio esterno.
- Modalità demo: ordini respinti per email diverse da quella concordata, numero e conferma marcati DEMO, destinatari di entrambe le email fissati alla casella di prova anche dopo il cambio di configurazione. Il catalogo pubblico non espone l’indirizzo di prova.
- Compatibilità del Worker video: 13 casi Range preesistenti. Build statica e bundle Worker in dry-run; migrazioni eseguite anche nel runtime D1 locale Wrangler.

Screenshot delle prove in [evidence/](evidence/). Non sono prove di funzionamento su un iPhone/iPad fisico o Safari: per l'uso reale fare una prova sul tablet effettivo.

## Prima verifica online — 8 dicembre 2026

Il titolare ha confermato il deploy GitHub riuscito dopo aver aggiunto i permessi D1 al token effettivamente usato dal workflow. Verifiche HTTP eseguite sull’URL Cloudflare pubblicato, senza creare ordini o inviare notifiche:

- `/index.html`: HTTP 200.
- `/api/menu`: HTTP 200, 16 categorie e 133 piatti, `orderingEnabled: false`.
- `/api/availability?mode=pickup`: HTTP 200, fuso Europe/Rome, ordinazione disabilitata.
- `/staff/` e `/api/staff/orders` senza autenticazione: HTTP 302 verso il login del team `green-waterfall-fe64.cloudflareaccess.com`.

D1, bucket R2 e configurazione Access sono stati predisposti dal titolare. L’utente autorizzato ha confermato il login interattivo con codice email e la visualizzazione delle sezioni Ordini, Menu, Orari e chiusure, Notifiche. Le modifiche staff, logout/scadenza sessione sul tablet e gli invii dei provider devono ancora essere collaudati online. Gli ordini restano disabilitati durante la configurazione.

## Modalità demo online — 9 dicembre 2026

Pubblicato il commit `6461d13` (conferma utente: workflow verde). Controlli HTTP successivi: `/api/menu` restituisce `demo: true`, `orderingEnabled: true`, 16 categorie e 133 piatti; la consegna risulta disabilitata. `/api/availability?mode=pickup` restituisce ritiro abilitato e fuso Europe/Rome. Sono consentiti ordini di prova con `davide@fosburyalpha.com`.

L’utente ha confermato il salvataggio dei segreti Resend e la creazione del webhook. Il webhook online ha respinto una richiesta priva di firma con HTTP 401 `BAD_SIGNATURE`, prima di qualsiasi scrittura. Ricezione delle email di un ordine reale di prova e aggiornamento dello stato tramite eventi Resend ancora da verificare. Telegram e consegna restano da configurare.

## Primo ordine demo con ricezione reale — 9 dicembre 2026

Ordine italiano di prova `DEMO-HS-20261209-FA75AF5A4F96`. L’utente ha confermato la ricezione di due email su `davide@fosburyalpha.com` e la visualizzazione dell’ordine nell’area staff.

Una query di sola lettura su D1 remoto ha verificato, per questo numero:

- `customer_email`: `sent`, 1 tentativo, evento provider `delivered`.
- `restaurant_email`: `sent`, 1 tentativo, evento provider `delivered`.
- Quattro eventi Resend registrati: due `email.sent` e due `email.delivered`. Il webhook firmato ha quindi aggiornato gli stati reali nel database.
- `telegram`: `blocked`, 0 tentativi di invio, configurazione ancora incompleta. Le email sono state inviate indipendentemente da questo canale.

`delivered` indica consegna al server email destinatario; la ricezione delle due email è confermata separatamente dall’utente. Le verifiche successive di Telegram, menu, foto e calendario sono documentate nelle sezioni seguenti.

## Telegram reale — 9 dicembre 2026

L’utente ha creato il gruppo di prova “Ordini Demo Hata San”, aggiunto `@hatasan_bologna_ordini_bot` e salvato `TELEGRAM_CHAT_ID` in Cloudflare. Dopo il comando “Riprova invio” nell’area staff ha confermato la ricezione del messaggio del primo ordine demo. Una query di sola lettura ha verificato `telegram: sent`, 1 tentativo, nessun errore, alle 09:45:25 Europe/Rome. Entrambe le email conservano 1 tentativo: il recupero Telegram non le ha reinviate. L’apertura del dettaglio dal link Telegram è stata verificata successivamente, come riportato sotto. L’invio automatico per un nuovo ordine inglese è stato verificato successivamente, come riportato sotto.

## Ordine demo inglese con invio automatico — 9 dicembre 2026

Ordine `DEMO-HS-20261209-2C01FE3A54B1`: l’utente ha confermato due email ricevute, un messaggio Telegram e la comparsa nell’area staff, senza reinvio manuale. Una query di sola lettura ha verificato lingua `en`, modalità `pickup` e flag demo salvato. Entrambe le email risultano `sent` e `delivered`, Telegram `sent`, tutti con un solo tentativo e nessun errore. Il catalogo pubblico conferma `demo: true`.

## Stato Visto condiviso online — 9 dicembre 2026

L’utente ha aperto lo stesso ordine in due schede dell’area staff, premuto “Visto” nella prima e confermato l’aggiornamento automatico nella seconda senza ricaricare. La prova verifica la sincronizzazione fra due schede; resta da completare il collaudo sul tablet effettivo del ristorante e su dispositivi distinti.

## Chiusura di un periodo online — 9 dicembre 2026

L’utente ha impostato dalla sezione “Orari e chiusure” la chiusura dal 10 all’11 dicembre 2026 inclusi, con servizi eccezionali vuoti, e confermato che entrambe le date scompaiono dalla pagina ordini. La lettura dell’API pubblica `/api/availability?mode=pickup` conferma l’assenza di entrambe le date, mantenendo disponibili il 9 e il 12–16 dicembre. L’utente ha poi rimosso entrambe le eccezioni e salvato: le date sono ricomparse nella pagina ordini. Una seconda lettura dell’API conferma il ripristino del 10 e dell’11 dicembre secondo gli orari settimanali.

## Disponibilità piatti online — 9 dicembre 2026

L’utente ha confermato il funzionamento della prova “Segna esaurito / Segna disponibile” dall’area staff, con verifica delle modifiche sulle pagine ordini italiana e inglese. Il nome del piatto non è stato comunicato. La creazione di un piatto con foto è stata verificata successivamente, come riportato sotto.

## Creazione piatto e foto R2 online — 9 dicembre 2026

L’utente ha creato dall’area staff il piatto temporaneo “TEST FOTO / PHOTO TEST”, caricato una foto e salvato con “Salva e pubblica”. Ha confermato la visualizzazione del piatto e della foto nelle pagine ordini italiana e inglese. La prova verifica il caricamento R2 e la pubblicazione del nuovo articolo. L’utente ha poi selezionato “Archiviato”, salvato e confermato la scomparsa del piatto dalle pagine ordini italiana e inglese.

## Consegna entro raggio online — 9 dicembre 2026

Ordine italiano demo `DEMO-HS-20261209-67F95AA41B2D`, modalità `delivery`, indirizzo di prova del ristorante. L’utente ha confermato due email, Telegram e comparsa nell’area staff. La query di sola lettura ha verificato flag demo, distanza calcolata e salvata di circa 0,014 km, email entrambe `sent` e `delivered`, Telegram `sent`, tutti con un tentativo e nessun errore. I blocchi fuori raggio e per indirizzo incompleto sono stati verificati successivamente, come riportato sotto.

## Blocco fuori raggio online — 9 dicembre 2026

L’utente ha ripetuto il checkout demo con consegna e almeno 30 € usando “Via del Triumvirato 84, 40132 Bologna” e ha confermato il funzionamento del blocco atteso oltre i 5 km. Il testo esatto dell’errore non è stato riportato; la conferma è dell’utente sul flusso proposto.

## Blocco indirizzo incompleto online — 9 dicembre 2026

L’utente ha provato “Via Augusto Murri, Bologna”, senza civico, e riportato esattamente: “Indirizzo non identificato: inserisci via, civico e città / enter street, house number and city” e “Carrello e dati conservati.” Il flusso ha quindi respinto l’indirizzo incompleto senza svuotare il modulo. Le prove online della consegna coprono indirizzo valido entro raggio, fuori raggio e incompleto.

## Logout e dettaglio dal link Telegram — 9 dicembre 2026

L’utente ha copiato il link di un messaggio Telegram, premuto “Esci” nell’area staff e aperto il link nello stesso browser. Ha confermato la richiesta di autenticazione e l’apertura del dettaglio dell’ordine corretto dopo l’accesso. Questa prova non simula la scadenza naturale di una sessione né un tablet sospeso.

## Prima dell’uso con clienti reali

Le prove guidate della demo sono completate. Per il passaggio all’uso operativo restano:

1. Dominio definitivo e dominio mittente verificato tramite DNS, aggiornamento di origine pubblica, percorsi Access, webhook e link; destinatari operativi confermati e disattivazione esplicita della modalità demo.
2. Prova sul tablet effettivo del ristorante e su dispositivi distinti, inclusi avviso sonoro, riapertura dopo sospensione e accesso dopo scadenza naturale della sessione. Visto condiviso fra due schede, logout e dettaglio dal link Telegram sono già verificati.
3. Controllo con il ristoratore di coordinate, raggio in linea d’aria, orari, anticipi e massimo giorni prenotabili. Le impostazioni correnti consentono le prove demo.
4. Revisione dei contenuti operativi: allergeni, piatti venduti a peso, prezzi e disponibilità. Il piatto temporaneo di prova è stato archiviato e le chiusure temporanee sono state rimosse.

**Esiti reali attuali:** ordini demo italiano e inglese con due email ricevute per ordine, stati di consegna Resend verificati e messaggi Telegram ricevuti; invio automatico completo, Visto condiviso fra due schede, chiusure e ripristino, disponibilità e archiviazione piatti, caricamento foto, consegna entro raggio e blocchi fuori raggio/indirizzo incompleto, logout e riapertura del dettaglio dopo autenticazione.

Gli invii automatici e i tempi sul dispositivo non sono garantiti; il riferimento operativo è sempre il database con la schermata ordini. `delivered` indica consegna al server email destinatario, non lettura.

# Verifica e stato della consegna

Data: 8 dicembre 2026. **Implementazione e prove locali completate; prima pubblicazione Cloudflare riuscita. Ricezione reale di email/Telegram ancora da verificare.** Nessun account cliente è richiesto. WhatsApp rimane solo assistenza, con riferimento al numero dopo il salvataggio.

## Riprodurre le prove

```sh
npm run test:orders
npm run test:orders:browser
node docs/performance/optimized-site/scripts/test-video-range.mjs
npm run build
npx wrangler d1 migrations apply hatasan-orders --local
npx wrangler deploy --dry-run
```

Il test API usa lo stesso handler Worker, WebCrypto per JWT/HMAC e SQLite con transazioni, foreign key e trigger. Il test browser usa Chrome con viewport smartphone 390×844 e tablet 1024×1366, il Worker reale collegato a SQLite locale, orologio di prova controllato a mezzogiorno e richieste provider intercettate. Le foto usano un adattatore R2 in memoria. I test non costituiscono una misura di latenza, quote o recapito dei servizi Cloudflare/Resend/Telegram/Geoapify.

## Copertura locale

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

## Da completare sui servizi reali

Servono ancora:

1. Prova di logout e scadenza sessione sul tablet del ristorante; il primo login interattivo e la visualizzazione dell’area staff sono stati confermati dall’utente.
2. Collaudo online delle modifiche menu, disponibilità e foto R2 tramite area staff.
3. Un dominio mittente di cui si possano modificare i DNS, verifica Resend, API key e signing secret webhook.
4. Account Telegram del titolare per BotFather, bot e gruppo privato, token e chat ID; nessun bot o gruppo è stato creato automaticamente.
5. Chiave Geoapify e coordinate confermate del ristorante, con prova di un indirizzo dentro/fuori raggio e dell'indirizzo ambiguo.
6. Destinatari di prova concordati (cliente e ristorante) e gruppo Telegram di prova, da non dedurre dall'indirizzo operativo.
7. Controllo finale di anticipi, massimo giorni, allergeni e piatti a peso prima di abilitare “Impostazioni verificate”. Gli orari di base e la gestione delle chiusure sono stati confermati dall'utente.

Dopo la configurazione effettuare due ordini marcati chiaramente TEST, uno IT e uno EN, verificando: riga D1, comparsa sul tablet, ricezione reale delle due email, eventi firmati Resend `sent` e `delivered`, messaggio nel gruppo e apertura del dettaglio dopo autenticazione. Verificare anche logout/sessione scaduta e riapertura del tablet. Registrare data, numeri ordine, destinatari di prova approvati ed esiti in questa sezione. Non chiamare “letta” una email solo perché Resend dice delivered.

**Esiti reali attuali: prima pubblicazione e controlli pubblici verificati; ordini completi e ricezione delle notifiche ancora da provare.** Gli invii automatici e i tempi sul dispositivo non sono garantiti; il riferimento operativo è sempre il database con la schermata ordini.

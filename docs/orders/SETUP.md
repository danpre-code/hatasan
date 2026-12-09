# Configurare il sistema ordini

Implementazione locale per il Worker esistente `hatasan`. Il dominio attuale è `https://hatasan.temp1234.workers.dev`. La configurazione iniziale di D1, R2 e Cloudflare Access è stata eseguita dal titolare e la prima pubblicazione GitHub è riuscita l’8 dicembre 2026. Dal 9 dicembre 2026 è pubblicata la modalità DEMO con email di prova concordata, inizialmente con solo ritiro e poi anche con consegna. I segreti Resend e il webhook sono stati configurati dal titolare; la ricezione delle due email per ordini demo italiano e inglese e gli eventi di consegna Resend sono stati verificati. Il bot Telegram e il gruppo demo sono configurati, con primo messaggio ricevuto dopo reinvio dall’area staff e successivo invio automatico completo per l’ordine inglese. La verifica indirizzi è configurata e il primo ordine demo con consegna è stato verificato. I passaggi seguenti documentano la configurazione, da non ripetere sulle risorse già create.

## 1. Database e foto (una volta sola)

Da un terminale nella cartella del progetto, con accesso all'account Cloudflare del sito:

```sh
npm ci
npx wrangler login
npx wrangler d1 create hatasan-orders
npx wrangler r2 bucket create hatasan-menu-images
```

Copiare l'UUID del database creato nel `database_id` di `wrangler.jsonc`, sostituendo `00000000-0000-0000-0000-000000000000`. Il bucket R2 deve essere Standard e privato: le foto sono servite dal Worker su `/media/`. Non serve abilitare `r2.dev` o Cloudflare Images.

```sh
npx wrangler d1 migrations apply hatasan-orders --remote
```

Le migrazioni creano schema, indici, calendario iniziale e importano **16 categorie e 133 piatti**, con le descrizioni originali nelle due lingue e i prezzi in centesimi. Non riscrivono i dati già presenti. L'importazione originale non conteneva foto di piatti né allergeni strutturati: restano vuoti, da compilare dallo staff senza deduzioni automatiche. Gli altri asset del sito sono conservati.

Le nuove foto accettano JPG, PNG e WebP, massimo **5 MiB** per file, con controllo del formato sul server. Ogni caricamento riceve un nuovo URL immutabile. Per contenere storage e tempi di caricamento, preparare foto di circa 1200 px e preferibilmente sotto 500 KB. La sostituzione non elimina il file precedente; rimuovere dal bucket i file inutilizzati solo dopo avere verificato che nessun piatto li usi. Non è previsto un servizio di trasformazione immagini a pagamento.

## 2. Accesso riservato

In Cloudflare One / Zero Trust creare **una sola applicazione Access self-hosted** con questi percorsi sul dominio attuale:

- `hatasan.temp1234.workers.dev/staff`
- `hatasan.temp1234.workers.dev/staff/*`
- `hatasan.temp1234.workers.dev/staff.html`
- `hatasan.temp1234.workers.dev/api/staff/*`

Inserire tutti i percorsi nella stessa applicazione, con lo stesso AUD. Configurare una policy Allow con le **sole email dello staff**; si può usare l'accesso via codice email di Cloudflare o un identity provider già disponibile. Impostare una durata di sessione adatta a un turno, ad esempio 12 ore, secondo la scelta del ristorante. Non proteggere l'intero sito: menu e checkout devono restare pubblici. Cloudflare documenta la protezione selettiva anche su hostname workers.dev e percorsi nella [guida Access per Workers](https://developers.cloudflare.com/workers/configuration/cloudflare-access/).

Annotare issuer `https://NOME-TEAM.cloudflareaccess.com` e Application Audience (AUD). La verifica del Worker controlla firma RSA, issuer, audience, scadenza, identità e lista email consentite. Una chiamata diretta senza JWT valido viene respinta anche senza la policy sul bordo. La pagina staff è inclusa nel Worker e **non distribuita fra gli asset pubblici**. Non esiste un accesso locale con password fissa o un bypass di produzione.

## 3. Email

Creare un account Resend e verificare un dominio proprio con i record DNS indicati dal provider. `gmail.com` non è un dominio mittente verificabile dal ristorante: l'indirizzo Gmail previsto può restare **destinatario**. Usare ad esempio `Hata San <ordini@DOMINIO-VERIFICATO>` come mittente, poi creare una API key per invio.

Aggiungere in Resend un webhook pubblico verso:

`https://hatasan.temp1234.workers.dev/api/webhooks/resend`

Sottoscrivere almeno `email.sent`, `email.delivered`, `email.delivery_delayed`, `email.failed`, `email.bounced`, `email.complained` ed eventuale `email.suppressed` se disponibile. Copiare il signing secret `whsec_…`. Il webhook verifica la firma Svix sul corpo originale e la finestra temporale; gli ID evento sono univoci per i replay. L'endpoint non deve essere incluso nell'applicazione Access.

### Dimostrazione senza DNS del mittente

Per la dimostrazione richiesta, la configurazione locale usa `DEMO_MODE="true"`, `DEMO_EMAIL="davide@fosburyalpha.com"` e `RESEND_FROM="Hata San Demo <onboarding@resend.dev>"`. L’indirizzo demo è quello confermato dall’utente come email del suo account Resend. Il mittente di prova può inviare solo a tale account: [restrizione Resend](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain).

Il server accetta nuovi ordini demo solo con quell’email cliente; non basta modificare il frontend per aggirare il controllo. Conferma e notifiche sono marcate DEMO e il numero inizia con `DEMO-HS-`. La casella demo riceve entrambe le email, anche se `RESTAURANT_EMAIL` conserva il destinatario operativo. La scelta demo e la casella destinataria sono salvate nelle regole dell’ordine: il successivo passaggio al dominio reale non deve inviare i vecchi ordini demo al ristorante. Non occorrono nuove tabelle o migrazioni.

La chiave `RESEND_API_KEY` e il signing secret `RESEND_WEBHOOK_SECRET` vanno impostati come segreti Cloudflare. Prima delle prove bisogna pubblicare la configurazione demo e configurare gli orari, inizialmente con il solo ritiro; gli ordini restano disabilitati finché lo staff non completa questi passaggi.

Per l’uso reale: verificare un dominio mittente, cambiare `RESEND_FROM`, controllare `RESTAURANT_EMAIL` e impostare `DEMO_MODE="false"`. Collegare il dominio web comporta anche l’aggiornamento di `PUBLIC_ORIGIN`, percorsi Access, webhook Resend e link Telegram. Conservare il database e i dettagli storici; non reinviare le notifiche dei vecchi ordini di prova come ordini reali.

## 4. Telegram

Nell'app Telegram, il titolare deve creare il bot con **@BotFather**, comando `/newbot`, e un gruppo **privato “Ordini”**. Aggiungere il bot e lo staff, consentendo al bot di pubblicare messaggi. Non occorre renderlo amministratore se i permessi del gruppo consentono l'invio.

Per il collaudo del 9 dicembre 2026 l’utente ha creato `@hatasan_bologna_ordini_bot` e il gruppo “Ordini Demo Hata San”, salvato `TELEGRAM_BOT_TOKEN` e `TELEGRAM_CHAT_ID` in Cloudflare e confermato la ricezione del primo messaggio demo dopo “Riprova invio” nell’area staff.

Per ottenere il chat ID creare un gruppo privato di prova, aggiungere il bot e inviare nel gruppo `/start@hatasan_bologna_ordini_bot`. Poi eseguire:

```sh
node scripts/telegram-chat-id.mjs hatasan_bologna_ordini_bot
```

Il comando chiede nuovamente il token con input nascosto, verifica il nome del bot e legge `getUpdates` senza inviare messaggi o confermare/cancellare gli aggiornamenti. Ripristina i tipi di aggiornamento predefiniti con `allowed_updates: []`, evitando filtri precedenti, e attende fino a 20 secondi: durante la ricerca inviare un nuovo `/start@hatasan_bologna_ordini_bot` nel gruppo. Il filtro vale per gli aggiornamenti successivi alla chiamata; se la ricerca termina prima dell’invio, inviare il comando Telegram e ripetere la ricerca. Mostra soltanto titolo, tipo e ID dei gruppi; non salva il token né mostra i messaggi privati. Copiare l’ID completo, compreso il segno meno, nel segreto `TELEGRAM_CHAT_ID`. Gli ID dei supergruppi iniziano normalmente con `-100`. Non impostare un webhook Telegram: questo sistema invia messaggi e non richiede comandi dal gruppo. La creazione tramite BotFather richiede l’account Telegram del titolare. Una volta configurato il gruppo, il recupero automatico può pubblicare anche il messaggio demo precedentemente bloccato; le email già inviate non vengono ripetute.

## 5. Raggio di consegna

Il 9 dicembre 2026 l’utente ha confermato il salvataggio di `GEOAPIFY_API_KEY`, l’inserimento delle coordinate proposte (44.480618, 11.362082) e l’abilitazione della consegna dall’area staff. L’API pubblica conferma la consegna abilitata con 8 giorni disponibili e `demo: true` nel catalogo. Il primo ordine demo con consegna all’indirizzo del ristorante è stato accettato con distanza salvata di circa 0,014 km, due email consegnate e Telegram inviato. Blocchi fuori raggio e per indirizzo incompleto verificati dall’utente.

Creare una chiave Geoapify per il controllo dell'indirizzo sul server. Configurare le coordinate esatte di Via Augusto Murri 77 nell'area staff. Il server richiede un risultato a livello di edificio, civico e confidenza almeno 0,9, poi verifica **5 km in linea d'aria**, senza fidarsi di coordinate inviate dal browser. La definizione del raggio va confermata con il ristoratore. Indirizzi ambigui o servizio indisponibile bloccano la consegna; il cliente conserva i dati e può scegliere il ritiro o chiedere assistenza. Il servizio riceve soltanto l'indirizzo, senza nome/email/telefono. L'attribuzione Geoapify/OpenStreetMap è mostrata nel checkout. [Documentazione geocodifica e confidenza](https://apidocs.geoapify.com/docs/geocoding/forward-geocoding/).

La consegna può essere disabilitata nella sezione Orari se si desidera iniziare con il solo ritiro.

## 6. Variabili e segreti Cloudflare

I valori non segreti possono essere aggiunti a `vars` in `wrangler.jsonc`. Per conservarli fuori dal repository e non perderli ai deploy, si possono impostare anch'essi come segreti. Eseguire ogni comando e incollare il valore nel prompt, **mai nel codice o nella chat**:

```sh
npx wrangler secret put PUBLIC_ORIGIN
npx wrangler secret put ACCESS_ISSUER
npx wrangler secret put ACCESS_AUD
npx wrangler secret put STAFF_EMAILS
npx wrangler secret put RESEND_FROM
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put RESEND_WEBHOOK_SECRET
npx wrangler secret put TELEGRAM_BOT_TOKEN
npx wrangler secret put TELEGRAM_CHAT_ID
npx wrangler secret put GEOAPIFY_API_KEY
```

`PUBLIC_ORIGIN`: `https://hatasan.temp1234.workers.dev` (senza `/index.html`). `STAFF_EMAILS`: email autorizzate separate da virgola, coerenti con Access. `RESTAURANT_EMAIL` è già configurabile in `vars`, inizialmente `hatasanbologna@gmail.com`; per le prove usare un destinatario concordato. Per Telegram usare inizialmente un gruppo di prova concordato. Al cambio dominio aggiornare origine, percorsi Access e webhook insieme.

## 7. GitHub e prima pubblicazione

Il workflow `.github/workflows/deploy.yml` esegue test, verifica configurazione, build, controllo account e accesso D1 con una query di sola lettura, migrazioni remote e deploy. Il controllo confronta il secret account con `account_id` nel progetto e mostra solo l’ID pubblico del token, mai il suo valore segreto. I secret GitHub esistenti `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID` devono appartenere allo stesso account. Al token servono anche permessi D1 Edit e R2 Storage Edit per i nuovi binding, oltre ai permessi Workers già presenti.

**Prima del primo push su main**, creare D1/R2 e inserire l'UUID reale. Finché resta l'UUID segnaposto il workflow si ferma prima del deploy, mantenendo online la versione precedente. Se la pubblicazione è gestita anche da Workers Builds, evitare due pipeline concorrenti e usare gli stessi comandi di test/migrazione prima del deploy.

Controllo locale del pacchetto, senza pubblicare:

```sh
npm run test:orders
npm run build
npx wrangler deploy --dry-run
```

Dopo il primo deploy aprire `/staff/`, controllare il calendario e le regole commerciali, inserire gli allergeni verificati, valutare i piatti venduti a peso, scegliere anticipi e giorni prenotabili e salvare **“Ho verificato questi valori…”** per aprire gli ordini. I valori iniziali sono cena tutti i giorni 19:00–23:30, pranzo ven–dom 12:00–14:30, anticipo provvisorio ritiro 30 minuti / consegna 60 minuti, massimo 7 giorni, intervalli di 15 minuti. L'ordinazione iniziale è disabilitata per permettere questa verifica.

Gli articoli Wagyu a 70 €/etto mantengono prezzo e descrizione originali: una quantità nel carrello corrisponde all'unità da 100 g, le note non ricalcolano il prezzo per una pezzatura diversa. Verificare l'offerta col ristoratore; se serve un prezzo definitivo per pezzature libere, archiviare quei piatti fino a una regola operativa concordata.

La prova finale su destinatari reali è ancora da effettuare: vedere [VERIFICA.md](VERIFICA.md).

## Sviluppo locale

Node 24 o successivo, dipendenze già presenti. `npm run db:migrate:local`, poi `npm run build` e `npm run dev:orders`. Copiare `.dev.vars.example` in `.dev.vars` per i valori locali. Non esporre il server di sviluppo su Internet.

Il sito aperto con il solo server statico non ha API: usare Wrangler per consultare D1 locale. L'area staff richiede un JWT Access valido anche in locale; le prove automatiche generano JWT firmati **soltanto nell'harness di test**, senza aggiungere bypass nel Worker. `npm run test:orders:browser` usa Chrome locale (variabile `CHROME_PATH` se diverso dal percorso macOS predefinito), SQLite in memoria e provider simulati. Non invia email o messaggi veri.

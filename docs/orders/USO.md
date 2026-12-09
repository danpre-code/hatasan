# Uso quotidiano e recupero dati

## Inizio dell’ordine

Le pagine ordini italiana e inglese aprono un popup con ritiro/consegna, giorno e orario. Per la consegna, il cliente inserisce via, numero civico e città: prima di proseguire al menu il server verifica l’indirizzo con le stesse regole applicate all’invio finale. Un indirizzo fuori raggio o non identificabile resta nel modulo con un messaggio; si può correggerlo, scegliere il ritiro o premere **Do solo un’occhiata** per consultare il menu con il flusso precedente.

Le scelte confermate e l’indirizzo passano alla pagina, al checkout e al riepilogo dell’ordine. **Modifica dettagli** nella pagina e il comando di modifica nel checkout riaprono il popup senza svuotare il carrello o i contatti. Annullare una modifica conserva le scelte precedenti. I dati restano nella sessione della scheda e vengono riproposti a una ricarica, se gli orari sono ancora disponibili. Anche il checkout continua a consentire la modifica dell’indirizzo e a verificarlo sul server all’invio.

La prevalidazione non crea ordini né invia notifiche. Se la verifica o gli orari non sono disponibili, **Do solo un’occhiata** resta utilizzabile. Un invio precedente ancora da verificare riapre direttamente il checkout con il tentativo originale, senza modificarne i dati.

## Tablet

Aprire `https://hatasan.temp1234.workers.dev/staff/` e accedere con un'email autorizzata. Tenere il tablet alimentato e lo schermo attivo durante il servizio: un dispositivo sospeso non può garantire aggiornamenti o suoni. La pagina mostra lo stato della connessione e l'ora dell'ultimo aggiornamento riuscito; dopo una disconnessione riprova automaticamente.

Gli ordini salvati sono già accettati automaticamente. I nuovi ordini sono evidenziati in oro. Aprire **Dettaglio** per piatti, note, allergie dichiarate, indirizzo, contatti e notifiche. **Visto** registra data, ora ed email del primo membro dello staff che lo preme, condivise con gli altri dispositivi; non accetta o annulla l'ordine. Usare i filtri per oggi, prossimi giorni, una data specifica, modalità e lettura. Il caricamento è paginato; gli aggiornamenti leggono solo gli eventi successivi al cursore, senza riscaricare lo storico.

Aggiornamento ogni **8 secondi** a schermo attivo e 30 secondi in background, con recupero automatico. Il pulsante audio richiede un'attivazione esplicita ad ogni apertura; l'evidenziazione visiva resta sempre presente. Non è una notifica push e non promette consegna istantanea sul dispositivo. **Esci** termina l'accesso tramite Cloudflare. A sessione scaduta, usare “Accedi nuovamente”.

## Menu

In **Menu**, creare piatti/categorie o premere Modifica. Nomi e descrizioni hanno campi IT/EN sullo stesso piatto. Compilare prezzi, allergeni verificati, categoria, ordinamento e foto; salvare pubblica subito, senza deploy. I visitatori vedono le modifiche entro **45 secondi** (cache Worker 15 s + rilettura browser ogni 30 s). I checkout verificano sempre D1 direttamente, senza usare quella cache. Le pagine Menu collegano il catalogo aggiornato; i PDF restano documenti stampati della loro edizione, senza rigenerazione automatica. Se un collega ha salvato nel frattempo, viene segnalato un conflitto: ricaricare il menu prima di ripetere la modifica.

“Segna esaurito/disponibile” aggiorna rapidamente la disponibilità sì/no. Archiviare nasconde il piatto o la categoria dal catalogo pubblico senza cancellare gli ordini passati. L'ordinamento numerico più basso compare prima; gli identificativi non cambiano. Gli ordini storici conservano nomi in entrambe le lingue, descrizioni, allergeni, prezzi e note applicati al momento dell'acquisto.

## Orari e chiusure

La sezione **Orari e chiusure** permette più servizi per ciascun giorno della settimana, anticipo distinto per ritiro/consegna, massimo giorni prenotabili e intervallo delle fasce. Le ore sono sempre **Europe/Rome**, inclusa l'ora legale. Il server esclude gli orari passati, quelli senza anticipo sufficiente e le ore inesistenti nel passaggio all'ora legale.

Per una chiusura scegliere Dal e Al (incluso), lasciare vuoti i servizi eccezionali e premere **Aggiungi giorno / periodo**, poi **Salva orari e chiusure**. Per un'apertura straordinaria indicare gli intervalli, es. `12:00-14:30, 19:00-22:30`. Le eccezioni sostituiscono completamente i servizi del giorno. Rimuovere un'eccezione ripristina la settimana normale. Sono consentite fino a 366 date di eccezione; eliminare periodicamente quelle ormai passate.

“Il prima possibile” compare soltanto durante un servizio se resta almeno l'anticipo minimo prima della chiusura. Non viene mostrata una stima numerica inventata: il database salva la scelta `asap` e la stima `null`. Gli altri orari sono richieste, non appuntamenti garantiti. Se una fascia scade mentre il cliente compila, l'ordine viene bloccato con i dati conservati e deve essere ricontrollato scegliendo una nuova fascia.

## Notifiche

Il database è il riferimento operativo. Ogni ordine crea, nella stessa transazione, tre notifiche persistenti e indipendenti: email ristorante, email cliente nella sua lingua e Telegram. Partono subito dopo il salvataggio, direttamente dal backend. Un Cron **Cloudflare interno** ogni minuto recupera i tentativi pendenti; non dipende da n8n, Zapier, Make o altri strumenti periodici esterni.

| Stato | Significato / azione |
| --- | --- |
| pending / processing | In attesa o invio in corso; l'ordine è già salvato. |
| sent | Provider ha accettato l'invio. Per Telegram il messaggio ha un ID, non prova una notifica sul telefono. |
| delivered | Resend segnala consegna al server destinatario, non lettura. |
| delivery_delayed | Provider segnala ritardo; seguire lo stato in Resend e sul tablet. |
| retry | Errore temporaneo o limite 429; ritentativo con attesa crescente e rispetto di Retry-After. |
| blocked | Manca una configurazione; impostarla e usare Riprova invio oppure attendere il recupero automatico. |
| failed / bounced / complained / suppressed | Controllare servizio e destinatario; non ripetere automaticamente verso un indirizzo rifiutato. |
| unknown | Esito ambiguo o finestra sicura scaduta: controllare il provider/gruppo prima di qualsiasi reinvio. |

I problemi persistenti sono evidenziati in **Notifiche** e nel dettaglio ordine. Sono registrati tentativi e risultati, oltre agli eventi del provider. Gli errori delle notifiche non annullano l'ordine.

Resend riceve una chiave di idempotenza stabile e lo stesso contenuto a ogni tentativo. La sua deduplicazione dura [24 ore](https://resend.com/docs/dashboard/emails/idempotency-keys); il sistema sospende gli invii incerti dopo 23 ore. Gli errori temporanei sono ritentati fino a 8 invii per ciclo; il tasto Riprova è consentito solo per fallimenti/configurazioni compatibili con la finestra sicura.

Telegram Bot API non offre una chiave di idempotenza per [sendMessage](https://core.telegram.org/bots/api#sendmessage). Un timeout, un HTTP 5xx o un processo interrotto dopo la presa in carico non consentono di sapere con certezza se il messaggio è arrivato: il sistema conserva `unknown` e non lo reinvia automaticamente. Gli errori espliciti 429 vengono ritentati. Questa scelta evita duplicati automatici, ma richiede una verifica manuale degli esiti ambigui. Nessun sistema può promettere contemporaneamente invio Telegram sempre riuscito e assenza assoluta di duplicati dopo una risposta persa.

Per riconciliare un esito ambiguo, controllare numero d'ordine sul provider e nel gruppo, annotare l'ID del messaggio/email nel database e aggiornare lo stato a `sent` se presente. Se certamente assente, un amministratore può riportarlo a `pending` via D1, dopo verifica della finestra Resend; non cambiare chiave e payload di un'email forse già accettata. I casi oltre 23 ore richiedono un intervento tecnico esplicito, non il pulsante Riprova.

## Esportare e recuperare

Da un computer autorizzato:

```sh
npx wrangler d1 export hatasan-orders --remote --output /PERCORSO-PROTETTO/hatasan-backup.sql
npx wrangler d1 time-travel info hatasan-orders --timestamp 2026-12-08T10:00:00Z
```

Conservare il dump fuori dal sito e da Git: contiene dati personali e i riepiloghi delle notifiche. Esportare separatamente il bucket R2 con un client S3 autorizzato; D1 conserva gli URL, non i byte delle foto. Per ripristinare un dump, creare prima un database D1 separato e importarvi il file con `wrangler d1 execute NOME-RECUPERO --remote --file /PERCORSO-PROTETTO/hatasan-backup.sql`, verificare i dati, poi decidere il cambio binding. Non importare sopra il database operativo senza un piano concordato.

D1 [Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/) offre 7 giorni di recupero sul piano Free e 30 sul Paid. Un ripristino del database operativo può far riapparire notifiche pendenti già inviate: sospendere temporaneamente ordini/cron e riconciliare gli invii prima di ripartire. Il comando di restore modifica dati reali: eseguirlo solo dopo aver esportato lo stato corrente e scelto il punto corretto.

Concordare col titolare la conservazione dei dati e dei backup; l'implementazione non cancella automaticamente gli ordini storici.

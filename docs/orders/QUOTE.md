# Quote e costi

Riferimenti ufficiali consultati l'**8 dicembre 2026**. Verificare nuovamente nei rispettivi account prima dell'attivazione: i piani possono cambiare e le quote sono condivise con gli altri utilizzi dell'account.

| Servizio | Piano gratuito verificato | Implicazione |
| --- | --- | --- |
| [Workers](https://developers.cloudflare.com/workers/platform/limits/) | 100.000 richieste/giorno, 10 ms CPU per richiesta, 50 subrequest | API, staff e foto passano dal Worker; gli asset statici ordinari restano sulla pipeline esistente. Provare consumo CPU e picchi reali prima di scegliere il piano. |
| [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) e [limiti](https://developers.cloudflare.com/d1/platform/limits/) | 5 milioni righe lette/giorno, 100.000 scritte/giorno, 5 GB complessivi, massimo 500 MB per database Free | Righe di ordine, indici, outbox, tentativi e feed generano più scritture per ordine. Le quote non sono “numero ordini”. |
| [R2 Standard](https://developers.cloudflare.com/r2/pricing/) | 10 GB-mese, 1 milione operazioni Class A/mese, 10 milioni Class B/mese; egress gratuito | Le foto sostituite restano nel bucket finché eliminate; ogni nuova foto è una scrittura. Il piano Infrequent Access non ha le stesse franchigie. |
| [Resend](https://resend.com/pricing) | 3.000 email/mese, massimo 100/giorno | Due email per ordine: tetto teorico 1.500 ordini/mese e 50/giorno, ridotto dagli altri invii. Un canale fallito non cancella l'ordine. |
| [Geoapify](https://www.geoapify.com/pricing/) | 3.000 crediti/giorno, fino a 5 richieste/s; geocodifica semplice 1 credito/richiesta | Controllo indirizzo per invio consegna; gli errori o il superamento quota bloccano quel checkout, mantenendo i dati. È richiesta attribuzione. |

Il piano R2 Standard indica attualmente 0,015 USD/GB-mese oltre la franchigia, con passaggio annunciato a 0,0185 USD per nuove sottoscrizioni dal 1 gennaio 2027 e per quelle esistenti dal 15 marzo 2027: consultare la [pagina prezzi R2](https://developers.cloudflare.com/r2/pricing/) per la propria situazione. Non è promessa gratuità illimitata.

Un tablet attivo 8 ore con polling ogni 8 secondi genera circa 3.600 richieste al giorno, più il controllo problemi ogni 30 secondi e i dettagli. Il polling del feed senza modifiche legge l'indice dalla posizione corrente, senza rileggere tutti gli ordini. Il menu pubblico usa cache di 15 secondi e i browser lo rileggono ogni 30 secondi: traffico e distribuzione dei punti di presenza cambiano il carico effettivo. Il Cron interno ogni minuto recupera al massimo tre notifiche per invocazione e rimane inattivo se non ne trova.

Monitorare richieste/CPU Worker, righe D1 lette/scritte e dimensione database, storage/operazioni R2 e consumo email giornaliero/mensile nei dashboard. Configurare una regola di rate limiting Cloudflare per `POST /api/orders` compatibile con il traffico previsto e con il piano disponibile; gli identificativi idempotenti impediscono i duplicati, non impediscono a un client di creare tentativi differenti. Una crescita sostenuta, picchi o abuso possono richiedere un piano a pagamento. Non sono state eseguite misure CPU o prove di carico sul servizio remoto.

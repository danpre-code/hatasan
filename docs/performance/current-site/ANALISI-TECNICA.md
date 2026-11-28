# Analisi delle prestazioni del sito attuale Hata San

Il sito presenta costi distinti di trasferimento, elaborazione e stabilità visiva. I risultati numerici completi e la variabilità sono nel [riepilogo](tables/riepilogo.md); i [singoli risultati](tables/runs.csv) collegano ciascuna misura all'URL finale e al report originale. I dati sono di laboratorio, ottenuti con Lighthouse 13.6.0 e Chrome 158.0.8127.37 secondo il [protocollo](PROTOCOLLO.md).

## Pagine rappresentative

| ID | URL richiesto | Riscontro e funzione |
|---|---|---|
| root | `https://www.hatasanrestaurant.it/` | HTTP 200 per un documento iniziale con video e logo; il browser naviga poi a `/Home/` via JavaScript. Scenario di ingresso distinto. |
| home | `https://www.hatasanrestaurant.it/home/` | HTTP 200, presentazione del ristorante, business lunch, ambienti e accesso a prenotazioni e ordini. URL minuscolo presente nei link della navigazione. |
| menu | `https://www.hatasanrestaurant.it/menu/` | HTTP 200, presentazione e collegamenti a menu food, drink e business lunch. |
| contatti | `https://www.hatasanrestaurant.it/contatti/` | HTTP 200, recapiti, indirizzo, indicazioni e iframe Google Maps. |
| take-away | `https://www.hatasanrestaurant.it/take-away/` | HTTP 200, catalogo e comandi di acquisto; si misura solo il caricamento iniziale. |

`/Home/` è anche collegato nel sito ed è la destinazione del documento iniziale; non è stato aggiunto un ulteriore ciclo di sei visite del medesimo contenuto. Il [censimento](originals/discovery/inventory.json) conserva i link estratti dalle pagine effettivamente scaricate. I link a prenotazioni esterne e carrello sono registrati ma non attivati. Gli URL del nuovo progetto locale non sono stati utilizzati per dedurre le pagine del sito pubblico.

Il sito collega anche `/manu-hata-san-aprile-2026/`, `/menu-drink/` e `/business-lunch-2/`. Il [censimento supplementare](originals/discovery/extra-inventory.json) conserva stato, reindirizzamenti, URL finale, dimensione e tempo totale GET dei documenti, oltre alla sitemap delle pagine. I PDF hanno una rilevazione separata: Lighthouse per pagine HTML non fornisce un confronto attendibile del rendering del lettore PDF. Il loro peso non è incluso nel caricamento di `/menu/` se non vengono aperti.

La sitemap contiene 14 URL di pagina, inclusi `/chi-siamo/` e altri percorsi (`/copia/`, `/prova/`, `/775-2/`, `/ordina-no/`, `/prova-ordini-safe/`), oltre ad account, carrello e pagamento. Questi percorsi aggiuntivi non sono stati navigati. Una sola GET su `/chi-siamo/` ha restituito HTTP 200, ma nell'HTML non compaiono contenuti informativi nel corpo oltre al footer Altervista, né link della navigazione principale: non è stata inclusa come pagina rappresentativa nei test ripetuti. La sola presenza in sitemap non ne certifica un percorso attivo per il visitatore. [URL della sitemap](originals/discovery/page-sitemap-urls.json), [risposta chi siamo](originals/discovery/chi-siamo-fetch.json), [HTML](originals/discovery/chi-siamo.body).

I tre collegamenti al menu rispondono con 301 verso PDF: food **468.480 byte**, drink **1.827.340 byte**, business lunch **1.095.861 byte**. Ogni documento ha una sola GET esplorativa, senza throttling simulato, quindi non una mediana desktop/mobile; tempi e URL finali sono in [linked-documents.csv](tables/linked-documents.csv). Non vanno sommati automaticamente al peso della pagina menu.

## Evidenze osservate e impatto

| Priorità | Evidenza verificabile | Impatto e intervento da valutare |
|---|---|---|
| Alta | La home scarica immagini di grandi dimensioni. Nel [report home mobile 1](originals/lighthouse/home-mobile-1.report.html), `Hata-San-Robata.png` trasferisce circa 2,21 MB; `36-Piatto.jpg` circa 1,09 MB. Il desktop usa anche `sfondo-hata-finale.webp`, circa 1,42 MB. Sono misure della singola prova indicata, non mediane delle risorse. | Il contenuto principale arriva tardi sul profilo mobile. Valutare dimensioni responsive, compressione, caricamento delle immagini fuori schermo e priorità dell'immagine principale. La sola estensione WebP non garantisce un file leggero. |
| Alta | Il widget Guestplan trasferisce circa 1,26 MB nella prima prova di home, menu e contatti. Gli audit `third-parties-insight` e `unused-javascript` ne registrano byte e attività; gli screenshot mostrano il pannello desktop aperto senza clic. | Prenotazioni e telemetria contendono rete e CPU ai contenuti. Valutare quando caricare e aprire il widget, conservando un accesso rapido alla prenotazione. La quota di JavaScript non usata nel caricamento iniziale può servire dopo un'interazione. |
| Alta | Gli audit CLS riportano spostamenti del body, delle sezioni e di altri elementi. Nel primo menu mobile il body contribuisce circa 0,595 al CLS; nei primi contatti desktop circa 0,790. Il totale e la variabilità di ciascuna serie sono nelle tabelle. | La pagina cambia posizione mentre viene letta, con possibile perdita del punto di lettura o spostamento dei pulsanti. Verificare geometria iniziale, font, intestazione, preloader e inserimenti dinamici. Gli elementi segnalati sono coinvolti nello spostamento; l'attribuzione causale richiede analisi del CSS e dell'esecuzione. |
| Alta | Il primo take-away mobile contiene circa 29.222 elementi DOM secondo `dom-size-insight`, con TBT di circa 3,7 s e circa 12,1 s di lavoro sul thread principale riportato dall'audit. La pagina HTML scaricata in discovery pesa circa 1,72 MB prima della compressione. [Report originale](originals/lighthouse/take-away-mobile-1.report.html). | Il catalogo richiede molta elaborazione sul dispositivo. Valutare struttura e quantità di contenuti iniziali, annidamento e caricamento progressivo dei gruppi. I 12,1 s non sono una misura di attesa continua e TBT non è INP. |
| Media | Il documento iniziale contiene uno scroll automatico e un `setTimeout` di 6500 ms prima di `window.location.href = .../Home/`, dopo il raggiungimento del fondo. [HTML originale](originals/discovery/root.html). I report `root` confermano la destinazione e segnalano il cambio URL. | L'ingresso aggiunge un passaggio prima dei contenuti utili. Valutare un accesso diretto ai contenuti. Non attribuire l'intera differenza dei punteggi al solo reindirizzamento. |
| Media | I report rilevano richieste CSS che bloccano il rendering, CSS e JS non utilizzati nella finestra iniziale, font locali TTF/OTF e risorse WordPress, Divi e WooCommerce anche su pagine informative. Le voci e le stime sono in `audits.csv` e nei JSON. | Possibile concorrenza nella fase iniziale. Valutare quali asset servono per ciascuna pagina e ridurre quelli non necessari. I risparmi degli audit sono stime, non tempi già guadagnati. |
| Media | Le attese di risposta del documento principale variano fra prove. I log CDP conservano `av-cache`, `age`, `server-timing`, DNS, connessione e ricezione degli header nel [CSV documenti](tables/documents.csv). | La cache lato server e la catena di risposta possono contribuire alla variabilità. Non è possibile attribuire il tempo al solo hosting o a uno specifico plugin senza accesso al server. |

Le risorse e i loro tempi sono elencati integralmente in [resources.csv](tables/resources.csv); [evidence.json](tables/evidence.json) seleziona per ogni pagina e profilo la prova con LCP centrale e conserva gli audit più utili. Questa selezione è un esempio diagnostico: le altre mediane non provengono necessariamente dalla stessa prova.

L'ingresso ha anche un riscontro temporale indipendente dai paint invalidi: nelle prime tre prove per profilo la richiesta a `/Home/` parte dopo una mediana di **7,11 s su mobile** (7,05–7,20 s) e **7,18 s su desktop** (7,12–7,29 s), rispetto alla prima richiesta del documento `/`. Sono timestamp CDP osservati sulla connessione disponibile, non tempi simulati né un LCP. I sei campioni sono in [root-navigation.csv](tables/root-navigation.csv). La prova sostitutiva, se presente, rimane separata da questa serie iniziale.

Il preloader può inoltre influenzare il significato di LCP: nel primo menu mobile e nel take-away desktop rappresentativo, `lcp-breakdown-insight` identifica `div.the-preloader-image` come elemento LCP. Il dato conserva il suo valore come metrica tecnica, ma non prova quando sia diventato consultabile il menu. Un futuro LCP riferito a un diverso elemento va interpretato anche semanticamente, oltre che numericamente.

## Ipotesi da verificare

La combinazione di immagini pesanti, trasferimenti di terze parti e ritardo di scoperta/priorità delle immagini è compatibile con l'LCP mobile elevato. Per isolare il contributo di ciascun fattore occorrerebbe una variante controllata e una nuova misura; non sono state bloccate risorse durante questa baseline.

Il DOM molto esteso del take-away è compatibile con lavoro elevato di stile e layout, ma non prova che ogni blocco derivi dal DOM: gli audit rilevano anche scripting e altre attività. Non viene identificato un unico plugin come causa certa.

I diagnostici CLS associano alcuni spostamenti a immagini e font. Alcuni elementi segnalati hanno già attributi `width` e `height` nell'HTML: la dicitura automatica sulle dimensioni non basta a concludere che tutti gli attributi siano assenti. Vanno verificate anche le regole CSS e la struttura iniziale. L'apertura del widget è osservabile, ma non è stata dimostrata come causa principale del CLS.

## Attendibilità e limiti

La raccolta mantiene cache browser fredda, ordine e profili costanti; la variabilità residua comprende rete, cache server e contenuti dinamici. Il benchmark CPU Lighthouse varia fra 2480 e 2990,5: l'host non è un dispositivo di laboratorio calibrato. Le metriche simulate sono separate da quelle osservate. Con tre prove per gruppo si ottiene una baseline operativa, non una stima statistica del comportamento di tutti i visitatori.

Lo scenario `root` è più fragile per Lighthouse: il cambio di documento può invalidare le metriche di paint. Gli errori di audit sono conservati in `runs.csv`, anche quando il processo termina con codice zero e `runtimeError` è nullo. Una prova senza FCP/LCP non diventa zero millisecondi e non entra nelle mediane. Gli avvisi di reindirizzamento restano associati anche alle prove valide. I tempi Lighthouse del documento finale non certificano il tempo totale dall'ingresso iniziale; il differimento della richiesta del secondo documento è disponibile nei tempi CDP, sulla rete osservata.

`DOMContentLoaded` e gli altri timestamp di traccia sono conservati come diagnostica grezza. In alcune prove i valori riportati sono prossimi a zero: non vengono interpretati come prova di caricamento istantaneo. Le conclusioni si basano soprattutto su LCP, FCP, CLS, TBT, risorse e schermate.

INP non è stato misurato tramite interazioni. TBT, TTI e max-potential-FID non sono sostituti di INP. Lo stato dei dati PageSpeed/CrUX e le relative limitazioni sono descritti separatamente in [DATI-SUL-CAMPO.md](DATI-SUL-CAMPO.md).

## Confronto successivo

La [tabella attuale e nuovo](tables/confronto-attuale-nuovo.md) e il [CSV completo](tables/confronto-attuale-nuovo.csv) contengono i risultati attuali e celle vuote per il nuovo sito. Il confronto dovrà abbinare funzioni equivalenti e le condizioni del protocollo. Nessun guadagno può essere attribuito al rifacimento confrontando, per esempio, questa baseline pubblica con un sito locale, una singola prova PageSpeed remota o versioni differenti di Lighthouse.

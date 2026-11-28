"""Create the customer summary from completed aggregate CSV; no network."""
import csv,pathlib
root=pathlib.Path(__file__).resolve().parents[1]
rows=list(csv.DictReader((root/'tables/summary.csv').open()))
v={(r['page'],r['device'],r['metric']):float(r['median']) for r in rows}
def f(p,d,m,scale=1,dec=2):return f'{v[(p,d,m)]/scale:.{dec}f}'.replace('.',',')
lines=['# Prestazioni del sito attuale Hata San','',
'Le misurazioni del 24 e 25 novembre 2026 confermano una lentezza del caricamento principale soprattutto su mobile. Le pagine hanno problemi diversi: la home trasferisce molte immagini, il menu e altre pagine si spostano durante il caricamento, e il take-away richiede molta elaborazione al browser. Questi comportamenti possono rendere più faticoso consultare il ristorante e arrivare ai comandi utili; la baseline non misura prenotazioni perse o tasso di abbandono.','',
'Sono state effettuate tre prove valide per pagina e profilo sulle pagine dirette sotto indicate, con Lighthouse, cache browser fredda e condizioni documentate. I secondi sono valori mediani di laboratorio: il profilo mobile simula una rete lenta e una CPU rallentata. Non rappresentano il tempo di attesa di ogni cliente.','',
'| Pagina | LCP su mobile | LCP su desktop | Dati scaricati su mobile |',
'|---|---:|---:|---:|']
for page,label in [('home','Home'),('menu','Menu'),('contatti','Contatti'),('take-away','Take-away')]:
    lines.append(f"| {label} | {f(page,'mobile','lcp_ms',1000)} s | {f(page,'desktop','lcp_ms',1000)} s | {f(page,'mobile','transfer_bytes',1000000)} MB |")
lines+=['',
'La misura riportata è LCP, l’elemento grande rilevato durante il caricamento. In alcune prove il preloader stesso diventa l’elemento misurato: LCP non certifica quando il menu sia consultabile o la pagina sia pronta a ogni interazione. Il [riepilogo tecnico](tables/riepilogo.md) mostra anche minimo e massimo delle tre prove, stabilità visiva, blocchi di elaborazione, richieste e tempi di risposta.','',
'## Problemi che incidono sulla visita','',
f"- **Home pesante:** circa {f('home','mobile','transfer_bytes',1000000)} MB già nel caricamento misurato su mobile. Immagini singole superano uno o due megabyte. Alleggerire e dare priorità ai contenuti iniziali è una delle aree principali su cui verificare il nuovo sito.",
'- **Contenuti che cambiano posizione:** i test registrano spostamenti rilevanti del layout su menu, contatti desktop e catalogo. Questo può far perdere il punto di lettura e spostare i comandi. Il comportamento cambia secondo pagina, dispositivo e prova.',
f"- **Catalogo impegnativo:** il take-away ha un documento molto esteso; sul profilo mobile il blocco totale rilevato è circa {f('take-away','mobile','tbt_ms',1000)} secondi. Questa è una misura di lavoro bloccante durante il caricamento, non il tempo misurato di risposta a un clic.",
'- **Ingresso e servizi aggiuntivi:** aprendo la radice del dominio, nei test la richiesta della home parte dopo circa 7,1–7,2 secondi, prima ancora di caricare quel documento. Questo ritardo è osservato sulla rete disponibile e separato dai tempi simulati della tabella. Il widget di prenotazione è un’ulteriore risorsa significativa nelle pagine informative.','',
'## Come verificare il nuovo sito','',
'La [tabella di confronto](tables/confronto-attuale-nuovo.md) lascia vuote tutte le misure del nuovo sito. Andrà compilata dopo prove ripetute sul nuovo ambiente pubblico nelle condizioni del [protocollo](PROTOCOLLO.md). Un confronto con un sito locale o con un diverso servizio di test non dimostra da solo un miglioramento.','',
'I [dati reali dei visitatori](DATI-SUL-CAMPO.md) sono separati dai test di laboratorio. Questa baseline non attribuisce ai visitatori reali i risultati simulati e non presenta TBT come INP. I report originali, le tracce e le schermate sono conservati insieme ai CSV per consentire la verifica delle conclusioni.','']
(root/'SINTESI.md').write_text('\n'.join(lines))
print('Customer summary generated')

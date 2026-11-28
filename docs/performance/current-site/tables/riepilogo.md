# Riepilogo delle misurazioni di laboratorio

Mediana [minimo–massimo] delle prove valide. Le pagine dirette hanno tre prove valide per combinazione; per root verificare n e avvisi, poiché il cambio di documento può invalidare la raccolta. Tempi in secondi salvo TBT in ms; CLS senza unità; MB decimali (1 MB = 1.000.000 byte). Il numero di prove effettivo per ogni metrica è in `summary.csv`.

| Pagina | Profilo | n valido | Performance /100 | LCP s | CLS | TBT ms | FCP s | Speed Index s | MB trasferiti | Richieste HTTP(S) |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| contatti | desktop | 3 | 66 [64–66] | 1.25 [1.15–1.39] | 0.792 [0.792–0.793] | 48 [46–110] | 0.81 [0.80–0.85] | 2.81 [2.61–3.17] | 3.51 [3.51–3.52] | 113 [113–113] |
| contatti | mobile | 3 | 61 [52–63] | 7.27 [7.16–7.46] | 0.000 [0.000–0.000] | 337 [286–565] | 2.31 [2.30–2.34] | 5.85 [5.70–7.23] | 3.30 [2.83–3.31] | 84 [71–88] |
| home | desktop | 3 | 48 [48–49] | 6.71 [6.36–7.80] | 0.292 [0.292–0.292] | 100 [40–103] | 1.10 [1.09–1.12] | 6.70 [5.56–7.59] | 12.43 [12.43–12.43] | 98 [98–98] |
| home | mobile | 3 | 41 [19–43] | 47.03 [46.46–47.93] | 0.001 [0.001–0.694] | 626 [621–702] | 3.56 [3.41–3.85] | 19.30 [17.84–19.38] | 13.19 [13.19–13.22] | 93 [92–96] |
| menu | desktop | 3 | 38 [38–40] | 5.06 [5.01–5.14] | 0.831 [0.831–0.831] | 83 [82–86] | 1.85 [1.70–1.87] | 3.34 [2.75–3.61] | 4.72 [4.72–4.72] | 73 [73–77] |
| menu | mobile | 3 | 23 [17–24] | 24.00 [23.74–24.21] | 0.644 [0.644–0.644] | 700 [571–1280] | 3.08 [2.86–3.11] | 7.41 [6.17–9.24] | 4.72 [4.71–4.72] | 72 [68–72] |
| root | desktop | 2 | 54 [46–62] | 5.01 [2.99–7.03] | 0.292 [0.292–0.292] | 23 [0–46] | 1.52 [1.50–1.53] | 4.72 [1.54–7.90] | 10.15 [5.15–15.15] | 146 [137–154] |
| root | mobile | 2 | 37 [13–61] | 26.62 [14.08–39.17] | 0.402 [0.111–0.694] | 455 [138–773] | 4.97 [3.63–6.32] | 11.62 [4.45–18.79] | 9.32 [5.15–13.50] | 145 [142–148] |
| take-away | desktop | 3 | 19 [16–21] | 4.82 [4.59–6.00] | 0.768 [0.768–0.773] | 516 [477–571] | 1.15 [1.15–1.85] | 4.34 [4.20–4.89] | 8.43 [8.43–8.43] | 146 [146–146] |
| take-away | mobile | 3 | 6 [5–30] | 25.57 [18.18–25.63] | 1.000 [0.001–1.000] | 3757 [3712–3947] | 3.02 [3.02–3.14] | 14.79 [14.74–16.27] | 8.43 [8.43–8.43] | 146 [146–146] |

Le metriche LCP/FCP/TBT/Speed Index sono quelle del modello Lighthouse `simulate`; peso e richieste appartengono alla raccolta osservata sulla rete locale. Non sono il costo di una visita completa con scorrimento o download dei PDF. Le prove `root` includono un cambio di documento verso `/Home/` segnalato da Lighthouse: vanno interpretate separatamente dai caricamenti diretti.

| Pagina | Profilo | TTFB simulato s | Attesa risposta documento osservata s | LCP osservato s | DOMContentLoaded osservato s | load osservato s |
|---|---|---:|---:|---:|---:|---:|
| contatti | desktop | 1.41 [1.35–2.19] | 1.29 [1.25–2.09] | 1.94 [1.94–2.72] | 0.00 [0.00–2.93] | 3.35 [2.73–3.40] |
| contatti | mobile | 1.31 [0.65–2.07] | 1.23 [0.08–1.98] | 2.04 [0.88–2.82] | 2.00 [0.83–2.88] | 2.28 [1.33–3.60] |
| home | desktop | 1.67 [0.36–2.64] | 1.58 [0.05–2.55] | 7.88 [7.15–10.89] | 6.12 [0.00–7.84] | 9.43 [7.65–11.19] |
| home | mobile | 1.89 [1.58–2.45] | 1.63 [1.49–2.36] | 10.22 [9.30–11.21] | 10.20 [0.00–11.18] | 10.52 [9.60–11.52] |
| menu | desktop | 1.39 [1.03–2.07] | 1.30 [0.09–1.98] | 3.38 [2.39–4.10] | 0.00 [0.00–3.36] | 3.64 [2.79–4.34] |
| menu | mobile | 1.31 [1.02–1.50] | 0.05 [0.04–1.41] | 2.21 [2.14–3.72] | 2.08 [0.00–3.66] | 2.47 [2.36–4.07] |
| root | desktop | 1.44 [0.20–2.67] | 1.35 [0.04–2.66] | 6.08 [1.23–10.92] | 0.03 [0.01–0.04] | 12.09 [12.09–12.09] |
| root | mobile | 0.68 [0.66–0.70] | 0.05 [0.04–0.06] | 4.79 [1.18–8.41] | 0.02 [0.01–0.04] | 9.97 [9.97–9.97] |
| take-away | desktop | 3.87 [3.79–4.41] | 3.77 [3.70–4.32] | 9.73 [9.19–9.96] | 0.00 [0.00–9.58] | 10.19 [9.93–10.74] |
| take-away | mobile | 3.93 [3.80–4.74] | 3.84 [3.71–4.63] | 9.38 [8.35–10.40] | 0.00 [0.00–9.07] | 9.69 [9.64–10.74] |

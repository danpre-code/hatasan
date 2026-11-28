# Risultati di laboratorio

25 novembre 2026. Mediane di tre audit per cella, stesso server e profili Lighthouse. Le variazioni fra esecuzioni e i limiti sono descritti nella [relazione](README.md).

| Pagina | Profilo | Performance /100 | FCP (s) | LCP (s) | TBT (ms) | CLS | HTTP (MB) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Home | mobile | 61 → 99 | 2,30 → 1,12 | 24,80 → 1,81 | 447 → 116 | 0,006 → 0,000 | 7,942 → 0,554 |
| Home | desktop | 76 → 100 | 0,62 → 0,25 | 4,06 → 0,43 | 72 → 1 | 0,043 → 0,014 | 7,946 → 1,846 |
| Menu | mobile | 79 → 100 | 2,29 → 1,06 | 2,29 → 1,06 | 626 → 0 | 0,008 → 0,000 | 1,947 → 0,140 |
| Menu | desktop | 97 → 100 | 0,60 → 0,25 | 1,12 → 0,45 | 48 → 0 | 0,038 → 0,011 | 1,950 → 0,140 |
| Ordini | mobile | 38 → 100 | 2,39 → 1,21 | 10,48 → 1,21 | 551 → 48 | 0,417 → 0,000 | 1,556 → 0,103 |
| Ordini | desktop | 76 → 100 | 0,64 → 0,29 | 0,89 → 0,29 | 82 → 0 | 0,682 → 0,011 | 1,560 → 0,103 |

Intervalli min–max osservati (tre esecuzioni). La mediana di ogni metrica è calcolata separatamente; non corrisponde necessariamente allo stesso audit.

| Fase | Pagina | Profilo | Performance | LCP (s) | TBT (ms) | CLS |
| --- | --- | --- | --- | --- | --- | --- |
| baseline | home | mobile | 40–67 | 17,63–25,47 | 276–3225 | 0,004–0,043 |
| baseline | home | desktop | 76–77 | 4,05–4,22 | 67–86 | 0,041–0,081 |
| baseline | menu | mobile | 72–86 | 2,18–2,34 | 393–1066 | 0,005–0,029 |
| baseline | menu | desktop | 96–98 | 1,04–1,13 | 47–86 | 0,028–0,051 |
| baseline | order | mobile | 35–57 | 3,41–10,63 | 502–943 | 0,282–0,425 |
| baseline | order | desktop | 61–76 | 0,63–2,10 | 80–173 | 0,680–0,711 |
| after | home | mobile | 97–99 | 1,81–1,82 | 111–192 | 0,000–0,010 |
| after | home | desktop | 100–100 | 0,43–0,44 | 0–19 | 0,013–0,028 |
| after | menu | mobile | 100–100 | 1,06–1,06 | 0–4 | 0,000–0,000 |
| after | menu | desktop | 100–100 | 0,45–0,46 | 0–0 | 0,011–0,011 |
| after | order | mobile | 98–100 | 1,21–1,23 | 0–177 | 0,000–0,000 |
| after | order | desktop | 100–100 | 0,29–0,29 | 0–0 | 0,011–0,011 |

Home mobile: LCP mediano ridotto del 92,7%; peso HTTP della navigazione ridotto del 93,0%. Il video desktop può essere trasferito solo parzialmente durante la finestra dell'audit. Il costo di Guestplan e delle immagini lazy riappare al momento dell'uso.

Sono risultati locali, senza traffico reale e senza deploy: non dimostrano prestazioni sul campo, INP o un punteggio garantito in produzione. Nessun test ha inviato ordini o prenotazioni.

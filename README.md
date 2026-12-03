# Isola Survival

Survival 2D vista dall'alto, pensato per iPhone (12 mini) come web app. Niente pubblicità, niente App Store.

## Come si gioca

- **Muoverti**: appoggia il dito ovunque sullo schermo. Compare un joystick: spostalo per camminare. Più lo sposti, più vai veloce.
- **Raccogliere**: avvicinati a una risorsa e la raccogli da solo.
- **Attrezzi**: a mani nude raccogli rami, sassi ed erba. L'ascia apre gli alberi, il piccone le rocce. Gli attrezzi migliori (pietra, ferro) aprono le risorse rare.
- **Abilità**: Raccoglitore, Taglialegna, Minatore, Artigiano, Esploratore. Più le usi, più crescono: vai più veloce, raccogli di più, risparmi materiali.
- **Ricette**: si imparano con la pratica. Nel menu *Crea* la sezione *Da scoprire* dice come sbloccarle.
- **Base**: falò, banco da lavoro, fornace, rifugio, totem. Alcune ricette funzionano solo vicino alla struttura giusta. Rifugio e totem danno più esperienza.
- Il gioco si salva da solo nel browser.

## Installare sull'iPhone

1. Apri l'URL del gioco in **Safari**.
2. Tocca **Condividi** → **Aggiungi alla schermata Home**.
3. Apri il gioco dall'icona: si avvia a schermo intero e funziona anche offline.

Apri sempre il gioco dall'icona. Safari cancella i dati dei siti non usati per 7 giorni, ma le web app aggiunte alla Home sono escluse da questa regola. Fonte: [WebKit blog, marzo 2020](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/).

## Sviluppo

Nessuna dipendenza e nessuna build. Per provarlo in locale:

```sh
python3 -m http.server 8000
```

Poi apri `http://localhost:8000`.

| File | Contenuto |
|---|---|
| `js/data.js` | Oggetti, risorse, abilità, strutture, ricette |
| `js/world.js` | Generazione dell'isola |
| `js/game.js` | Logica, disegno, salvataggio |
| `js/ui.js` | Pannelli e notifiche |
| `js/main.js` | Input touch, ciclo di gioco |
| `sw.js` | Cache offline: cambia `VERSION` a ogni rilascio |

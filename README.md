# Isola Survival

Survival 2D vista dall'alto, pensato per iPhone (12 mini) come web app. Niente pubblicità, niente App Store.

## Come si gioca

- **Muoverti**: appoggia il dito ovunque sullo schermo. Compare un joystick: spostalo per camminare. Più lo sposti, più vai veloce.
- **Raccogliere**: avvicinati a una risorsa e la raccogli da solo. I pezzi si impilano sulla schiena, una colonna per tipo.
- **Pila**: ha un limite (in alto a destra, "Pila 4/6"). Quando è piena torna al **magazzino**: passaci sopra e i pezzi volano dentro uno alla volta. Il limite cresce con l'abilità **Forza** e con gerla e cesta.
- **Cantieri**: quando impari una struttura compare un cantiere vicino al magazzino. Passaci sopra: prende i pezzi dalla pila, poi dal magazzino, finché non è finita.
- **Botteghe**: gli attrezzi si fanno in posti specifici. Avvicinati e tocca il pulsante giallo.
  - Ceppo da lavoro: corda, attrezzi rudimentali, gerla.
  - Falò: carbone di legna.
  - Falegnameria: manici, attrezzi di pietra, cesta.
  - Fornace: lingotti di ferro.
  - Forgia: attrezzi di ferro.
- **Attrezzi**: a mani nude raccogli rami, sassi ed erba. L'ascia apre gli alberi, il piccone le rocce. Gli attrezzi migliori (pietra, ferro) aprono le risorse rare.
- **Abilità**: Raccoglitore, Taglialegna, Minatore, Forza, Artigiano, Esploratore. Più le usi, più crescono.
- **Ricette**: si imparano con la pratica. Il menu *Ricette* dice dove si fanno e, in *Da scoprire*, come sbloccarle.
- **Base**: rifugio e totem danno più esperienza.
- **Nemici**: il cerchio tratteggiato attorno al magazzino è la zona sicura. Fuori ci sono lupi, cinghiali e golem. Attacchi da solo quelli vicini. Il **pericolo** è la somma dei tuoi livelli: più cresci, più i nemici sono forti e numerosi. Più ti allontani dalla base, più sono forti: vicino al confine trovi solo nemici deboli. Anche tu ti rafforzi: ogni punto di pericolo ti dà +2 vita e +2% danni. Se vieni sconfitto perdi la pila e riappari al magazzino.
- **Armi**: clava (ceppo), lancia di pietra (falegnameria), spada di ferro (forgia). L'abilità **Guerriero** aumenta danni e vita.
- **Controller**: levetta sinistra o croce per muoverti, A usa la bottega e conferma, B chiude, X Ricette, Y Magazzino, Select Abilità, Start Menu.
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
| `js/game.js` | Logica, scena, salvataggio |
| `js/enemies.js` | Nemici e combattimento |
| `js/draw.js` | Disegno di risorse, strutture, personaggio, pila |
| `js/ui.js` | Pannelli e notifiche |
| `js/main.js` | Input touch, ciclo di gioco |
| `sw.js` | Cache offline: cambia `VERSION` a ogni rilascio |

# Isola Survival

Survival 2D vista dall'alto, pensato per iPhone (12 mini) come web app. Niente pubblicità, niente App Store.

## Storia

Sei naufragato su un'isola. L'obiettivo è **andartene con una barca**. Ma non sei solo: ogni 2 giorni approda qualcun altro.

- **Giorni**: un giorno dura 3 minuti. A fine giornata c'è la cena e un riepilogo della notte.
- **Scorta comune**: il cibo nel magazzino sfama tutto il campo, tu compreso: 2 razioni a persona ogni sera. Bacche = 1 razione, pasto cotto al falò (carne di lupo o cinghiale) = 3 razioni.
- **Fame**: se salti la cena ti muovi e raccogli più piano. Chi salta 3 cene di fila crolla: i naufraghi muoiono, tu svieni.
- **Svenimento**: svieni per fame (3 cene saltate) o per le ferite (vita a zero). Ti trovano gli alleati e chi è entro 20 tessere, dal più vicino. Ognuno decide in base a come l'hai trattato: ti salva, ti deruba (prende la pila; un alleato prende anche fino a 6 razioni dal magazzino e lascia il campo) o tira dritto. Per salvarti dalla fame servono 2 razioni.
- **Morte**: se nessuno ti salva muori. Arriva un nuovo naufrago sulla stessa isola: costruzioni e magazzino restano, abilità, attrezzi, ricette e migliorie ripartono da zero. Gli altri non ti conoscono: la fiducia torna quella iniziale, gli alleati si dividono la scorta e vanno per conto loro, i bandi decadono.
- **Regole del campo**: di notte un alleato tentato (opportunista, o affamato e sfiduciato) può prendere cibo dalla scorta comune (15% a notte). Viene visto: la mattina decidi se perdonarlo o bandirlo. Puoi bandire o revocare il bando anche parlandoci. Chi è bandito non entra nella zona sicura e non ruba dal magazzino.
- **Pericoli per i naufraghi**: gli animali attaccano anche loro, ma solo fuori dalla zona sicura: gli alleati al campo sono protetti. Hanno 30 di vita e si difendono debolmente (3 danni al secondo). Se uccidi l'animale che li ha attaccati si fidano di più di te (+15). Di notte chi vive da solo può essere ferito dagli animali (10%, 20% in carestia) e gli ostili affamati aggrediscono gli altri per prendere il loro cibo.
- **Carestie**: dal giorno 5, ogni 5 giorni, per 2 giorni il cibo ricresce 4 volte più piano. Il giorno prima arriva un avviso.
- **Come si divide il cibo** (pannello Magazzino): parti uguali, prima tu, prima gli altri.
- **Naufraghi**: alcuni chiedono aiuto, altri si accampano sulla spiaggia per conto loro, altri ancora possono rubarti. Avvicinati e tocca "Parla". Puoi accoglierli nel campo, dargli cibo, mandarli via o prendere le loro scorte. Gli alleati lavorano (cibo, legna, pietra, barca) ma mangiano dalla scorta comune. Chi viene derubato può tornare di notte a rubare. Quello che fai lo vedono anche gli altri.
- **Barca**: il cantiere è sulla spiaggia vicino al magazzino. Da finita ha 2 posti; altri si aggiungono (legno 15, corda 5 l'uno). Per partire servono 6 razioni a persona. Scegli tu chi sale.
- **Finale**: racconta chi è partito, chi è rimasto, chi è morto e cosa hai fatto. Non c'è un finale giusto o sbagliato.
- **Slot**: 3 salvataggi separati. Il vecchio salvataggio diventa lo slot 1.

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
- **Nemici**: il cerchio tratteggiato attorno al magazzino è la zona sicura. Fuori ci sono lupi, cinghiali e golem. Attacchi da solo quelli vicini. Il **pericolo** è la somma dei tuoi livelli: più cresci, più i nemici sono forti e numerosi. Più ti allontani dalla base, più sono forti: vicino al confine trovi solo nemici deboli. Anche tu ti rafforzi: ogni punto di pericolo ti dà +2 vita e +2% danni. Se vieni sconfitto svieni (vedi *Svenimento*).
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
| `js/story.js` | Giorni, cibo, naufraghi, scelte, barca, finale |
| `js/enemies.js` | Nemici e combattimento |
| `js/draw.js` | Disegno di risorse, strutture, personaggio, pila |
| `js/ui.js` | Pannelli e notifiche |
| `js/main.js` | Input touch, ciclo di gioco |
| `sw.js` | Cache offline: cambia `VERSION` a ogni rilascio |

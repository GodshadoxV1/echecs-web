# Échecs web

Un jeu d’échecs à deux joueurs sur le même appareil, directement dans le navigateur.

## Fonctionnalités

- Plateau responsive avec coordonnées des cases
- Coups légaux et détection des échecs
- Roque, prise en passant et promotion
- Échec et mat, pat, matériel insuffisant et règle des 50 coups
- Historique des coups, annulation et inversion du plateau
- Interface en français, sans dépendance externe

## Lancer le site

```bash
npm start
```

Ouvrez ensuite [http://127.0.0.1:3000](http://127.0.0.1:3000).

## Tests

```bash
npm test
npm run check
```

Le site est statique : les fichiers `index.html`, `styles.css` et `src/` peuvent être hébergés sur GitHub Pages ou tout autre hébergeur statique.

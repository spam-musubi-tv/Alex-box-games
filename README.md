# The Alex Box Games — Vol. 1

## Installation
Node.js 18 ou plus récent. Dans le dossier du projet :

```sh
npm ci
npm start
```

Ouvrir http://localhost:3000/host pour animer. Les amis scannent le QR code ou ouvrent /play sur le même réseau Wi-Fi. Choisir l'adresse réseau dans la salle d’attente si nécessaire. Pour un hébergement public, utiliser le domaine HTTPS du service et un seul processus Node (les salles sont en mémoire). Le port est configurable via PORT.

## Jouer
- Créer une salle puis choisir l'un des trois jeux dans la salle d’attente.
- Sélectionner un pack, éventuellement ajouter des questions, mélanger et limiter le nombre de manches (0 = toutes).
- Le Coupable idéal : vote nominatif, classement des personnes désignées.
- Le Détail qui tue : note de 0 à 10 ou passer, moyenne et histogramme anonymes. Pas de gagnant individuel.
- Les Aveux : oui/non/passer, puis estimation du nombre de oui (soi compris). 100 points si l'estimation est exacte, 75 à 1 d'écart, 50 à 2 d'écart, 0 au-delà. Les réponses manquantes ne comptent pas comme non. Seuls les totaux et points sont affichés, jamais les confessions individuelles. Attention : les petits groupes peuvent parfois déduire les réponses des autres.
- Fin du compte à rebours : un joueur connecté qui n'a pas répondu vote pour lui-même (Le Coupable idéal) ou valide la position de son curseur, 10 s'il ne l'a pas touché (Le Détail qui tue) ; l'estimation suit la même règle, à la moitié des joueurs par défaut (Les Aveux). Le bouton « Révéler » de l'animateur n'ajoute aucune réponse.
- Retour à la salle d’attente : conserve les joueurs et le code, réinitialise les scores.
- Les bibliothèques personnalisées sont sauvegardées dans le navigateur hôte, séparément par jeu. Les anciennes questions personnalisées restent accessibles si le domaine et le navigateur restent identiques. Les salles disparaissent au redémarrage du serveur.

## Vérification
`npm test` teste les vrais gestionnaires serveur avec un transport simulé, sans dépendances externes. Le test couvre les trois jeux, les calculs, les données publiques et la conservation des joueurs. Le test ne remplace pas un essai sur plusieurs navigateurs avec Socket.IO réel. L'installation des dépendances n'a pas abouti dans l'environnement de préparation ; aucun test visuel ou réseau réel n'a donc été effectué.

## Édition alternative — After Hours

Nouvelle identité conforme à la direction artistique validée : noir texturé, crème, vermillon, vert acide et illustration sérigraphique originale. Le titre de l'accueil est un vrai texte HTML ; les boutons ouvrent les mêmes routes /host et /play. Les écrans animateur, lobby, terminal de jeu, résultats, classement, mobile et télécommande ont été relookés.

La nouvelle couche de présentation se trouve dans `public/after-hours.css` (chargée après `style.css` et `apero-club.css`). Les polices sont locales et leurs licences OFL figurent dans `public/fonts`. L'illustration est dans `public/art/side-eye.webp`. L'en-tête utilise la nouvelle signature typographique. Les animations respectent la préférence de mouvement réduit.

Le lancement reste identique : `npm ci`, puis `npm start`. Pour comparer les éditions sans écraser ton projet, utilise un port différent (par exemple `PORT=3001 npm start`).

### Vérifications
- `npm test` : réussi (trois jeux, scores, confidentialité des données publiques, continuité de la salle d’attente).
- `node tests/remote.js` : réussi (appairage, commandes, reconnexion, révocation).
- Le moteur serveur, les scripts clients, les questions, les tests et les dépendances sont inchangés. Tous les identifiants HTML utilisés par les scripts sont préservés.
- Les mises en page comprennent des adaptations mobiles et conservent le mécanisme de mise à l'échelle existant. Le rendu réel en navigateur et les parties sur le réseau n'ont pas pu être vérifiés : le navigateur local et les dépendances npm nécessaires au lancement ne sont pas disponibles dans cet environnement. À valider après installation.


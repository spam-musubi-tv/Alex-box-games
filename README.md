# The Alex Box Games — Vol. 1

## Installation
Node.js 18 ou plus récent. Dans le dossier du projet :

```sh
npm ci
npm start
```

Ouvrir http://localhost:3000/host pour animer. Les amis scannent le QR code ou ouvrent /play sur le même réseau Wi-Fi. Choisir l'adresse réseau dans le lobby si nécessaire. Pour un hébergement public, utiliser le domaine HTTPS du service et un seul processus Node (les salles sont en mémoire). Le port est configurable via PORT.

## Jouer
- Créer une salle puis choisir l'un des trois jeux dans le lobby.
- Sélectionner un pack, éventuellement ajouter des questions, mélanger et limiter le nombre de manches (0 = toutes).
- Qui est le plus : vote nominatif, classement des personnes désignées.
- C'est un 10 mais : note de 0 à 10 ou passer, moyenne et histogramme anonymes. Pas de gagnant individuel.
- Combien parmi nous : oui/non/passer, puis estimation du nombre de oui (soi compris). 1000 points moins 250 par unité d'écart, minimum 0. Les réponses manquantes ne comptent pas comme non. Seuls les totaux et points sont affichés, jamais les confessions individuelles. Attention : les petits groupes peuvent parfois déduire les réponses des autres.
- Retour au lobby : conserve les joueurs et le code, réinitialise les scores.
- Les bibliothèques personnalisées sont sauvegardées dans le navigateur hôte, séparément par jeu. Les anciennes questions personnalisées restent accessibles si le domaine et le navigateur restent identiques. Les salles disparaissent au redémarrage du serveur.

## Vérification
`npm test` teste les vrais gestionnaires serveur avec un transport simulé, sans dépendances externes. Le test couvre les trois jeux, les calculs, les données publiques et la conservation des joueurs. Le test ne remplace pas un essai sur plusieurs navigateurs avec Socket.IO réel. L'installation des dépendances n'a pas abouti dans l'environnement de préparation ; aucun test visuel ou réseau réel n'a donc été effectué.

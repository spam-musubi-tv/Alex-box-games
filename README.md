# The Alex Box Games — Vol. 1 · After Hours (v1.2.9)

Trois jeux de soirée multijoueurs, avec écran animateur, téléphones et télécommande. La version 1.2 conserve les questions, illustrations, avatars, sons, polices locales et l'identité After Hours.

## Installation

Node.js 18 ou plus récent. Dans le dossier du projet :

```sh
npm ci
npm start
```

Ouvre http://localhost:3000/host pour animer. Les amis scannent le QR code ou ouvrent /play sur le même réseau Wi-Fi. Choisis l'adresse réseau dans le lobby si nécessaire. Si la détection réseau est indisponible, saisis une adresse complète (par exemple http://192.168.1.20:3000) dans les options de connexion. Tu peux aussi saisir l'adresse sur l'écran d'appairage de la télécommande. L'adresse doit correspondre à un serveur réellement accessible par les téléphones.

Pour un hébergement public, utilise le domaine HTTPS du service et un seul processus Node (les salles sont en mémoire). Le port est configurable via PORT.

## Jouer

- Crée une salle et choisis l'un des trois jeux. Sélectionne un pack, ajoute éventuellement tes propres questions, mélange et limite le nombre de manches (0 = toutes).
- **Le Coupable idéal** : vote nominatif, classement des personnes désignées.
- **Le Détail qui tue** : note de 0 à 10, moyenne et histogramme anonymes. Pas de gagnant individuel.
- **Les Aveux** : oui/non, puis estimation du nombre de oui (soi compris). 100 points si l'estimation est exacte, 75 à 1 d'écart, 50 à 2 d'écart, 0 au-delà. Seuls les totaux et points sont affichés, jamais les confessions individuelles. Attention : les petits groupes peuvent parfois déduire les réponses des autres.
- Il n'existe aucun bouton ou commande de jeu permettant de passer une question. Le joueur doit choisir une réponse. Une absence de réponse à l'expiration du chrono n'est jamais transformée en vote, note ou confession.
- À la fin du compte à rebours, le dernier curseur réellement déplacé (note ou estimation) est pris en compte, même s'il n'a pas été validé. Un curseur laissé à sa position initiale sans validation n'est pas compté. Une révélation manuelle par l'animateur ne valide que les réponses explicitement enregistrées. Les réponses manquantes ne comptent pas comme non ; si aucune confession n'a été enregistrée, aucun point n'est attribué pour cette manche.
- Retour au lobby : conserve les joueurs et le code, réinitialise les scores. Un joueur déconnecté peut être retiré du lobby par l'animateur pour libérer son pseudo et son avatar.
- Les bibliothèques personnalisées sont sauvegardées dans le navigateur hôte, séparément par jeu. Les anciennes questions personnalisées restent accessibles si le domaine et le navigateur restent identiques.
- Les salles sont conservées en mémoire : elles disparaissent au redémarrage du serveur. Une salle vide sans animateur expire après 30 minutes ; une salle avec des participants encore connectés mais sans animateur expire après deux heures (renouvelées selon les connexions/déconnexions). Reprendre l'accès animateur annule l'expiration.
- La reconnexion d'un joueur utilise un jeton privé distinct de son identifiant visible. Si la session est supprimée ou expirée, le joueur doit rejoindre de nouveau. Une nouvelle installation de cette version nécessite de créer une nouvelle salle.

## Version 1.2.9

- Apparition des questions sur grand écran : « Coup de presse », impact typographique de 340 ms, ombre d'impression dans les couleurs du jeu, puis texte stable. Les éléments du chrono et des votes restent en place.
- Les signatures sonores existantes sont conservées. Le premier impact de l'ouverture et celui de début de manche (à 0,97 s dans le fichier) sont synchronisés avec la pose du texte à 88 ms ; le son de manche démarre près de son impact, sans modifier les fichiers audio.
- Une animation par nouvelle question, pas de répétition lors des votes, de la seconde étape des Aveux ou de la reconnexion. Mouvement réduit respecté ; le son reste commandé par l'animateur. Aucune modification du délai de vote ou des reveals.

## Version 1.2.8

- Questions de la team : l'animateur active les propositions depuis le lobby ou la télécommande. Le formulaire s'adapte au jeu choisi (note initiale de 0 à 10 pour Le Détail qui tue). Chaque joueur dispose de trois propositions par jeu et par salle ; les propositions restent associées à leur jeu lors d'un changement.
- Gestion privée et synchronisée entre grand écran et télécommande : modifier, refuser, valider, et consulter les questions déjà validées. Aucun auteur n'est communiqué, même à l'animateur. La télécommande n'ouvre jamais la modération automatiquement sur le grand écran.
- Seules les questions validées sont intégrées et mélangées au pack ; elles sont prioritaires dans la limite de manches choisie (100 max). Une question en jeu porte la mention « Question de la team ». Aucune proposition pendant la partie.
- Option désactivée par défaut ; propositions conservées au retour dans le lobby de la même salle et supprimées avec celle-ci. Règles, votes, reveals et signatures sonores inchangés.

## Version 1.2.7

- Première étape des Aveux : deux cartes OUI et NON reprennent les faces du reveal, avec le logo Alex Box Games au dos de la carte choisie. Le retournement intervient après enregistrement de la réponse ; l'autre carte s'atténue et reste disponible tant que le vote est ouvert.
- Mise en page mobile plus aérée, recentrée verticalement et sans la mention « Est-ce ton cas ? ». Les réponses restent privées et le mouvement réduit est respecté.
- Aucun changement des règles, de l'estimation, du reveal ni des signatures sonores.

## Version 1.2.6

- Estimation des Aveux sur téléphone : une carte vert acide et un unique curseur, en écho au reveal. Les nombres défilent vers le haut ou le bas en 150 ms, sans file d'attente.
- Après confirmation par le serveur, la carte se retourne sur le logo Alex Box Games. Le curseur reste modifiable avant la fin du chrono ; changer la valeur remet la carte côté chiffre. Une reconnexion restaure la valeur enregistrée ou le brouillon, sans animation rejouée. Le mouvement réduit conserve les mêmes états sans transition.
- Aucun changement des votes privés, du calcul des points, des autres jeux ou de leurs sons.

## Version 1.2.5

- Signature sonore validée des Aveux : CLAC (carte sèche) à chaque retournement ou groupe de cartes et KRRANG (accord de guitare saturée) au dernier retournement, lorsque le total des OUI apparaît.
- Les deux sons gardent leur attaque synchronisée avec l'animation. Aucun changement de design, de règle ou d'effet sonore des deux autres jeux.

## Version 1.2.4

- Le reveal des Aveux retourne des cartes anonymes en 3D, avec le logo Alex Box Games au dos, une face OUI vert acide et NON sombre. Seul le nombre de OUI apparaît à la fin.
- Les cartes proviennent uniquement des totaux anonymes, dans un ordre mélangé stable par manche. Les absences ne créent pas de carte.
- Révélation adaptative (1 à 4 cartes par groupe jusqu'à 30 joueurs), dernière carte seule, effet de carte sec par groupe et impact final. Les téléphones et la télécommande suivent le temps restant, y compris en cas de reconnexion. Sans réponse, affichage direct ; mouvement réduit sans flip.
- Les autres reveals restent inchangés.

## Version 1.2.3

- Trois effets sonores originaux pour Le Détail qui tue : métal en montée, glissando de basse en descente, double percussion métallique si la note ne change pas.
- Les accents finaux sont calés à 1,20 seconde, exactement à la fin de la jauge. Les sons sont préchargés et joués uniquement sur l’écran animateur. Le bouton Son et la télécommande restent compatibles.
- Sans note de départ, sans résultat ou avec mouvement réduit, le reveal direct conserve le son précédent. Une reconnexion ne relance pas le son. Les autres jeux gardent leurs effets.

## Version 1.2.2

- Le reveal du Détail qui tue dispose de sa propre jauge segmentée. Le chiffre vert suit l'extrémité de la jauge, sans cartouche ni unité visible.
- La note de départ est détectée dans le début de la question (par exemple « C’est un.e 4 mais… », « C'est une 7 mais… », « C'est un 2,5 mais… »). Le chiffre et la jauge évoluent ensemble jusqu'à la véritable moyenne, sur l'impact sonore existant.
- Si aucune note de départ n'est détectée, la moyenne s'affiche directement. Sans vote, aucune note n'est inventée. Une reconnexion ou la préférence de mouvement réduit affiche directement le résultat.
- Le verdict des autres jeux reste inchangé. Les tests incluent la détection des notes initiales et la trajectoire de l'animation.

## Version 1.2.1

- Le pack sélectionné est uniquement surligné en vert, sans coche, sur l’écran animateur et la télécommande.

## Version 1.2 — changements

- Identité joueur sécurisée : les identifiants visibles ne permettent plus d'usurper une session ; les votes périmés d'une ancienne manche sont refusés.
- Suppression du fonctionnement « passer », y compris côté serveur. Les absences de réponses ne créent plus de réponses automatiques fictives.
- Indicateur de reconnexion sur le grand écran et le téléphone ; commandes désactivées pendant la reprise.
- Suppression d'un participant déconnecté depuis le lobby ; expiration des salles abandonnées.
- Écran de vote mobile défilant pour les grands groupes : les choix ne sont plus rapetissés pour tenir dans la hauteur du téléphone.
- Détection réseau protégée et saisie manuelle de l'adresse si nécessaire.
- Design After Hours préservé ; la couche CSS d'origine reçoit uniquement les styles nécessaires aux nouveaux contrôles et à la lisibilité mobile.

## Vérification

`npm test` exécute les trois suites de tests serveur (moteur des trois jeux, télécommande, fiabilité), ainsi que les tests de révélation. Elles testent les vrais gestionnaires avec un transport simulé, notamment :
- scores et confidentialité, transitions entre jeux ;
- appairage, révocation, commandes autorisées et reconnexion de la télécommande ;
- authentification du joueur, refus de passer, absence de votes fictifs, validation des brouillons, rejet des événements périmés, reconnexion, retrait, expiration et détection réseau indisponible.

Les essais automatisés en navigateur Chromium local utilisent plusieurs clients Socket.IO réels. Ils ne remplacent pas un test avec de vrais téléphones (Safari iOS, Android), un véritable réseau Wi-Fi, ni l'écoute des effets sonores sur l'écran de soirée.

## Identité After Hours

La couche de présentation est dans `public/after-hours.css` (chargée après `style.css` et `apero-club.css`). Les polices sont locales, avec leurs licences OFL dans `public/fonts`. Les animations respectent la préférence de mouvement réduit.

Pour comparer les éditions sans écraser ton projet, utilise un port différent (par exemple `PORT=3001 npm start`).

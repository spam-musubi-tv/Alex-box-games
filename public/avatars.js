// The server and local storage keep the original emoji identifiers.
// Only the visuals change; the atlas follows the same order as AVATARS.
const playerAvatarKeys = [
  "😈", "🤠", "🤩", "🤡", "😶‍🌫️",
  "🐷", "🐼", "🐹", "🦄", "🐯",
  "🥂", "🍸", "🍺", "🍷", "🍹",
  "🍙", "🥖", "🍣", "🍕", "🍔",
  "👑", "💍", "🪩", "💎", "💄",
  "🀄", "🧧", "🏮", "🪭", "🐉"
];
const playerAvatarNames = [
  "Diable", "Cowboy", "Étoiles", "Clown", "Nuage",
  "Cochon", "Panda", "Hamster", "Licorne", "Tigre",
  "Champagne", "Martini", "Bière", "Vin", "Cocktail",
  "Onigiri", "Baguette", "Sushi", "Pizza", "Burger",
  "Couronne", "Bague", "Boule disco", "Diamant", "Rouge à lèvres",
  "Mahjong", "Enveloppe rouge", "Lanterne", "Éventail", "Dragon"
];
function playerAvatarName(key) {
  return playerAvatarNames[playerAvatarKeys.indexOf(key)] || "Avatar";
}
function playerAvatarMarkup(key) {
  const index = playerAvatarKeys.indexOf(key);
  if (index < 0) return '<span class="player-avatar avatar-unknown" aria-hidden="true">?</span>';
  const x = (index % 5) * 25;
  const y = Math.floor(index / 5) * 20;
  return `<span class="player-avatar" aria-hidden="true" style="--avatar-x:${x}%;--avatar-y:${y}%"></span>`;
}
function playerAvatarNode(key) {
  const template = document.createElement('template');
  template.innerHTML = playerAvatarMarkup(key);
  return template.content.firstElementChild;
}

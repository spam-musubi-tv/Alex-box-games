const express = require('express');
const http = require('http');
const path = require('path');
const crypto = require('crypto');
const os = require('os');
const { Server } = require('socket.io');
const QRCode = require('qrcode');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });
const rooms = new Map();
const PACKS = ['classiques','droles','pimentees','toutes'];
const DEFAULT_QUESTIONS = [
 'Qui est le plus susceptible de se perdre avec un GPS ?',
 'Qui est le plus susceptible de participer à une émission de survie et de demander le code Wi-Fi dès son arrivée ?',
 'Qui est le plus susceptible de rire pendant un moment sérieux ?',
 'Qui est le plus susceptible de se retrouver dans des side quests improbables ?',
 'Qui est le plus susceptible de révéler un secret sans faire exprès ?',
 'Qui est le/la plus gros.se drama queen/king ?',  
 'Qui est le plus susceptible de vouloir diriger une équipe à Koh-Lanta et de se faire éliminer au premier conseil ?',
 'Qui est le plus susceptible de mentir sur son âge ?',
 'Qui est le plus susceptible de croire qu’il est la voix de la sagesse alors qu’il est à l’origine de toutes les bêtises ?',
 'Qui est le plus susceptible de dire « j’arrive » alors qu’il n’est même pas parti ?',
 'Qui est le plus susceptible de lancer un karaoké alors que personne n’a rien demandé ?',
 'Qui est le plus susceptible de gagner un concours de mauvaise foi ?',
 'Qui est le plus susceptible d’annuler une soirée entre amis parce qu’il vient d’acheter un nouveau jeu vidéo ?',
 'Qui est le plus susceptible de parler pendant 20 minutes alors qu’il voulait juste dire bonjour ?',
 'Qui est le plus susceptible de finir dans « Un dîner presque parfait » et de critiquer tous les plats ?',
 'Qui est le plus susceptible de participer à une compétition de silence et de se faire éliminer avant même le début ?',
 'Qui est le plus susceptible de participer à Koh-Lanta et de se disputer pour le partage du riz ?',
 'Qui est le plus susceptible de se prendre pour le meilleur élément de l’équipe alors qu’il est le maillon faible ?',
 'Qui est le plus susceptible de participer à Koh-Lanta et de se disputer pour le partage du riz ?',
 'Qui est le plus susceptible de transformer une simple discussion en débat de trois heures parce que « ça n’a aucun sens » ?',
 'Qui est le plus susceptible de perdre à un jeu et d’accuser les règles ?',
 'Qui est le plus susceptible de se prendre pour un génie après avoir résolu un problème qu’il a lui-même créé ?',
 'Qui est le plus susceptible de penser pouvoir battre un sportif professionnel parce qu’il a « un bon mental » ?',
 'Qui est le plus susceptible de mourir le premier lors d’une apocalypse zombie ?',
 'Qui est le plus susceptible d’être en retard à son propre anniversaire ?',
 'Qui est le plus susceptible de se faire kidnapper et de finir par énerver ses ravisseurs au point qu’ils le relâchent ?'
];

const QUESTION_PACKS = {
  classiques: DEFAULT_QUESTIONS,
  droles: [
  'Qui est le plus susceptible de vouloir diriger le groupe alors qu’il n’a rien compris aux consignes ?',
  'Qui est le plus susceptible de ne pas tirer la chasse d’eau ?',
  'Qui est le plus susceptible de se faire éliminer de Koh-Lanta pour avoir mangé les provisions de toute l’équipe pendant la nuit ?',
  'Qui est le plus susceptible d’organiser le pire date de l’histoire ?',
  'Qui est le plus susceptible de survivre à une apocalypse uniquement grâce à son culot ?',
  'Qui est le plus susceptible de révéler un secret sans faire exprès ?',
  'Qui est le plus susceptible de se vexer après avoir demandé un avis honnête ?',
  'Qui est le plus susceptible de corriger les fautes d’orthographe sur une lettre de menace ?',
  'Qui est le plus susceptible de mentir pour annuler une sortie ?',
  'Qui est le plus susceptible de se faire exclure d’un cours de yoga pour esprit de compétition ?',
  'Qui est le plus susceptible de dire « Je ne suis pas raciste » avant de sortir une énorme dinguerie ?',
  'Qui est le plus susceptible de faire un fichier Excel pour organiser ses vacances ?',
  'Qui est le plus susceptible de créer une alliance secrète pendant un team building ?',
  'Qui est le plus susceptible de parler pendant 30 minutes alors que plus personne ne l’écoute ?',
  'Qui est le plus susceptible de demander à un pompier d’enlever ses chaussures avant d’entrer chez lui ?',
  'Qui est le plus susceptible de tricher à un test de personnalité ?',
  'Qui est le plus susceptible de raconter une anecdote de deux minutes en vingt minutes ?',
  'Qui est le plus susceptible de se disputer avec le Père Fouras sur la formulation d’une énigme ?',
  'Qui est le plus susceptible de négocier avec un braqueur pour garder ses tickets-resto ?',
  'Qui est le plus susceptible de demander un remboursement à une voyante parce que ses prédictions étaient fausses ?',
  'Qui est le plus susceptible de se faire arnaquer par un enfant de huit ans ?',
  'Qui est le plus susceptible de dénoncer ses collègues pour gagner une immunité à Koh-Lanta ?',
  'Qui est le plus susceptible de remplir un tableau Excel pour finalement prendre une décision au hasard ?',
  'Qui est le plus susceptible d’aller au Paradis dans "Single’s Inferno" uniquement pour prendre un petit-déjeuner gratuit ?',
  'Qui est le plus susceptible de passer neuf jours sur l’île sans comprendre que c’est une émission de dating ?',
  'Qui est le plus susceptible de repartir de "Single’s Inferno" avec uniquement un coup de soleil ?',
  'Qui est le plus susceptible d’offrir le pire cadeau lors d’un Secret Santa ?',
  'Qui est le plus susceptible de demander à son ange gardien de faire des heures supplémentaires ?',
  'Qui est le plus susceptible de transformer un simple désaccord en procès d’assises ?',
  'Qui est le plus susceptible de ramener une brique au travail et de faire croire à ses collègues que c’est un banana bread ?',
  'Qui est le plus susceptible de demander à son psy s’il a déjà eu des patients plus intéressants que lui ?',
  'Qui est le plus susceptible de transformer son appartement en maison connectée et de rester bloqué devant sa propre porte ?',
  'Qui est le plus susceptible de courir à côté du bus plutôt que de payer son ticket ?',
  'Qui est le plus susceptible de mettre « entrepreneur » dans sa bio après avoir vendu trois articles sur Vinted ?',
  'Qui est le plus susceptible de sortir de cette activité avec trois nouveaux ennemis ?',
  'Qui est le plus susceptible de quitter cette activité en disant que c’était nul alors qu’il était simplement le plus visé ?'
  ],
  pimentees: [
    'Qui est le plus susceptible de flirter sans s’en rendre compte ?',
    'Qui est le plus susceptible d’avoir un crush secret dans ce groupe ?',
    'Qui est le plus susceptible d’utiliser une phrase de drague nulle… et de réussir à choper ?',
    'Qui est le plus susceptible de disparaître d’une soirée sans prévenir ?',
    'Qui est le plus susceptible de raconter un date catastrophique ?',
    'Qui est le plus susceptible de stalker son date en ligne avant le rendez-vous ?',
    'Qui est le plus susceptible de faire le premier pas ?',
    'Qui est le plus susceptible de n’avoir aucun game ?',
    'Qui est le plus susceptible d’avoir un compte OnlyFans secret ?',
    'Qui est le plus susceptible de draguer quelqu’un en couple ?',
    'Qui est le plus susceptible de coucher sans connaître le prénom de la personne ?',
    'Qui est le plus susceptible d’avoir le plus haut body count ?',
    'Qui est le plus susceptible d’inventer une histoire pour passer pour la victime ?',
    'Qui est le plus susceptible de se remettre avec son ex ?',
    'Qui est le plus susceptible d’avoir un piercing ou un tatouage caché ?',
    'Qui est le plus susceptible de stalker son ex avec un faux compte ?',
    'Qui est le plus susceptible d’être le meilleur coup du groupe ?',
    'Qui est le plus susceptible d’être le pire coup du groupe ?',
    'Qui est le plus susceptible d’avoir un sex-friend en secret ?',
    'Qui est le plus susceptible d’avoir le pire historique de recherches ?',
    'Qui est le plus susceptible d’avoir déjà menti sur son body count ?',
    'Qui est le plus susceptible d’avoir plusieurs conversations amoureuses en même temps ?',
    'Qui est le plus susceptible de coucher avec son ex ?',
    'Qui est le plus susceptible d’embrasser un.e inconnu.e en soirée ?',
    'Qui est le plus susceptible de faire un plan à trois ?',
    'Qui est le plus susceptible de draguer quelqu’un uniquement pour coucher avec ?'
  ],
};
const GAMES = { most: QUESTION_PACKS, ten: require('./games').ten, guess: require('./games').guess };
const allQuestions = () => Object.values(QUESTION_PACKS).flat();
app.get('/api/questions', (_req,res) => res.json(GAMES[_req.query.game] || QUESTION_PACKS));
app.get('/api/network', (_req,res) => {
  const addresses=[];
  let available=true;
  try {
    for (const entries of Object.values(os.networkInterfaces())) {
      for (const item of entries || []) {
        if (item.family === 'IPv4' && !item.internal && !addresses.includes(item.address)) addresses.push(item.address);
      }
    }
  } catch { available=false; }
  res.json({addresses,available,port:Number(process.env.PORT)||3000});
});
const randomToken = () => crypto.randomBytes(24).toString('hex');
const EMPTY_ROOM_TTL=30*60*1000;
const NO_HOST_TTL=2*60*60*1000;
function closeRoom(room,message='Cette soirée est terminée. Scanne le nouveau QR code pour rejoindre la prochaine.') {
  clearClock(room);
  if(room.expireTimer)clearTimeout(room.expireTimer);
  room.expireTimer=null;
  io.to('room:'+room.code).emit('room:closed',{message});
  for(const id of io.sockets.adapter.rooms.get('room:'+room.code)||[]) {
    const peer=io.sockets.sockets.get(id);
    if(!peer)continue;
    peer.leave('room:'+room.code);
    if(peer.data.room===room.code){peer.data.room=null;peer.data.role=null;peer.data.playerId=null;}
    if(peer.data.remoteRoom===room.code)peer.data.remoteRoom=null;
  }
  io.to('avatars:'+room.code).emit('avatars:state',{code:room.code,taken:[]});
  rooms.delete(room.code);
}
function scheduleRoomExpiry(room) {
  if(room.expireTimer)clearTimeout(room.expireTimer);
  room.expireTimer=null;
  if(room.hostSocket)return;
  const occupied=room.remoteSocket||room.players.some(p=>p.sockets.size>0);
  room.expireTimer=setTimeout(()=>{
    if(rooms.get(room.code)===room&&!room.hostSocket)closeRoom(room,'La salle a expiré. Demande à l’animateur de créer une nouvelle soirée.');
  },occupied?NO_HOST_TTL:EMPTY_ROOM_TTL);
  room.expireTimer?.unref?.();
}
const AVATARS = ["😈", "🤠", "🤩", "🤡", "😶‍🌫️", "🐷", "🐼", "🐹", "🦄", "🐯", "🥂", "🍸", "🍺", "🍷", "🍹", "🍙", "🥖", "🍣", "🍕", "🍔", "👑", "💍", "🪩", "💎", "💄", "🀄", "🧧", "🏮", "🪭", "🐉"];
const safeAvatar = v => AVATARS.includes(v) ? v : AVATARS[0];
const clean = (v, max = 80) => (typeof v==='string'||typeof v==='number'?String(v):'').trim().replace(/[<>]/g, '').slice(0, max);
const codeGen = () => { let c; do { c = String(Math.floor(1000 + Math.random() * 9000)); } while (rooms.has(c)); return c; };
function tally(room) {
  const scores = new Map(room.players.map(p => [p.id, 0]));
  for (const target of room.votes.values()) if (scores.has(target)) scores.set(target, scores.get(target) + 1);
  return room.players.map(p => ({ id: p.id, name: p.name, avatar:safeAvatar(p.avatar), votes: scores.get(p.id) || 0 }))
    .sort((a, b) => b.votes - a.votes || a.name.localeCompare(b.name, 'fr'));
}
// Keep only anonymous per-question aggregates; compare exact ratios before rounding.
function tenRecap(room) {
  const history=room.tenHistory;
  let best=null,worst=null,sum=0,count=0;
  for(const row of history) {
    if(!best||row.sum*best.count>best.sum*row.count)best=row;
    if(!worst||row.sum*worst.count<worst.sum*row.count)worst=row;
    sum+=row.sum;count+=row.count;
  }
  const format=row=>row?{question:row.question,index:row.index,average:row.sum/row.count}:null;
  return {best:format(best),worst:format(worst),average:count?sum/count:null,count,rounds:history.length};
}
// Team questions live only in this room, separately for each game. Author IDs
// are retained exclusively on the server for quotas, never sent to moderators.
const TEAM_LIMIT=3,TEAM_MAX=90;
const teamKey=q=>q.normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('fr');
const teamEntries=room=>room.teamQuestions.byGame[room.game];
const teamAvailable=room=>room.phase==='lobby'&&room.teamQuestions.enabled;
function teamQuestionText(game,data,editing=false){
  if(typeof data.text!=='string')return null;
  let text=data.text.trim().replace(/[<>\x00-\x1f\x7f]/g,' ').replace(/\s+/g,' ').trim();
  if(game==='ten'&&!editing){
    if(!Number.isInteger(data.rating)||data.rating<0||data.rating>10||text.length<3)return null;
    text='C’est un '+data.rating+' mais '+text;
  }
  if(text.length<8||text.length>180)return null;
  if(game==='ten'&&initialTenRating(text)===null)return null;
  if(game==='most'&&(!/^qui\b/i.test(text)||/^qui est le plus susceptible de$/i.test(text)))return null;
  if(game==='guess'&&!/^j['’]ai\s+déjà\s+\S/i.test(text))return null;
  return text;
}
function teamModeratorRoom(socket){
  const host=validateHost(socket);if(host)return host;
  const room=rooms.get(socket.data.remoteRoom);
  return room&&room.remoteSocket===socket.id&&room.remoteToken?room:null;
}
function emitTeamQuestions(room){
  const common={code:room.code,game:room.game,phase:room.phase,enabled:room.teamQuestions.enabled};
  const entries=teamEntries(room);
  const review={...common,entries:room.phase==='lobby'?entries.map(({id,text,status,revision})=>({id,text,status,revision})):[]};
  if(room.hostSocket)io.to(room.hostSocket).emit('team:moderation',review);
  if(room.remoteSocket)io.to(room.remoteSocket).emit('team:moderation',review);
  for(const p of room.players){
    const status={...common,count:entries.filter(q=>q.author===p.id).length,limit:TEAM_LIMIT,full:entries.length>=TEAM_MAX};
    for(const sid of p.sockets)io.to(sid).emit('team:mine',status);
  }
}
function shuffled(values){
  const out=[...values];for(let i=out.length-1;i>0;i--){const j=crypto.randomInt(i+1);[out[i],out[j]]=[out[j],out[i]];}return out;
}
function makeTeamDeck(room,limit){
  const max=Number.isInteger(limit)&&limit>0?Math.min(100,limit):100;
  const base=room.baseQuestions;
  const approved=room.teamQuestions.enabled?teamEntries(room).filter(q=>q.status==='accepted'):[];
  if(!approved.length)return {questions:base.slice(0,max),indexes:new Set()};
  // Reserve space for approved team questions, then fill with the selected
  // pack. Mix the resulting deck, avoiding duplicates and respecting the cap.
  const selected=[],seen=new Set();
  for(const q of shuffled(approved)){
    const k=teamKey(q.text);if(seen.has(k)||selected.length>=max)continue;
    seen.add(k);selected.push({text:q.text,team:true});
  }
  for(const text of base){
    const k=teamKey(text);if(seen.has(k)||selected.length>=max)continue;
    seen.add(k);selected.push({text,team:false});
  }
  const deck=shuffled(selected);
  return {questions:deck.map(q=>q.text),indexes:new Set(deck.flatMap((q,i)=>q.team?[i]:[]))};
}
function selectRoomGame(room,game){
  if(room.game===game)return;
  room.game=game;room.baseQuestions=[...GAMES[game].classiques];room.questions=[...room.baseQuestions];room.teamQuestionIndexes=new Set();room.allTime={};
  // Keep the remote locked until the desktop has loaded this game's settings.
  room.remoteUI={...room.remoteUI,canSelect:false,canStart:false};
}
// Freeze the public, shareable results only when the game is finished.
function createSouvenir(room) {
  const base={teamName:room.teamName,game:room.game,total:room.questions.length,playerCount:room.players.length,finishedAt:new Date().toISOString()};
  if(room.game==='ten')return {...base,recap:tenRecap(room)};
  const ranked=room.players.map(p=>({id:p.id,name:p.name,avatar:safeAvatar(p.avatar),score:room.allTime[p.id]||0})).sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name,'fr')||String(a.id).localeCompare(String(b.id)));
  let rank=0;
  const rows=ranked.map((p,i)=>{
    if(i===0||p.score!==ranked[i-1].score)rank=i+1;
    return {name:p.name,avatar:p.avatar,score:p.score,rank};
  });
  const top=rows.slice(0,5),firstCount=rows.filter(p=>p.rank===1).length;
  const lastRank=top.at(-1)?.rank, omittedTies=rows.slice(5).filter(p=>p.rank===lastRank).length;
  return {...base,top,firstCount,omittedTies};
}
const {guessRevealPlan,mostRevealPlan,initialTenRating}=require('./public/reveal-sequence');
function publicState(room, host = false) {
  const q = room.questions[room.index] || null;
  const results=room.phase==='reveal'&&room.game==='most'?tally(room):[];
  return {
    teamName: room.teamName, game: room.game, stage: room.stage, eligible: room.eligible.length, code: room.code, phase: room.phase, players: room.players.map(p => ({id:p.id, name:p.name, avatar:safeAvatar(p.avatar), connected:p.sockets.size>0})),
    question: q, questionFromTeam:room.phase!=='lobby'&&room.teamQuestionIndexes.has(room.index), teamQuestionsEnabled:teamAvailable(room), index: room.index, roundId:room.roundId, total: room.questions.length, duration:room.duration,
    deadline: room.deadline, serverNow:Date.now(), revealDelay: room.phase==='reveal' ? Math.max(0,(room.revealAt||0)-Date.now()) : 0, voted: room.stage === 'estimate' ? room.guesses.size : room.votes.size, results, summary: room.phase === 'reveal' ? room.summary : null,
    ...(room.phase==='reveal'&&['guess','most'].includes(room.game)?{revealMotionRemaining:Math.max(0,(room.revealAt||0)+(room.game==='most'?mostRevealPlan(results):guessRevealPlan((room.summary?.yes||0)+(room.summary?.no||0))).duration-Date.now())}:{}),
    ...(room.phase==='finished'&&room.souvenir?{souvenir:room.souvenir}:{}),
    ...(host ? {
      questions:room.questions, allTime:room.allTime, ...(room.game==='ten'&&room.phase==='finished'?{tenRecap:tenRecap(room)}:{}), remoteConnected:!!room.remoteSocket, remotePaired:!!room.remoteToken,
      // Participation only. Never expose a player's answer or estimate in the shared state.
      respondedIds:room.phase==='voting'?[...(room.stage==='estimate'?room.guesses:room.votes).keys()]:[]
    } : {})
  };
}
function avatarUsage(room) { return room.players.map(p=>({avatar:p.avatar,name:p.name})); }
// Single source of truth for the round score, including reconnects.
function guessRoundPoints(estimate,yes,answered) {
  if(!answered||!Number.isInteger(estimate))return 0;
  const gap=Math.abs(estimate-yes);
  return gap<3?100-25*gap:0;
}
function emit(room) {
  io.to('avatars:'+room.code).emit('avatars:state',{code:room.code,taken:avatarUsage(room)});
  io.to('room:' + room.code).emit('room:state', publicState(room));
  if (room.hostSocket) io.to(room.hostSocket).emit('host:state', publicState(room, true));
  if(room.remoteSocket) io.to(room.remoteSocket).emit('remote:ui',{...room.remoteUI, desktopConnected:!!room.hostSocket});
  for(const p of room.players) for(const sid of p.sockets) io.to(sid).emit('player:private',{index:room.index,roundId:room.roundId,stage:room.stage,eligible:room.eligible.includes(p.id),choice:(room.stage==='estimate'?room.guesses:room.votes).get(p.id)??null,draft:room.drafts?.get(p.id)??null,points:room.allTime[p.id]||0,...(room.game==='guess'&&room.phase==='reveal'?{roundPoints:guessRoundPoints(room.guesses.get(p.id),room.summary.yes,room.summary.yes+room.summary.no)}:{})});
  emitTeamQuestions(room);
}
function respond(ack, result) { if (typeof ack === 'function') ack(result); }
function validateHost(socket) {
  const room = rooms.get(socket.data.room);
  return room && room.hostSocket === socket.id ? room : null;
}
function clearClock(room) { if (room.timer) clearTimeout(room.timer); room.timer=null; }
function reveal(room) {
  if (room.phase !== 'voting') return;
  clearClock(room);
  if (room.game === 'guess' && room.stage === 'answer') {
    room.stage='estimate'; room.drafts=new Map(); room.deadline=Date.now()+room.duration*1000;
    room.timer=setTimeout(()=>timeUp(room),room.duration*1000); emit(room); return;
  }
  room.phase='reveal'; room.deadline=null; room.revealAt=Date.now()+1250;
  if(room.game==='most') for(const row of tally(room)) room.allTime[row.id]=(room.allTime[row.id]||0)+row.votes;
  if(room.game==='ten') {
    const values=[...room.votes.values()].filter(v=>typeof v==='number');
    const counts=Array(11).fill(0); values.forEach(v=>counts[v]++);
    const sum=values.reduce((a,b)=>a+b,0);
    room.summary={count:values.length, average:values.length?sum/values.length:null, counts};
    if(values.length)room.tenHistory.push({question:room.questions[room.index],index:room.index,count:values.length,sum});
  }
  if(room.game==='guess') {
    const yes=[...room.votes.values()].filter(v=>v==='yes').length;
    const no=[...room.votes.values()].filter(v=>v==='no').length;
    for(const [id,g] of room.guesses) {const points=guessRoundPoints(g,yes,yes+no); room.allTime[id]=(room.allTime[id]||0)+points;}
    room.summary={yes,no};
  }
  emit(room);
}
function launchQuestion(room,index) {
  clearClock(room); room.index=index; room.roundId=randomToken(); room.votes.clear(); room.guesses.clear(); room.drafts=new Map(); room.summary=null;
  room.eligible=room.players.filter(p=>p.sockets.size>0).map(p=>p.id);
  room.stage=room.game==='guess'?'answer':'vote'; room.phase='voting'; room.deadline=Date.now()+room.duration*1000;
  room.timer=setTimeout(()=>timeUp(room),room.duration*1000); emit(room);
}
// Only a real slider interaction is submitted at expiry. No invented answer.
function timeUp(room) {
  if (room.phase !== 'voting') return;
  const estimating = room.stage === 'estimate';
  if(room.game==='ten'||estimating) {
    const store=estimating?room.guesses:room.votes;
    for(const [id,value] of room.drafts) if(room.eligible.includes(id))store.set(id,value);
  }
  reveal(room);
}

app.use(express.static(path.join(__dirname,'public')));
app.get('/host', (_req,res)=>res.sendFile(path.join(__dirname,'public','host.html')));
app.get('/play', (_req,res)=>res.sendFile(path.join(__dirname,'public','play.html')));
app.get('/qr/:code.svg', async (req,res) => {
  const code=clean(req.params.code,4);
  if (!/^\d{4}$/.test(code)) return res.sendStatus(400);
  let base = `${req.protocol}://${req.get('host')}`;
  if (typeof req.query.origin === 'string' && req.query.origin.length < 250) {
    try { const parsed = new URL(req.query.origin); if (['http:', 'https:'].includes(parsed.protocol) && parsed.username === '' && parsed.password === '') base = parsed.origin; } catch {}
  }
  const url = `${base}/play?code=${code}`;
  res.set('Content-Type','image/svg+xml');
  res.send(await QRCode.toString(url,{type:'svg',margin:1,color:{dark:'#141329',light:'#ffffffff'}}));
});

io.on('connection', socket => {
  // Reject malformed payloads instead of throwing in a handler.
  const on=(event,handler)=>socket.on(event,(data={},ack)=>{
    if(typeof data==='function'){ack=data;data={};}
    if(data===null||typeof data!=='object'||Array.isArray(data))return respond(ack,{ok:false,error:'Données invalides.'});
    handler(data,ack);
  });
  on('avatars:watch',(data={},ack)=>{
    if(socket.data.avatarWatch)socket.leave('avatars:'+socket.data.avatarWatch);
    const code=clean(data.code,4);socket.data.avatarWatch=null;
    const room=rooms.get(code);
    if(room){socket.data.avatarWatch=code;socket.join('avatars:'+code);}
    respond(ack,{code,taken:room?avatarUsage(room):[]});
  });
  on('host:create', (data={}, ack) => {
    if(socket.data.remoteRoom||socket.data.role==='player')return respond(ack,{ok:false,error:'Ouvre une nouvelle page animateur.'});
    const previous=validateHost(socket);
    if(previous)closeRoom(previous);
    if(rooms.size>=9000)return respond(ack,{ok:false,error:'Toutes les salles sont occupées. Réessaie plus tard.'});
    const code=codeGen(); const token=randomToken();
    const room={code,token,teamName:"La team du soir !",hostSocket:socket.id,remoteSocket:null,remoteToken:null,pairKey:null,pairExpires:0,remoteUI:{},players:[],phase:'lobby',game:'most',stage:'vote',eligible:[],guesses:new Map(),summary:null,tenHistory:[],questions:[...DEFAULT_QUESTIONS],baseQuestions:[...DEFAULT_QUESTIONS],teamQuestions:{enabled:false,byGame:{most:[],ten:[],guess:[]}},teamQuestionIndexes:new Set(),index:-1,roundId:null,duration:20,deadline:null,votes:new Map(),drafts:new Map(),allTime:{},timer:null,expireTimer:null};
    rooms.set(code,room); socket.data.room=code; socket.data.role='host'; socket.join('room:'+code);
    respond(ack,{ok:true,code,token}); emit(room);
  });
  on('host:resume',(data={},ack)=>{
    const room=rooms.get(clean(data.code,4));
    if (!room || data.token!==room.token) return respond(ack,{ok:false,error:'Salle introuvable ou accès expiré.'});
    if(socket.data.remoteRoom||socket.data.role==='player'||(socket.data.room&&socket.data.room!==room.code))return respond(ack,{ok:false,error:'Accès indisponible sur ce téléphone.'});
    if(room.hostSocket&&room.hostSocket!==socket.id){
      const old=io.sockets.sockets.get(room.hostSocket);
      if(old){old.leave('room:'+room.code);old.data.room=null;old.data.role=null;io.to(old.id).emit('host:replaced');}
    }
    room.hostSocket=socket.id; socket.data.room=room.code;socket.data.role='host';socket.join('room:'+room.code);
    scheduleRoomExpiry(room);
    respond(ack,{ok:true,code:room.code});emit(room);
  });
  // Pairing grants a separate, revocable credential; never share the desktop host token.
  on('remote:issue',(data={},ack)=>{
    const room=validateHost(socket);
    if(!room)return respond(ack,{ok:false,error:'Accès réservé à l’animateur.'});
    let origin;try{const u=new URL(data.origin);if(!['http:','https:'].includes(u.protocol)||u.username||u.password)throw Error();origin=u.origin;}catch{return respond(ack,{ok:false,error:'Adresse invalide.'});}
    room.pairKey=randomToken();room.pairExpires=Date.now()+5*60*1000;
    const url=`${origin}/play?code=${room.code}#remote=${room.pairKey}`;
    // Build the QR locally on the server. No secret in an image request or query string.
    const qr=QRCode.create(url,{errorCorrectionLevel:'M'}).modules;const n=qr.size;let d='';
    for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(qr.get(y,x))d+=`M${x+4} ${y+4}h1v1h-1z`;
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n+8} ${n+8}" shape-rendering="crispEdges"><path fill="white" d="M0 0h${n+8}v${n+8}H0z"/><path fill="#291e32" d="${d}"/></svg>`;
    respond(ack,{ok:true,qr:'data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64')});
  });
  on('remote:cancel',(_data,ack)=>{
    const room=validateHost(socket);if(!room)return respond(ack,{ok:false});
    room.pairKey=null;room.pairExpires=0;respond(ack,{ok:true});
  });
  on('remote:revoke',(_data,ack)=>{
    const room=validateHost(socket);if(!room)return respond(ack,{ok:false});
    if(room.remoteSocket){const peer=io.sockets.sockets.get(room.remoteSocket);if(peer){peer.data.remoteRoom=null;if(peer.data.role!=='player')peer.leave('room:'+room.code);}io.to(room.remoteSocket).emit('remote:revoked');}
    room.remoteSocket=null;room.remoteToken=null;room.pairKey=null;room.pairExpires=0;respond(ack,{ok:true});emit(room);
  });
  function attachRemote(room,ack){
    if(socket.data.role==='host'||(socket.data.room&&socket.data.room!==room.code)||(socket.data.remoteRoom&&socket.data.remoteRoom!==room.code))return respond(ack,{ok:false,error:'Ouvre le lien dans un nouvel onglet.'});
    if(room.remoteSocket&&room.remoteSocket!==socket.id){const old=io.sockets.sockets.get(room.remoteSocket);if(old){old.data.remoteRoom=null;if(old.data.role!=='player')old.leave('room:'+room.code);}io.to(room.remoteSocket).emit('remote:revoked');}
    room.remoteSocket=socket.id;socket.data.remoteRoom=room.code;socket.join('room:'+room.code);scheduleRoomExpiry(room);
    respond(ack,{ok:true,code:room.code,token:room.remoteToken});emit(room);
  }
  on('remote:pair',(data={},ack)=>{
    const room=rooms.get(clean(data.code,4));
    if(!room||!room.pairKey||data.key!==room.pairKey||Date.now()>room.pairExpires)return respond(ack,{ok:false,error:'Code animateur expiré. Demande un nouveau QR code.'});
    if(socket.data.role==='host'||(socket.data.room&&socket.data.room!==room.code)||(socket.data.remoteRoom&&socket.data.remoteRoom!==room.code))return respond(ack,{ok:false,error:'Ouvre le lien dans un nouvel onglet.'});
    room.pairKey=null;room.pairExpires=0;room.remoteToken=randomToken();attachRemote(room,ack);
  });
  on('remote:resume',(data={},ack)=>{
    const room=rooms.get(clean(data.code,4));if(!room||!room.remoteToken||data.token!==room.remoteToken)return respond(ack,{ok:false,error:'Télécommande expirée.'});attachRemote(room,ack);
  });
  on('remote:ui',(data={},ack)=>{
    const room=validateHost(socket);if(!room)return respond(ack,{ok:false});
    room.remoteUI={intro:!!data.intro,canStart:!!data.canStart&&(data.game===undefined||data.game===room.game),canSelect:room.phase==='lobby'&&data.game===room.game&&!data.intro&&!!data.canSelect,pack:PACKS.includes(data.pack)?data.pack:null,packCounts:Array.isArray(data.packCounts)?data.packCounts.slice(0,4).map(n=>Number(n)||0):[],sound:!!data.sound};
    if(room.remoteSocket)io.to(room.remoteSocket).emit('remote:ui',{...room.remoteUI,desktopConnected:true});respond(ack,{ok:true});
  });
  on('remote:command',(data={},ack)=>{
    const room=rooms.get(socket.data.remoteRoom);
    if(!room||room.remoteSocket!==socket.id||!room.remoteToken||!room.hostSocket)return respond(ack,{ok:false,error:'Télécommande non connectée au grand écran.'});
    if(!['pack','game','intro','confirm','cancel','reveal','next','reset','sound'].includes(data.command))return respond(ack,{ok:false,error:'Commande inconnue.'});
    if(data.phase!==room.phase||data.index!==room.index||data.stage!==room.stage)return respond(ack,{ok:false,error:'La partie a changé, réessaie.'});
    if((['intro','confirm','cancel','pack'].includes(data.command)&&room.phase!=='lobby')||(data.command==='reveal'&&room.phase!=='voting')||(data.command==='next'&&room.phase!=='reveal'))return respond(ack,{ok:false,error:'Commande indisponible.'});
    if(data.command==='game'){
      if(room.phase!=='lobby'||room.remoteUI.intro||!room.remoteUI.canSelect||!Object.hasOwn(GAMES,data.game)||(data.expectedGame!==undefined&&data.expectedGame!==room.game))return respond(ack,{ok:false,error:'Sélection indisponible.'});
      selectRoomGame(room,data.game);respond(ack,{ok:true});emit(room);return;
    }
    if(data.command==='pack'&&(!room.remoteUI.intro||!PACKS.includes(data.pack)))return respond(ack,{ok:false,error:'Sélection indisponible.'});
    io.to(room.hostSocket).emit('remote:command',{command:data.command,...(data.command==='pack'?{pack:data.pack}:{}),phase:room.phase,index:room.index,stage:room.stage,code:room.code});respond(ack,{ok:true});
  });
  on('player:join',(data={},ack)=>{
    const room=rooms.get(clean(data.code,4));
    if (!room) return respond(ack,{ok:false,sessionExpired:!!data.playerId,error:'Code de salle introuvable.'});
    if(socket.data.role==='host'||(socket.data.room&&socket.data.room!==room.code)||(socket.data.remoteRoom&&socket.data.remoteRoom!==room.code))return respond(ack,{ok:false,error:'Ouvre la nouvelle salle dans un autre onglet.'});
    let player;
    if(data.playerId!==undefined&&data.playerId!==null){
      player=room.players.find(p=>p.id===data.playerId);
      if(!player||typeof data.playerToken!=='string'||data.playerToken!==player.token)return respond(ack,{ok:false,sessionExpired:true,error:'Session joueur expirée. Rejoins la salle avec ton pseudo.'});
      if(socket.data.playerId&&socket.data.playerId!==player.id)return respond(ack,{ok:false,error:'Tu es déjà connecté avec un autre joueur.'});
    }else{
      if(socket.data.role==='player')return respond(ack,{ok:false,error:'Tu es déjà connecté à la salle.'});
      if(room.phase!=='lobby')return respond(ack,{ok:false,error:'La partie a déjà commencé. Attends le retour au lobby.'});
      const name=clean(data.name,22);
      if(!name)return respond(ack,{ok:false,error:'Entre ton prénom ou pseudo.'});
      if(room.players.length>=30)return respond(ack,{ok:false,error:'La salle est pleine (30 joueurs max).'});
      if(room.players.some(p=>p.name.toLowerCase()===name.toLowerCase()))return respond(ack,{ok:false,error:'Ce pseudo est déjà pris.'});
      if(!AVATARS.includes(data.avatar))return respond(ack,{ok:false,error:'Choisis une icône.'});
      if(room.players.some(p=>p.avatar===data.avatar))return respond(ack,{ok:false,error:'Cette icône est déjà prise. Choisis-en une autre.'});
      player={id:randomToken().slice(0,16),token:randomToken(),name,avatar:data.avatar,sockets:new Set()};room.players.push(player);
    }
    player.sockets.add(socket.id);socket.data.room=room.code;socket.data.role='player';socket.data.playerId=player.id;
    socket.join('room:'+room.code);scheduleRoomExpiry(room);
    respond(ack,{ok:true,playerId:player.id,playerToken:player.token,code:room.code,name:player.name,avatar:safeAvatar(player.avatar)});emit(room);
  });
  on('host:removePlayer',(data={},ack)=>{
    const room=validateHost(socket);
    if(!room||room.phase!=='lobby')return respond(ack,{ok:false,error:'Le retrait est uniquement possible dans le lobby.'});
    const p=room.players.find(p=>p.id===data.playerId);
    if(!p||p.sockets.size>0)return respond(ack,{ok:false,error:'Ce joueur est connecté ou a déjà été retiré.'});
    room.players=room.players.filter(x=>x!==p);
    delete room.allTime[p.id];
    respond(ack,{ok:true});emit(room);
  });
  on('team:toggle',(data={},ack)=>{
    const room=teamModeratorRoom(socket);
    if(!room||room.phase!=='lobby'||data.game!==room.game||typeof data.enabled!=='boolean')return respond(ack,{ok:false,error:'Option indisponible.'});
    room.teamQuestions.enabled=data.enabled;respond(ack,{ok:true});emit(room);
  });
  on('team:submit',(data={},ack)=>{
    const room=rooms.get(socket.data.room);
    if(!room||socket.data.role!=='player'||!teamAvailable(room)||data.game!==room.game)return respond(ack,{ok:false,error:'Les propositions sont fermées pour ce jeu.'});
    const author=room.players.find(p=>p.id===socket.data.playerId&&p.sockets.has(socket.id));
    if(!author)return respond(ack,{ok:false,error:'Joueur inconnu.'});
    const entries=teamEntries(room);
    if(entries.filter(q=>q.author===author.id).length>=TEAM_LIMIT||entries.length>=TEAM_MAX)return respond(ack,{ok:false,error:'Limite de propositions atteinte.'});
    const text=teamQuestionText(room.game,data);
    if(!text)return respond(ack,{ok:false,error:'Vérifie le format et la longueur de ta question.'});
    if(entries.some(q=>teamKey(q.text)===teamKey(text)))return respond(ack,{ok:false,error:'Cette question a déjà été proposée.'});
    entries.push({id:randomToken().slice(0,20),author:author.id,text,status:'pending',revision:0});
    respond(ack,{ok:true});emitTeamQuestions(room);
  });
  on('team:review',(data={},ack)=>{
    const room=teamModeratorRoom(socket);
    if(!room||room.phase!=='lobby'||data.game!==room.game)return respond(ack,{ok:false,error:'Gestion indisponible.'});
    const entries=teamEntries(room),q=entries.find(x=>x.id===data.id);
    if(!q||q.revision!==data.revision||q.status==='rejected')return respond(ack,{ok:false,error:'Cette proposition a changé. Vérifie la liste.'});
    if(data.action==='edit'){
      const text=teamQuestionText(room.game,data,true);
      if(!text)return respond(ack,{ok:false,error:'Vérifie le format et la longueur de la question.'});
      if(entries.some(other=>other!==q&&teamKey(other.text)===teamKey(text)))return respond(ack,{ok:false,error:'Cette question existe déjà.'});
      q.text=text;
    }else if(data.action==='accept'&&q.status==='pending'){q.status='accepted';}
    else if(data.action==='reject'){q.status='rejected';}
    else return respond(ack,{ok:false,error:'Action indisponible.'});
    q.revision++;respond(ack,{ok:true});emitTeamQuestions(room);
  });
  on('player:vote',(data={},ack)=>{
    const room=rooms.get(socket.data.room);
    if (!room || socket.data.role!=='player' || room.phase!=='voting' || Date.now()>=room.deadline) return respond(ack,{ok:false,error:'Le vote est fermé.'});
    if (!room.players.some(p=>p.id===socket.data.playerId)) return respond(ack,{ok:false,error:'Joueur inconnu.'});
    if(data.roundId!==room.roundId||data.stage!==room.stage||data.index!==room.index) return respond(ack,{ok:false,error:'Cette phase est terminée.'});
    const id=socket.data.playerId;
    if(!room.eligible.includes(id)) return respond(ack,{ok:false,error:'Attends la prochaine manche.'});
    let value=data.targetId, store=room.votes;
    if(room.game==='most' && !room.players.some(p=>p.id===value)) return respond(ack,{ok:false,error:'Choix invalide.'});
    if(room.game==='ten' && !(Number.isInteger(value)&&value>=0&&value<=10)) return respond(ack,{ok:false,error:'Note invalide.'});
    if(room.game==='guess') {
      if(room.stage==='answer' && !['yes','no'].includes(value)) return respond(ack,{ok:false,error:'Réponse invalide.'});
      if(room.stage==='estimate') {store=room.guesses;if(!Number.isInteger(value)||value<0||value>room.eligible.length) return respond(ack,{ok:false,error:'Estimation invalide.'});}
    }
    store.set(id,value);room.drafts.delete(id);respond(ack,{ok:true});
    if(room.eligible.every(id=>store.has(id))){
      // Give the TV the final participation card before advancing immediately.
      // Host-only metadata, never the chosen answers.
      if(room.hostSocket)io.to(room.hostSocket).emit('host:state',{...publicState(room,true),participationComplete:true});
      reveal(room);
    }else emit(room);
  });
  on('player:draft',(data={})=>{
    const room=rooms.get(socket.data.room), id=socket.data.playerId, value=data.value;
    if(!room||socket.data.role!=='player'||room.phase!=='voting'||Date.now()>=room.deadline||!(room.game==='ten'||room.stage==='estimate')||data.roundId!==room.roundId||data.index!==room.index||data.stage!==room.stage||!room.eligible.includes(id))return;
    if(Number.isInteger(value)&&value>=0&&value<=(room.stage==='estimate'?room.eligible.length:10))room.drafts.set(id,value);
  });
  on('host:teamName',(data={},ack)=>{
    const room=validateHost(socket);
    if(!room) return respond(ack,{ok:false,error:'Accès réservé à l’hôte.'});
    room.teamName=clean(data.name,60)||'La team du soir !';
    respond(ack,{ok:true});emit(room);
  });
  on('host:game',(data={},ack)=>{
    const room=validateHost(socket);
    if(!room||room.phase!=='lobby'||!Object.hasOwn(GAMES,data.game)) return respond(ack,{ok:false,error:'Jeu indisponible.'});
    if(data.expectedGame!==undefined&&data.expectedGame!==room.game)return respond(ack,{ok:false,error:'Le jeu a changé, réessaie.'});
    selectRoomGame(room,data.game);respond(ack,{ok:true});emit(room);
  });
  on('host:settings',(data={},ack)=>{
    const room=validateHost(socket);
    if (!room || room.phase!=='lobby'||(data.game!==undefined&&data.game!==room.game)) return respond(ack,{ok:false,error:'Réglages indisponibles.'});
    if (data.questions!==undefined) {
      if(typeof data.questions!=='string')return respond(ack,{ok:false,error:'Questions invalides.'});
      const questions=data.questions.split('\n').map(x=>clean(x,180)).filter(Boolean).slice(0,100);
      if (!questions.length&&!teamAvailable(room)) return respond(ack,{ok:false,error:'Ajoute au moins une question.'});
      room.baseQuestions=questions;room.questions=[...questions];room.teamQuestionIndexes=new Set();
    }
    if (data.duration!==undefined) room.duration=Math.max(5,Math.min(90,Number(data.duration)||20));
    respond(ack,{ok:true});emit(room);
  });
  on('host:start',(data={},ack)=>{
    const room=validateHost(socket);
    if (!room || room.phase!=='lobby'||(data.game!==undefined&&data.game!==room.game)) return respond(ack,{ok:false,error:'Impossible de démarrer.'});
    if (room.players.filter(p=>p.sockets.size>0).length<2) return respond(ack,{ok:false,error:'Il faut au moins 2 joueurs.'});
    const deck=makeTeamDeck(room,data.roundLimit);
    if(!deck.questions.length)return respond(ack,{ok:false,error:'Ajoute au moins une question ou valide une proposition.'});
    room.questions=deck.questions;room.teamQuestionIndexes=deck.indexes;
    room.tenHistory=[];room.souvenir=null;respond(ack,{ok:true});launchQuestion(room,0);
  });
  on('host:reveal',(data={},ack)=>{
    const room=validateHost(socket);
    if (!room || room.phase!=='voting' || (data.index!==undefined&&(data.index!==room.index||data.stage!==room.stage))) return respond(ack,{ok:false,error:'Aucun vote en cours.'});
    respond(ack,{ok:true});reveal(room);
  });
  on('host:next',(data={},ack)=>{
    const room=validateHost(socket);
    if (!room || room.phase!=='reveal' || (data.index!==undefined&&data.index!==room.index)) return respond(ack,{ok:false,error:'Révèle d’abord les résultats.'});
    respond(ack,{ok:true});
    if (room.index+1 >= room.questions.length) {room.phase='finished';room.souvenir=createSouvenir(room);emit(room);}
    else launchQuestion(room,room.index+1);
  });
  on('host:reset',(_data,ack)=>{
    const room=validateHost(socket);
    if (!room) return respond(ack,{ok:false,error:'Salle introuvable.'});
    clearClock(room);room.phase='lobby';room.questions=[...room.baseQuestions];room.teamQuestionIndexes=new Set();room.index=-1;room.roundId=null;room.stage='vote';room.votes.clear();room.guesses.clear();room.drafts.clear();room.summary=null;room.eligible=[];room.deadline=null;room.allTime={};room.tenHistory=[];room.souvenir=null;
    respond(ack,{ok:true});emit(room);
  });
  socket.on('disconnect',()=>{
    const remote=rooms.get(socket.data.remoteRoom);if(remote&&remote.remoteSocket===socket.id){remote.remoteSocket=null;if(remote.code!==socket.data.room){scheduleRoomExpiry(remote);emit(remote);}}
    const room=rooms.get(socket.data.room);if (!room) return;
    if (socket.data.role==='player') {
      const player=room.players.find(p=>p.id===socket.data.playerId);
      if (player) player.sockets.delete(socket.id);
    }
    if (room.hostSocket===socket.id){room.hostSocket=null;room.remoteUI={};}
    scheduleRoomExpiry(room);emit(room);
  });
});
const PORT=Number(process.env.PORT)||3000;
server.listen(PORT,'0.0.0.0',()=>console.log(`\nTHE ALEX BOX GAMES -> http://localhost:${PORT}/host\n`));

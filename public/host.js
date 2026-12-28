const socket=io();
const $=id=>document.getElementById(id);
const sections=['create','pairing','lobby','voting','reveal','finished'];
let state=null, settingsLoaded=false, clock=null, previousPhase=null, clockOffset=0;
const gameNow=()=>Date.now()+clockOffset;
const revealGate=createRevealGate();let verdictSignature=null;
let packs={},lanOrigin=location.origin;
let game='most', loadedGame=null, loadVersion=0, loading=false;
const names={most:'Le Coupable idéal',ten:'Le Détail qui tue',guess:'Les Aveux'};
const rules={
 most:{text:'Lis la question et vote sur ton téléphone pour la personne qui correspond le mieux. Les votes reçus s’accumulent au fil des manches.',example:'Qui est le plus susceptible d’arriver en retard ?'},
 ten:{text:'Une personne a une note de départ, mais un détail peut tout changer. Donne ta note de 0 à 10. Les notes sont anonymes : découvre la moyenne de la bande ! Une note non saisie n’est pas comptée.',example:'C’est un 10 mais… cette personne refuse de partager ses frites.'},
 guess:{text:'Réponds en privé : oui ou non. Puis devine combien de joueurs ont répondu oui, toi compris. Plus ton estimation est proche, plus tu gagnes de points. Les réponses manquantes ne sont pas comptées.',example:'J’ai déjà envoyé un message à la mauvaise personne.'}
};
let hostTeamSnapshot=null,hostTeamPending=false,hostTeamSignature=null;
const hostTeamOption=document.createElement('div');hostTeamOption.id='hostTeamOption';$('gamePicker').after(hostTeamOption);
const teamIntroSummary=document.createElement('p');teamIntroSummary.className='team-intro-summary';teamIntroSummary.hidden=true;$('introPacks').parentElement.after(teamIntroSummary);
function hostTeamRequest(event,data,done){
 if(!socket.connected||hostRejoining){done(new Error('offline'));return;}
 socket.timeout(6000).emit(event,data,done);
}
const hostTeamModerator=TeamQuestions.moderator({request:hostTeamRequest});
function matchingHostTeam(){return state&&hostTeamSnapshot?.code===state.code&&hostTeamSnapshot.game===state.game?hostTeamSnapshot:null;}
function approvedTeamQuestions(){
 const snapshot=matchingHostTeam();return state?.teamQuestionsEnabled&&snapshot?TeamQuestions.accepted(snapshot).map(q=>q.text):[];
}
function renderHostTeam(){
 const snapshot=matchingHostTeam();
 const enabled=state?.phase==='lobby'&&!!state.teamQuestionsEnabled;
 const disabled=!socket.connected||hostRejoining||state?.phase!=='lobby'||hostTeamPending||!snapshot;
 const sig=JSON.stringify([state?.code,state?.game,enabled,disabled,TeamQuestions.counts(snapshot)]);
 if(sig!==hostTeamSignature){
  hostTeamSignature=sig;
  hostTeamOption.replaceChildren(TeamQuestions.option({snapshot,enabled,disabled,onToggle:value=>{
   if(!state||hostTeamPending)return;const code=state.code,nextGame=state.game;hostTeamPending=true;renderHostTeam();
   hostTeamRequest('team:toggle',{game:nextGame,enabled:value},(err,r)=>{
    if(!state||state.code!==code||state.game!==nextGame)return;
    hostTeamPending=false;renderHostTeam();if(err||!r?.ok)error(r?.error||'Connexion interrompue.');
   });
  },onManage:()=>hostTeamModerator.open()}));
 }
 const c=TeamQuestions.counts(snapshot);
 teamIntroSummary.hidden=!enabled;
 teamIntroSummary.textContent=c.accepted+' question'+(c.accepted===1?'':'s')+' de la team validée'+(c.accepted===1?'':'s')+(c.pending?' · '+c.pending+' à vérifier':'')+(Number($('roundLimit').value)>0?' · limite de manches appliquée':'');
}
socket.on('team:moderation',snapshot=>{
 if(!roomOpened||!state||snapshot.code!==state.code||snapshot.game!==state.game)return;
 hostTeamSnapshot=snapshot;hostTeamModerator.sync(snapshot);renderHostTeam();updatePackCounts();updateCount();
 if($('gameIntro').open){renderIntroPacks();syncIntro();}publishRemote();
});
function renderRules(){
 const r=rules[game];$('gameDescription').textContent=r.text;$('gameExample').textContent='Exemple : '+r.example;
}
function introAvailable(){return !gameChangePending&&socket.connected&&state?.phase==='lobby'&&state.game===game&&!loading&&loadedGame===game&&state.players.filter(p=>p.connected).length>=2;}
let introBusy=false,introStartGeneration=0,gameChangePending=null;
const packChoices=[['classiques','Sans pression','Pour s’échauffer'],['droles','Les dossiers','Ça balance'],['pimentees','Zone rouge','Pimenté'],['toutes','Tout mélanger','Les trois packs']];
let packPending=false;
let pairing=false,pairRequested=false,pairGeneration=0,creating=false,startPending=false;
function gameSelectAvailable(){return socket.connected&&state?.phase==='lobby'&&state.game===game&&loadedGame===game&&!loading&&!gameChangePending&&!startPending&&!introBusy&&!$('gameIntro').open;}
function publishRemote(){if(socket.connected&&state&&roomOpened)socket.emit('remote:ui',{intro:$('gameIntro').open,canStart:introAvailable()&&!startPending&&!introBusy&&!packPending&&!gameChangePending,pack:$('pack').value,packCounts:packChoices.map(([key])=>cardCount(key)),canSelect:gameSelectAvailable(),game:state.game,sound:soundEnabled});}
function issuePair(){const generation=++pairGeneration;$('remoteQr').hidden=true;$('pairStatus').textContent='Préparation du QR code…';socket.timeout(6000).emit('remote:issue',{origin:lanOrigin},(err,r)=>{if(generation!==pairGeneration||!pairing)return;if(err||!r?.ok){$('pairStatus').textContent=r?.error||'Connexion impossible. Réessaie.';return;}$('remoteQr').src=r.qr;$('remoteQr').hidden=false;$('pairStatus').textContent='En attente de connexion… (code valable 5 min)';});}
function leavePair(){pairing=false;pairRequested=false;pairGeneration++;$('remoteQr').hidden=true;}
function syncIntro(){
 const available=introAvailable();
 $('introStart').disabled=introBusy||packPending||!available;
 for(const b of $('introPacks').children)b.disabled=introBusy||packPending;
 $('introStatus').textContent=introBusy?'Lancement de la partie…':available?'':'Il faut au moins deux joueurs connectés pour commencer.';
}
function closeIntro(){if($('gameIntro').open)$('gameIntro').close();}
$('introCancel').onclick=closeIntro;
$('gameIntro').addEventListener('close',publishRemote);
$('gameIntro').addEventListener('cancel',e=>{if(introBusy)e.preventDefault()});
$('introStart').onclick=()=>{
 if(introBusy||packPending||!introAvailable()||!$('gameIntro').open)return;
 introBusy=true;const generation=++introStartGeneration;
 $('introCancel').disabled=true;syncIntro();publishRemote();
 // Start the server immediately. Audio follows the first voting state.
 socket.emit('host:start',{game,roundLimit:Math.max(0,Math.min(100,Math.trunc(Number($('roundLimit').value)||0)))},response=>{
  if(generation!==introStartGeneration)return;
  introBusy=false;$('introCancel').disabled=false;syncIntro();publishRemote();
  if(response?.ok)closeIntro();else $('introStatus').textContent=response?.error||'Impossible de démarrer. Réessaie.';
 });
};
const libraryKey=()=> 'qelp-custom-questions-v2'+(game==='most'?'':'-'+game);
const configKey=()=> 'qelp-question-config-v2'+(game==='most'?'':'-'+game);
const getCustom=()=>$('customQuestions').value.split('\n').map(q=>q.trim()).filter(Boolean).slice(0,100);
function saveLibrary(){
  localStorage.setItem(libraryKey(),JSON.stringify(getCustom()));
  localStorage.setItem(configKey(),JSON.stringify({pack:$('pack').value,include:$('includeCustom').checked,duration:$('duration').value,roundLimit:$('roundLimit').value}));
}
function updatePackCounts(){
  const labels={classiques:'Sans pression',droles:'Les dossiers',pimentees:'Zone rouge',toutes:'Toutes les questions de base',aucune:'Seulement les miennes'};
  for(const option of $('pack').options)option.textContent=`${labels[option.value]} (${packCount(option.value)})`;
}
// Number of questions a pack would actually play: base + custom (if ticked), no duplicates, 100 max.
function packCount(key){
  const base=key==='toutes'?Object.values(packs).flat():packs[key]||[];
  const custom=key==='aucune'||$('includeCustom').checked?getCustom():[];
  const standard=[...base,...custom].map(q=>q.trim()).filter(Boolean),team=approvedTeamQuestions();
  return Math.min(100,new Set(team.length?[...standard,...team].map(TeamQuestions.key):standard).size);
}
// The selected pack also reflects lines edited by hand in « Questions de cette partie ».
function cardCount(key){const base=$('questions').value.split('\n').map(q=>q.trim()).filter(Boolean),team=approvedTeamQuestions();return key===$('pack').value?Math.min(100,team.length?new Set([...base,...team].map(TeamQuestions.key)).size:base.length):packCount(key)}
function renderIntroPacks(){
  const root=$('introPacks');
  if(!root.children.length)for(const [key,name,hint] of packChoices){
    const b=document.createElement('button');b.type='button';b.className='pack-card';b.dataset.pack=key;
    b.innerHTML=`<strong>${name}</strong><small>${hint}</small><em></em>`;b.onclick=()=>choosePack(key);root.append(b);
  }
  for(const b of root.children){b.setAttribute('aria-pressed',String($('pack').value===b.dataset.pack));b.querySelector('em').textContent=`${cardCount(b.dataset.pack)} questions`;}
}
// Changing the pack rebuilds the selection and sends it to the server before « On joue ! ».
function choosePack(key){
  if(!$('gameIntro').open||introBusy||packPending||key===$('pack').value||!packChoices.some(([k])=>k===key))return;
  $('pack').value=key;prepare();packPending=true;renderIntroPacks();syncIntro();publishRemote();
  let questions=$('questions').value.split('\n').filter(q=>q.trim());
  socket.timeout(6000).emit('host:settings',{game,questions:questions.join('\n'),duration:Number($('duration').value)},(err,r)=>{
    packPending=false;syncIntro();publishRemote();
    if(err||!r?.ok){closeIntro();error(r?.error||'Connexion impossible. Réessaie.');}
  });
}
function selectedBase(){return $('pack').value==='toutes'?Object.values(packs).flat():packs[$('pack').value]||[]}
function prepare(){
  saveLibrary();updatePackCounts();const questions=[...selectedBase(),...($('pack').value==='aucune'||$('includeCustom').checked?getCustom():[])];
  const unique=[...new Set(questions)];
  if($('pack').value==='toutes')for(let i=unique.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[unique[i],unique[j]]=[unique[j],unique[i]];}
  $('questions').value=unique.slice(0,100).join('\n');updateCount();
}
function updateCount(){const n=$('questions').value.split('\n').filter(x=>x.trim()).length,total=approvedTeamQuestions().length;$('questionCount').textContent=`${n} question${n>1?'s':''} dans cette sélection${total?' + '+total+' de la team validée'+(total===1?'':'s'):''} (100 max)`}
function newParty(){
  if(!confirm('Créer une nouvelle salle ? La partie actuelle et son classement seront effacés. Tes questions personnelles seront conservées.'))return;
  saveLibrary();settingsLoaded=false; previousPhase=null;localStorage.removeItem('qelp-host');action('host:create',{},rememberRoom);
}
function updateJoin(){
  if(!state)return;
  const url=`${lanOrigin}/play?code=${state.code}`;
  $('joinLink').textContent=url;
  $('qr').src=`/qr/${state.code}.svg?origin=${encodeURIComponent(lanOrigin)}`;
  $('networkHint').textContent=lanOrigin.includes('localhost')||lanOrigin.includes('127.0.0.1')?'⚠️ localhost ne fonctionne pas sur les téléphones. Choisis une adresse Wi-Fi ou saisis-la manuellement.':'Les téléphones doivent pouvoir accéder à cette adresse (même Wi-Fi, sauf si ton site est en ligne).';
  if(!networkAvailable)$('networkHint').textContent+=' Détection réseau indisponible : tu peux saisir l’adresse manuellement.';
}
function highlightGameChange(next){
 const picker=$('gamePicker');
 const selected=Array.from(picker.children).find(button=>button.dataset.game===next);
 if(!selected?.animate||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
 selected.animate([{transform:'scale(.98)',opacity:.85},{transform:'scale(1.02)',opacity:1,offset:.55},{transform:'none',opacity:1}],{duration:280,easing:'ease-out'});
}
async function loadGame(next,impact=false){
 const version=++loadVersion; loading=true; $('startBtn').disabled=true; $('saveBtn').disabled=true;
 game=next; document.body.dataset.game=game;
 for(const btn of $('gamePicker').children){btn.classList.toggle('active',btn.dataset.game===game);btn.setAttribute('aria-pressed',String(btn.dataset.game===game));btn.disabled=true;}
 renderRules();$('gameRules').open=true;if(impact)highlightGameChange(next);
 try{const response=await fetch('/api/questions?game='+encodeURIComponent(game));if(!response.ok)throw Error();const data=await response.json();if(version!==loadVersion)return;packs=data;}catch{if(version!==loadVersion)return;packs={classiques:[]};error('Impossible de charger les questions.');}
 $('customQuestions').value='';$('pack').value='classiques';$('includeCustom').checked=true;$('duration').value='20';$('roundLimit').value='0';
 try{const saved=JSON.parse(localStorage.getItem(libraryKey())||'[]');if(Array.isArray(saved))$('customQuestions').value=saved.join('\n')}catch{}
 try{const c=JSON.parse(localStorage.getItem(configKey())||'{}');if(c.pack)$('pack').value=c.pack;if(c.include!==undefined)$('includeCustom').checked=c.include;if(c.duration)$('duration').value=c.duration;if(c.roundLimit)$('roundLimit').value=c.roundLimit}catch{}
 prepare();loadedGame=game;loading=false;settingsLoaded=true;$('saveBtn').disabled=false;$('startBtn').disabled=(state?.players.filter(p=>p.connected).length||0)<2;
 for(const btn of $('gamePicker').children)btn.disabled=false;publishRemote();
}
for(const btn of $('gamePicker').children)btn.onclick=()=>{
 if(!gameSelectAvailable()||btn.dataset.game===game)return;
 const requested=btn.dataset.game;gameChangePending=requested;
 saveLibrary();publishRemote();$('startBtn').disabled=true;
 for(const card of $('gamePicker').children)card.disabled=true;
 socket.emit('host:game',{game:requested,expectedGame:game},reply=>{
  if(gameChangePending!==requested)return;
  if(!reply?.ok){gameChangePending=null;for(const card of $('gamePicker').children)card.disabled=loading;$('startBtn').disabled=!introAvailable();publishRemote();error(reply?.error||'Sélection indisponible.');}
 });
};
let networkAvailable=true;
function addNetworkOption(url,label){
 const select=$('networkUrl');
 if(!Array.from(select.options).some(o=>o.value===url)){const opt=document.createElement('option');opt.value=url;opt.textContent=label;select.append(opt);}
}
async function init(){
 addNetworkOption(location.origin,location.origin+' (adresse actuelle)');
 try{
  const response=await fetch('/api/network');
  if(!response.ok)throw Error();
  const {addresses=[],port,available}=await response.json();
  networkAvailable=available!==false;
  addresses.forEach(ip=>{const url='http://'+ip+':'+port;addNetworkOption(url,url+' (réseau local)')});
 }catch{networkAvailable=false;}
 const options=Array.from($('networkUrl').options).map(o=>o.value);
 const preferred=options.find(url=>url!==location.origin&&/^http:\/\/(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(url));
 lanOrigin=location.hostname==='localhost'||location.hostname==='127.0.0.1'?(preferred||options[0]):location.origin;
 $('networkUrl').value=lanOrigin;updateJoin();if(pairing&&roomOpened)issuePair();
}
init();
$('networkUrl').onchange=()=>{lanOrigin=$('networkUrl').value;updateJoin();if(pairing&&roomOpened)issuePair();};
function applyManualNetwork(input){
 try{
  let value=input.value.trim();if(!value)throw Error();
  if(!/^https?:\/\//i.test(value))value='http://'+value;
  const url=new URL(value);
  if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw Error();
  lanOrigin=url.origin;addNetworkOption(lanOrigin,lanOrigin+' (adresse manuelle)');$('networkUrl').value=lanOrigin;updateJoin();if(pairing&&roomOpened)issuePair();
 }catch{error('Entre une adresse valide, par exemple http://192.168.1.20:3000.');}
}
$('applyNetwork').onclick=()=>applyManualNetwork($('networkManual'));
$('applyPairNetwork').onclick=()=>applyManualNetwork($('pairNetworkManual'));
$('pack').onchange=prepare;$('includeCustom').onchange=prepare;
$('customQuestions').addEventListener('input',()=>{saveLibrary();updatePackCounts()});
$('questions').addEventListener('input',updateCount);
$('prepareBtn').onclick=prepare;
$('shuffleBtn').onclick=()=>{$('questions').value=$('questions').value.split('\n').filter(Boolean).sort(()=>Math.random()-.5).join('\n');updateCount()};
$('saveLibrary').onclick=()=>{saveLibrary();$('saveLibrary').textContent='✓ Sauvegardé';setTimeout(()=>$('saveLibrary').textContent='Sauvegarder mes questions',1400)};
$('exportLibrary').onclick=()=>{saveLibrary();const data=JSON.stringify({version:1,questions:getCustom()},null,2);const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type:'application/json'}));a.download='mes-questions-'+game+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
$('importLibrary').onclick=()=>$('importFile').click();
$('importFile').onchange=async e=>{try{const data=JSON.parse(await e.target.files[0].text());if(!Array.isArray(data.questions))throw Error('Fichier invalide');$('customQuestions').value=data.questions.filter(x=>typeof x==='string').slice(0,100).join('\n');prepare()}catch{error('Impossible de lire ce fichier de questions.')}e.target.value=''};
$('newPartyBtn').onclick=newParty;$('freshBtn').onclick=newParty;$('globalNewPartyBtn').onclick=newParty;
$('backLobbyBtn').onclick=()=>{if(confirm('Arrêter la partie en cours et revenir au lobby ? Les votes et le classement seront remis à zéro, mais les joueurs restent connectés.'))action('host:reset')};

const screenMotion=createScreenMotion(),questionMotion=createQuestionMotion();
const gameEntryMotion=typeof createGameEntryMotion==='function'?createGameEntryMotion():{play:()=>({reduced:true}),reset:()=>{}};
function show(section){for(const id of sections)$(id).classList.toggle('hidden',id!==section);window.fitGame(section, ['voting','reveal'].includes(section)||(section==='finished'&&state?.game!=='ten'&&window.innerWidth>=700));if(section==='finished')document.body.classList.add('game-fit');document.body.classList.toggle('final-stage',section==='finished');screenMotion($(section),JSON.stringify([section,state?.code, ...(['voting','reveal','finished'].includes(section)?[state?.game,state?.index,state?.stage]:[])]),section!=='voting');}
function error(message){$('error').textContent=message;$('error').classList.remove('hidden');setTimeout(()=>$('error').classList.add('hidden'),5000)}
function action(event,data={},callback=()=>{}) {if(!socket.connected||hostRejoining){error('Connexion en cours. Réessaie dans un instant.');return;}socket.timeout(6000).emit(event,data,(err,response)=>{if(err||!response?.ok){if(event==='host:settings'){startPending=false;publishRemote();}error(response?.error||'Une erreur est survenue.');}else callback(response)})}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
// A new visit must stay on the creation screen until the host clicks.
// Only reconnect a room explicitly opened in this page (or reloaded in this tab).
const activeRoomKey='qelp-host-active-room';
const isReload=performance.getEntriesByType('navigation')[0]?.type==='reload';
let roomOpened=isReload&&sessionStorage.getItem(activeRoomKey)==='yes';
let hostRejoining=false;
function syncHostConnection(message){
 const unavailable=!socket.connected||hostRejoining;
 const banner=$('connectionStatus');banner.textContent=message||(!socket.connected?'Connexion au serveur perdue. Reconnexion automatique…':'Reprise de la salle…');banner.hidden=!unavailable;
 for(const id of [...sections,'sessionControls'])$(id).inert=unavailable;
 window.scheduleGameFit();
}
if(!roomOpened)sessionStorage.removeItem(activeRoomKey);
function rememberRoom({code,token}){
 sessionStorage.setItem('qelp-host',JSON.stringify({code,token}));localStorage.setItem('qelp-host',JSON.stringify({code,token}));
 sessionStorage.setItem(activeRoomKey,'yes');roomOpened=true;
}
function forgetHost(message){
 gameEntryMotion.reset();questionMotion.reset();leavePair();localStorage.removeItem('qelp-host');sessionStorage.removeItem('qelp-host');sessionStorage.removeItem(activeRoomKey);roomOpened=false;hostRejoining=false;state=null;hostTeamSnapshot=null;hostTeamPending=false;hostTeamModerator.sync(null);
 $('sessionControls').classList.add('hidden');show('create');syncHostConnection();if(message)error(message);
}
function resume(){
 if(!roomOpened){hostRejoining=false;show('create');syncHostConnection();return;}
 hostRejoining=true;syncHostConnection();
 let saved=null;try{saved=JSON.parse(sessionStorage.getItem('qelp-host')||localStorage.getItem('qelp-host')||'null')}catch{}
 if(!saved){forgetHost();return;}
 socket.timeout(6000).emit('host:resume',saved,(err,r)=>{
  if(!socket.connected)return;
  if(err){syncHostConnection('Reprise non confirmée. Nouvel essai dans un instant…');setTimeout(()=>{if(socket.connected&&hostRejoining)resume();},2000);return;}
  if(!r?.ok){forgetHost(r?.error);return;}
  hostRejoining=false;syncHostConnection();if(pairing)issuePair();
 });
}
socket.on('connect',resume);
socket.on('host:replaced',()=>forgetHost('Cette salle a été reprise dans un autre onglet.'));
syncHostConnection('Connexion au serveur…');
function createRoom(remote){if(creating||!socket.connected)return;creating=true;pairing=remote;pairRequested=remote;$('createBtn').disabled=true;$('createRemoteBtn').disabled=true;socket.timeout(6000).emit('host:create',{},(err,r)=>{creating=false;$('createBtn').disabled=false;$('createRemoteBtn').disabled=false;if(err||!r?.ok){leavePair();error(r?.error||'Connexion impossible.');return;}rememberRoom(r);if(remote){show('pairing');issuePair();}});}
$('createBtn').onclick=()=>createRoom(false);$('createRemoteBtn').onclick=()=>createRoom(true);
$('refreshPair').onclick=issuePair;
$('skipPair').onclick=()=>{leavePair();action('remote:cancel',{},()=>{});$('sessionControls').classList.remove('hidden');show('lobby');};
$('saveBtn').onclick=()=>saveSettings(()=>{ $('saveBtn').textContent='✓ Réglages enregistrés';setTimeout(()=>$('saveBtn').textContent='Enregistrer les réglages',1600)});
function saveSettings(done,limit=false){if(loading)return;saveLibrary();let questions=$('questions').value.split('\n').filter(q=>q.trim());action('host:settings',{game,questions:questions.join('\n'),duration:Number($('duration').value)},done)}
$('startBtn').onclick=()=>{
 if(!introAvailable()||startPending)return;
 startPending=true;publishRemote();
 saveSettings(()=>{
  startPending=false;
  if(!introAvailable()||$('gameIntro').open){publishRemote();return;}
  $('introIcon').setAttribute('href', '/art/game-icons.svg#game-icon-' + game);
  const r=rules[game];$('introTitle').textContent=names[game];if(game==='ten')$('introTitle').innerHTML='LE DÉTAIL<br><span class="ten-intro-title">QUI TUE.</span>';$('introRules').textContent=r.text;$('introExample').textContent='Exemple : '+r.example;
  if(teamDialog.open)closeTeamDialog();hostTeamModerator.close();
  $('gameIntro').dataset.game=game;renderIntroPacks();syncIntro();$('gameIntro').showModal();publishRemote();
 },true);
};
$('revealBtn').onclick=()=>{if(state)action('host:reveal',{index:state.index,stage:state.stage});};
$('nextBtn').onclick=()=>{if(state&&!$('nextBtn').disabled)action('host:next',{index:state.index});};
$('againBtn').onclick=()=>action('host:reset');
$('copyLink').onclick=()=>navigator.clipboard.writeText(`${lanOrigin}/play?code=${state.code}`).then(()=>{$('copyLink').textContent='✓ Lien copié';setTimeout(()=>$('copyLink').textContent='Copier le lien',1700)}).catch(()=>error('Copie indisponible : sélectionne le lien affiché.'));
// Audio stays on the main screen, including when a phone is used as the remote.
let audioContext=null, lastTick=null, soundEnabled=localStorage.getItem('qelp-sound')!=='off';
const cueFiles={tenMarker:'ten-marqueur',paper:'affiche-arrachee',arrival:'arrivee',opening:'ouverture',round:'debut-manche',tick:'chrono',reveal:'revelation',tenUp:'ten-montee',tenDown:'ten-descente',tenStable:'ten-stable',guessCard:'aveux-carte',voteCard:'aveux-carte',guessFinal:'aveux-impact',mostAvatar:'coupable-fchak',mostVote:'coupable-tik',mostVerdict:'coupable-skrang',podium:'final-electropunk',recap:'podium'};
const cueAssetVersions={tenMarker:1,paper:1,arrival:5,opening:8,round:6,tick:4,reveal:6,tenUp:1,tenDown:1,tenStable:1,guessCard:2,voteCard:2,guessFinal:2,mostAvatar:1,mostVote:1,mostVerdict:1,podium:4,recap:7};
const tenRevealCues=new Set(['tenUp','tenDown','tenStable']);
const guessRevealCues=new Set(['guessCard','guessFinal']);
const mostRevealCues=new Set(['mostAvatar','mostVote','mostVerdict']);
const cueBuffers=new Map(),cueLoads=new Map(),activeCues=new Set(),cueVersions=new Map();
let audioVersion=0, lastArrival=-Infinity;
function loadCue(name){
 if(cueBuffers.has(name))return Promise.resolve(cueBuffers.get(name));
 if(cueLoads.has(name))return cueLoads.get(name);
 if(!audioContext)return Promise.resolve(null);
 const context=audioContext;
 const version=cueAssetVersions[name];
 const pending=fetch('/sounds/'+cueFiles[name]+((name==='tenMarker'||name==='paper'||name==='podium'||name==='voteCard'||tenRevealCues.has(name)||guessRevealCues.has(name)||mostRevealCues.has(name))?'.wav':'.mp3')+'?v='+version).then(response=>{
  if(!response.ok)throw Error('Sound unavailable');
  return response.arrayBuffer();
 }).then(data=>context.decodeAudioData(data)).then(buffer=>{
  cueBuffers.set(name,buffer);return buffer;
 }).catch(()=>null).finally(()=>cueLoads.delete(name));
 cueLoads.set(name,pending);return pending;
}
function unlockAudio(){
 if(!soundEnabled)return;
 const Audio=window.AudioContext||window.webkitAudioContext;
 if(!Audio)return;
 try{
  audioContext ||= new Audio();
  if(audioContext.state==='suspended')audioContext.resume().catch(()=>{});
  for(const name of Object.keys(cueFiles))loadCue(name);
 }catch{}
}
function stopCue(name){
 cueVersions.set(name,(cueVersions.get(name)||0)+1);
 for(const cue of activeCues)if(cue.name===name)fadeCue(cue);
}
function fadeCue(cue){
 if(cue.stopping)return;cue.stopping=true;
 try{
  const t=audioContext.currentTime;
  if(cue.startAt>t){cue.source.stop(t);return;}
  cue.gain.gain.cancelScheduledValues(t);
  cue.gain.gain.setValueAtTime(cue.gain.gain.value,t);
  cue.gain.gain.linearRampToValueAtTime(0,t+.18);
  cue.source.stop(t+.19);
 }catch{}
}
function stopAllSounds(){
 audioVersion++;
 for(const cue of activeCues)fadeCue(cue);
}
function stopTick(){stopCue('tick');}
function stopTenRevealCues(){for(const name of tenRevealCues)stopCue(name);}
function stopGuessRevealCues(){for(const name of guessRevealCues)stopCue(name);}
function stopMostRevealCues(){for(const name of mostRevealCues)stopCue(name);}
function playCue(name,valid=()=>true,offsetAtStart=()=>0){
 if(!soundEnabled||audioContext?.state!=='running')return false;
 const version=audioVersion,cueVersion=cueVersions.get(name)||0,requested=performance.now();
 const start=buffer=>{
  if(!buffer||!soundEnabled||audioContext?.state!=='running'||audioVersion!==version||
     (cueVersions.get(name)||0)!==cueVersion||performance.now()-requested>450||!valid())return false;
  try{
   const timing=offsetAtStart();
   const offset=Math.max(0,typeof timing==='number'?timing:timing.offset);
   const delay=typeof timing==='number'?0:Math.max(0,timing.delay||0);
   if(!Number.isFinite(offset)||!Number.isFinite(delay)||offset>=buffer.duration)return false;
   const source=audioContext.createBufferSource(),gain=audioContext.createGain();
   source.buffer=buffer;gain.gain.value=name==='voteCard'?.28:name==='paper'?.70:name==='mostAvatar'?.76:name==='mostVote'?.92:name==='mostVerdict'?1:.85;
   source.connect(gain);gain.connect(audioContext.destination);
   const startAt=audioContext.currentTime+delay;
   const cue={name,source,gain,stopping:false,startAt};activeCues.add(cue);
   source.onended=()=>{activeCues.delete(cue);source.disconnect();gain.disconnect();};
   source.start(delay?startAt:0,offset);return true;
  }catch{return false;}
 };
 if(cueBuffers.has(name))return start(cueBuffers.get(name));
 loadCue(name).then(start);return false;
}
function updateSound(){
 $('soundBtn').setAttribute('aria-pressed',String(soundEnabled));
}
updateSound();
document.addEventListener('pointerdown',unlockAudio);
document.addEventListener('click',unlockAudio);
document.addEventListener('keydown',unlockAudio);
$('soundBtn').onclick=()=>{
 soundEnabled=!soundEnabled;localStorage.setItem('qelp-sound',soundEnabled?'on':'off');
 updateSound();if(soundEnabled){unlockAudio();lastTick=null;tick();}else stopAllSounds();publishRemote();
};
// The countdown is one five-second phrase, not five repeated samples.
function playCountdown(round){
 stopTick();
 stopCue('tenMarker');stopCue('paper');stopCue('opening');stopCue('round');
 const sameRound=()=>state?.phase==='voting'&&state.code===round.code&&state.index===round.index&&state.stage===round.stage&&state.deadline===round.deadline&&round.deadline>Date.now();
 playCue('tick',sameRound,()=>5-(round.deadline-gameNow())/1000);
}
function playRevealImpact(round){
 stopTick();stopCue('tenMarker');stopCue('paper');stopCue('opening');stopCue('round');
 // Dark reveal: the measured main accent begins at 1.32s. Align it with the visual verdict.
 const delay=Number.isFinite(round.revealDelay)?Math.max(0,Math.min(1250,round.revealDelay)):1250;
 const started=performance.now();
 playCue('reveal',()=>state?.phase==='reveal'&&state.code===round.code&&state.index===round.index&&state.stage===round.stage,
  ()=>1.32-delay/1000+(performance.now()-started)/1000);
}
function playTenRevealImpact(round,duration,started,initial,final){
 stopTick();stopCue('tenMarker');stopCue('paper');stopCue('opening');stopCue('round');stopCue('reveal');stopTenRevealCues();
 const name=tenRevealCue(initial,final);
 if(!name)return;
 // Each edited WAV has its last impact at 1.20s. Use the same monotonic
 // clock as the gauge; if decoding finishes late, skip the elapsed audio.
 // Keep the original cue for reveals with no known initial score.
 playCue(name,()=>state?.phase==='reveal'&&state.code===round.code&&state.roundId===round.roundId&&state.stage===round.stage,
  ()=>1.20-duration/1000+(performance.now()-started)/1000);
}
function soundTransition(previous,next,newQuestion=false){
 if(!previous||previous.code!==next.code){
  lastArrival=-Infinity;stopAllSounds();return;
 }
 if(next.phase==='lobby'&&previous.phase!=='lobby'){stopAllSounds();lastArrival=-Infinity;}
 if(next.phase==='lobby'&&previous.phase==='lobby'){
  const known=new Set(previous.players.map(p=>p.id));
  // One complete cue for a burst of simultaneous arrivals, never layered into noise.
  if(next.players.some(p=>p.connected&&!known.has(p.id))&&performance.now()-lastArrival>=1600){
   lastArrival=performance.now();
   playCue('arrival',()=>state?.phase==='lobby'&&state.code===next.code);
  }
 }
 if(next.phase==='voting'&&(previous.phase!=='voting'||previous.index!==next.index||previous.stage!==next.stage)){
  stopTick();stopCue('arrival');stopCue('tenMarker');stopCue('paper');stopCue('opening');stopCue('reveal');stopTenRevealCues();stopGuessRevealCues();stopMostRevealCues();stopCue('round');stopCue('podium');stopCue('recap');lastTick=null;
  const firstQuestion=previous.phase==='lobby'&&next.index===0;
  // The intro is a soundtrack to the first question, not a blocking prelude.
  if(!newQuestion&&next.deadline-gameNow()>5000)playCue(firstQuestion?'opening':'round',()=>state?.phase==='voting'&&state.code===next.code&&state.index===next.index&&state.stage===next.stage&&state.deadline-gameNow()>5000);
 }
 if(next.phase==='finished'&&previous.phase!=='finished'){
  stopCue('tenMarker');stopCue('paper');stopCue('opening');stopCue('reveal');stopTenRevealCues();stopGuessRevealCues();stopMostRevealCues();stopCue('round');stopTick();
  if(next.game==='ten')playCue('recap',()=>state?.phase==='finished'&&state.code===next.code);
 }
}
function playTenQuestion(round,delay=0){
 const motion=TenDesign.animate($('votingQuestion'),delay);
 if(round.deadline-gameNow()<=5000)return;
 const valid=()=>state?.phase==='voting'&&state.code===round.code&&state.roundId===round.roundId&&state.stage===round.stage&&state.deadline-gameNow()>5000;
 playCue('tenMarker',valid,()=>motion.reduced?0:TenDesign.timing(performance.now()-motion.started,delay));
}
function playQuestionEntry(previous,round){
 if(round.game==='ten'&&$('votingQuestion').classList.contains('ten-poster-question')){playTenQuestion(round);return;}
 const {started,reduced}=questionMotion.play($('votingQuestion'),$('voting').querySelector('.round-heading'),round.game);
 const first=previous?.phase==='lobby'&&round.index===0;
 if(round.deadline-gameNow()<=5000)return;
 // Preloaded sounds are scheduled against the same instant as the stamp.
 // Never replay the impact after a slow decode or a stage change.
 const valid=()=>state?.phase==='voting'&&state.code===round.code&&state.roundId===round.roundId&&state.stage===round.stage&&state.deadline-gameNow()>5000&&performance.now()-started<180;
 playCue(first?'opening':'round',valid,()=>questionCueTiming(first,performance.now()-started,reduced));
}
// The first question uses the validated paper transition. Later questions keep
// the existing offset-print stamp and its sound. Opening follows the tear,
// rather than layering two attacks over one another.
function playGameEntry(previous,round){
 const motion=gameEntryMotion.play($('voting'),round.game);
 if(motion.reduced){playQuestionEntry(previous,round);return;}
 const started=motion.started;
 if(round.deadline-gameNow()<=5000)return;
 const valid=()=>state?.phase==='voting'&&state.code===round.code&&state.roundId===round.roundId&&state.stage===round.stage&&state.deadline-gameNow()>5000;
 playCue('paper',()=>valid()&&performance.now()-started<350,()=>gameEntryCueTiming('paper',performance.now()-started));
 if(round.game==='ten'&&$('votingQuestion').classList.contains('ten-poster-question'))playTenQuestion(round,550);
 else playCue('opening',valid,()=>gameEntryCueTiming('opening',performance.now()-started));
}
// The numeric readout animates once, only on the live transition into a reveal.
let verdictMotionTimer=null,verdictMotionGeneration=0,liveVerdict=false,guessVerdictTracks=[];
function resetVerdictMotion(){
 ++verdictMotionGeneration;
 if(verdictMotionTimer!==null)clearTimeout(verdictMotionTimer);
 verdictMotionTimer=null;liveVerdict=false;
 for(const a of guessVerdictTracks)a.cancel();guessVerdictTracks=[];
 const outcome=$('revealOutcome');
 outcome.classList.remove('reveal-fresh','reveal-counting','guess-verdict-landed','guess-next-visible','most-animating','most-next-visible');
 stopMostRevealCues();
 $('winner').setAttribute('aria-live','polite');$('winnerValue').removeAttribute('aria-hidden');
 $('revealDetail').removeAttribute('aria-hidden');$('revealDetail').removeAttribute('aria-live');
}
function animateVerdict(s,fresh){
 const outcome=$('revealOutcome');
 const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 const duration=fresh&&!reduced?verdictMotionDuration(s):0;
 outcome.classList.toggle('reveal-fresh',fresh&&!reduced);
 if(!duration){
  $('nextBtn').disabled=false;
  if(fresh&&reduced&&s.game==='most'&&verdictMotionDuration(s)>0)playCue('mostVerdict',()=>state?.phase==='reveal'&&state.code===s.code&&state.roundId===s.roundId,()=>.04);
  if(fresh&&reduced&&s.game==='guess'&&verdictMotionDuration(s)>0)playCue('guessFinal',()=>state?.phase==='reveal'&&state.code===s.code&&state.roundId===s.roundId,()=>.015);
  return;
 }
 if(s.game==='ten')animateTenVerdict(s,duration);
 else if(s.game==='guess')animateGuessVerdict(s);
 else if(s.game==='most')animateMostVerdict(s);
}
function animateMostVerdict(s){
 const outcome=$('revealOutcome'),button=$('nextBtn');
 const cards=Array.from($('results').querySelectorAll('.most-sticker'));
 const others=cards.filter(c=>!c.classList.contains('leader')),leaders=cards.filter(c=>c.classList.contains('leader'));
 const plan=mostRevealPlan(s.results);
 if(!plan.duration||!cards.length){button.disabled=false;return;}
 const generation=++verdictMotionGeneration,start=performance.now();
 const sameRound=()=>generation===verdictMotionGeneration&&state?.phase==='reveal'&&state.code===s.code&&state.roundId===s.roundId;
 outcome.classList.add('most-animating');outcome.classList.remove('most-next-visible');button.disabled=true;
 cards.forEach(c=>{c.classList.remove('is-shown','is-verdict');c.querySelector('.vote-tag').classList.remove('is-shown');});
 stopCue('reveal');stopMostRevealCues();
 let appeared=0,counted=0,landed=null,buttonShown=null;
 // Measured onsets match the approved preview. Decode delays seek forward;
 // stale cues are discarded rather than playing after their visual beat.
 const sound=(name,at,attack)=>playCue(name,()=>sameRound()&&performance.now()-at<90,()=>attack+(performance.now()-at)/1000);
 function frame(){
  if(!sameRound())return;
  const elapsed=performance.now()-start;
  while(appeared<plan.avatars.length&&elapsed>=plan.avatars[appeared].at){
   const g=plan.avatars[appeared++];
   for(let i=g.from;i<g.to;i++)cards[i].classList.add('is-shown');
   if(elapsed-g.at<80)sound('mostAvatar',start+g.at,.04);
  }
  while(counted<plan.scores.length&&elapsed>=plan.scores[counted].at){
   const g=plan.scores[counted++];
   for(let i=g.from;i<g.to;i++)others[i].querySelector('.vote-tag').classList.add('is-shown');
   if(elapsed-g.at<80)sound('mostVote',start+g.at,.015);
  }
  if(landed===null&&elapsed>=plan.hit){
   landed=performance.now();
   leaders.forEach(c=>{c.classList.add('is-verdict');c.querySelector('.vote-tag').classList.add('is-shown');});
   sound('mostVerdict',landed,.04);
  }
  if(landed!==null&&buttonShown===null&&performance.now()-landed>=plan.buttonAt-plan.hit){
   buttonShown=performance.now();outcome.classList.add('most-next-visible');
  }
  if(buttonShown!==null&&performance.now()-buttonShown>=110){
   verdictMotionTimer=null;outcome.classList.remove('most-animating','most-next-visible');
   button.disabled=false;window.scheduleGameFit();return;
  }
  verdictMotionTimer=setTimeout(frame,16);
 }
 frame();
}
function animateGuessVerdict(s){
 const outcome=$('revealOutcome'),results=$('results'),detail=$('revealDetail'),button=$('nextBtn');
 const cards=Array.from(results.querySelectorAll('.ballot-card'));
 const plan=guessRevealPlan(cards.length);
 if(!plan.duration){button.disabled=false;return;}
 const generation=++verdictMotionGeneration,start=performance.now();
 const sameRound=()=>generation===verdictMotionGeneration&&state?.phase==='reveal'&&state.code===s.code&&state.roundId===s.roundId;
 outcome.classList.add('reveal-counting');outcome.classList.remove('guess-verdict-landed','guess-next-visible');button.disabled=true;
 detail.setAttribute('aria-live','off');detail.setAttribute('aria-hidden','true');
 cards.forEach(card=>card.style.setProperty('--flip','0deg'));
 stopCue('reveal');stopGuessRevealCues();
 let sounded=0,landed=null,buttonShown=null;const angles=new Array(plan.groups.length).fill(0);
 function frame(){
  if(!sameRound())return;
  const elapsed=Math.max(0,performance.now()-start);
  for(let n=0;n<plan.groups.length;n++){
   const g=plan.groups[n];
   const t=Math.max(0,Math.min(1,(elapsed-g.start)/(g.end-g.start)));
   const angle=180*t*t*(3-2*t);
   if(angles[n]===angle)continue;
   angles[n]=angle;
   for(let i=g.from;i<g.to;i++)cards[i].style.setProperty('--flip',angle+'deg');
  }
  // All batches, including the last anonymous card, land on their own CLAC.
  // Never replay old flips after a long browser stall.
  while(sounded<plan.groups.length&&elapsed>=plan.groups[sounded].end-25){
   const g=plan.groups[sounded++];
   if(elapsed-g.end<80)playCue('guessCard',sameRound,()=>.025+(performance.now()-start-g.end)/1000);
  }
  if(landed===null&&elapsed>=plan.totalAt){
   landed=performance.now();
   outcome.classList.add('guess-verdict-landed');
   detail.removeAttribute('aria-hidden');detail.setAttribute('aria-live','polite');
   // Exactly one readable result at full size, rather than a count-up.
   if(detail.animate){
    const a=detail.animate([
     {transform:'translateY(-7px) scale(1.105) rotate(-.65deg)'},
     {transform:'none'}
    ],{duration:GUESS_TOTAL_STAMP_MS,easing:'cubic-bezier(.15,.83,.3,1)',fill:'none'});
    try{a.startTime=landed;}catch{}
    guessVerdictTracks.push(a);
   }
   // KRRANG is synchronized to the actual visual landing, including decode
   // compensation, and is skipped if the cue could no longer be on time.
   playCue('guessFinal',()=>sameRound()&&performance.now()-landed<100,()=>.015+(performance.now()-landed)/1000);
  }
  // Give the number the stage alone before exposing the next action.
  if(landed!==null&&buttonShown===null&&performance.now()-landed>=plan.buttonAt-plan.totalAt){
   buttonShown=performance.now();
   outcome.classList.add('guess-next-visible');
   if(button.animate){
    const a=button.animate([{opacity:0},{opacity:1}],{duration:GUESS_NEXT_FADE_MS,easing:'linear',fill:'none'});
    try{a.startTime=buttonShown;}catch{}
    guessVerdictTracks.push(a);
   }
  }
  if(buttonShown!==null&&performance.now()-buttonShown>=GUESS_NEXT_FADE_MS){
   verdictMotionTimer=null;
   outcome.classList.remove('reveal-counting','guess-verdict-landed','guess-next-visible');
   button.disabled=false;window.scheduleGameFit();return;
  }
  verdictMotionTimer=setTimeout(frame,16);
 }
 frame();
}
function setTenRevealScore(rating){
 const results=$('results'),value=$('tenRevealValue');
 if(!value||!Number.isFinite(rating))return;
 const n=Number(Math.max(0,Math.min(10,rating)).toFixed(1));
 value.textContent=n.toFixed(1).replace('.',',');
 results.style.setProperty('--ten-position',n*10+'%');
 for(const [i,segment] of Array.from(results.querySelectorAll('.ten-reveal-segment')).entries()){
  segment.style.setProperty('--portion',Math.max(0,Math.min(100,(n*2-i)*100))+'%');
 }
}
function animateTenVerdict(s,duration){
 const outcome=$('revealOutcome'),value=$('tenRevealValue'),area=$('tenRevealScoreArea');
 const initial=initialTenRating(s.question),final=Number(s.summary.average.toFixed(1));
 if(initial===null||!value||!area){$('nextBtn').disabled=false;return;}
 const generation=++verdictMotionGeneration;
 const start=performance.now();
 area.setAttribute('aria-live','off');area.removeAttribute('aria-label');value.setAttribute('aria-hidden','true');
 outcome.classList.add('reveal-counting');$('nextBtn').disabled=true;
 setTenRevealScore(initial);
 playTenRevealImpact(s,duration,start,initial,final);
 function frame(){
  if(generation!==verdictMotionGeneration)return;
  const elapsed=Math.max(0,performance.now()-start);
  setTenRevealScore(tenRatingAtTime(initial,final,elapsed,duration));
  if(elapsed>=duration){
   verdictMotionTimer=null;
   value.removeAttribute('aria-hidden');area.setAttribute('aria-live','polite');
   area.setAttribute('aria-label','Note de '+final.toFixed(1).replace('.',',')+' sur 10');
   outcome.classList.remove('reveal-counting');$('nextBtn').disabled=false;window.scheduleGameFit();
   return;
  }
  verdictMotionTimer=setTimeout(frame,Math.min(20,Math.max(1,duration-elapsed)));
 }
 verdictMotionTimer=setTimeout(frame,20);
}
function renderVerdict(s){
 const signature=JSON.stringify([s.game,s.summary,s.game==='most'?mostStickerOrder(s.results,s.roundId??s.index):s.results]);
 if(signature===verdictSignature)return;
 verdictSignature=signature;
 const value=$('winnerValue'),unit=$('winnerUnit'),label=$('revealLabel'),detail=$('revealDetail'),results=$('results');
 detail.classList.remove('guess-verdict');detail.removeAttribute('aria-atomic');
 unit.hidden=true;unit.textContent='';results.classList.remove('guess-results','ten-reveal-results','ballot-results','sticker-results','medium','dense','six-stickers');results.style.removeProperty('--ten-position');results.style.removeProperty('--ballot-cols');
 if(s.game==='guess'){
   const r=s.summary,total=r.yes+r.no;
   label.textContent='';value.textContent='';
   if(total){
    detail.classList.add('guess-verdict');detail.setAttribute('aria-atomic','true');
    const number=document.createElement('span'),text=document.createElement('span');
    number.className='guess-total-number';number.textContent=String(r.yes);
    text.className='guess-total-label';text.textContent='OUI';
    detail.replaceChildren(number,' ',text);
   }else detail.textContent='Aucune réponse';
   detail.setAttribute('aria-live','polite');
   const order=guessBallotOrder(r,s.roundId??s.code+':'+s.index);
   if(total){
    const cols=Math.min(total,total<=24?8:10);
    results.classList.add('ballot-results');results.style.setProperty('--ballot-cols',cols);
    const brand=document.querySelector('.topbar .brand');
    results.replaceChildren(...order.map(v=>{
     const ballot=document.createElement('div');ballot.className='ballot';ballot.setAttribute('aria-hidden','true');
     const card=document.createElement('div');card.className='ballot-card';
     const back=document.createElement('div');back.className='ballot-face ballot-back';
     back.append(brand.cloneNode(true));
     const front=document.createElement('div');front.className='ballot-face ballot-front '+v;front.textContent=v==='yes'?'OUI':'NON';
     card.append(back,front);ballot.append(card);return ballot;
    }));
   }else results.replaceChildren();
 }else if(s.game==='ten'){
   const r=s.summary;label.textContent='';
   value.textContent='';
   detail.textContent=r.count?`Moyenne de ${r.count} note${r.count>1?'s':''}`:'Aucune note enregistrée';
   if(s.eligible>r.count)detail.textContent+=` · ${s.eligible-r.count} sans réponse`;
   results.classList.add('ten-reveal-results');
   if(!Number.isFinite(r.average)){
    results.innerHTML='<div class="ten-reveal-empty" role="status">Aucune note</div>';
   }else{
    results.innerHTML='<div id="tenRevealScoreArea" class="ten-reveal-score-area" aria-live="polite" aria-atomic="true"><span id="tenRevealValue" class="ten-reveal-value"></span></div><div class="ten-reveal-segments" aria-hidden="true">'+Array.from({length:20},()=>'<span class="ten-reveal-segment"></span>').join('')+'</div><div class="ten-reveal-scale"><span>0 · Éliminatoire</span><span>10 · Toujours parfait</span></div>';
    setTenRevealScore(r.average);
    $('tenRevealScoreArea').setAttribute('aria-label','Note de '+r.average.toFixed(1).replace('.',',')+' sur 10');
   }
 }else{
   label.textContent='';value.textContent='';detail.textContent='';
   const order=mostStickerOrder(s.results,s.roundId??s.code+':'+s.index);
   const max=Math.max(0,...order.map(r=>r.votes));
   results.classList.add('sticker-results');
   if(order.length>12)results.classList.add('dense');
   else if(order.length>6)results.classList.add('medium');
   else if(order.length>4)results.classList.add('six-stickers');
   if(!order.length){
    const empty=document.createElement('p');empty.className='most-empty';empty.textContent='Aucun vote';empty.setAttribute('role','status');results.replaceChildren(empty);
   }else{
    const tilts=[-5,3,-2,5,-4,2,1,-3,4,-2],offsets=[-3,3,0,-4,4,1,-2,4,0,-3];
    results.replaceChildren(...order.map((r,i)=>{
     const leader=r.votes===max,card=document.createElement('div');card.className='most-sticker is-shown'+(leader?' leader is-verdict':'');
     card.style.setProperty('--tilt',tilts[i%tilts.length]+'deg');
     card.style.setProperty('--sticker-y',offsets[i%offsets.length]+'px');
     const frame=document.createElement('div');frame.className='avatar-frame';frame.append(playerAvatarNode(r.avatar));
     const name=document.createElement('div');name.className='sticker-name';name.textContent=r.name;name.title=r.name;
     const vote=document.createElement('div');vote.className='vote-tag is-shown';vote.textContent=r.votes;
     vote.setAttribute('aria-label',r.votes+' vote'+(r.votes>1?'s':'')+(leader?' · score le plus élevé':''));
     card.append(frame,name,vote);return card;
    }));
   }
 }
}
// Concert poster: shared first places, every remaining player in rank order.
let finalSignature=null,finalKey=null;
function startConcertSequence(s,started){
 const version=audioVersion;
 const valid=()=>audioVersion===version&&state?.phase==='finished'&&state.code===s.code&&state.index===s.index&&state.game===s.game;
 // The approved soundtrack is continuous. Its original guitar downstroke is now at 1.99s.
 // Use the CSS animation's actual timeline after the finished screen becomes
 // visible, rather than estimating when the browser paints the poster.
 const play=clock=>{if(valid())playCue('podium',valid,()=>Math.max(0,(performance.now()-clock)/1000));};
 if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){play(started);return;}
 requestAnimationFrame(()=>{
  if(!valid())return;
  const track=$('finalPodium').querySelector('.concert-headliner')?.getAnimations?.().find(a=>a.animationName==='concert-headliner-hit');
  if(!track){play(started);return;}
  track.ready.then(()=>play(Number.isFinite(track.startTime)?track.startTime:started)).catch(()=>{});
 });
}
function renderTenRecap(recap,visible){
 const panel=$('tenRecap');
 panel.hidden=!visible;
 if(!visible){panel.innerHTML='';return;}
 if(!recap||!recap.best){
  panel.innerHTML='<p class="ten-empty">'+(recap?'Aucune note enregistrée.':'Bilan indisponible.')+'</p>';
  return;
 }
 const mark=value=>Number(value).toFixed(1).replace('.',',');
 const card=(style,label,average,question)=>`<article class="ten-card ${style}"><h2>${label}</h2><div class="ten-mark"><b>${mark(average)}</b></div><p>${escapeHtml(question)}</p></article>`;
 const same=recap.best.index===recap.worst.index;
 const cards=same
   ?card('ten-best',recap.rounds===1?'SEULE QUESTION NOTÉE':'MÊME MOYENNE',recap.best.average,recap.rounds===1?recap.best.question:'Toutes les questions notées ont obtenu la même moyenne.')
   :card('ten-best','MEILLEURE NOTE',recap.best.average,recap.best.question)+card('ten-worst','PIRE NOTE',recap.worst.average,recap.worst.question);
 panel.innerHTML=`<div class="ten-overall"><h2>MOYENNE GÉNÉRALE</h2><div class="ten-recap-gauge"><div class="ten-mark"><b>${mark(recap.average)}</b></div><div class="ten-segments" aria-hidden="true"></div></div></div><div class="ten-cards${same?' ten-single':''}">${cards}</div>`;
 TenDesign.gauge(panel.querySelector('.ten-segments'),recap.average);
 panel.querySelector('.ten-recap-gauge').style.setProperty('--ten-position',recap.average*10+'%');
}
function renderFinal(s,entered){
 const isTen=s.game==='ten';
 const ranking=isTen?[]:finalRanking(s.players,s.allTime||{});
 const key=JSON.stringify([s.code,s.game,s.index]);const signature=JSON.stringify([key,ranking,isTen?s.tenRecap:null]);
 if(signature===finalSignature)return;
 const animate=entered&&key!==finalKey;finalKey=key;finalSignature=signature;
 const section=$('finished'),podium=$('finalPodium'),rest=$('finalRest'),list=$('leaderboard');
 const hasRanking=ranking.length>0,plan=concertFinalPlan(ranking);
 const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 section.classList.toggle('final-ten-recap',isTen);
 section.classList.toggle('concert-final',hasRanking);
 section.classList.toggle('dense-concert',hasRanking&&plan.dense);
 section.classList.toggle('multi-headliners',plan.leaders.length>=3&&plan.leaders.length<=6);
 section.classList.toggle('many-headliners',plan.leaders.length>6);
 section.classList.toggle('concert-animate',animate&&hasRanking&&!reduced);
 section.classList.remove('final-animate');
 renderTenRecap(s.tenRecap,isTen);
 section.classList.toggle('final-no-ranking',!hasRanking);
 $('finalGameName').textContent=names[s.game]||'Fin de la partie';
 $('finalTitleLine').textContent=isTen?'LE':hasRanking?'LES COMPTES':'PARTIE';
 $('finalTitleAccent').textContent=isTen?'BILAN.':hasRanking?'SONT FAITS.':'TERMINÉE.';
 $('finishText').textContent=isTen?'':s.game==='guess'?'':s.game==='most'?'':'Fin de la partie.';
 $('finishText').hidden=!$('finishText').textContent;
 const unit=p=>s.game==='guess'?(p.score===1?'point':'points'):(p.score===1?'vote':'votes');
 podium.hidden=!hasRanking;podium.dataset.count=String(plan.leaders.length);
 podium.style.setProperty('--leader-cols',String(plan.leaders.length<=3?plan.leaders.length:plan.leaders.length<=4?2:plan.leaders.length<=6?3:6));
 section.style.setProperty('--concert-hit',plan.hit+'ms');
 section.style.setProperty('--concert-actions',plan.actions+'ms');
 rest.style.removeProperty('animation-delay');
 podium.replaceChildren(...plan.leaders.map(p=>{
  const card=document.createElement('article');card.className='concert-headliner';
  const avatar=document.createElement('div');avatar.className='concert-avatar';avatar.append(playerAvatarNode(p.avatar));
  const artist=document.createElement('div');artist.className='concert-artist';
  const rank=document.createElement('span');rank.className='concert-rank';rank.textContent='1re place';
  const name=document.createElement('strong');name.className='concert-name';name.textContent=p.name;name.title=p.name;
  if(p.name.length>12)name.classList.add('long-name');
  const score=document.createElement('div');score.className='concert-score';score.textContent=p.score;
  const label=document.createElement('span');label.textContent=unit(p);score.append(label);
  artist.append(rank,name,score);card.append(avatar,artist);return card;
 }));
 rest.hidden=!plan.rest.length;list.style.setProperty('--rows',plan.rows);
 list.replaceChildren(...plan.rest.map((p,i)=>{
  const row=document.createElement('div');row.className='concert-row';row.setAttribute('role','listitem');row.style.setProperty('--concert-delay',plan.delays[i]+'ms');
  const rank=document.createElement('span');rank.className='concert-place';rank.textContent=p.rank;rank.setAttribute('aria-label','Place '+p.rank);
  const avatar=document.createElement('span');avatar.className='concert-small-avatar';avatar.append(playerAvatarNode(p.avatar));
  const name=document.createElement('span');name.className='concert-player';name.textContent=p.name;name.title=p.name;
  const score=document.createElement('strong');score.className='concert-points';score.textContent=p.score;score.setAttribute('aria-label',p.score+' '+unit(p));
  row.append(rank,avatar,name,score);return row;
 }));
 if(animate&&hasRanking)startConcertSequence(s,performance.now());
}
// One face-down card per eligible player; reveal an avatar, never an answer.
let voteAvatarRound=null,voteAvatarIds=[],lastVoteCardSound=-Infinity;
function resetVoteAvatars(){
 if(voteAvatarRound!==null)stopCue('voteCard');
 voteAvatarRound=null;voteAvatarIds=[];lastVoteCardSound=-Infinity;
 const strip=$('voteAvatars');
 if(strip){strip.replaceChildren();strip.hidden=true;}
}
function createVoteAvatarSlot(){
 const slot=document.createElement('span');slot.className='vote-avatar-slot';slot.setAttribute('aria-hidden','true');
 const card=document.createElement('span');card.className='vote-card-inner';
 const back=document.createElement('span');back.className='vote-card-face vote-card-back';
 const eye=document.createElement('img');eye.src='/favicon-after-hours.png';eye.alt='';eye.draggable=false;back.append(eye);
 const front=document.createElement('span');front.className='vote-card-face vote-card-front';
 card.append(back,front);slot.append(card);return slot;
}
function renderVoteAvatars(s){
 const strip=$('voteAvatars'),meter=$('votingFill').parentElement;
 if(!strip)return;
 // Keep the original progress indicator if an older server is still running.
 if(!Array.isArray(s.respondedIds)){
  resetVoteAvatars();meter.hidden=false;return;
 }
 const plan=voteCardPlan(s,voteAvatarRound,voteAvatarIds),{key,count,respondents,newIds}=plan;
 const fresh=key!==voteAvatarRound;
 if(fresh){stopCue('voteCard');lastVoteCardSound=-Infinity;strip.replaceChildren();}
 // Preserve the approved compact two-row layout.
 strip.dataset.density=count<=8?'large':count<=15?'compact':'dense';
 strip.style.setProperty('--vote-cols',String(count>15?Math.ceil(count/2):Math.max(1,count)));
 while(strip.children.length>count)strip.lastElementChild.remove();
 while(strip.children.length<count)strip.append(createVoteAvatarSlot());
 const newSet=new Set(newIds);
 for(let i=0;i<count;i++){
  const p=respondents[i],slot=strip.children[i];
  if(p&&slot.dataset.playerId===p.id)continue;
  const front=slot.querySelector('.vote-card-front');
  slot.classList.remove('is-filled','is-new');
  delete slot.dataset.playerId;front.replaceChildren();
  slot.removeAttribute('role');slot.removeAttribute('aria-label');slot.removeAttribute('title');slot.setAttribute('aria-hidden','true');
  if(!p)continue;
  slot.dataset.playerId=p.id;front.append(playerAvatarNode(p.avatar));
  slot.removeAttribute('aria-hidden');slot.setAttribute('role','img');
  slot.setAttribute('aria-label',p.name+' a répondu');slot.title=p.name;
  slot.classList.add('is-filled');
  if(newSet.has(p.id))slot.classList.add('is-new');
 }
 voteAvatarRound=key;voteAvatarIds=respondents.map(p=>p.id);
 // At most one discreet CLAC per burst. Reconnects, edits and repeated
 // snapshots don't replay audio. Match the midpoint of the card flip.
 const now=performance.now();
 if(newIds.length&&now-lastVoteCardSound>=VOTE_CARD_SOUND_GAP_MS){
  lastVoteCardSound=now;
  const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  playCue('voteCard',()=>state?.phase==='voting'&&voteCardKey(state)===key&&performance.now()-now<180,
   ()=>reduced ? .025 : voteCardCueTiming(performance.now()-now));
 }
 strip.hidden=count===0;meter.hidden=count>0;
}
function tick(){
 if(!state||state.phase!=='voting')return;
 const remaining=Math.max(0,Math.ceil((state.deadline-gameNow())/1000));$('timer').textContent=remaining;
 $('timer').classList.toggle('urgent',remaining>0&&remaining<=5);
 const key=`${state.code}:${state.index}:${state.stage}:${state.deadline}`;
 if(remaining>0&&remaining<=5&&key!==lastTick){lastTick=key;playCountdown(state)}
}
setInterval(tick,250);
// Team name dialog: keep edits in the game UI and wait for server confirmation.
const teamDialog=$('teamNameDialog'),teamInput=$('teamNameInput'),teamSave=$('teamNameSave'),teamCancel=$('teamNameCancel'),teamStatus=$('teamNameStatus');
let teamEditCode=null,teamEditGeneration=0,teamEditBusy=false;
function setTeamEditBusy(busy){
 teamEditBusy=busy;teamInput.readOnly=busy;teamSave.disabled=busy;teamCancel.disabled=busy;
 teamSave.textContent=busy?'Enregistrement…':'Enregistrer';
 $('teamNameForm').setAttribute('aria-busy',String(busy));
}
function closeTeamDialog(){
 teamEditGeneration++;teamEditCode=null;setTeamEditBusy(false);teamStatus.textContent='';
 if(teamDialog.open)teamDialog.close();
}
function openTeamDialog(){
 if(!socket.connected||!state||teamDialog.open)return;
 teamEditGeneration++;teamEditCode=state.code;setTeamEditBusy(false);teamStatus.textContent='';
 teamInput.value=state.teamName||'La team du soir !';teamDialog.showModal();teamInput.focus();teamInput.select();
}
$('editTeamBtn').onclick=openTeamDialog;
$('editTeamLobbyBtn').onclick=openTeamDialog;
teamCancel.onclick=()=>{if(!teamEditBusy)closeTeamDialog();};
teamDialog.addEventListener('cancel',e=>{e.preventDefault();if(!teamEditBusy)closeTeamDialog();});
$('teamNameForm').addEventListener('submit',e=>{
 e.preventDefault();if(!teamDialog.open||teamEditBusy)return;
 if(!socket.connected||!state||state.code!==teamEditCode){teamStatus.textContent='Connexion indisponible. Réessaie.';return;}
 const name=teamInput.value.trim();
 if((name||'La team du soir !')===(state.teamName||'La team du soir !')){closeTeamDialog();return;}
 const generation=teamEditGeneration;setTeamEditBusy(true);teamStatus.textContent='';
 socket.timeout(6000).emit('host:teamName',{name},(err,response)=>{
  if(generation!==teamEditGeneration||!teamDialog.open)return;
  if(!err&&response?.ok){closeTeamDialog();return;}
  setTeamEditBusy(false);teamStatus.textContent=response?.error||'Enregistrement non confirmé. Réessaie.';teamInput.focus();
 });
});
let lobbyRosterCode=null,lobbyEmpty=null;
const lobbyChips=new Map();
function stampLobbySticker(node,delay){
 if(!node.animate||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
 node.animate([
  {opacity:.55,transform:'translateY(-5px) scale(1.075) rotate(-3deg)'},
  {opacity:1,transform:'translateY(0) scale(.99) rotate(.6deg)',offset:.52},
  {opacity:1,transform:'none'}
 ],{duration:320,delay,easing:'cubic-bezier(.18,.8,.25,1)',fill:'backwards'});
}
function renderLobbyRoster(s,previous,visible){
 const root=$('players');
 if(lobbyRosterCode!==s.code){
  root.replaceChildren();lobbyChips.clear();lobbyEmpty=null;lobbyRosterCode=s.code;
 }
 const current=new Set(s.players.map(p=>p.id));
 for(const [id,card] of lobbyChips){
  if(!current.has(id)){card.node.remove();lobbyChips.delete(id);}
 }
 if(!s.players.length){
  if(!lobbyEmpty){
   lobbyEmpty=document.createElement('span');lobbyEmpty.className='muted';
   lobbyEmpty.textContent='La bande n’est pas encore arrivée !';root.append(lobbyEmpty);
  }
  return;
 }
 if(lobbyEmpty){lobbyEmpty.remove();lobbyEmpty=null;}
 const live=visible&&previous?.phase==='lobby'&&previous.code===s.code;
 const known=new Set(previous?.players.map(p=>p.id)||[]);
 let arrivals=0;
 s.players.forEach((p,index)=>{
  let card=lobbyChips.get(p.id);
  const fresh=!card;
  if(fresh){
   const node=document.createElement('span'),avatar=document.createElement('span'),name=document.createElement('span'),presence=document.createElement('i'),remove=document.createElement('button');
   node.className='chip';avatar.className='chip-avatar';presence.className='presence';
   node.append(avatar,name,presence,remove);
   remove.type='button';remove.className='remove-offline-player';remove.textContent='Retirer';remove.hidden=true;
   remove.onclick=()=>{if(confirm('Retirer '+name.textContent+' de la salle et libérer son icône ?'))action('host:removePlayer',{playerId:p.id});};
   card={node,avatar,name,presence,remove,avatarValue:null,nameValue:null,connected:null};
   lobbyChips.set(p.id,card);
  }
  if(fresh||card.avatarValue!==p.avatar){card.avatar.innerHTML=playerAvatarMarkup(p.avatar);card.avatarValue=p.avatar;}
  if(fresh||card.nameValue!==p.name){card.name.textContent=p.name;card.nameValue=p.name;}
  if(fresh||card.connected!==p.connected){
   card.node.classList.toggle('offline',!p.connected);
   card.presence.setAttribute('aria-label',p.connected?'Connecté':'Déconnecté');card.connected=p.connected;card.remove.hidden=p.connected;card.remove.setAttribute('aria-label','Retirer '+p.name);
  }
  if(root.children[index]!==card.node)root.insertBefore(card.node,root.children[index]||null);
  if(fresh&&live&&!known.has(p.id)&&p.connected)stampLobbySticker(card.node,Math.min(arrivals++*40,160));
 });
}
let voteCardHold=null,voteCardPending=null,voteCardHoldTimer=null;
function clearVoteCardHold(){
 if(voteCardHoldTimer!==null)clearTimeout(voteCardHoldTimer);
 voteCardHoldTimer=null;voteCardHold=null;voteCardPending=null;
}
function renderHostState(s){
 if(!roomOpened)return;
 if(s.phase!=='finished'){finalSignature=null;finalKey=null;}
 if(teamDialog.open&&teamEditCode!==s.code)closeTeamDialog();
 $('teamName').textContent=s.teamName||'La team du soir !';
 const previous=state,newQuestion=isQuestionEntrance(previous,s),entry=newQuestion&&typeof isGameEntry==='function'&&isGameEntry(previous,s);state=s;if(s.phase!=='voting'||previous?.stage!==s.stage||newQuestion)gameEntryMotion.reset();if(s.phase!=='voting'||(previous?.stage!==s.stage&&!newQuestion))questionMotion.reset();if(!matchingHostTeam()||s.phase!=='lobby'){hostTeamModerator.sync(null);hostTeamPending=false;}renderHostTeam();if(Number.isFinite(s.serverNow))clockOffset=s.serverNow-Date.now();soundTransition(previous,s,newQuestion);if(s.phase!=='lobby'||($('gameIntro').open&&$('gameIntro').dataset.game!==s.game))closeIntro();syncIntro();document.body.dataset.game=s.game;const phase=s.phase;if(phase!=='reveal'){revealGate.reset();verdictSignature=null;resetVerdictMotion();}if(phase!=='voting'){TenDesign.reset($('votingQuestion'));stopCue('tenMarker');stopTick();lastTick=null;resetVoteAvatars();}
 $('sessionControls').classList.remove('hidden');$('backLobbyBtn').classList.toggle('hidden',phase==='lobby');$('editTeamBtn').classList.toggle('hidden',phase==='lobby');$('codeTag').classList.remove('hidden');$('topCode').textContent=s.code;
 if(phase==='lobby'){
  if(pairing&&s.remoteConnected)leavePair();
  show(pairing?'pairing':'lobby');$('sessionControls').classList.toggle('hidden',pairing);$('bigCode').textContent=s.code;
  updateJoin();
  $('playerCount').textContent=s.players.length;
  renderLobbyRoster(s,previous,!pairing);
  if(gameChangePending&&gameChangePending===s.game)gameChangePending=null;
  $('startBtn').disabled=loading||!!gameChangePending||s.players.filter(p=>p.connected).length<2;
  if((!loading&&(!settingsLoaded||loadedGame!==s.game))||(loading&&game!==s.game)){
   const changed=previous?.phase==='lobby'&&previous.code===s.code&&previous.game!==s.game;
   // Remote selection takes the same local save/load path as desktop selection.
   if(!loading&&settingsLoaded&&loadedGame===game&&game!==s.game)saveLibrary();
   gameChangePending=null;loadGame(s.game,changed);
  }
 }else if(phase==='voting'){
  show('voting');$('votingIndex').textContent=`${s.questionFromTeam?'QUESTION DE LA TEAM ·':'QUESTION'} ${s.index+1} / ${s.total}`;
  TenDesign.question($('votingQuestion'),s.game,s.question,s.roundId);
  $('revealBtn').disabled=!!s.participationComplete;
  $('revealBtn').textContent=s.game==='guess'&&s.stage==='answer'?'Passer aux estimations →':'Révéler les résultats';
  if(s.game==='guess')$('votingIndex').textContent+=' • '+(s.stage==='answer'?'CONFESSION':'ESTIMATION');
  $('votedCount').textContent=s.voted;$('voteTotal').textContent=s.eligible;
  $('votingFill').style.width=(100*s.voted/(s.eligible||1))+'%';renderVoteAvatars(s);tick();if(newQuestion){if(entry)playGameEntry(previous,s);else playQuestionEntry(previous,s);}
 }else if(phase==='reveal'){
  $('revealIndex').textContent=`${s.questionFromTeam?'QUESTION DE LA TEAM ·':'QUESTION'} ${s.index+1} / ${s.total}`;
  TenDesign.question($('revealQuestion'),s.game,s.question,s.roundId);
  $('nextBtn').textContent=s.index+1>=s.total?(s.game==='ten'?'Terminer la partie':'Voir le classement'):'La suite !';
  revealGate.update(s,()=>{
    resetVerdictMotion();liveVerdict=previous?.phase==='voting'&&previous.code===s.code&&previous.index===s.index&&previous.stage===s.stage&&s.revealDelay!==0;
    verdictSignature=null;$('revealOutcome').hidden=true;$('revealSuspense').hidden=false;$('nextBtn').disabled=true;
    if(previous?.phase==='voting'&&previous.code===s.code&&previous.index===s.index){
      const movingReveal=liveVerdict&&verdictMotionDuration(s)>0&&(['guess','most'].includes(s.game)||s.game==='ten'&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
      if(!movingReveal)playRevealImpact(s);
      else{stopTick();stopCue('tenMarker');stopCue('paper');stopCue('opening');stopCue('round');}
    }
  },()=>{
    if(!state||state.phase!=='reveal')return;
    renderVerdict(state);$('revealSuspense').hidden=true;$('revealOutcome').hidden=false;animateVerdict(state,liveVerdict);
    window.scheduleGameFit();
  });
  if(revealGate.ready)renderVerdict(s);
  show('reveal');
 }else if(phase==='finished'){
  renderFinal(s,!!previous&&previous.phase!=='finished'&&previous.code===s.code);show('finished');
 }
 window.scheduleGameFit();previousPhase=phase;publishRemote();
}
socket.on('host:state',s=>{
 if(!roomOpened)return;
 // The last real vote arrives just before the server moves to the next phase.
 // Hold only this desktop view for 290ms; the server and phones continue.
 if(s.participationComplete&&s.phase==='voting'){
  const same=voteCardKey(state)===voteCardKey(s);
  clearVoteCardHold();renderHostState(s);
  if(same){
   voteCardHold={code:s.code,until:performance.now()+VOTE_CARD_HOLD_MS};
   voteCardHoldTimer=setTimeout(()=>{
    const next=voteCardPending;clearVoteCardHold();
    if(next){
     const ms=Math.max(0,performance.now()-next.received);
     const snap={...next.s};
     if(Number.isFinite(snap.serverNow))snap.serverNow+=ms;
     if(Number.isFinite(snap.revealDelay))snap.revealDelay=Math.max(0,snap.revealDelay-ms);
     if(Number.isFinite(snap.revealMotionRemaining))snap.revealMotionRemaining=Math.max(0,snap.revealMotionRemaining-ms);
     renderHostState(snap);
    }
   },VOTE_CARD_HOLD_MS);
  }
  return;
 }
 if(voteCardHold&&s.code===voteCardHold.code&&s.phase!=='lobby'&&s.phase!=='finished'&&performance.now()<voteCardHold.until){
  voteCardPending={s,received:performance.now()};return;
 }
 clearVoteCardHold();renderHostState(s);
});

socket.on('remote:command',d=>{if(!state||d.code!==state.code||d.phase!==state.phase||d.index!==state.index||d.stage!==state.stage||pairing)return;switch(d.command){case 'intro':$('startBtn').click();break;case 'confirm':if($('gameIntro').open)$('introStart').click();break;case 'cancel':if($('gameIntro').open)closeIntro();break;case 'pack':choosePack(d.pack);break;case 'reveal':$('revealBtn').click();break;case 'next':$('nextBtn').click();break;case 'reset':closeIntro();action('host:reset');break;case 'sound':$('soundBtn').click();break;}publishRemote();});
socket.on('disconnect',()=>{clearVoteCardHold();gameEntryMotion.reset();questionMotion.reset();hostTeamSnapshot=null;hostTeamPending=false;hostTeamModerator.sync(null);syncHostConnection();closeTeamDialog();introStartGeneration++;resetVoteAvatars();TenDesign.reset($('votingQuestion'));stopAllSounds();lastTick=null;revealGate.reset();resetVerdictMotion();state=null;introBusy=false;startPending=false;packPending=false;gameChangePending=null;$('introCancel').disabled=false;closeIntro();});

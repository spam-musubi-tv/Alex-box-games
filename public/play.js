const socket=io();const $=id=>document.getElementById(id);
function phoneStorage(name){
 const memory=new Map();
 return {
  getItem(key){if(memory.has(key))return memory.get(key);try{return window[name].getItem(key);}catch{return null;}},
  setItem(key,value){memory.set(key,String(value));try{window[name].setItem(key,value);}catch{}},
  removeItem(key){memory.set(key,null);try{window[name].removeItem(key);}catch{}}
 };
}
const phoneSession=phoneStorage('sessionStorage'),phoneLocal=phoneStorage('localStorage');
function pairStatus(message){const el=$('playerBootStatus');if(!el)return;el.textContent=message||'';el.hidden=!message;}

const sections=['join','remoteOnly','waiting','vote','results','finished'];
let room=null,playerId=null,state=null,choiceId=null,questionIndex=-1;
let joining=false,rejoining=false,eligibleForRound=true;
const mobileRevealGate=createRevealGate(),remoteRevealGate=createRevealGate();let revealPoints=null;
let tenPersonalNote=null,tenPersonalLive=false;
let personalRevealChoice=null,personalRevealLive=false;
const remoteCode=new URLSearchParams(location.search).get('code');
let pairKey=new URLSearchParams(location.hash.slice(1)).get('remote');
let remoteSession=null;try{remoteSession=JSON.parse(phoneSession.getItem('alex-remote:'+remoteCode)||'null')}catch{}
const remoteModeKey='alex-remote-mode:'+remoteCode;
let remoteActive=false,remoteState=null,remoteUI={},remotePending=false,remoteOnly=false,remoteButtonsSignature=null;
let remoteTeamSnapshot=null,remoteTeamPending=false,playerTeamSnapshot=null;
function phoneTeamRequest(event,data,done){
 if(!socket.connected||rejoining){done(new Error('offline'));return;}
 socket.timeout(6000).emit(event,data,done);
}
const remoteTeamModerator=TeamQuestions.moderator({mobile:true,request:phoneTeamRequest});
const playerTeamForm=TeamQuestions.participant({request:phoneTeamRequest});
const teamSubmitButton=document.createElement('button');teamSubmitButton.type='button';teamSubmitButton.className='btn secondary team-submit-button';teamSubmitButton.innerHTML='<span aria-hidden="true">+</span> Proposer une question';teamSubmitButton.hidden=true;
$('waiting').append(teamSubmitButton);teamSubmitButton.onclick=()=>playerTeamForm.open();
function matchingRemoteTeam(){return remoteState&&remoteTeamSnapshot?.code===remoteState.code&&remoteTeamSnapshot.game===remoteState.game?remoteTeamSnapshot:null;}
function renderPlayerTeam(){
 const mine=playerTeamSnapshot;
 const match=state&&mine?.code===state.code&&mine.game===state.game&&mine.phase===state.phase;
 teamSubmitButton.hidden=!(match&&state.phase==='lobby'&&state.teamQuestionsEnabled&&mine.enabled);
 teamSubmitButton.disabled=!socket.connected||rejoining;
 if(!state||state.phase!=='lobby'||!state.teamQuestionsEnabled){playerTeamForm.sync(null);return;}
 if(match)playerTeamForm.sync(mine);
}
socket.on('team:moderation',snapshot=>{
 if(!remoteActive||!remoteState||snapshot.code!==remoteState.code||snapshot.game!==remoteState.game)return;
 remoteTeamSnapshot=snapshot;remoteTeamModerator.sync(snapshot);renderRemote();
});
socket.on('team:mine',snapshot=>{
 if(!room||!playerId||snapshot.code!==room||snapshot.game!==state?.game)return;
 playerTeamSnapshot=snapshot;renderPlayerTeam();
});
const remoteMotion=RemoteController.createRemoteMotion();
let remoteClockOffset=0,remoteSnapshotAfterReconnect=false,remoteRequestGeneration=0,remoteFeedback='',remoteFeedbackTimer=null;
const remoteIcons={
 sound:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3zM16 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/></svg>',
 mute:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3zM16 9l5 6m0-6-5 6"/></svg>',
 lobby:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5M5 9v11h14V9M9 20v-7h6v7"/></svg>',
 back:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6 3 12l6 6M3 12h13a5 5 0 0 1 5 5"/></svg>'
};
function setRemoteText(element,text){if(element&&element.textContent!==text)element.textContent=text;}
function remoteGameIcon(game){return '<svg viewBox="0 0 120 100" aria-hidden="true" focusable="false"><use href="/art/game-icons.svg?v=1.2.27#game-icon-'+(Object.prototype.hasOwnProperty.call(RemoteController.games,game)?game:'most')+'"></use></svg>';}
function remoteMode(){return remoteOnly?'solo':playerId?'dual':'choosing';}
function measureRemoteDock(){
 const dock=$('remoteDock'),h=dock.hidden?0:Math.ceil(dock.getBoundingClientRect().height);
 document.body.style.setProperty('--remote-dock-height',h+'px');document.documentElement.style.scrollPaddingBottom=h?h+12+'px':'';
}
if(typeof ResizeObserver==='function')new ResizeObserver(measureRemoteDock).observe($('remoteDock'));
window.addEventListener('resize',measureRemoteDock);
function remoteError(msg){
 remoteFeedback=msg;clearTimeout(remoteFeedbackTimer);renderRemote();
 remoteFeedbackTimer=setTimeout(()=>{remoteFeedback='';renderRemote();},4500);
}
function syncRemoteLayout(){
 const mode=remoteMode(),active=remoteActive,ready=active&&mode!=='choosing';
 document.body.classList.toggle('remote-controller',active);
 document.body.classList.toggle('remote-dual',active&&mode==='dual');
 document.body.classList.toggle('remote-lobby',active&&remoteState?.phase==='lobby');
 document.body.classList.toggle('remote-choosing',active&&mode==='choosing');
 document.body.classList.toggle('remote-ready',ready);
 $('remotePanel').classList.toggle('hidden',!(active||pairKey||remoteSession)||(active&&mode==='dual'&&remoteState?.phase!=='lobby'));
 $('remoteDock').hidden=!ready;
 $('remoteJoin').hidden=!(active&&mode==='solo'&&remoteState?.phase==='lobby'&&!remoteUI.intro);
 measureRemoteDock();
 return mode;
}
function tickRemote(){
 if(remoteActive&&remoteState?.phase==='voting'&&$('remoteTimer')){const remaining=Math.max(0,Math.ceil((remoteState.deadline-Date.now()-remoteClockOffset)/1000));setRemoteText($('remoteTimer'),String(remaining));$('remoteTimer').classList.toggle('urgent',remaining>0&&remaining<=5);}
}
function renderRemoteRound(root,s){
 if(s.phase==='voting'){
  root.innerHTML='<div class="remote-round"><div class="eyebrow">'+remoteGameIcon(s.game)+'<span id="remoteRoundIndex"></span></div><div class="mobile-timer" id="remoteTimer"></div><h2 class="remote-question" id="remoteQuestion"></h2><div class="remote-vote-progress"><div class="count"><strong id="remoteVoteCount"></strong><span id="remoteVoteLabel"></span></div><div class="segments" id="remoteVoteSegments" aria-hidden="true"></div></div></div>';
 }else if(s.phase==='reveal'){
  root.innerHTML='<div class="remote-round"><div class="remote-game-title">'+remoteGameIcon(s.game)+'<span id="remoteRoundIndex"></span></div>'+(remoteRevealGate.ready?'<div class="remote-reveal-value" id="remoteVerdictValue"></div>':'<div class="remote-reveal-word" role="status">Le verdict…</div>')+'</div>';
 }else if(s.phase==='finished')root.innerHTML='<div class="remote-round"><h1 class="remote-reveal-word">C’est terminé !</h1></div>';
}
function updateRemoteRound(s){
 const index=$('remoteRoundIndex');
 if(index)setRemoteText(index,(s.questionFromTeam?'QUESTION DE LA TEAM · ':'QUESTION ')+(s.index+1)+' / '+s.total);
 if(s.phase==='voting'&&$('remoteVoteCount')){
  const remoteQuestion=$('remoteQuestion');
  const changed=remoteQuestion?.getAttribute('aria-label')!==s.question;
  TenDesign.question(remoteQuestion,s.game,s.question,s.roundId);
  if(s.game==='ten'&&changed&&!remoteSnapshotAfterReconnect)TenDesign.animate(remoteQuestion);
  const p=RemoteController.remoteProgress(s),segments=$('remoteVoteSegments');
  setRemoteText($('remoteVoteCount'),p.voted+'/'+p.total);
  setRemoteText($('remoteVoteLabel'),s.stage==='estimate'?'estimations':s.game==='ten'?'notes':'réponses');
  if(segments.children.length!==p.segments){segments.replaceChildren(...Array.from({length:p.segments},()=>document.createElement('i')));segments.style.setProperty('--remote-segments',p.segments);}
  Array.from(segments.children).forEach((el,i)=>el.classList.toggle('on',i<p.filled));
  tickRemote();
 }else if(s.phase==='reveal'&&remoteRevealGate.ready&&$('remoteVerdictValue')){const el=$('remoteVerdictValue');if(s.game==='ten')renderTenPhoneVerdict(el,s.summary.average);else setRemoteText(el,RemoteController.remoteVerdict(s));}
}
function updateRemoteDock(plan){
 const disabled=remotePending||!socket.connected||!remoteUI.desktopConnected||!remoteState;
 const main=$('remoteMainAction'),sound=$('remoteSoundAction'),back=$('remoteBackAction');
 setRemoteText(main,plan.main.label);main.disabled=disabled||plan.main.disabled||!plan.main.command;
 main.dataset.command=plan.main.command||'';
 const soundKey=plan.sound?'sound':'mute',backKey=plan.back.command==='cancel'?'back':'lobby';
 if(sound.dataset.icon!==soundKey){sound.dataset.icon=soundKey;sound.innerHTML=remoteIcons[soundKey]+'<span>Son</span>';}
 if(back.dataset.icon!==backKey){back.dataset.icon=backKey;back.innerHTML=remoteIcons[backKey]+'<span>'+plan.back.label+'</span>';}
 sound.disabled=disabled;sound.setAttribute('aria-label',plan.sound?'Son activé — couper le son':'Son coupé — activer le son');sound.setAttribute('aria-pressed',String(plan.sound));
 back.disabled=disabled||!plan.back.command;back.dataset.command=plan.back.command||'';back.setAttribute('aria-label',plan.back.command==='cancel'?'Retour au lobby':'Retour au lobby');
}
$('remoteMainAction').onclick=e=>sendRemote(e.currentTarget.dataset.command,undefined,undefined,e.isTrusted);
$('remoteSoundAction').onclick=e=>sendRemote('sound',undefined,undefined,e.isTrusted);
$('remoteBackAction').onclick=e=>sendRemote(e.currentTarget.dataset.command,undefined,undefined,e.isTrusted);
function renderRemote(){
 const mode=syncRemoteLayout();if(!remoteActive)return;
 const s=remoteState,ready=remoteRevealGate.ready;
 const status=remoteFeedback||(!socket.connected?'Reconnexion…':!remoteUI.desktopConnected?'Grand écran déconnecté':'Salle '+remoteCode);
 setRemoteText($('remoteStatus'),status);
 setRemoteText($('remoteDockStatus'),remoteFeedback||(!socket.connected?'Reconnexion…':!remoteUI.desktopConnected?'Grand écran déconnecté':''));
 updateRemoteDock(RemoteController.remoteCommandPlan(s,remoteUI,ready));
 if(s&&(mode==='solo'||mode==='choosing'||s.phase==='lobby'))document.body.dataset.game=s.game;
 const root=$('remoteButtons'),screenKey=RemoteController.remoteScreenKey(s,remoteUI,ready,mode);
 // Live votes and clocks update existing nodes, rather than recreating the
 // surface and animated buttons on every socket snapshot.
 const signature=JSON.stringify([screenKey,...(s?.phase==='lobby'?[remoteUI.canStart,remoteUI.canSelect,remoteUI.pack,remoteUI.packCounts,remoteUI.desktopConnected,remotePending,socket.connected,s.teamQuestionsEnabled,remoteTeamPending,!!matchingRemoteTeam(),TeamQuestions.counts(matchingRemoteTeam())]:[])]);
 if(signature!==remoteButtonsSignature){
  remoteButtonsSignature=signature;root.replaceChildren();
  if(s&&mode!=='choosing'&&(s.phase==='lobby'||mode==='solo')){
   const content=document.createElement('div');content.className='remote-content';root.append(content);
   if(s.phase==='lobby'&&!remoteUI.intro){
    const picker=document.createElement('div');picker.className='remote-game-picker';picker.setAttribute('role','group');picker.setAttribute('aria-label','Choisir le jeu');
    const label=document.createElement('div');label.className='remote-game-label';label.textContent='Choisis le jeu';picker.append(label);
    for(const [game,name] of Object.entries(RemoteController.games)){
     const b=document.createElement('button');b.type='button';b.className='btn remote-game-option';b.dataset.game=game;
     const selected=s.game===game;b.classList.toggle('active',selected);b.setAttribute('aria-pressed',String(selected));
     b.disabled=!remoteUI.canSelect||remotePending||!socket.connected||!remoteUI.desktopConnected;
     b.innerHTML=remoteGameIcon(game)+'<strong>'+name+'</strong>';
     b.onclick=e=>{if(game!==remoteState?.game)sendRemote('game',game,undefined,e.isTrusted);};picker.append(b);
    }
    content.append(picker);
    const snapshot=matchingRemoteTeam();
    const teamOption=TeamQuestions.option({mobile:true,snapshot,enabled:!!s.teamQuestionsEnabled,disabled:remoteTeamPending||!socket.connected||!snapshot,onToggle:value=>{
     if(remoteTeamPending||!remoteState)return;const code=remoteState.code,game=remoteState.game,token=remoteSession?.token;remoteTeamPending=true;renderRemote();
     phoneTeamRequest('team:toggle',{game,enabled:value},(err,r)=>{
      if(!remoteActive||remoteSession?.token!==token||!remoteState||remoteState.code!==code||remoteState.game!==game)return;
      remoteTeamPending=false;renderRemote();if(err||!r?.ok)remoteError(r?.error||'Connexion interrompue.');else mobileController.haptics.confirm();
     });
    },onManage:e=>{if(e?.isTrusted)mobileController.haptics.touch();remoteTeamModerator.open();}});
    teamOption.querySelector('input').addEventListener('change',e=>{if(e.isTrusted)mobileController.haptics.touch();},true);
    content.append(teamOption);
   }else if(s.phase==='lobby'){
    const title=document.createElement('div');title.className='remote-game-title';title.innerHTML=remoteGameIcon(s.game)+'<span>'+RemoteController.games[s.game]+'</span>';content.append(title);
    const heading=document.createElement('h2');heading.className='remote-pack-title';heading.textContent='Choisis l’ambiance';content.append(heading);
    const packs=document.createElement('div');packs.className='remote-packs';packs.setAttribute('role','group');packs.setAttribute('aria-label','Choisis l’ambiance');
    [['classiques','Sans pression'],['droles','Les dossiers'],['pimentees','Zone rouge'],['toutes','Tout mélanger']].forEach(([key,name],i)=>{
     const b=document.createElement('button');b.type='button';b.className='pack-card';b.setAttribute('aria-pressed',String(remoteUI.pack===key));
     b.innerHTML='<strong>'+name+'</strong><em>'+ (remoteUI.packCounts?.[i]??'…')+' questions</em>';
     b.disabled=remotePending||!socket.connected||!remoteUI.desktopConnected;
     b.onclick=e=>{if(remoteUI.pack!==key)sendRemote('pack',undefined,key,e.isTrusted);};packs.append(b);
    });
    content.append(packs);
    if(s.teamQuestionsEnabled){const note=document.createElement('p');note.className='team-intro-summary';const c=TeamQuestions.counts(matchingRemoteTeam());note.textContent=c.accepted+' question'+(c.accepted===1?'':'s')+' de la team validée'+(c.accepted===1?'':'s')+(c.pending?' · '+c.pending+' à vérifier':'');content.append(note);}
   }else renderRemoteRound(content,s);
  }
  remoteMotion.update(screenKey,root.firstElementChild,mode==='choosing'?null:$('remoteMainAction'),!!s&&!remoteSnapshotAfterReconnect&&socket.connected);
 }
 if(s&&mode==='solo')updateRemoteRound(s);
 measureRemoteDock();window.scheduleGameFit();
}
function sendRemote(command,game,pack,trusted=false){
 if(!command||!remoteActive||!remoteState||remotePending||!socket.connected||!remoteUI.desktopConnected)return;
 if(command==='game'&&(remoteState.phase!=='lobby'||!remoteUI.canSelect||remoteUI.intro))return;
 const plan=RemoteController.remoteCommandPlan(remoteState,remoteUI,remoteRevealGate.ready);
 if(['intro','confirm','reveal','next'].includes(command)&&(plan.main.command!==command||plan.main.disabled))return;
 if(command==='reset'&&!confirm('Revenir au lobby et remettre le classement à zéro ?'))return;
 if(trusted)mobileController.haptics.touch();
 remotePending=true;remoteFeedback='';renderRemote();
 const {phase,index,stage}=remoteState,token=remoteSession?.token,generation=++remoteRequestGeneration;
 socket.timeout(4000).emit('remote:command',{command,phase,index,stage,...(command==='game'?{game,expectedGame:remoteState.game}:{}),...(command==='pack'?{pack}:{})},(err,r)=>{
  if(generation!==remoteRequestGeneration||!remoteActive||remoteSession?.token!==token)return;
  // The acknowledgement confirms delivery, not a local guess that the host
  // has completed the action. The button follows the next authoritative state.
  if(!err&&r?.ok&&trusted&&socket.connected)mobileController.haptics.confirm();
  setTimeout(()=>{
   if(generation!==remoteRequestGeneration||!remoteActive||remoteSession?.token!==token)return;
   remotePending=false;renderRemote();if(err||!r?.ok)remoteError(r?.error||'Commande non transmise. Réessaie.');
  },350);
 });
}
function clearRemote(msg){remoteTeamSnapshot=null;remoteTeamPending=false;remoteTeamModerator.sync(null);remoteButtonsSignature=null;remoteRevealGate.reset();remoteActive=false;remoteSession=null;pairKey=null;remoteUI={};remoteState=null;phoneSession.removeItem('alex-remote:'+remoteCode);phoneSession.removeItem(remoteModeKey);$('remotePanel').classList.add('hidden');$('remoteSpectate').classList.add('hidden');$('roomCode').readOnly=false;remoteOnly=false;remotePending=false;remoteRequestGeneration++;remoteFeedback='';clearTimeout(remoteFeedbackTimer);remoteMotion.reset();syncRemoteLayout();if(!playerId){show('join');}else{const current=sections.find(id=>!$(id).classList.contains('hidden'));if(current)show(current,false);}if(msg)error(msg);}
function connectRemote(done){
 if(!pairKey&&!remoteSession){done();return;}
 const pairing=!!pairKey;
 if(pairing){$('join').classList.add('hidden');pairStatus('Connexion de la télécommande…');}
 $('remotePanel').classList.remove('hidden');$('remoteStatus').textContent='Connexion de la télécommande…';
 const data=pairing?{code:remoteCode,key:pairKey}:{code:remoteCode,token:remoteSession.token};
 socket.timeout(6000).emit(pairing?'remote:pair':'remote:resume',data,(err,r)=>{
  if(err||!r?.ok){
   const msg=err?'Connexion impossible. Recharge la page ou génère un nouveau QR code.':r?.error||'Télécommande indisponible.';
   if(!err)clearRemote();else remoteError(msg);
   if(pairing){$('join').classList.add('hidden');pairStatus(msg);$('remotePanel').classList.add('hidden');rejoining=false;syncConnection();return;}
   if(!err)error(msg);done();return;
  }
  remoteActive=true;remoteOnly=phoneSession.getItem(remoteModeKey)==='spectate';
  remoteSession={token:r.token};phoneSession.setItem('alex-remote:'+remoteCode,JSON.stringify(remoteSession));
  pairKey=null;try{history.replaceState(null,'','/play?code='+remoteCode);}catch{}
  $('roomCode').value=remoteCode;$('roomCode').readOnly=true;$('remoteSpectate').classList.remove('hidden');
  pairStatus('');if(remoteOnly)show('remoteOnly',false);else if(pairing||!playerId)show('join',false);renderRemote();done();
 });
}
$('remoteSpectate').onclick=e=>{if(e.isTrusted)mobileController.haptics.touch();remoteOnly=true;phoneSession.setItem(remoteModeKey,'spectate');show('remoteOnly');};$('remoteJoin').onclick=e=>{if(remoteState?.phase!=='lobby'){error('Attends le retour au lobby pour rejoindre le jeu.');return;}if(e.isTrusted)mobileController.haptics.touch();remoteOnly=false;phoneSession.removeItem(remoteModeKey);show('join');};
socket.on('remote:ui',s=>{remoteUI=s;renderRemote();});socket.on('remote:revoked',()=>clearRemote('Télécommande déconnectée.'));
socket.on('disconnect',()=>{remoteUI.desktopConnected=false;remoteSnapshotAfterReconnect=true;remoteRequestGeneration++;remotePending=false;remoteMotion.cancel();renderRemote();});
let lastStampedVote=null,choiceListSignature=null,playerSnapshotAfterReconnect=false;
function savedPlayer(){try{return JSON.parse(phoneLocal.getItem('qelp-player')||'null')}catch{return null}}
function syncConnection(message){
 const unavailable=!socket.connected||rejoining;
 const banner=$('connectionStatus');
 banner.textContent=message||(!socket.connected?'Connexion perdue. Reconnexion automatique…':'Reprise de ta session…');
 banner.hidden=!unavailable;
 $('joinBtn').disabled=unavailable||joining;
 $('vote').inert=unavailable;
 $('join').inert=unavailable;
 window.scheduleGameFit();
}
function resetPlayerSession(){
 mobileRevealGate.reset();resetTenPersonalNote();resetOtherPersonalReveal();
 playerTeamSnapshot=null;playerTeamForm.sync(null);teamSubmitButton.hidden=true;room=null;playerId=null;state=null;questionIndex=-1;choiceId=null;lastStampedVote=null;
 phoneLocal.removeItem('qelp-player');
 $('teamName').classList.add('hidden');
 show('join');watchAvatars();
}
function rememberPlayer(data){
 remoteOnly=false;phoneSession.removeItem(remoteModeKey);
 room=data.code;playerId=data.playerId;
 phoneLocal.setItem('qelp-player',JSON.stringify({code:room,playerId,playerToken:data.playerToken,name:data.name,avatar:data.avatar}));
 phoneLocal.setItem('qelp-last-name',data.name);
 $('playerName').value=data.name;
 history.replaceState(null,'','/play?code='+room);if(remoteActive)renderRemote();
}
function refreshChoiceSelection(){
 for(const button of $('choices').children){
  const selected=choiceId!==null&&button.dataset.id===String(choiceId);
  button.classList.toggle('selected',selected);button.setAttribute('aria-pressed',String(selected));button.disabled=!eligibleForRound;
 }
}
// Les Aveux : two private answer cards, with a server-confirmed flip.
let confessionPending=false;
function refreshConfessionCards({animate=false}={}){
 const root=$('choices');
 if(!root.classList.contains('confession-cards'))return;
 for(const card of root.children){
  const selected=eligibleForRound&&choiceId===card.dataset.id;
  const inner=card.querySelector('.guess-estimation-inner');
  if(inner.classList.contains('is-flipped')!==selected){
   inner.classList.toggle('animate-flip',animate);
   inner.classList.toggle('is-flipped',selected);
  }
  card.setAttribute('aria-pressed',String(selected));
  card.classList.toggle('is-other',choiceId!==null&&!selected);
  card.disabled=!eligibleForRound||confessionPending;
 }
}
function renderConfession(s,key){
 const root=$('choices');
 if(!root.querySelector('.confession-card')){
  const brand=document.querySelector('.phone > .brand');
  for(const [id,label] of [['yes','Oui'],['no','Non']]){
   const card=document.createElement('button');
   card.type='button';card.className='confession-card '+id;card.dataset.id=id;
   card.setAttribute('aria-label',label);card.setAttribute('aria-pressed','false');
   card.innerHTML='<span class="guess-estimation-inner"><span class="guess-estimation-side guess-estimation-front" aria-hidden="true">'+label.toUpperCase()+'</span><span class="guess-estimation-side guess-estimation-back" aria-hidden="true"></span></span>';
   card.querySelector('.guess-estimation-back').append(brand.cloneNode(true));
   root.append(card);
  }
 }
 for(const card of root.children)card.onclick=()=>{
  const id=card.dataset.id;
  if(confessionPending||!eligibleForRound||!socket.connected||rejoining||choiceId===id)return;
  confessionPending=true;refreshConfessionCards();
  socket.timeout(5000).emit('player:vote',{targetId:id,stage:s.stage,index:s.index,roundId:s.roundId},(err,reply)=>{
   if(questionIndex!==key||state?.phase!=='voting'||state.roundId!==s.roundId||state.stage!==s.stage)return;
   confessionPending=false;
   if(reply?.ok){choiceId=id;refreshConfessionCards({animate:true});refreshVoteMessage();stampAcceptedVote($('votedMessage'),key,id);}
   else{refreshConfessionCards();error(reply?.error||'Connexion interrompue. Réessaie.');}
  });
 };
 refreshConfessionCards();
}
function updateChoicePrompt(s){
 const confession=s.game==='guess'&&s.stage==='answer',prompt=$('choicePrompt');
 prompt.parentElement.hidden=confession&&eligibleForRound;
 prompt.textContent=!eligibleForRound?'Tu pourras voter à la prochaine manche.':s.game==='most'?'Choisis une personne':s.game==='ten'?'C’est combien maintenant ?':confession?'':'Combien ont répondu OUI, toi compris ?';
}
function stampAcceptedVote(element,key,choice){
 if(!element||state?.phase!=='voting'||questionIndex!==key||choiceId!==choice)return;
 const token=JSON.stringify([state.code,key,choice]);
 if(token===lastStampedVote)return;
 lastStampedVote=token;
 const selected=state.game==='most'?Array.from($('choices').children).find(btn=>btn.dataset.id===String(choice)):null;
 mobileController.confirm(element,selected);
}
$('votedMessage').setAttribute('role','status');
function refreshVoteMessage(){
 const slider=state?.game==='ten'||(state?.game==='guess'&&state.stage==='estimate');
 const message=$('votedMessage');
 const text=!slider&&choiceId!==null?(state?.game==='guess'?'Réponse enregistrée':'Vote enregistré'):'';
 if(message.textContent!==text)message.textContent=text;
 message.hidden=slider||choiceId===null;
}
function setSliderConfirmation(button,confirmed,pending,action,done){
 const text=confirmed?done:pending?'Validation…':action;
 if(button.textContent!==text)button.textContent=text;
 button.disabled=pending||confirmed||!eligibleForRound||!socket.connected||rejoining;
 button.classList.toggle('is-confirmed',confirmed);
}
let tenDraft=10,tenEdited=false,tenPending=false;
function tenLabel(n){return n===10?"Toujours un 10 !":n>=8?"Ça passe largement":n>=6?"On peut négocier":n>=4?"Ça devient compliqué":n>=2?"Gros red flag":"C’est mort."}
function refreshTen(){const r=$("tenRange");if(!r)return;r.disabled=!eligibleForRound;r.value=tenDraft;$("tenValue").textContent=tenDraft;$("tenMood").textContent=tenLabel(tenDraft);r.closest(".ten-selector").style.setProperty("--ten-position",tenDraft*10+"%");$("tenValue").classList.toggle("two-digits",tenDraft===10);TenDesign.gauge($("tenInputSegments"),tenDraft);setSliderConfirmation($("tenConfirm"),choiceId===tenDraft,tenPending,"Valider ma note","Note enregistrée");refreshVoteMessage();}
function renderTen(s,key){const root=$("choices");if(!$("tenRange")){root.innerHTML=`<div class="ten-selector"><div class="ten-score"><output id="tenValue" for="tenRange">10</output></div><div class="ten-input-track"><div id="tenInputSegments" class="ten-segments" aria-hidden="true"></div><input id="tenRange" class="ten-range" type="range" min="0" max="10" step="1" value="10" aria-label="Ta note sur 10"></div><p id="tenMood" class="ten-mood"></p><button type="button" class="btn primary full" id="tenConfirm">Valider ma note</button></div>`;$("tenRange").oninput=e=>{if(!socket.connected||rejoining||!eligibleForRound)return;const before=tenDraft;tenEdited=true;tenDraft=Number(e.target.value);if(tenDraft!==before&&e.isTrusted)mobileController.haptics.step();socket.emit("player:draft",{value:tenDraft,index:state.index,stage:state.stage,roundId:state.roundId});refreshTen();if(tenDraft!==before)mobileController.rating(before,tenDraft);};}
 const submit=value=>{if(tenPending||!eligibleForRound||!socket.connected||rejoining)return;tenPending=true;refreshTen();socket.timeout(5000).emit("player:vote",{targetId:value,stage:s.stage,index:s.index,roundId:s.roundId},(err,reply)=>{if(questionIndex!==key||state?.phase!=='voting'||state.roundId!==s.roundId||state.stage!==s.stage)return;tenPending=false;if(reply?.ok){choiceId=value;refreshVoteMessage();}else error(reply?.error||"Erreur de connexion.");refreshTen();if(reply?.ok&&tenDraft===value)stampAcceptedVote($("tenConfirm"),key,value)})};$("tenConfirm").onclick=()=>submit(tenDraft);refreshTen();}

// Les Aveux : une seule carte privée, pilotée par le curseur natif.
let guessDraft=0,guessEdited=false,guessPending=false;
const guessCardMotion=new WeakMap();
function updateGuessCard(value,confirmed,{animateValue=false,animateFlip=false}={}){
 const inner=$('guessCardInner'),tile=$('guessCardNew'),old=$('guessCardOld'),output=$('guessValue');
 if(!inner||!tile||!old||!output)return;
 let m=guessCardMotion.get(inner);
 if(!m){m={value:null,confirmed:null,slide:null,out:null,direction:0};guessCardMotion.set(inner,m);}
 const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 const stopSlide=()=>{
  const incoming=m.slide,outgoing=m.out;m.slide=null;m.out=null;m.direction=0;
  incoming?.cancel();outgoing?.cancel();old.hidden=true;
 };
 if(m.value!==value){
  const before=m.value,dir=before===null?0:Math.sign(value-before);
  output.textContent=String(value);
  if(animateValue&&!reduced&&dir!==0&&!confirmed&&!m.confirmed&&tile.animate){
   // A fast sweep updates the moving card in place; no animation queue.
   // Reverse immediately when the user's thumb changes direction.
   if(!m.slide||m.slide.playState!=='running'||m.direction!==dir){
    stopSlide();old.textContent=String(before);old.hidden=false;m.direction=dir;
    const distance=sign=>`translateY(calc(${sign*100}% + ${sign*10}px))`;
    const motion={duration:150,easing:'cubic-bezier(.15,.8,.25,1)',fill:'both'};
    m.out=old.animate([{transform:'translateY(0)'},{transform:distance(-dir)}],motion);
    const incoming=tile.animate([{transform:distance(dir)},{transform:'translateY(0)'}],motion);
    m.slide=incoming;
    incoming.onfinish=()=>{if(m.slide===incoming)stopSlide();};
   }
  }else stopSlide();
  m.value=value;
 }
 if(m.confirmed!==confirmed){
  if(confirmed)stopSlide();
  inner.style.transition=animateFlip&&!reduced&&m.confirmed!==null?'transform 320ms cubic-bezier(.3,0,.2,1)':'none';
  inner.classList.toggle('is-flipped',confirmed);
  m.confirmed=confirmed;
 }
}
function refreshGuess(motion={}){
 const r=$('guessRange');if(!r)return;
 r.disabled=!eligibleForRound;
 const max=Number(r.max);guessDraft=Math.min(max,Math.max(0,guessDraft));r.value=guessDraft;
 r.style.setProperty('--rating',(max?guessDraft/max*100:0)+'%');
 const confirmed=eligibleForRound&&choiceId===guessDraft;
 updateGuessCard(guessDraft,confirmed,motion);
 setSliderConfirmation($('guessConfirm'),confirmed,guessPending,'Valider mon estimation','Estimation enregistrée');
 refreshVoteMessage();
}
function renderGuess(s,key){
 const max=s.eligible,root=$('choices');
 if(!$('guessRange')||Number($('guessRange').max)!==max){
  root.innerHTML=`<div class="guess-card-selector guess-selector"><div class="guess-card-controls"><div class="guess-estimation-card"><div class="guess-estimation-inner" id="guessCardInner"><div class="guess-estimation-side guess-estimation-front" aria-hidden="true"><div class="guess-deck-tile" id="guessCardOld" hidden></div><div class="guess-deck-tile" id="guessCardNew"><output id="guessValue" for="guessRange"></output></div></div><div class="guess-estimation-side guess-estimation-back" aria-hidden="true"></div></div></div></div><input id="guessRange" class="ten-range guess-range" type="range" min="0" max="${max}" step="1" aria-label="Nombre de personnes ayant répondu oui"><div class="ten-scale"><span>0 · Personne</span><span>${max} · Tout le monde</span></div><button type="button" class="btn primary full" id="guessConfirm" aria-live="polite">Valider mon estimation</button></div>`;
  root.querySelector('.guess-estimation-back').append(document.querySelector('.phone > .brand').cloneNode(true));
  $('guessRange').oninput=e=>{
   if(!socket.connected||rejoining||!eligibleForRound)return;
   const before=guessDraft;guessEdited=true;guessDraft=Number(e.target.value);if(e.isTrusted&&guessDraft!==before)mobileController.haptics.step();
   socket.emit('player:draft',{value:guessDraft,index:state.index,stage:state.stage,roundId:state.roundId});
   refreshGuess({animateValue:true,animateFlip:true});
  };
 }
 $('guessConfirm').onclick=()=>{
  if(guessPending||!eligibleForRound||!socket.connected||rejoining||choiceId===guessDraft)return;
  const value=guessDraft;guessPending=true;refreshGuess();
  socket.timeout(5000).emit('player:vote',{targetId:value,stage:s.stage,index:s.index,roundId:s.roundId},(err,reply)=>{
   if(questionIndex!==key||state?.phase!=='voting'||state.roundId!==s.roundId||state.stage!==s.stage)return;
   guessPending=false;
   if(reply?.ok){choiceId=value;refreshVoteMessage();}else error(reply?.error||'Erreur de connexion.');
   // Turn the card only after the actual acknowledgement, and only if
   // the confirmed estimate is still the value on the slider.
   refreshGuess({animateFlip:reply?.ok===true});
   if(reply?.ok&&guessDraft===value)stampAcceptedVote($('guessConfirm'),key,value);
  });
 };
 refreshGuess();
}

const screenMotion=createScreenMotion(),mobileController=createMobileController();
function show(id,live=true){
 for(const section of sections)$(section).classList.toggle('hidden',section!==id);
 const active=['vote','results','finished','waiting'].includes(id);
 window.fitGame(id,active);
 mobileController.show(id,state,active,live);
 if(!active&&!remoteActive)screenMotion($(id),JSON.stringify([id,state?.code,...(['vote','results','finished'].includes(id)?[state?.game,state?.index,state?.stage]:[])]));
 if(remoteActive)renderRemote();
}
// Only a real participant gesture can produce the short touch pulse.
// The distinct confirmation pulse is sent only after the server acknowledges a vote.
$('vote').addEventListener('click',e=>{
 const button=e.target.closest?.('button');
 if(!e.isTrusted||!button||button.disabled||!button.matches('.choice,.confession-card,#tenConfirm,#guessConfirm')||
    state?.phase!=='voting'||!socket.connected||rejoining||!eligibleForRound)return;
 if(button.matches('.confession-card,.choice')&&String(choiceId)===button.dataset.id)return;
 mobileController.haptics.touch();
},true);
function error(message){$('error').textContent=message;$('error').classList.remove('hidden');setTimeout(()=>$('error').classList.add('hidden'),5000)}
function action(event,data,done=()=>{}){if(!socket.connected||rejoining){error('Connexion en cours. Réessaie dans un instant.');return;}socket.timeout(5000).emit(event,data,(err,reply)=>{if(err||!reply?.ok)error(reply?.error||'Connexion interrompue. Réessaie.');else done(reply)})}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
$('roomCode').value=new URLSearchParams(location.search).get('code')||'';
$('playerName').value=phoneLocal.getItem('qelp-last-name')||'';
const avatars=playerAvatarKeys;
let avatar=phoneLocal.getItem('alex-avatar');if(!avatars.includes(avatar))avatar=avatars[0];
let taken=new Map();
function renderAvatars(){
 if(taken.has(avatar))avatar=avatars.find(a=>!taken.has(a))||null;
 for(const b of $('avatarPicker').children){
  const owner=taken.get(b.dataset.avatar);b.disabled=!!owner;
  b.classList.toggle('selected',!owner&&b.dataset.avatar===avatar);
  b.setAttribute('aria-pressed',String(!owner&&b.dataset.avatar===avatar));
  b.setAttribute('aria-label',owner?'Icône '+playerAvatarName(b.dataset.avatar)+' prise par '+owner:'Icône '+playerAvatarName(b.dataset.avatar));
  b.lastElementChild.textContent=owner?'🔒 '+owner:'';
 }
}
for(const icon of avatars){const b=document.createElement('button');b.type='button';b.className='avatar-option';b.dataset.avatar=icon;const sticker=playerAvatarNode(icon);const owner=document.createElement('span');owner.className='avatar-owner';b.append(sticker,owner);b.onclick=()=>{avatar=icon;phoneLocal.setItem('alex-avatar',icon);renderAvatars()};$('avatarPicker').append(b)}renderAvatars();
function applyAvailability(data){if(data?.code!==$('roomCode').value.trim())return;taken=new Map(data.taken.map(p=>[p.avatar,p.name]));renderAvatars();}
function watchAvatars(){taken.clear();renderAvatars();socket.emit('avatars:watch',{code:$('roomCode').value.trim()},applyAvailability);}
$('roomCode').addEventListener('input',watchAvatars);
socket.on('avatars:state',applyAvailability);
function join(){
 if(joining||rejoining||!socket.connected)return;
 const code=$('roomCode').value.trim(),name=$('playerName').value.trim(),saved=savedPlayer();
 const credential=saved?.code===code&&saved.playerToken?{playerId:saved.playerId,playerToken:saved.playerToken}:{};
 joining=true;syncConnection();
 socket.timeout(6000).emit('player:join',{code,name,avatar,...credential},(err,data)=>{
  joining=false;syncConnection();
  if(err||!data?.ok){if(data?.sessionExpired&&saved?.code===code){phoneLocal.removeItem('qelp-player');watchAvatars();}error(data?.error||'Connexion impossible. Réessaie.');return;}
  rememberPlayer(data);
 });
}
$('joinBtn').onclick=join;
$('playerName').addEventListener('keydown',e=>{if(e.key==='Enter')join()});
function resumePlayer(){
 if(!socket.connected)return;
 watchAvatars();
 const saved=savedPlayer(),code=new URLSearchParams(location.search).get('code');
 if(!remoteOnly&&saved&&(!code||code===saved.code)){
  if(!saved.playerToken){resetPlayerSession();rejoining=false;syncConnection();return;}
  socket.timeout(6000).emit('player:join',saved,(err,data)=>{
   if(!socket.connected)return;
   if(err){syncConnection('Reprise non confirmée. Nouvel essai dans un instant…');setTimeout(()=>{if(socket.connected&&rejoining)resumePlayer();},2000);return;}
   rejoining=false;syncConnection();
   if(!data?.ok){if(data?.sessionExpired)resetPlayerSession();error(data?.error||'Impossible de reprendre la session.');return;}
   rememberPlayer(data);
  });
 }else{rejoining=false;syncConnection();}
}
socket.on('connect',()=>{rejoining=true;syncConnection();connectRemote(resumePlayer);});
socket.on('disconnect',()=>{tenPersonalLive=false;$('mobilePersonalNote').classList.remove('personal-rating-slap');stopOtherPersonalMotion();playerSnapshotAfterReconnect=true;mobileController.cancel();remoteTeamSnapshot=null;remoteTeamPending=false;remoteTeamModerator.sync(null);playerTeamSnapshot=null;playerTeamForm.sync(null);teamSubmitButton.hidden=true;joining=false;rejoining=false;tenPending=false;guessPending=false;confessionPending=false;tenEdited=false;guessEdited=false;syncConnection();});
syncConnection('Connexion au jeu…');
let clockOffset=0;
function tick(){if(state?.phase==='voting'){const remaining=Math.max(0,Math.ceil((state.deadline-Date.now()-clockOffset)/1000));$('mobileTimer').textContent=remaining;$('mobileTimer').classList.toggle('urgent',remaining>0&&remaining<=5);}tickRemote()}setInterval(tick,250);
function renderTenPhoneVerdict(el,average){
 if(!Number.isFinite(average)){el.classList.remove('ten-phone-verdict');el.textContent='Aucune note';return;}
 const signature=String(average);
 if(el.classList.contains('ten-phone-verdict')&&el.dataset.tenAverage===signature)return;
 el.classList.add('ten-phone-verdict');el.dataset.tenAverage=signature;
 el.innerHTML='<span class="ten-phone-position"><span class="ten-phone-number"></span></span><span class="ten-segments" aria-hidden="true"></span>';
 el.querySelector('.ten-phone-number').textContent=average.toFixed(1).replace('.',',');
 el.style.setProperty('--ten-position',average*10+'%');TenDesign.gauge(el.querySelector('.ten-segments'),average);
}
// The private packet contains the actual counted vote (including an accepted
// timeout draft), never the unsubmitted slider position or someone else's vote.
function resetTenPersonalNote(live=false){
 tenPersonalNote=null;tenPersonalLive=live;
 const el=$('mobilePersonalNote');el.hidden=true;el.classList.remove('personal-rating-slap');$('mobilePersonalValue').textContent='';
}
function renderTenPersonalNote(s){
 const el=$('mobilePersonalNote');
 const valid=s.game==='ten'&&Number.isFinite(s.summary?.average)&&Number.isInteger(tenPersonalNote)&&tenPersonalNote>=0&&tenPersonalNote<=10;
 if(!valid){el.hidden=true;el.classList.remove('personal-rating-slap');$('mobilePersonalValue').textContent='';return;}
 $('mobilePersonalValue').textContent=String(tenPersonalNote);
 if(el.hidden){
  el.hidden=false;
  // Only a live, newly revealed vote slaps. Rejoins render the final paper
  // immediately, and repeated state/private packets cannot replay the slap.
  if(tenPersonalLive&&socket.connected&&!rejoining)el.classList.add('personal-rating-slap');
  tenPersonalLive=false;
 }
}
// For the other games use the same server-authoritative private choice:
 // a candidate ID for most, a counted estimate for guess. Never use a draft.
function stopOtherPersonalMotion(){
 personalRevealLive=false;
 $('mobilePersonalVote').classList.remove('personal-vote-reveal');
 $('mobilePersonalEstimate').classList.remove('personal-estimate-reveal');
}
function resetOtherPersonalReveal(live=false){
 stopOtherPersonalMotion();personalRevealChoice=null;personalRevealLive=live;
 $('mobilePersonalVote').hidden=true;$('mobilePersonalEstimate').hidden=true;
 $('mobilePersonalAvatar').replaceChildren();$('mobilePersonalName').textContent='';
 $('mobilePersonalEstimateValue').textContent='';
}
function renderOtherPersonalReveal(s){
 const vote=$('mobilePersonalVote'),estimate=$('mobilePersonalEstimate');
 const player=s.game==='most'&&typeof personalRevealChoice==='string'
   ?s.players.find(p=>p.id===personalRevealChoice):null;
 const validEstimate=s.game==='guess'&&Number.isInteger(personalRevealChoice)&&personalRevealChoice>=0&&personalRevealChoice<=s.eligible;
 if(player){
  const avatar=$('mobilePersonalAvatar'),name=$('mobilePersonalName');
  if(avatar.dataset.avatar!==player.avatar||!avatar.firstElementChild){avatar.replaceChildren(playerAvatarNode(player.avatar));avatar.dataset.avatar=player.avatar;}
  if(name.textContent!==player.name)name.textContent=player.name;
  if(vote.hidden){
   vote.hidden=false;
   if(personalRevealLive&&socket.connected&&!rejoining)vote.classList.add('personal-vote-reveal');
   personalRevealLive=false;
  }
 }else{vote.hidden=true;vote.classList.remove('personal-vote-reveal');}
 if(validEstimate){
  const value=$('mobilePersonalEstimateValue'),back=estimate.querySelector('.guess-estimation-back');
  if(!back.firstElementChild)back.append(document.querySelector('.phone > .brand').cloneNode(true));
  if(value.textContent!==String(personalRevealChoice))value.textContent=String(personalRevealChoice);
  if(estimate.hidden){
   estimate.hidden=false;
   if(personalRevealLive&&socket.connected&&!rejoining)estimate.classList.add('personal-estimate-reveal');
   personalRevealLive=false;
  }
 }else{estimate.hidden=true;estimate.classList.remove('personal-estimate-reveal');}
}
function renderMobileVerdict(s){
 renderTenPersonalNote(s);renderOtherPersonalReveal(s);
 const points=$('mobileRoundPoints');
 points.hidden=s.game!=='guess'||revealPoints===null;
 points.textContent=s.game==='guess'&&revealPoints!==null?`+${revealPoints} point${revealPoints===1?'':'s'}`:'';
 if(s.game!=='ten')$('mobileWinner').classList.remove('ten-phone-verdict');
 if(s.game==='ten')renderTenPhoneVerdict($('mobileWinner'),s.summary.average);
 else if(s.game==='guess')$('mobileWinner').textContent=s.summary.yes+s.summary.no?s.summary.yes+' OUI':'Aucune réponse';
 else{const max=Math.max(0,...s.results.map(r=>r.votes));$('mobileWinner').textContent=s.results.filter(r=>r.votes===max&&max>0).map(r=>r.name).join(' & ')||'Personne !';}
}
function renderWaitingPass(s){
 const player=s.players.find(p=>p.id===playerId);
 const name=player?.name||phoneLocal.getItem('qelp-last-name')||$('playerName').value.trim();
 $('waitingTeamName').textContent=s.teamName||'La team du soir !';
 $('waitingName').textContent=name;
 $('waitingName').classList.toggle('is-long',name.length>8);
 const icon=player?.avatar||avatar;
 if($('waitingAvatar').dataset.avatar!==icon||!$('waitingAvatar').firstElementChild){
  $('waitingAvatar').replaceChildren(playerAvatarNode(icon));
  $('waitingAvatar').dataset.avatar=icon||'';
 }
 $('waitingCode').textContent=s.code;
 const count=s.players.length;
 const countText=`${count} joueur${count===1?'':'s'} dans la salle`;
 if($('waitingPlayers').textContent!==countText)$('waitingPlayers').textContent=countText;
}
socket.on('room:state',s=>{
 if(remoteActive&&s.code===remoteCode){remoteState=s;if(Number.isFinite(s.serverNow))remoteClockOffset=s.serverNow-Date.now();if(s.phase!=='lobby'||!matchingRemoteTeam()){remoteTeamModerator.sync(null);remoteTeamPending=false;}remoteRevealGate.update(s,null,renderRemote,200+verdictMotionDuration(s));renderRemote();remoteSnapshotAfterReconnect=false;}if(!room||s.code!==room||!playerId)return;const previous=state,live=!playerSnapshotAfterReconnect&&!!previous&&previous.code===s.code;playerSnapshotAfterReconnect=false;state=s;renderPlayerTeam();if(Number.isFinite(s.serverNow))clockOffset=s.serverNow-Date.now();if(s.phase!=='reveal'){mobileRevealGate.reset();revealPoints=null;resetTenPersonalNote();resetOtherPersonalReveal();}document.body.dataset.game=s.game;$('teamName').textContent=s.teamName||'La team du soir !';$('teamName').classList.toggle('hidden',s.phase==='lobby');
 if(s.phase==='lobby'){choiceId=null;questionIndex=-1;lastStampedVote=null;
  renderWaitingPass(s);show('waiting',live||!previous);
 }else if(s.phase==='voting'){
  $('mobileIndex').textContent=`${s.questionFromTeam?'QUESTION DE LA TEAM ·':'QUESTION'} ${s.index+1} / ${s.total}`;TenDesign.question($('mobileQuestion'),s.game,s.question,s.roundId);
  const key=s.roundId+':'+s.stage, newRound=questionIndex!==key;
  if(newRound){window.scrollTo(0,0);lastStampedVote=null;choiceListSignature=null;choiceId=null;questionIndex=key;eligibleForRound=true;tenDraft=s.game==='ten'?Math.round(initialTenRating(s.question)??10):10;tenEdited=false;tenPending=false;guessDraft=Math.floor(s.eligible/2);guessEdited=false;guessPending=false;confessionPending=false;$("choices").innerHTML="";}
  const confession=s.game==='guess'&&s.stage==='answer';
  $('vote').classList.toggle('is-confession',confession);
  $('choices').classList.toggle('confession-cards',confession);
  updateChoicePrompt(s);
  const options=s.game==='most'?s.players.map(p=>[p.id,p.name,p.avatar]):s.game==='ten'?Array.from({length:11},(_,i)=>[i,String(i)]):s.stage==='answer'?[['yes','Oui'],['no','Non']]:Array.from({length:s.eligible+1},(_,i)=>[i,String(i)]);
  if(s.game==='ten'){renderTen(s,key);}else if(s.game==='guess'&&s.stage==='estimate'){renderGuess(s,key);}else if(confession){renderConfession(s,key);}else{
  const signature=JSON.stringify([s.code,key,options]);
  if(signature!==choiceListSignature){
   choiceListSignature=signature;$('choices').innerHTML='';
   for(const [id,label,icon] of options){
    const btn=document.createElement('button');btn.className='choice';btn.type='button';
    if(s.game==='most'){btn.classList.add('player-choice');const name=document.createElement('span');name.className='player-choice-name';name.textContent=label;btn.append(playerAvatarNode(icon),name);}else btn.textContent=label;
    btn.onclick=()=>{if(!eligibleForRound)return;action('player:vote',{targetId:id,stage:s.stage,index:s.index,roundId:s.roundId},()=>{if(questionIndex!==key||state?.phase!=='voting'||state.roundId!==s.roundId||state.stage!==s.stage)return;choiceId=id;refreshChoiceSelection();refreshVoteMessage();stampAcceptedVote($('votedMessage'),key,id)})};
    btn.dataset.id=String(id);$('choices').append(btn);
   }
  }
  refreshChoiceSelection();
  }
  refreshVoteMessage();tick();show('vote',live);
  const progress=$('tenDualProgress');progress.hidden=s.game!=='ten'||!remoteActive;
  if(!progress.hidden){progress.querySelector('span').textContent=s.voted+' / '+s.eligible+' notes';TenDesign.gauge(progress.querySelector('.ten-segments'),s.eligible?10*s.voted/s.eligible:0);}
  if(s.game==='ten'&&newRound&&live)TenDesign.animate($('mobileQuestion'),previous?.phase==='lobby'?550:0);
 }else if(s.phase==='reveal'){
  const liveReveal=live&&previous.phase==='voting'&&previous.roundId===s.roundId;
  mobileRevealGate.update(s,()=>{
   revealPoints=null;resetTenPersonalNote(s.game==='ten'&&liveReveal);resetOtherPersonalReveal(s.game!=='ten'&&liveReveal);$('mobileRevealPending').hidden=false;$('mobileRevealOutcome').hidden=true;
  },()=>{
   if(!state||state.phase!=='reveal')return;
   renderMobileVerdict(state);$('mobileRevealPending').hidden=true;$('mobileRevealOutcome').hidden=false;window.scheduleGameFit();
   if(liveReveal&&socket.connected&&!rejoining)mobileController.verdict();
  },200+verdictMotionDuration(s));
  if(mobileRevealGate.ready)renderMobileVerdict(s);
  show('results',live);
  if(liveReveal&&mobileRevealGate.ready&&socket.connected&&!rejoining)mobileController.verdict();
 }else if(s.phase==='finished'){ $('finishHint').textContent=s.game==='ten'?'Bravo pour cette soirée de légende. Regarde le bilan sur grand écran !':'Bravo pour cette soirée de légende. Regarde le classement sur l’écran !';show('finished',live);}
 window.scheduleGameFit();
});

socket.on('room:closed',data=>{mobileRevealGate.reset();revealPoints=null;room=null;playerId=null;clearRemote();resetPlayerSession();rejoining=false;syncConnection();error(data?.message||'Cette soirée est terminée. Rejoins une nouvelle salle.');});

socket.on('player:private',p=>{if(!state||p.roundId!==state.roundId||p.index!==state.index||p.stage!==state.stage)return;if(state.phase==='voting'){eligibleForRound=p.eligible!==false;choiceId=p.choice;updateChoicePrompt(state);if(state.game==='ten'){if(!tenEdited&&Number.isInteger(p.draft??p.choice))tenDraft=p.draft??p.choice;refreshTen();}else if(state.game==='guess'&&state.stage==='estimate'){if(!guessEdited&&Number.isInteger(p.draft??p.choice))guessDraft=p.draft??p.choice;refreshGuess({animateFlip:guessPending});}else if(state.game==='guess'&&state.stage==='answer'){refreshConfessionCards({animate:confessionPending});}else refreshChoiceSelection();refreshVoteMessage();}if(state.game==='ten'&&state.phase==='reveal'){tenPersonalNote=Number.isInteger(p.choice)&&p.choice>=0&&p.choice<=10?p.choice:null;if(mobileRevealGate.ready){renderTenPersonalNote(state);window.scheduleGameFit();}}if(state.phase==='reveal'&&['most','guess'].includes(state.game)){personalRevealChoice=p.choice??null;if(state.game==='guess')revealPoints=Number.isInteger(p.roundPoints)?p.roundPoints:null;if(mobileRevealGate.ready){renderMobileVerdict(state);window.scheduleGameFit();}}});

window.alexPlayerReady=true;
if(pairKey){$('join').classList.add('hidden');pairStatus('Connexion de la télécommande…');}else pairStatus('');

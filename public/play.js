const socket=io();const $=id=>document.getElementById(id);
const sections=['join','remoteOnly','waiting','vote','results','finished'];
let room=null,playerId=null,state=null,choiceId=null,questionIndex=-1;
let joining=false,rejoining=false,eligibleForRound=true;
const mobileRevealGate=createRevealGate(),remoteRevealGate=createRevealGate();let revealPoints=null;
const remoteCode=new URLSearchParams(location.search).get('code');
let pairKey=new URLSearchParams(location.hash.slice(1)).get('remote');
let remoteSession=null;try{remoteSession=JSON.parse(sessionStorage.getItem('alex-remote:'+remoteCode)||'null')}catch{}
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
function remoteError(msg){$('remoteStatus').textContent=msg;}
function renderRemote(){
 $('remotePanel').classList.toggle('hidden',!remoteActive&&!pairKey&&!remoteSession);if(!remoteActive)return;
 $('remoteStatus').textContent=!socket.connected?'Reconnexion…':!remoteUI.desktopConnected?'Grand écran déconnecté':remoteState?.phase==='voting'?'Manche '+(remoteState.index+1)+' / '+remoteState.total:'Salle '+remoteCode;
 const root=$('remoteButtons');
 const signature=JSON.stringify([remoteState?.phase,remoteState?.game,remoteState?.stage,remoteState?.index,remoteState?.total,remoteRevealGate.ready,remoteUI.intro,remoteUI.canStart,remoteUI.canSelect,remoteUI.pack,remoteUI.packCounts,remoteUI.sound,remoteUI.desktopConnected,remotePending,socket.connected,remoteState?.teamQuestionsEnabled,remoteTeamPending,!!matchingRemoteTeam(),TeamQuestions.counts(matchingRemoteTeam())]);
 if(signature===remoteButtonsSignature)return;
 remoteButtonsSignature=signature;root.replaceChildren();
 const add=(label,command,disabled=false,secondary=false)=>{const b=document.createElement('button');b.type='button';b.className='btn '+(secondary?'secondary':'primary');b.textContent=label;b.disabled=disabled||remotePending||!socket.connected||!remoteUI.desktopConnected;b.onclick=()=>sendRemote(command);if(command==='confirm'||command==='next')b.classList.add('remote-intro-confirm');root.append(b);};
 if(!remoteState)return;
 if(remoteState.phase==='lobby'&&!remoteUI.intro){
  const picker=document.createElement('div');picker.className='remote-game-picker';picker.setAttribute('role','group');picker.setAttribute('aria-label','Choisir le jeu');
  const label=document.createElement('div');label.className='remote-game-label';label.textContent='Choisis le jeu';picker.append(label);
  const games=[['most','Le Coupable idéal'],['ten','Le Détail qui tue'],['guess','Les Aveux']];
  for(const [game,name] of games){
   const b=document.createElement('button');b.type='button';b.className='btn remote-game-option';b.dataset.game=game;
   const selected=remoteState.game===game;b.classList.toggle('active',selected);b.setAttribute('aria-pressed',String(selected));
   b.disabled=!remoteUI.canSelect||remotePending||!socket.connected||!remoteUI.desktopConnected;
   b.innerHTML=`<svg viewBox="0 0 120 100" aria-hidden="true" focusable="false"><use href="/art/game-icons.svg#game-icon-${game}"></use></svg><strong>${name}</strong>`;
   b.onclick=()=>{if(game!==remoteState?.game)sendRemote('game',game);};picker.append(b);
  }
  root.append(picker);
  const snapshot=matchingRemoteTeam();
  root.append(TeamQuestions.option({mobile:true,snapshot,enabled:!!remoteState.teamQuestionsEnabled,disabled:remoteTeamPending||!socket.connected||!snapshot,onToggle:value=>{
   if(remoteTeamPending||!remoteState)return;const code=remoteState.code,game=remoteState.game;remoteTeamPending=true;renderRemote();
   phoneTeamRequest('team:toggle',{game,enabled:value},(err,r)=>{
    if(!remoteState||remoteState.code!==code||remoteState.game!==game)return;
    remoteTeamPending=false;renderRemote();if(err||!r?.ok)remoteError(r?.error||'Connexion interrompue.');
   });
  },onManage:()=>remoteTeamModerator.open()}));
 }
 if(remoteState.phase==='lobby'){if(remoteUI.intro){
  const packs=document.createElement('div');packs.className='remote-packs';packs.setAttribute('role','group');packs.setAttribute('aria-label','Choisis l’ambiance');
  [['classiques','Sans pression'],['droles','Les dossiers'],['pimentees','Zone rouge'],['toutes','Tout mélanger']].forEach(([key,name],i)=>{
   const b=document.createElement('button');b.type='button';b.className='pack-card';b.setAttribute('aria-pressed',String(remoteUI.pack===key));
   b.innerHTML=`<strong>${name}</strong><em>${remoteUI.packCounts?.[i]??'…'} questions</em>`;
   b.disabled=remotePending||!socket.connected||!remoteUI.desktopConnected;
   b.onclick=()=>{if(remoteUI.pack!==key)sendRemote('pack',undefined,key);};packs.append(b);
  });
  root.append(packs);
  if(remoteState.teamQuestionsEnabled){const note=document.createElement('p');note.className='team-intro-summary';const c=TeamQuestions.counts(matchingRemoteTeam());note.textContent=c.accepted+' question'+(c.accepted===1?'':'s')+' de la team validée'+(c.accepted===1?'':'s')+(c.pending?' · '+c.pending+' à vérifier':'');root.append(note);}
  add('On joue !','confirm',!remoteUI.canStart);add('Retour au lobby','cancel',false,true);}else add('C’est parti !','intro',!remoteUI.canStart);}
 if(remoteState.phase==='voting')add(remoteState.game==='guess'&&remoteState.stage==='answer'?'Passer aux estimations →':'Révéler les résultats','reveal');
 if(remoteState.phase==='reveal')add(!remoteRevealGate.ready?'Révélation en cours…':remoteState.index+1>=remoteState.total?(remoteState.game==='ten'?'Terminer la partie':'Voir le classement'):'La suite !','next',!remoteRevealGate.ready);
 if(remoteState.phase!=='lobby')add('Retour au lobby','reset',false,true);
 add(remoteUI.sound?'Son activé':'Son coupé','sound',false,true);
 window.scheduleGameFit();
}
function sendRemote(command,game,pack){if(command==='game'&&(remoteState?.phase!=='lobby'||!remoteUI.canSelect||remoteUI.intro))return;if(!remoteState||remotePending||!socket.connected)return;if(command==='reset'&&!confirm('Revenir au lobby et remettre le classement à zéro ?'))return;remotePending=true;renderRemote();const {phase,index,stage}=remoteState;socket.timeout(4000).emit('remote:command',{command,phase,index,stage,...(command==='game'?{game,expectedGame:remoteState.game}:{}),...(command==='pack'?{pack}:{})},(err,r)=>{setTimeout(()=>{remotePending=false;renderRemote();if(err||!r?.ok)remoteError(r?.error||'Commande non transmise. Réessaie.');},350);});}
function clearRemote(msg){remoteTeamSnapshot=null;remoteTeamPending=false;remoteTeamModerator.sync(null);remoteButtonsSignature=null;remoteRevealGate.reset();remoteActive=false;remoteSession=null;pairKey=null;remoteUI={};remoteState=null;sessionStorage.removeItem('alex-remote:'+remoteCode);sessionStorage.removeItem(remoteModeKey);$('remotePanel').classList.add('hidden');$('remoteSpectate').classList.add('hidden');$('roomCode').readOnly=false;if(!playerId){remoteOnly=false;show('join');}if(msg)error(msg);}
function connectRemote(done){if(!pairKey&&!remoteSession){done();return;}const pairing=!!pairKey;$('remotePanel').classList.remove('hidden');$('remoteStatus').textContent='Connexion de la télécommande…';const data=pairing?{code:remoteCode,key:pairKey}:{code:remoteCode,token:remoteSession.token};socket.timeout(6000).emit(pairing?'remote:pair':'remote:resume',data,(err,r)=>{if(err||!r?.ok){if(!err)clearRemote();else remoteError('Connexion impossible. Recharge la page.');if(!err)error(r?.error||'Télécommande indisponible.');done();return;}remoteActive=true;remoteOnly=sessionStorage.getItem(remoteModeKey)==='spectate';remoteSession={token:r.token};sessionStorage.setItem('alex-remote:'+remoteCode,JSON.stringify(remoteSession));pairKey=null;history.replaceState(null,'','/play?code='+remoteCode);$('roomCode').value=remoteCode;$('roomCode').readOnly=true;$('remoteSpectate').classList.remove('hidden');if(remoteOnly)show('remoteOnly');renderRemote();done();});}
$('remoteSpectate').onclick=()=>{remoteOnly=true;sessionStorage.setItem(remoteModeKey,'spectate');show('remoteOnly');};$('remoteJoin').onclick=()=>{if(remoteState?.phase!=='lobby'){error('Attends le retour au lobby pour rejoindre le jeu.');return;}remoteOnly=false;sessionStorage.removeItem(remoteModeKey);show('join');};
socket.on('remote:ui',s=>{remoteUI=s;renderRemote();});socket.on('remote:revoked',()=>clearRemote('Télécommande déconnectée.'));
socket.on('disconnect',()=>{remoteUI.desktopConnected=false;renderRemote();});
let lastStampedVote=null,choiceListSignature=null;
function savedPlayer(){try{return JSON.parse(localStorage.getItem('qelp-player')||'null')}catch{return null}}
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
 playerTeamSnapshot=null;playerTeamForm.sync(null);teamSubmitButton.hidden=true;room=null;playerId=null;state=null;questionIndex=-1;choiceId=null;lastStampedVote=null;
 localStorage.removeItem('qelp-player');
 $('teamName').classList.add('hidden');
 show('join');watchAvatars();
}
function rememberPlayer(data){
 remoteOnly=false;sessionStorage.removeItem(remoteModeKey);
 room=data.code;playerId=data.playerId;
 localStorage.setItem('qelp-player',JSON.stringify({code:room,playerId,playerToken:data.playerToken,name:data.name,avatar:data.avatar}));
 localStorage.setItem('qelp-last-name',data.name);
 $('playerName').value=data.name;
 history.replaceState(null,'','/play?code='+room);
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
 lastStampedVote=token;stampConfirmation(element);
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
function refreshTen(){const r=$("tenRange");if(!r)return;r.disabled=!eligibleForRound;r.value=tenDraft;$("tenValue").textContent=tenDraft;$("tenMood").textContent=tenLabel(tenDraft);r.style.setProperty("--rating",tenDraft*10+"%");setSliderConfirmation($("tenConfirm"),choiceId===tenDraft,tenPending,"Valider ma note","Note enregistrée");refreshVoteMessage();}
function renderTen(s,key){const root=$("choices");if(!$("tenRange")){root.innerHTML=`<div class="ten-selector"><div class="ten-score"><output id="tenValue" for="tenRange">10</output><span>/10</span></div><p id="tenMood" class="ten-mood"></p><input id="tenRange" class="ten-range" type="range" min="0" max="10" step="1" value="10" aria-label="Ta note sur 10"><div class="ten-scale"><span>0 · Éliminatoire</span><span>5</span><span>10 · Toujours parfait</span></div><button type="button" class="btn primary full" id="tenConfirm">Valider ma note</button></div>`;$("tenRange").oninput=e=>{if(!socket.connected||rejoining||!eligibleForRound)return;tenEdited=true;tenDraft=Number(e.target.value);socket.emit("player:draft",{value:tenDraft,index:state.index,stage:state.stage,roundId:state.roundId});refreshTen()};}
 const submit=value=>{if(tenPending||!eligibleForRound||!socket.connected||rejoining)return;tenPending=true;refreshTen();socket.timeout(5000).emit("player:vote",{targetId:value,stage:s.stage,index:s.index,roundId:s.roundId},(err,reply)=>{if(questionIndex!==key)return;tenPending=false;if(reply?.ok){choiceId=value;refreshVoteMessage();}else error(reply?.error||"Erreur de connexion.");refreshTen();if(reply?.ok&&tenDraft===value)stampAcceptedVote($("tenConfirm"),key,value)})};$("tenConfirm").onclick=()=>submit(tenDraft);refreshTen();}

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
   guessEdited=true;guessDraft=Number(e.target.value);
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
  });
 };
 refreshGuess();
}

const screenMotion=createScreenMotion();
function show(id){for(const section of sections)$(section).classList.toggle('hidden',section!==id);window.fitGame(id,!remoteActive&&['vote','results','finished','waiting'].includes(id));screenMotion($(id),JSON.stringify([id,state?.code,...(['vote','results','finished'].includes(id)?[state?.game,state?.index,state?.stage]:[])]));}
function error(message){$('error').textContent=message;$('error').classList.remove('hidden');setTimeout(()=>$('error').classList.add('hidden'),5000)}
function action(event,data,done=()=>{}){if(!socket.connected||rejoining){error('Connexion en cours. Réessaie dans un instant.');return;}socket.timeout(5000).emit(event,data,(err,reply)=>{if(err||!reply?.ok)error(reply?.error||'Connexion interrompue. Réessaie.');else done(reply)})}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
$('roomCode').value=new URLSearchParams(location.search).get('code')||'';
$('playerName').value=localStorage.getItem('qelp-last-name')||'';
const avatars=playerAvatarKeys;
let avatar=localStorage.getItem('alex-avatar');if(!avatars.includes(avatar))avatar=avatars[0];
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
for(const icon of avatars){const b=document.createElement('button');b.type='button';b.className='avatar-option';b.dataset.avatar=icon;const sticker=playerAvatarNode(icon);const owner=document.createElement('span');owner.className='avatar-owner';b.append(sticker,owner);b.onclick=()=>{avatar=icon;localStorage.setItem('alex-avatar',icon);renderAvatars()};$('avatarPicker').append(b)}renderAvatars();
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
  if(err||!data?.ok){if(data?.sessionExpired&&saved?.code===code){localStorage.removeItem('qelp-player');watchAvatars();}error(data?.error||'Connexion impossible. Réessaie.');return;}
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
socket.on('disconnect',()=>{remoteTeamSnapshot=null;remoteTeamPending=false;remoteTeamModerator.sync(null);playerTeamSnapshot=null;playerTeamForm.sync(null);teamSubmitButton.hidden=true;joining=false;rejoining=false;tenPending=false;guessPending=false;confessionPending=false;tenEdited=false;guessEdited=false;syncConnection();});
syncConnection('Connexion au jeu…');
let clockOffset=0;
function tick(){if(state?.phase==='voting')$('mobileTimer').textContent=Math.max(0,Math.ceil((state.deadline-Date.now()-clockOffset)/1000))}setInterval(tick,250);
function renderMobileVerdict(s){
 const points=$('mobileRoundPoints');
 points.hidden=s.game!=='guess'||revealPoints===null;
 points.textContent=s.game==='guess'&&revealPoints!==null?`+${revealPoints} point${revealPoints===1?'':'s'}`:'';
 if(s.game==='ten')$('mobileWinner').textContent=s.summary.average===null?'Aucune note':s.summary.average.toFixed(1).replace('.',',')+' / 10';
 else if(s.game==='guess')$('mobileWinner').textContent=s.summary.yes+s.summary.no?s.summary.yes+' OUI':'Aucune réponse';
 else{const max=Math.max(0,...s.results.map(r=>r.votes));$('mobileWinner').textContent=s.results.filter(r=>r.votes===max&&max>0).map(r=>r.name).join(' & ')||'Personne !';}
}
function renderWaitingPass(s){
 const player=s.players.find(p=>p.id===playerId);
 const name=player?.name||localStorage.getItem('qelp-last-name')||$('playerName').value.trim();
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
 if(remoteActive&&s.code===remoteCode){remoteState=s;if(s.phase!=='lobby'||!matchingRemoteTeam()){remoteTeamModerator.sync(null);remoteTeamPending=false;}remoteRevealGate.update(s,null,renderRemote,200+verdictMotionDuration(s));renderRemote();}if(!room||s.code!==room||!playerId)return;state=s;renderPlayerTeam();if(Number.isFinite(s.serverNow))clockOffset=s.serverNow-Date.now();if(s.phase!=='reveal'){mobileRevealGate.reset();revealPoints=null;}document.body.dataset.game=s.game;$('teamName').textContent=s.teamName||'La team du soir !';$('teamName').classList.toggle('hidden',s.phase==='lobby');
 if(s.phase==='lobby'){choiceId=null;questionIndex=-1;lastStampedVote=null;
  renderWaitingPass(s);show('waiting');
 }else if(s.phase==='voting'){
  show('vote');$('mobileIndex').textContent=`${s.questionFromTeam?'QUESTION DE LA TEAM ·':'QUESTION'} ${s.index+1} / ${s.total}`;$('mobileQuestion').textContent=s.question;
  const key=s.roundId+':'+s.stage;
  if(questionIndex!==key){window.scrollTo(0,0);lastStampedVote=null;choiceListSignature=null;choiceId=null;questionIndex=key;eligibleForRound=true;tenDraft=10;tenEdited=false;tenPending=false;guessDraft=Math.floor(s.eligible/2);guessEdited=false;guessPending=false;confessionPending=false;$("choices").innerHTML="";}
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
    btn.onclick=()=>{if(!eligibleForRound)return;action('player:vote',{targetId:id,stage:s.stage,index:s.index,roundId:s.roundId},()=>{if(questionIndex!==key)return;choiceId=id;refreshChoiceSelection();refreshVoteMessage();stampAcceptedVote($('votedMessage'),key,id)})};
    btn.dataset.id=String(id);$('choices').append(btn);
   }
  }
  refreshChoiceSelection();
  }
  refreshVoteMessage();tick();
 }else if(s.phase==='reveal'){
  mobileRevealGate.update(s,()=>{
   revealPoints=null;$('mobileRevealPending').hidden=false;$('mobileRevealOutcome').hidden=true;
  },()=>{
   if(!state||state.phase!=='reveal')return;
   renderMobileVerdict(state);$('mobileRevealPending').hidden=true;$('mobileRevealOutcome').hidden=false;window.scheduleGameFit();
  },200+verdictMotionDuration(s));
  if(mobileRevealGate.ready)renderMobileVerdict(s);
  show('results');
 }else if(s.phase==='finished')show('finished');
 window.scheduleGameFit();
});

socket.on('room:closed',data=>{mobileRevealGate.reset();revealPoints=null;room=null;playerId=null;clearRemote();resetPlayerSession();rejoining=false;syncConnection();error(data?.message||'Cette soirée est terminée. Rejoins une nouvelle salle.');});

socket.on('player:private',p=>{if(!state||p.roundId!==state.roundId||p.index!==state.index||p.stage!==state.stage)return;if(state.phase==='voting'){eligibleForRound=p.eligible!==false;choiceId=p.choice;updateChoicePrompt(state);if(state.game==='ten'){if(!tenEdited&&Number.isInteger(p.draft??p.choice))tenDraft=p.draft??p.choice;refreshTen();}else if(state.game==='guess'&&state.stage==='estimate'){if(!guessEdited&&Number.isInteger(p.draft??p.choice))guessDraft=p.draft??p.choice;refreshGuess({animateFlip:guessPending});}else if(state.game==='guess'&&state.stage==='answer'){refreshConfessionCards({animate:confessionPending});}else refreshChoiceSelection();refreshVoteMessage();}if(state.game==='guess'&&state.phase==='reveal'){revealPoints=Number.isInteger(p.roundPoints)?p.roundPoints:null;if(mobileRevealGate.ready){renderMobileVerdict(state);window.scheduleGameFit();}}});

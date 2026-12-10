const socket=io();const $=id=>document.getElementById(id);
const sections=['join','waiting','vote','results','finished'];
let room=null,playerId=null,state=null,choiceId=null,questionIndex=-1;
let tenDraft=10,tenEdited=false,tenPending=false;
function tenLabel(n){return n===10?"Toujours un 10 ! 😍":n>=8?"Ça passe largement 😏":n>=6?"On peut négocier 👀":n>=4?"Ça devient compliqué 😬":n>=2?"Gros red flag 🚩":"C’est mort. 💀"}
function refreshTen(){const r=$("tenRange");if(!r)return;r.value=tenDraft;$("tenValue").textContent=tenDraft;$("tenMood").textContent=tenLabel(tenDraft);r.style.setProperty("--rating",tenDraft*10+"%");$("tenConfirm").textContent=choiceId===tenDraft?"✓ Note enregistrée":"VALIDER MA NOTE →";$("tenConfirm").disabled=tenPending||choiceId===tenDraft;}
function renderTen(s,key){const root=$("choices");if(!$("tenRange")){root.innerHTML=`<div class="ten-selector"><div class="ten-score"><output id="tenValue" for="tenRange">10</output><span>/10</span></div><p id="tenMood" class="ten-mood"></p><input id="tenRange" class="ten-range" type="range" min="0" max="10" step="1" value="10" aria-label="Ta note sur 10"><div class="ten-scale"><span>0 · Éliminatoire</span><span>5</span><span>10 · Toujours parfait</span></div><button type="button" class="btn primary full" id="tenConfirm">VALIDER MA NOTE →</button></div>`;$("tenRange").oninput=e=>{tenEdited=true;tenDraft=Number(e.target.value);refreshTen()};}
 const submit=value=>{if(tenPending)return;tenPending=true;refreshTen();socket.emit("player:vote",{targetId:value,stage:s.stage,index:s.index},reply=>{if(questionIndex!==key)return;tenPending=false;if(reply?.ok){choiceId=value;$("votedMessage").textContent="✓ Choix enregistré !";}else error(reply?.error||"Erreur de connexion.");refreshTen()})};$("tenConfirm").onclick=()=>submit(tenDraft);refreshTen();}

function show(id){for(const section of sections)$(section).classList.toggle('hidden',section!==id);window.fitGame(id,['vote','results','finished','waiting'].includes(id))}
function error(message){$('error').textContent=message;$('error').classList.remove('hidden');setTimeout(()=>$('error').classList.add('hidden'),5000)}
function action(event,data,done=()=>{}){socket.emit(event,data,reply=>{if(!reply?.ok)error(reply?.error||'Erreur de connexion.');else done(reply)})}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
$('roomCode').value=new URLSearchParams(location.search).get('code')||'';
$('playerName').value=localStorage.getItem('qelp-last-name')||'';
const avatars=["😈", "🤠", "🤩", "🤡", "😶‍🌫️", "🐷", "🐼", "🐹", "🦄", "🐯", "🥂", "🍸", "🍺", "🍷", "🍹", "🍙", "🥖", "🍣", "🍕", "🍔", "👑", "💍", "🪩", "💎", "💄", "🀄", "🧧", "🏮", "🪭", "🐉"];
let avatar=localStorage.getItem('alex-avatar');if(!avatars.includes(avatar))avatar=avatars[0];
let taken=new Map();
function renderAvatars(){
 if(taken.has(avatar))avatar=avatars.find(a=>!taken.has(a))||null;
 for(const b of $('avatarPicker').children){
  const owner=taken.get(b.dataset.avatar);b.disabled=!!owner;
  b.classList.toggle('selected',!owner&&b.dataset.avatar===avatar);
  b.setAttribute('aria-pressed',String(!owner&&b.dataset.avatar===avatar));
  b.setAttribute('aria-label',owner?'Icône '+b.dataset.avatar+' prise par '+owner:'Icône '+b.dataset.avatar);
  b.lastElementChild.textContent=owner?'🔒 '+owner:'';
 }
}
for(const icon of avatars){const b=document.createElement('button');b.type='button';b.className='avatar-option';b.dataset.avatar=icon;const emoji=document.createElement('span');emoji.textContent=icon;const owner=document.createElement('span');owner.className='avatar-owner';b.append(emoji,owner);b.onclick=()=>{avatar=icon;localStorage.setItem('alex-avatar',icon);renderAvatars()};$('avatarPicker').append(b)}renderAvatars();
function applyAvailability(data){if(data?.code!==$('roomCode').value.trim())return;taken=new Map(data.taken.map(p=>[p.avatar,p.name]));renderAvatars();}
function watchAvatars(){taken.clear();renderAvatars();socket.emit('avatars:watch',{code:$('roomCode').value.trim()},applyAvailability);}
$('roomCode').addEventListener('input',watchAvatars);
socket.on('avatars:state',applyAvailability);
function join(){const code=$('roomCode').value.trim(),name=$('playerName').value.trim();const saved=JSON.parse(localStorage.getItem('qelp-player')||'null');action('player:join',{code,name,avatar,playerId:saved?.code===code?saved.playerId:null},data=>{room=data.code;playerId=data.playerId;localStorage.setItem('qelp-player',JSON.stringify({code:room,playerId,name:data.name,avatar:data.avatar}));localStorage.setItem('qelp-last-name',data.name);history.replaceState(null,'',`/play?code=${room}`)})}
$('joinBtn').onclick=join;
$('playerName').addEventListener('keydown',e=>{if(e.key==='Enter')join()});
socket.on('connect',()=>{watchAvatars();const saved=JSON.parse(localStorage.getItem('qelp-player')||'null');const code=new URLSearchParams(location.search).get('code');if(saved&&(!code||code===saved.code)){action('player:join',saved,data=>{room=data.code;playerId=data.playerId})}});
function tick(){if(state?.phase==='voting')$('mobileTimer').textContent=Math.max(0,Math.ceil((state.deadline-Date.now())/1000))}setInterval(tick,250);
socket.on('room:state',s=>{
 if(!room||s.code!==room)return;state=s;document.body.dataset.game=s.game;$('teamName').textContent=s.teamName||'La team du soir !';$('teamName').classList.remove('hidden');
 if(s.phase==='lobby'){choiceId=null;questionIndex=-1;
  show('waiting');$('waitingAvatar').textContent=s.players.find(p=>p.id===playerId)?.avatar||avatar;$('waitingCode').textContent=s.code;$('waitingPlayers').textContent=`${s.players.length} joueur${s.players.length>1?'s':''} dans la salle`;
 }else if(s.phase==='voting'){
  show('vote');$('mobileIndex').textContent=`QUESTION ${s.index+1} / ${s.total}`;$('mobileQuestion').textContent=s.question;
  const key=s.game+':'+s.index+':'+s.stage;
  if(questionIndex!==key){choiceId=null;questionIndex=key;tenDraft=10;tenEdited=false;tenPending=false;$("choices").innerHTML="";}
  $('mobileQuestion').textContent=(s.game==='ten'?'C’est un 10 mais… ':'')+s.question;
  $('choicePrompt').textContent=s.game==='most'?'Choisis une personne 👇':s.game==='ten'?'C’est combien maintenant ?':s.stage==='answer'?'Est-ce ton cas ? (réponse privée)':'Combien ont répondu OUI, toi compris ?';
  const options=s.game==='most'?s.players.map(p=>[p.id,(p.avatar||'😎')+' '+p.name]):s.game==='ten'?Array.from({length:11},(_,i)=>[i,String(i)]):s.stage==='answer'?[['yes','Oui'],['no','Non'],['skip','Passer']]:Array.from({length:s.eligible+1},(_,i)=>[i,String(i)]);
  if(s.game==='ten'){renderTen(s,key);}else{
  $('choices').innerHTML='';
  for(const [id,label] of options){const btn=document.createElement('button');btn.className='choice'+(choiceId===id?' selected':'');btn.textContent=label;btn.onclick=()=>{action('player:vote',{targetId:id,stage:s.stage,index:s.index},()=>{if(questionIndex!==key)return;choiceId=id;for(const b of $('choices').children)b.classList.toggle('selected',b.dataset.id===String(id));$('votedMessage').textContent='✓ Choix enregistré !'})};btn.dataset.id=String(id);$('choices').append(btn)}
  }
  $('votedMessage').textContent=choiceId!==null?'✓ Choix enregistré !':'';tick();
 }else if(s.phase==='reveal'){
  show('results');if(s.game==='ten'){$('mobileWinner').textContent=s.summary.average===null?'Aucune note':s.summary.average.toFixed(1).replace('.',',')+' / 10';}else if(s.game==='guess'){$('mobileWinner').textContent=s.summary.yes+' OUI sur '+(s.summary.yes+s.summary.no)+' réponses';}else{const max=Math.max(0,...s.results.map(r=>r.votes));$('mobileWinner').textContent=s.results.filter(r=>r.votes===max&&max>0).map(r=>r.name).join(' & ')||'Personne !';}
 }else if(s.phase==='finished')show('finished');
 window.scheduleGameFit();
});

socket.on('room:closed',data=>{room=null;playerId=null;state=null;choiceId=null;questionIndex=-1;$('teamName').classList.add('hidden');localStorage.removeItem('qelp-player');show('join');watchAvatars();error(data?.message||'Cette soirée est terminée. Rejoins une nouvelle salle.');});

socket.on('player:private',p=>{if(!state||p.index!==state.index||p.stage!==state.stage)return;if(state.phase==='voting'){choiceId=p.choice;if(state.game==='ten'){if(!tenEdited&&Number.isInteger(p.choice))tenDraft=p.choice;refreshTen();}else for(const b of $('choices').children)b.classList.toggle('selected',p.choice!==null&&b.dataset.id===String(p.choice));$('votedMessage').textContent=p.choice!==null?'✓ Choix enregistré !':'';}if(state.game==='guess'&&state.phase==='reveal')$('mobileWinner').textContent=state.summary.yes+' OUI — '+p.points+' pts cumulés';});

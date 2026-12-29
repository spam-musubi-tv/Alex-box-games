/* Private lobby proposals: shared moderation UI for desktop and remote. */
(function(root){
 'use strict';
 const names={most:'Le Coupable idéal',ten:'Le Détail qui tue',guess:'Les Aveux'};
 const prefixes={most:'Qui est le plus susceptible de ',guess:'J’ai déjà ',ten:''};
 const key=q=>q.normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('fr');
 const icons={
  edit:'<path d="M12 20h9M4 20l1-5L16 4l4 4L9 19l-5 1zM14 6l4 4"/>',
  reject:'<path d="m6 6 12 12M18 6 6 18"/>',
  accept:'<path d="m5 12 4 4L19 6"/>'
 };
 const icon=(name)=>'<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">'+icons[name]+'</svg>';
 const gameMark=game=>'<svg viewBox="0 0 120 100" aria-hidden="true" focusable="false"><use href="/art/game-icons.svg?v=1.2.27#game-icon-'+game+'"></use></svg>';
 const accepted=s=>s?.entries?.filter(q=>q.status==='accepted')||[];
 const pending=s=>s?.entries?.filter(q=>q.status==='pending')||[];
 const counts=s=>({total:s?.entries?.length||0,accepted:accepted(s).length,pending:pending(s).length});
 const plural=(n,one,many)=>n+' '+(n===1?one:many);
 const close=d=>{if(d.open)d.close()};
 function option({mobile=false, snapshot, enabled, disabled=false, onToggle, onManage}){
  const node=document.createElement('div');node.className=mobile?'team-remote-option':'team-lobby-option';
  node.innerHTML='<label class="team-option-toggle"><input type="checkbox"><span><strong>Questions de la team</strong>'+(mobile?'':'<small>Autoriser les joueurs à proposer leurs questions.</small>')+'</span></label><div class="team-option-actions"><span class="team-option-count"></span><button type="button" class="btn secondary team-manage">Gérer</button></div>';
  const {total,accepted:valid}=counts(snapshot),input=node.querySelector('input'),actions=node.querySelector('.team-option-actions');
  input.checked=!!enabled;input.disabled=disabled;
  node.querySelector('.team-option-count').textContent=plural(total,'proposition','propositions')+' · '+plural(valid,'validée','validées');
  actions.hidden=!enabled&&!total;
  const manage=node.querySelector('button');manage.disabled=disabled||!snapshot;manage.onclick=onManage;
  input.onchange=()=>{const value=input.checked;input.checked=!!enabled;onToggle(value);};
  return node;
 }
 function mobileDialog(id){
  const dialog=document.createElement('dialog');dialog.id=id;dialog.className='team-mobile-dialog';
  const brand=document.querySelector('.phone > .brand');
  if(brand)dialog.append(brand.cloneNode(true));
  document.body.append(dialog);return dialog;
 }
 function moderator({mobile=false,request}){
  const d=mobile?mobileDialog('remoteQuestionManage'):document.createElement('dialog');
  if(!mobile){d.id='teamQuestionManage';d.className='team-name-dialog team-desktop-manager';document.body.append(d);}
  d.setAttribute('aria-labelledby',d.id+'Title');
  const content=document.createElement('div');content.className='team-manager-content';
  content.innerHTML=(mobile?'<button type="button" class="team-manager-back">← Télécommande</button>':'')+
   '<h2 id="'+d.id+'Title" class="team-manager-title"><span>Questions</span> <em>de la team.</em></h2>'+
   '<div class="team-manager-game"></div><div class="team-manager-count"><span></span><strong></strong></div>'+
   '<div class="team-pending-list"></div><details class="team-approved-details" hidden><summary>Questions validées</summary><div class="team-approved-list"></div></details>'+
   '<p class="team-moderation-status" role="status" hidden></p>'+
   (mobile?'<p class="team-manager-footnote">Les propositions ne s’affichent pas sur le grand écran.</p>':'<div class="team-manager-footer"><button type="button" class="btn primary">Retour au lobby</button></div>');
  d.append(content);
  content.querySelector(mobile?'.team-manager-back':'.team-manager-footer button').onclick=()=>close(d);
  let snapshot=null,editing=null,busy=false,signature=null,status='';
  const approvedDetails=content.querySelector('.team-approved-details');
  function setStatus(message){status=message||'';const el=content.querySelector('.team-moderation-status');el.hidden=!status;el.textContent=status;}
  function send(q,action,text){
   if(busy||!snapshot||snapshot.phase!=='lobby')return;
   const code=snapshot.code,game=snapshot.game;busy=true;setStatus('');render(true);
   request('team:review',{game,id:q.id,revision:q.revision,action,...(action==='edit'?{text}:{})},(err,r)=>{
    if(!snapshot||snapshot.code!==code||snapshot.game!==game)return;
    busy=false;
    if(err||!r?.ok){setStatus(r?.error||'Connexion interrompue. Réessaie.');}
    else if(action==='edit'){editing=null;}
    render(true);
   });
  }
  function actionButton(kind,label,fn){
   const b=document.createElement('button');b.type='button';b.className='team-icon-action '+kind;
   b.setAttribute('aria-label',label);b.title=label;b.innerHTML=icon(kind);b.disabled=busy;b.onclick=fn;return b;
  }
  function row(q){
   const card=document.createElement('article');card.className='team-proposal-row';card.dataset.id=q.id;
   const actions=document.createElement('div');actions.className='team-proposal-actions';
   if(editing?.id===q.id){
    card.classList.add('is-editing');
    const input=document.createElement('textarea');input.maxLength=180;input.value=editing.text;input.setAttribute('aria-label','Modifier la question');input.disabled=busy;
    input.oninput=()=>{editing.text=input.value;};card.append(input);
    actions.append(actionButton('reject','Annuler la modification',()=>{editing=null;setStatus('');render(true);}),actionButton('accept','Enregistrer la modification',()=>send(q,'edit',editing.text)));
   }else{
    const p=document.createElement('p');p.textContent=q.text;card.append(p);
    actions.append(actionButton('edit','Modifier',()=>{editing={id:q.id,revision:q.revision,text:q.text};setStatus('');render(true);card.parentElement?.querySelector('textarea')?.focus();content.querySelector('textarea')?.focus();}),
     actionButton('reject','Refuser',()=>send(q,'reject')));
    if(q.status==='pending')actions.append(actionButton('accept','Valider',()=>send(q,'accept')));
   }
   card.append(actions);return card;
  }
  function render(force=false){
   if(!snapshot)return;
   const sig=JSON.stringify([snapshot,editing?.id,editing?.revision,busy]);
   if(!force&&sig===signature)return;signature=sig;
   const pp=pending(snapshot),aa=accepted(snapshot),game=snapshot.game;
   content.querySelector('.team-manager-game').innerHTML=gameMark(game)+names[game];
   content.querySelector('.team-manager-count span').textContent=plural(pp.length,'à vérifier','à vérifier');
   content.querySelector('.team-manager-count strong').textContent=plural(aa.length,'validée','validées');
   const pendingList=content.querySelector('.team-pending-list');
   pendingList.replaceChildren(...pp.map(row));
   if(!pp.length){const p=document.createElement('p');p.className='team-empty';p.textContent='Aucune proposition à vérifier.';pendingList.append(p);}
   approvedDetails.hidden=!aa.length;
   content.querySelector('.team-approved-list').replaceChildren(...aa.map(row));
  }
  function sync(next){
   if(!next||next.phase!=='lobby'){close(d);snapshot=next;editing=null;busy=false;signature=null;return;}
   if(!snapshot||next.code!==snapshot.code||next.game!==snapshot.game){editing=null;busy=false;signature=null;setStatus('');approvedDetails.open=false;}
   else if(editing&&!next.entries.some(q=>q.id===editing.id&&q.revision===editing.revision&&q.status!=='rejected')){
    if(!busy)setStatus('Cette proposition a été modifiée sur un autre appareil.');editing=null;
   }
   snapshot=next;render();
  }
  d.addEventListener('close',()=>{editing=null;setStatus('');signature=null;});
  return {dialog:d,sync,open(){if(snapshot?.phase==='lobby'&&!d.open){render(true);d.showModal();}},close:()=>close(d)};
 }
 function participant({request}){
  const d=mobileDialog('teamQuestionForm');d.setAttribute('aria-labelledby','teamFormTitle');
  const content=document.createElement('div');content.className='team-form-content';
  content.innerHTML='<button class="team-form-return" type="button">← Retour au lobby</button><h2 id="teamFormTitle" class="team-form-title">Propose une <em>question.</em></h2><div class="team-form-game"></div><div class="team-form-entry"><div class="team-form-rating" hidden><label for="teamRating">Note de départ</label><div class="team-rating-row"><span>C’est un</span><select id="teamRating" aria-label="Note de départ sur 10"></select><span>mais…</span></div></div><label for="teamProposal">Ta question</label><textarea id="teamProposal" maxlength="180"></textarea><div class="team-form-meta"><span id="proposalCount"></span><span id="proposalLength"></span></div></div><button class="btn primary team-send" type="button">Envoyer ma question</button><p class="team-form-info">L’animateur valide les propositions.<br>Ton nom ne sera pas affiché en jeu.</p><p class="team-form-status" role="status" hidden></p>';
  d.append(content);content.querySelector('.team-form-return').onclick=()=>close(d);
  const rating=content.querySelector('#teamRating'),area=content.querySelector('#teamProposal'),send=content.querySelector('.team-send'),message=content.querySelector('.team-form-status');
  for(let n=0;n<=10;n++){const opt=document.createElement('option');opt.value=String(n);opt.textContent=String(n);rating.append(opt);}rating.value='10';
  let snapshot=null,busy=false,drafts={},currentCode=null;
  const available=()=>snapshot?.phase==='lobby'&&snapshot.enabled;
  const canSend=()=>available()&&!snapshot.full&&snapshot.count<snapshot.limit&&!busy;
  function showMessage(text){message.textContent=text;message.hidden=!text;}
  function prefixLength(){return snapshot?.game==='ten'?('C’est un '+rating.value+' mais ').length:0;}
  function render(){
   if(!snapshot)return;
   const game=snapshot.game,ten=game==='ten';
   content.querySelector('.team-form-game').innerHTML=gameMark(game)+names[game];
   content.querySelector('.team-form-rating').hidden=!ten;
   area.placeholder=ten?'… il ne répond jamais aux messages.':prefixes[game].trim()+'…';
   area.maxLength=180-prefixLength();
   content.querySelector('#proposalCount').textContent=snapshot.count+' / '+snapshot.limit+' proposées';
   content.querySelector('#proposalLength').textContent=(area.value.length+prefixLength())+' / 180';
   const text=area.value.trim(),valid=ten?text.length>=3:game==='most'?/^qui\s+\S/i.test(text)&&text!==prefixes.most.trim():/^j['’]ai\s+déjà\s+\S/i.test(text);
   area.disabled=!canSend();rating.disabled=!canSend();
   send.disabled=!canSend()||!valid||text.length>area.maxLength;
   if(snapshot.full||snapshot.count>=snapshot.limit)showMessage('Limite de propositions atteinte.');
  }
  const storeDraft=()=>{if(snapshot)drafts[snapshot.game]={text:area.value,rating:rating.value};};
  area.oninput=()=>{storeDraft();showMessage('');render();};
  rating.onchange=()=>{storeDraft();render();};
  send.onclick=()=>{
   if(send.disabled||!canSend())return;
   const {code,game}=snapshot,text=area.value;busy=true;showMessage('');render();
   request('team:submit',{game,text,...(game==='ten'?{rating:Number(rating.value)}:{})},(err,r)=>{
    if(!snapshot||snapshot.code!==code||snapshot.game!==game)return;
    busy=false;
    if(err||!r?.ok)showMessage(r?.error||'Connexion interrompue. Réessaie.');
    else{area.value=prefixes[game];storeDraft();showMessage('Question envoyée !');}
    render();
   });
  };
  return {dialog:d,sync(next){
   if(!next){close(d);snapshot=null;busy=false;drafts={};currentCode=null;return;}
   const changed=!snapshot||next.code!==snapshot.code||next.game!==snapshot.game;
   if(next.code!==currentCode){drafts={};currentCode=next.code;}
   if(changed){busy=false;showMessage('');const draft=drafts[next.game];area.value=draft?.text??prefixes[next.game];rating.value=draft?.rating??'10';}
   snapshot=next;if(!available())close(d);render();
  },open(){if(available()&&!d.open){render();d.showModal();}},close:()=>close(d)};
 }
 root.TeamQuestions={option,moderator,participant,counts,accepted,key,names};
})(window);

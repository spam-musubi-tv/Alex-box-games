/* One locally rendered, shareable PNG. No upload, canvas uses existing game assets. */
(function(root){
 'use strict';
 const W=1080,H=1350;
 const C={ink:'#1D1B19',cream:'#F2E6D2',lime:'#DDF53B',red:'#FC4C31',line:'#81796B'};
 const G={most:'QUI EST LE PLUS…',guess:'COMBIEN PARMI NOUS ?',ten:'C’EST UN 10 MAIS…'};
 const keys=['😈','🤠','🤩','🤡','😶‍🌫️','🐷','🐼','🐹','🦄','🐯','🥂','🍸','🍺','🍷','🍹','🍙','🥖','🍣','🍕','🍔','👑','💍','🪩','💎','💄','🀄','🧧','🏮','🪭','🐉'];
 const upper=v=>String(v??'').toLocaleUpperCase('fr-FR');
 const scoreUnit=(game,n)=>game==='guess'?(n===1?'POINT':'POINTS'):(n===1?'VOTE':'VOTES');
 const mark=n=>Number.isFinite(n)?n.toFixed(1).replace('.',','):'—';
 function plan(data){
  const top=(data.top||[]).slice(0,5),leaders=top.filter(p=>p.rank===1),rest=top.filter(p=>p.rank!==1);
  return {top,leaders,rest,grid:rest.length===4,firstCount:data.firstCount||leaders.length,recap:data.game==='ten'};
 }
 function renderPoster(canvas,data,atlas){
  canvas.width=W;canvas.height=H;
  const g=canvas.getContext('2d');
  if(!g)throw Error('Canvas indisponible');
  const p=plan(data);
  const fonts={poster:'"Bebas Club", Impact, sans-serif',italic:'"Barlow Club", "Arial Narrow", sans-serif',dm:'"DM Sans", sans-serif'};
  const rect=(x,y,w,h,color)=>{g.fillStyle=color;g.fillRect(x,y,w,h)};
  const rule=(x,y,x2,y2,color=C.line)=>{g.strokeStyle=color;g.lineWidth=1.3;g.beginPath();g.moveTo(x,y);g.lineTo(x2,y2);g.stroke()};
  function type(value,x,y,size,color=C.cream,face='poster',align='left',max=Infinity){
   const valueText=String(value??'');let n=size;
   const set=()=>{g.font=(face==='italic'?'italic 700 ':face==='dm'?'700 ':'')+n+'px '+fonts[face];};
   set();
   const width=g.measureText(valueText).width;
   if(width>max){n=Math.max(12,Math.floor(size*max/width));set();}
   g.fillStyle=color;g.textAlign=align;g.textBaseline='alphabetic';g.fillText(valueText,x,y,max===Infinity?undefined:max);
  }
  function wrapped(value,x,y,maxWidth,size,maxLines=2,color=C.cream){
   g.font='700 '+size+'px '+fonts.dm;const words=String(value??'').split(/\s+/).filter(Boolean);let lines=[],line='';
   for(const word of words){
    const next=line?line+' '+word:word;
    if(g.measureText(next).width>maxWidth&&line){lines.push(line);line=word;}else line=next;
   }
   if(line)lines.push(line);
   if(lines.length>maxLines){lines=lines.slice(0,maxLines);let last=lines[maxLines-1];while(last.length>2&&g.measureText(last+'…').width>maxWidth)last=last.slice(0,-1);lines[maxLines-1]=last+'…';}
   lines.forEach((v,i)=>type(v,x,y+i*(size+8),size,color,'dm','left',maxWidth));
  }
  function polygon(points,color){g.fillStyle=color;g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fill();}
  function eye(x,y,scale){
   g.save();g.translate(x,y);g.scale(scale,scale);rect(0,0,64,64,C.red);
   g.fillStyle=C.ink;g.beginPath();g.moveTo(7,32);g.quadraticCurveTo(32,5,57,32);g.quadraticCurveTo(32,55,7,32);g.fill();
   g.fillStyle=C.cream;g.beginPath();g.ellipse(32,31,19,10,0,0,Math.PI*2);g.fill();
   g.fillStyle=C.ink;g.beginPath();g.ellipse(39,31,9,10,0,0,Math.PI*2);g.fill();g.restore();
  }
  function avatar(key,x,y,w,angle){
   const idx=Math.max(0,keys.indexOf(key));g.save();g.translate(x+w/2,y+w/2);g.rotate(angle*Math.PI/180);
   rect(-w/2+6,-w/2+7,w,w,C.ink);rect(-w/2,-w/2,w,w,C.cream);
   g.strokeStyle=C.ink;g.lineWidth=2;g.strokeRect(-w/2+6,-w/2+6,w-12,w-12);
   const tw=(atlas.naturalWidth||atlas.width)/5,th=(atlas.naturalHeight||atlas.height)/6;
   g.drawImage(atlas,idx%5*tw,Math.floor(idx/5)*th,tw,th,-w*.41,-w*.41,w*.82,w*.82);g.restore();
  }
  function paper(y1,y2){
   const points=[[-30,y1+42],[1116,y1],[1110,y2-36],[-26,y2]];
   polygon(points,C.red);
   g.save();g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.clip();
   g.fillStyle='rgba(29,27,25,.085)';for(let y=y1;y<y2;y+=9)for(let x=0;x<W;x+=8)g.fillRect(x+(y%3),y,1,1);
   g.restore();
  }
  function band(y,title,val,label){
   g.save();g.translate(540,y+76);g.rotate(-3*Math.PI/180);g.translate(-540,-y-76);
   rect(48,y+9,985,152,C.ink);rect(43,y,985,152,C.lime);
   type(title,68,y+125,146,C.ink,'poster','left',665);
   type(val,992,y+103,108,C.ink,'poster','right',240);
   type(label,989,y+131,22,C.ink,'dm','right',240);g.restore();
  }
  // Brand and heading.
  rect(0,0,W,H,C.ink);g.fillStyle='rgba(242,230,210,.085)';
  for(let y=2;y<H;y+=7)for(let x=2;x<W;x+=7)g.fillRect(x,y,1,1);
  g.save();g.translate(60,43);g.rotate(-1.5*Math.PI/180);g.scale(1.05,1.05);
  type('THE',0,21,24);type('ALEX B',36,36,44,C.cream,'poster','left',87);eye(124,5,.48125);type('X',155,36,44);
  g.save();g.translate(179,1);g.rotate(-2.5*Math.PI/180);rect(0,0,96,42,C.red);type('GAMES',6,35,44,C.ink,'poster','left',84);g.restore();g.restore();
  let date='';
  try{date=new Intl.DateTimeFormat('fr-FR',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'Europe/Paris'}).format(new Date(data.finishedAt)).replace(/\//g,'.');}catch{}
  type(date,1017,68,23,C.cream,'dm','right');
  type(G[data.game]||'THE ALEX BOX GAMES',61,124,23,C.lime,'dm','left',960);
  type(upper(data.teamName||'La team du soir !'),54,225,119,C.cream,'poster','left',966);
  let foot=1153;
  if(p.recap){
   const r=data.recap||{},has=Number.isFinite(r.average);
   paper(255,846);
   type('MOYENNE GÉNÉRALE',61,342,26,C.ink,'dm');
   type(mark(r.average),48,660,345,C.ink,'poster','left',745);if(has)type('/ 10',1010,620,78,C.ink,'poster','right',215);
   band(677,has?'LE BILAN.':'AUCUNE NOTE',String(r.rounds||0),'QUESTION'+((r.rounds||0)===1?'':'S')+' NOTÉE'+((r.rounds||0)===1?'':'S'));
   const best=r.best,worst=r.worst,same=best&&worst&&best.index===worst.index;
   if(best){
    const cards=same?[{x:60,w:960,label:r.rounds===1?'QUESTION NOTÉE':'MÊME MOYENNE',row:best}]:[{x:60,w:465,label:'MEILLEURE NOTE',row:best},{x:565,w:455,label:'PIRE NOTE',row:worst}];
    cards.forEach(({x,w,label,row})=>{if(!row)return;type(label,x,886,22,C.lime,'dm','left',w);type(mark(row.average)+'/10',x,969,70,C.cream,'poster','left',w);wrapped(row.question,x,1006,w,23,3);});
   }else{type('Aucune note enregistrée.',60,950,39,C.cream,'italic','left',960);}
  }else if(p.leaders.length===1){
   const first=p.leaders[0],n=p.rest.length;
   const by=n===0?910:677;
   paper(255,n===0?1078:846);
   type(data.game==='guess'?'MEILLEURE ESTIMATION':'LA PERSONNE LA PLUS DÉSIGNÉE',61,342,26,C.ink,'dm','left',960);
   type('01',35,by+29,n===0?590:485,C.ink,'poster','left',575);
   avatar(first.avatar,621,n===0?452:352,315,9);
   band(by,upper(first.name),String(first.score),scoreUnit(data.game,first.score));
  }else if(p.leaders.length>1){
   // A shared first place is never visually turned into a single winner.
   const n=p.leaders.length,rest=p.rest.length,by=rest===0?900:677;
   paper(255,rest===0?1068:846);
   type('01',45,425,159,C.ink);
   type('PREMIÈRE PLACE PARTAGÉE',246,369,29,C.ink,'dm','left',765);
   type(p.firstCount+' EX ÆQUO',246,421,48,C.ink,'poster','left',765);
   const size=n<=2?162:n===3?146:118,cell=960/n,cy=rest===0?500:439;
   p.leaders.forEach((player,i)=>{
    const x=60+i*cell,mid=x+cell/2;
    avatar(player.avatar,mid-size/2,cy,size,i%2?5:-5);
    type(upper(player.name),mid,cy+size+39,n<=2?44:34,C.ink,'italic','center',cell-18);
   });
   band(by,'EX ÆQUO',String(p.leaders[0].score),scoreUnit(data.game,p.leaders[0].score));
  }else{
   paper(255,846);type('PARTIE TERMINÉE.',60,545,115,C.ink,'poster','left',960);
  }
  const rest=p.rest;
  function runner(player,x,y,w,compact){
   const rank=String(player.rank).padStart(2,'0'),accent=player.rank===3?C.red:C.cream;
   const rr=compact?75:94,av=compact?63:84,rx=x;
   type(rank,rx,y+(compact?66:81),rr,accent,'poster','left',105);
   avatar(player.avatar,x+(compact?94:108),y+5,av,player.rank%2?5:-5);
   const nameX=x+(compact?176:205),nameW=w-(nameX-x)-155;
   type(upper(player.name),nameX,y+(compact?50:58),compact?42:48,C.cream,'italic','left',Math.max(100,nameW));
   const score=String(player.score),right=x+w-4;
   type(score,right,y+(compact?49:53),compact?49:57,accent,'poster','right',140);
   type(scoreUnit(data.game,player.score),right,y+(compact?70:79),17,C.cream,'dm','right',145);
  }
  function gridRunner(player,x,y,w){
   const accent=player.rank===3?C.red:C.cream;
   type(String(player.rank).padStart(2,'0'),x,y+81,94,accent,'poster','left',98);
   avatar(player.avatar,x+108,y+5,84,player.rank%2?5:-5);
   type(upper(player.name),x+205,y+48,48,C.cream,'italic','left',w-211);
   const score=String(player.score);
   type(score,x+205,y+86,43,accent,'poster','left',122);
   g.font='43px '+fonts.poster;
   const sx=x+205+Math.min(122,g.measureText(score).width)+10;
   type(scoreUnit(data.game,player.score),sx,y+85,16,C.cream,'dm','left',Math.max(35,x+w-sx));
  }
  if(rest.length===4){
   rest.forEach((row,i)=>gridRunner(row,i%2?565:60,870+Math.floor(i/2)*140,455));
   rule(61,993,1019,993);rule(540,866,540,1128);
  }else if(rest.length){
   // Use the entire available width; no empty rank slots.
   const gap=rest.length===3?83:rest.length===2?145:0,start=rest.length===1?955:rest.length===2?870:862;
   rest.forEach((row,i)=>{const y=start+i*gap;runner(row,60,y,960,rest.length===3);if(i<rest.length-1)rule(61,y+gap-5,1019,y+gap-5);});
  }
  if(data.omittedTies>0){
   type(data.omittedTies+' AUTRE'+(data.omittedTies>1?'S':'')+' EX ÆQUO AU MÊME RANG',60,1140,16,C.cream,'dm','left',960);
  }
  rule(61,foot,1019,foot);
  type((data.total||0)+' QUESTION'+(data.total===1?'':'S')+' · '+(data.playerCount||0)+' JOUEUR'+(data.playerCount===1?'':'S'),62,1202,22,C.cream,'dm','left',960);
  type('EN TOUTE MAUVAISE FOI.',59,1274,48,C.cream,'italic','left',860);
  eye(961,1218,.9);
  return canvas;
 }
 if(typeof module!=='undefined'&&module.exports){module.exports={plan,renderPoster};return;}
 if(!root.document)return;
 const doc=root.document;
 const button=doc.getElementById('souvenirBtn'),remoteButton=doc.getElementById('remoteSouvenirBtn');
 if(!button&&!remoteButton)return;
 const dialog=doc.createElement('dialog');dialog.id='souvenirDialog';dialog.setAttribute('aria-labelledby','souvenirTitle');
 dialog.innerHTML='<button class="souvenir-close" type="button" aria-label="Fermer">×</button><div class="souvenir-inner"><div class="souvenir-visual"><img id="souvenirPoster" alt="Carte souvenir de la partie" hidden></div><div class="souvenir-copy"><h2 id="souvenirTitle">CARTE<br><span>SOUVENIR.</span></h2><p class="souvenir-meta">PNG · 1080 × 1350</p><div class="souvenir-buttons"><button type="button" class="btn primary" id="sharePoster" disabled>Partager l’affiche</button><button type="button" class="btn secondary" id="downloadPoster" disabled>Télécharger le PNG</button></div><p class="souvenir-status" id="souvenirStatus" role="status"></p></div></div>';
 doc.body.append(dialog);
 const img=dialog.querySelector('#souvenirPoster'),share=dialog.querySelector('#sharePoster'),downloadBtn=dialog.querySelector('#downloadPoster'),status=dialog.querySelector('#souvenirStatus');
 let current=null,currentKey='',cached=null,active=null,objectURL=null,generation=0,assetsPromise=null;
 function assets(){
  if(!assetsPromise)assetsPromise=Promise.all([
   new Promise((resolve,reject)=>{const atlas=new Image();atlas.onload=()=>resolve(atlas);atlas.onerror=()=>reject(Error('Avatars indisponibles'));atlas.src='/art/player-avatars.webp';}),
   doc.fonts?Promise.all([doc.fonts.load('119px "Bebas Club"'),doc.fonts.load('italic 700 48px "Barlow Club"'),doc.fonts.load('700 23px "DM Sans"')]):Promise.resolve()
  ]).then(([atlas])=>atlas).catch(e=>{assetsPromise=null;throw e;});
  return assetsPromise;
 }
 function blobOf(canvas){return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Export PNG impossible')),'image/png'));}
 function update(s){
  const next=s&&s.phase==='finished'&&s.souvenir?s.souvenir:null;
  const key=next?JSON.stringify(next):'';
  if(key===currentKey)return;
  current=next;currentKey=key;cached=null;
  if(button)button.hidden=!next;
  if(remoteButton)remoteButton.hidden=!next;
  root.scheduleGameFit?.();
 }
 function releaseURL(){if(objectURL){URL.revokeObjectURL(objectURL);objectURL=null;}}
 async function open(){
  if(!current)return;
  const data=current,key=currentKey,gen=++generation;
  active=null;share.disabled=true;downloadBtn.disabled=true;status.textContent='Préparation de l’affiche…';img.hidden=true;
  if(!dialog.open)dialog.showModal();
  try{
   let file=cached?.key===key?cached:null;
   if(!file){
    const atlas=await assets();
    const canvas=doc.createElement('canvas');renderPoster(canvas,data,atlas);
    const blob=await blobOf(canvas);
    const safe=String(data.teamName||'soiree').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,70)||'soiree';
    file={key,blob,name:'The-Alex-Box-Games-'+safe+'.png'};
    if(currentKey===key)cached=file;
   }
   if(gen!==generation||!dialog.open)return;
   active=file;releaseURL();objectURL=URL.createObjectURL(file.blob);img.src=objectURL;img.hidden=false;
   share.disabled=false;downloadBtn.disabled=false;status.textContent='';
  }catch(e){if(gen===generation&&dialog.open)status.textContent='Impossible de créer l’affiche. Ferme et réessaie.';}
 }
 function download(){if(!active||!objectURL)return;const a=doc.createElement('a');a.href=objectURL;a.download=active.name;doc.body.append(a);a.click();a.remove();}
 if(button)button.addEventListener('click',open);
 if(remoteButton)remoteButton.addEventListener('click',open);
 dialog.querySelector('.souvenir-close').addEventListener('click',()=>dialog.close());
 dialog.addEventListener('click',e=>{if(e.target===dialog){const b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close();}});
 dialog.addEventListener('close',()=>{generation++;active=null;img.hidden=true;img.removeAttribute('src');releaseURL();});
 downloadBtn.addEventListener('click',()=>{download();status.textContent='Affiche téléchargée.';});
 share.addEventListener('click',async()=>{
  if(!active)return;
  try{
   const file=new File([active.blob],active.name,{type:'image/png'});
   if(navigator.share&&navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:'The Alex Box Games — Carte souvenir'});return;}
  }catch(e){if(e.name==='AbortError')return;}
  download();status.textContent='Affiche téléchargée. Tu peux maintenant la joindre à WhatsApp.';
 });
 // Observe the game’s existing socket only after its own state handlers.
 if(typeof socket!=='undefined'){
  if(doc.body.classList.contains('host-page')){
   socket.on('host:state',s=>{if(typeof state!=='undefined'&&state===s)update(s);});
   if(typeof state!=='undefined'&&state)update(state);
  }else{
   socket.on('room:state',s=>{
    if((typeof state!=='undefined'&&state===s)||(typeof remoteState!=='undefined'&&remoteState===s))update(s);
   });
   socket.on('room:closed',()=>update(null));
   if(typeof state!=='undefined'&&state)update(state);else if(typeof remoteState!=='undefined'&&remoteState)update(remoteState);
  }
 }
})(typeof globalThis!=='undefined'?globalThis:this);

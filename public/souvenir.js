/* One locally rendered, shareable PNG. No upload, canvas uses existing game assets. */
(function(root){
 'use strict';
 const W=1080,H=1350;
 const C={ink:'#1D1B19',cream:'#F2E6D2',lime:'#DDF53B',red:'#FC4C31',line:'#756C5F'};
 const G={most:'LE COUPABLE IDÉAL',guess:'LES AVEUX',ten:'LE DÉTAIL QUI TUE'};
 const keys=['😈','🤠','🤩','🤡','😶‍🌫️','🐷','🐼','🐹','🦄','🐯','🥂','🍸','🍺','🍷','🍹','🍙','🥖','🍣','🍕','🍔','👑','💍','🪩','💎','💄','🀄','🧧','🏮','🪭','🐉'];
 const upper=v=>String(v??'').toLocaleUpperCase('fr-FR');
 const scoreUnit=(game,n)=>game==='guess'?(n===1?'POINT':'POINTS'):(n===1?'VOTE':'VOTES');
 const mark=n=>Number.isFinite(n)?n.toFixed(1).replace('.',','):'—';
 const score=(game,n)=>String(n)+' '+scoreUnit(game,n);
 function plan(data){
  const top=(data.top||[]).slice(0,5),leaders=top.filter(p=>p.rank===1),rest=top.filter(p=>p.rank!==1);
  return {top,leaders,rest,grid:rest.length>=2,firstCount:Math.max(leaders.length,data.firstCount||0),recap:data.game==='ten'};
 }
 function gaugeFill(average){
  const value=Number.isFinite(average)?Math.max(0,Math.min(10,Math.round(average*10)/10)):0;
  return Array.from({length:20},(_,i)=>Math.max(0,Math.min(1,value*2-i)));
 }
 function renderPoster(canvas,data,atlas,logoEye,gameIcon){
  canvas.width=W;canvas.height=H;
  const g=canvas.getContext('2d');if(!g)throw Error('Canvas indisponible');
  const p=plan(data),{ink,cream,lime,red,line}=C;
  const fonts={poster:'"Bebas Club", Impact, sans-serif',italic:'"Barlow Club", "Arial Narrow", sans-serif',dm:'"DM Sans", sans-serif'};
  const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)};
  const rule=(x,y,x2,y2,c=line,w=2)=>{g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.moveTo(x,y);g.lineTo(x2,y2);g.stroke()};
  function poly(points,c){g.fillStyle=c;g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fill()}
  function font(face,size){g.font=(face==='italic'?'italic 700 ':face==='dm'?'700 ':'')+size+'px '+fonts[face]}
  function type(value,x,y,size,c=cream,face='poster',align='left',max=Infinity){
   const t=String(value??'');font(face,size);const tw=g.measureText(t).width;
   if(tw>max)font(face,Math.max(12,Math.floor(size*max/tw)));
   g.fillStyle=c;g.textAlign=align;g.textBaseline='alphabetic';g.fillText(t,x,y,max===Infinity?undefined:max);
  }
  // Wrap longer custom questions without changing the note or card layout.
  function wrapped(value,x,y,w,size,maxLines=3,c=ink){
   const words=String(value??'').split(/\s+/).filter(Boolean);
   function linesAt(n){
    font('dm',n);let lines=[],s='';
    for(let word of words){
     if(g.measureText(word).width>w){
      if(s){lines.push(s);s=''}
      while(g.measureText(word).width>w){let j=word.length-1;while(j>1&&g.measureText(word.slice(0,j)).width>w)j--;lines.push(word.slice(0,j));word=word.slice(j)}
      s=word;continue;
     }
     const next=s?s+' '+word:word;if(g.measureText(next).width>w&&s){lines.push(s);s=word}else s=next;
    }
    if(s)lines.push(s);return lines;
   }
   let n=size,lines=linesAt(n);while(lines.length>maxLines&&n>22)lines=linesAt(--n);
   if(lines.length>maxLines){lines=lines.slice(0,maxLines);let last=lines[maxLines-1];font('dm',n);while(last.length>1&&g.measureText(last+'…').width>w)last=last.slice(0,-1);lines[maxLines-1]=last+'…'}
   lines.forEach((s,i)=>type(s,x,y+i*(n+8),n,c,'dm','left',w));
  }
  function texture(c,a,region=[0,0,W,H]){const [x0,y0,w,h]=region;g.save();g.globalAlpha=a;for(let y=y0+2;y<y0+h;y+=8)for(let x=x0+2;x<x0+w;x+=8)rect(x+(y%3),y,1.3,1.3,c);g.restore()}
  function eye(x,y,s){
   if(logoEye){g.drawImage(logoEye,x,y,s,s);return;}
   // The exact artwork in the game's wordmark, as a fallback.
   g.save();g.translate(x,y);g.scale(s/64,s/64);rect(0,0,64,64,red);
   g.fillStyle=ink;g.beginPath();g.moveTo(7,32);g.quadraticCurveTo(32,5,57,32);g.quadraticCurveTo(32,55,7,32);g.fill();
   g.fillStyle=cream;g.beginPath();g.ellipse(32,31,19,10,0,0,Math.PI*2);g.fill();
   g.fillStyle=ink;g.beginPath();g.ellipse(39,31,9,11,0,0,Math.PI*2);g.fill();g.restore();
  }
  function avatar(key,x,y,s,r=0,shadow=false){
   const i=Math.max(0,keys.indexOf(key));g.save();g.translate(x+s/2,y+s/2);g.rotate(r*Math.PI/180);
   if(shadow){g.shadowColor=ink;g.shadowBlur=0;g.shadowOffsetX=8;g.shadowOffsetY=9}
   const sw=(atlas.naturalWidth||atlas.width)/5,sh=(atlas.naturalHeight||atlas.height)/6;
   g.drawImage(atlas,i%5*sw,Math.floor(i/5)*sh,sw,sh,-s/2,-s/2,s,s);g.restore();
  }
  function logo(){g.save();g.translate(57,41);g.rotate(-1.5*Math.PI/180);
   type('THE',0,19,25);type('ALEX B',33,44,55);eye(143,4,43);type('X',187,44,55);
   g.save();g.translate(218,0);g.rotate(-2.5*Math.PI/180);rect(0,0,124,54,red);type('GAMES',7,45,55,ink,'poster','left',110);g.restore();g.restore()}
  let date='';try{date=new Intl.DateTimeFormat('fr-FR',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'Europe/Paris'}).format(new Date(data.finishedAt)).replace(/\//g,'.')}catch{}
  function header(accent,dark=false){
   logo();type(date,1021,76,23,cream,'dm','right');if(!dark)rule(58,111,1022,111);
   // Use the same emblem as the live game. Keep the existing headline baseline
   // and reserve only the space needed for the emblem, not a new header row.
   if(gameIcon){
    const tile=data.game==='most'?red:data.game==='guess'?lime:cream;
    rect(900,130,122,102,tile);
    g.drawImage(gameIcon,904,134,114,95);
   }
   type(G[data.game]||'THE ALEX BOX GAMES',54,221,115,accent,'poster','left',gameIcon?825:970);
   type(upper(data.teamName||'La team du soir !'),60,270,27,dark?ink:cream,'dm','left',960);
  }
  function footer(c=cream){
   rule(59,1210,1021,1210,data.game==='ten'?ink:line);
   const count=data.total||0,players=data.playerCount||0;
   type(count+' QUESTION'+(count===1?'':'S')+'  ·  '+players+' JOUEUR'+(players===1?'':'S'),60,1260,24,c,'dm','left',890);eye(963,1225,58)
  }
  function runner(player,x,y,w){
   const c=data.game==='guess'?lime:cream,sc=data.game==='guess'?lime:red;
   type(String(player.rank).padStart(2,'0'),x,y+79,77,c);
   avatar(player.avatar,x+100,y+2,91,player.rank%2?5:-5);
   type(upper(player.name),x+204,y+43,47,cream,'italic','left',w-210);
   type(score(data.game,player.score),x+204,y+85,39,sc,'poster','left',w-210);
  }
  function runners(){
   const rest=p.rest;
   if(rest.length===1){runner(rest[0],60,946,960)}
   else if(rest.length===2){rest.forEach((v,i)=>runner(v,60+i*497,954,455));rule(540,944,540,1058)}
   else if(rest.length>=3){rest.forEach((v,i)=>runner(v,60+(i%2)*497,905+Math.floor(i/2)*139,455));rule(60,1028,1020,1028);rule(540,895,540,1160)}
   if(data.omittedTies>0){
    const n=data.omittedTies;type('+ '+n+' AUTRE'+(n>1?'S':'')+' EX ÆQUO AU MÊME RANG',60,1187,22,cream,'dm','left',960);
   }
  }
  // Shared first place: each visible leader receives exactly the same treatment.
  function sharedLeaders(x,y,w,h,foreground){
   const n=p.leaders.length,cols=n<=3?n:3,rows=Math.ceil(n/cols),cell=w/cols,rowH=h/rows;
   const size=Math.min(n<=3?224:128,cell-32,rowH-58);
   p.leaders.forEach((player,i)=>{
    const row=Math.floor(i/cols),inRow=Math.min(cols,n-row*cols);
    const mid=x+w/2+(i%cols-(inRow-1)/2)*cell,cy=y+row*rowH+(rowH-size-51)/2;
    avatar(player.avatar,mid-size/2,cy,size,i%2?5:-5);
    type(upper(player.name),mid,cy+size+39,n<=3?40:32,foreground,'italic','center',cell-18);
   });
  }
  function back(x,y,w,h,r,side){
   g.save();g.translate(x+w/2,y+h/2);g.rotate(r*Math.PI/180);rect(-w/2,-h/2,w,h,ink);
   g.strokeStyle=cream;g.lineWidth=3;g.strokeRect(-w/2,-h/2,w,h);
   g.strokeStyle=lime;g.strokeRect(-w/2+12,-h/2+12,w-24,h-24);
   const s=77;eye(side<0?-w/2+24:w/2-s-24,-38,s);g.restore()
  }
  rect(0,0,W,H,ink);texture(cream,.14);
  if(data.game==='most'){
   header(red);
   if(!p.leaders.length){type('PARTIE TERMINÉE.',540,680,106,cream,'poster','center',950)}
   else if(p.leaders.length===1){
    const v=p.leaders[0],dy=p.rest.length?0:115;
    poly([[33,342+dy],[1020,304+dy],[1044,750+dy],[25,775+dy],[38,701+dy],[27,673+dy]],red);
    g.save();g.beginPath();g.rect(40,342+dy,975,400);g.clip();texture(ink,.17,[40,342+dy,975,410]);g.restore();
    type('01',63,690+dy,435,ink,'poster','left',495);avatar(v.avatar,515,318+dy,430,8,true);
    g.save();g.translate(52,733+dy);g.rotate(-2*Math.PI/180);rect(7,8,965,135,ink);rect(0,0,965,135,cream);
    type(upper(v.name),24,108,119,ink,'poster','left',550);type(score(data.game,v.score),944,97,77,ink,'poster','right',365);g.restore()
   }else{
    const dy=p.rest.length?0:50,gridH=p.rest.length?(p.leaders.length>3?300:270):405,bandY=441+dy+gridH+45;
    poly([[33,340+dy],[1020,304+dy],[1044,bandY+8],[25,bandY+38]],red);
    type('01',63,430+dy,115,ink);type('PREMIÈRE PLACE PARTAGÉE',220,380+dy,29,ink,'dm','left',770);
    type(p.firstCount+' EX ÆQUO',220,432+dy,48,ink,'poster','left',770);
    sharedLeaders(60,441+dy,960,gridH,ink);
    g.save();g.translate(52,bandY);g.rotate(-2*Math.PI/180);rect(7,8,965,115,ink);rect(0,0,965,115,cream);
    type('EX ÆQUO',24,88,96,ink,'poster','left',550);type(score(data.game,p.leaders[0].score),944,85,77,ink,'poster','right',365);g.restore();
   }
   runners();footer();
  }else if(data.game==='guess'){
   header(lime);
   if(!p.leaders.length){type('PARTIE TERMINÉE.',540,680,106,cream,'poster','center',950)}
   else if(p.leaders.length===1){
    const v=p.leaders[0],dy=p.rest.length?0:115;
    back(130,343+dy,440,440,-13,-1);back(538,335+dy,410,440,11,1);
    g.save();g.translate(540,573+dy);g.rotate(-2*Math.PI/180);
    rect(-327,-225,672,474,lime);rect(-336,-237,672,474,cream);
    g.strokeStyle=ink;g.lineWidth=2;g.strokeRect(-319,-220,638,440);
    type('01',-288,-135,99,ink);type('MEILLEURES ESTIMATIONS',284,-179,24,ink,'dm','right',480);
    avatar(v.avatar,-135,-163,270,1);
    type(upper(v.name),0,157,94,ink,'poster','center',580);type(score(data.game,v.score),0,211,45,ink,'poster','center',580);g.restore();
   }else{
    const dy=p.rest.length?0:95;
    back(72,344+dy,420,440,-10,-1);back(593,335+dy,410,440,9,1);
    g.save();g.translate(540,570+dy);g.rotate(-2*Math.PI/180);
    rect(-421+9,-237+12,842,516,lime);rect(-421,-237,842,516,cream);
    g.strokeStyle=ink;g.lineWidth=2;g.strokeRect(-405,-221,810,484);
    type('01',-377,-126,105,ink);type('PREMIÈRE PLACE PARTAGÉE',-225,-167,26,ink,'dm','left',592);
    type(p.firstCount+' EX ÆQUO',-225,-126,49,ink,'poster','left',592);
    // Shared layout helper draws in coordinates relative to the card.
    sharedLeaders(-392,-115,784,303,ink);
    type(score(data.game,p.leaders[0].score),0,245,48,ink,'poster','center',780);g.restore();
   }
   runners();footer();
  }else{
   rect(0,120,W,H-120,cream);texture(ink,.12,[0,120,W,H-120]);header(ink,true);
   const r=data.recap||{},has=Number.isFinite(r.average);
   rect(57,319,966,450,ink);texture(cream,.15,[57,319,966,450]);type('MOYENNE GÉNÉRALE',88,376,25,cream,'dm');
   if(has){
    const fills=gaugeFill(r.average),x=88,y=686,w=900,gap=5,bw=(w-gap*19)/20;
    const end=x+w*fills.reduce((a,b)=>a+b,0)/20;
    type(mark(r.average),Math.max(430,Math.min(988,end)),644,315,lime,'poster','right',900);
    fills.forEach((fill,i)=>{rect(x+i*(bw+gap),y,bw,30,'#50483D');if(fill)rect(x+i*(bw+gap),y,bw*fill,30,lime)});
    type('0 · ÉLIMINATOIRE',88,746,21,cream,'dm');type('10 · TOUJOURS PARFAIT',988,746,21,cream,'dm','right');
   }else{type('AUCUNE NOTE',540,575,105,cream,'poster','center',890);type('Aucune réponse enregistrée.',540,644,27,cream,'dm','center',890)}
   const best=r.best,worst=r.worst,same=best&&worst&&best.index===worst.index;
   function detail(row,title,y,color){
    rule(60,y,1020,y,ink);type(title,62,y+44,25,ink,'dm','left',950);
    type(mark(row.average),57,y+161,126,color,'poster','left',220);wrapped(row.question,300,y+85,710,34,3,ink)
   }
   if(best&&worst&&!same){detail(best,'MEILLEURE NOTE',808,ink);detail(worst,'PIRE NOTE',1002,red)}
   else if(best){detail(best,r.rounds===1?'QUESTION NOTÉE':'MÊME MOYENNE',866,ink)}
   footer(ink)
  }
  return canvas;
 }
 if(typeof module!=='undefined'&&module.exports){module.exports={plan,renderPoster,gaugeFill};return;}
 if(!root.document)return;
 const doc=root.document;
 const button=doc.getElementById('souvenirBtn'),remoteButton=doc.getElementById('remoteSouvenirBtn');
 if(!button&&!remoteButton)return;
 const dialog=doc.createElement('dialog');dialog.id='souvenirDialog';dialog.setAttribute('aria-labelledby','souvenirTitle');
 dialog.innerHTML='<button class="souvenir-close" type="button" aria-label="Fermer">×</button><div class="souvenir-inner"><div class="souvenir-visual"><img id="souvenirPoster" alt="Carte souvenir de la partie" hidden></div><div class="souvenir-copy"><h2 id="souvenirTitle">CARTE<br><span>SOUVENIR.</span></h2><p class="souvenir-meta">PNG · 1080 × 1350</p><div class="souvenir-buttons"><button type="button" class="btn primary" id="sharePoster" disabled>Partager l’affiche</button><button type="button" class="btn secondary" id="downloadPoster" disabled>Télécharger le PNG</button></div><p class="souvenir-status" id="souvenirStatus" role="status"></p></div></div>';
 doc.body.append(dialog);
 const img=dialog.querySelector('#souvenirPoster'),share=dialog.querySelector('#sharePoster'),downloadBtn=dialog.querySelector('#downloadPoster'),status=dialog.querySelector('#souvenirStatus');
 let current=null,currentKey='',cached=null,active=null,objectURL=null,generation=0,assetsPromise=null;
 // Canvas cannot reliably draw an SVG <symbol> by fragment URL. Extract each
 // standalone vector from the ONE canonical game-icons.svg used by <use>.
 // This way future icon updates also reach all three souvenir PNGs.
 async function loadGameIcons(){
  const response=await fetch('/art/game-icons.svg?v=1.2.27');
  if(!response.ok)throw Error('Pictogrammes indisponibles');
  const parsed=new DOMParser().parseFromString(await response.text(),'image/svg+xml');
  const icons=await Promise.all(Object.keys(G).map(async game=>{
   const symbol=parsed.getElementById('game-icon-'+game);
   if(!symbol)throw Error('Pictogramme indisponible : '+game);
   const svg=parsed.createElementNS('http://www.w3.org/2000/svg','svg');
   svg.setAttribute('viewBox',symbol.getAttribute('viewBox')||'0 0 120 100');
   svg.setAttribute('width','600');svg.setAttribute('height','500');
   for(const node of symbol.childNodes)svg.appendChild(node.cloneNode(true));
   const src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg));
   return new Promise((resolve,reject)=>{
    const image=new Image();image.onload=()=>resolve([game,image]);image.onerror=()=>reject(Error('Pictogramme illisible : '+game));image.src=src;
   });
  }));
  return Object.fromEntries(icons);
 }
 function assets(){
  if(!assetsPromise)assetsPromise=Promise.all([
   new Promise((resolve,reject)=>{const atlas=new Image();atlas.onload=()=>resolve(atlas);atlas.onerror=()=>reject(Error('Avatars indisponibles'));atlas.src='/art/player-avatars.webp';}),
   new Promise(resolve=>{const eye=new Image();eye.onload=()=>resolve(eye);eye.onerror=()=>resolve(null);eye.src='/favicon-after-hours.png';}),
   loadGameIcons(),
   doc.fonts?Promise.all([doc.fonts.load('119px "Bebas Club"'),doc.fonts.load('italic 700 48px "Barlow Club"'),doc.fonts.load('700 23px "DM Sans"')]):Promise.resolve()
  ]).then(([atlas,eye,icons])=>({atlas,eye,icons})).catch(e=>{assetsPromise=null;throw e;});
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
    const {atlas,eye,icons}=await assets();
    const canvas=doc.createElement('canvas');renderPoster(canvas,data,atlas,eye,icons[data.game]);
    const blob=await blobOf(canvas);
    const safe=String(data.teamName||'soiree').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,70)||'soiree';
    file={key,blob,name:'The-Alex-Box-Games-'+({most:'Coupable-Ideal',guess:'Les-Aveux',ten:'Le-Detail-Qui-Tue'}[data.game]||'Souvenir')+'-'+safe+'.png'};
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

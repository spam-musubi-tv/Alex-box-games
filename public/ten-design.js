/* Le Détail qui tue — affiche raturée, shared by TV and both phone modes. */
(function(root){
 const prefix=/^\s*c['’‘]est\s+(?:un(?:[.·•-]e|\(e\)|e)?\s+)?(\d+(?:[,.]\d+)?)\s*(?:\/\s*10\s*)?[,;:!?–—-]?\s*mais\b/i;
 function parse(question){
  const match=typeof question==='string'&&question.match(prefix);
  if(!match)return null;
  const n=Number(match[1].replace(',','.'));
  const detail=question.slice(match[0].length).trim().replace(/^[\s,:;.!?…–—-]+/,'');
  if(!Number.isFinite(n)||n<0||n>10||!detail)return null;
  return {rating:n,number:match[1].replace('.',','),detail};
 }
 const cache=new WeakMap(),motions=new WeakMap();
 function reset(node){for(const a of motions.get(node)||[])a.cancel();motions.delete(node);}
 function question(node,game,text,key=''){
  if(!node)return false;
  const signature=JSON.stringify([game,text,key]);
  if(cache.get(node)===signature)return node.classList.contains('ten-poster-question');
  cache.set(node,signature);reset(node);node.classList.remove('ten-poster-question','ten-long','ten-wide-number');node.removeAttribute('aria-label');
  const q=game==='ten'&&parse(text);
  if(!q){node.textContent=text||'';return false;}
  node.classList.add('ten-poster-question');
  if(q.detail.length>85)node.classList.add('ten-long');
  if(q.number.length>2)node.classList.add('ten-wide-number');
  node.setAttribute('aria-label',text);
  const el=(cls,value)=>{const span=node.ownerDocument.createElement('span');span.className=cls;if(value!==undefined)span.textContent=value;return span;};
  const initial=el('ten-initial'),label=el('ten-prefix','C’EST UN'),wrap=el('ten-number-wrap'),number=el('ten-ink-number',q.number),mark=el('ten-marker');
  mark.setAttribute('aria-hidden','true');wrap.append(number,mark);initial.append(label,wrap);
  const clause=el('ten-clause'),mais=el('ten-mais','MAIS'),detail=el('ten-detail',q.detail);
  clause.append(mais,detail);node.replaceChildren(initial,clause);
  return true;
 }
 // The marker sample is trimmed with its first attack 50 ms into the file.
 const MARK_START=180,MARK_DURATION=260,MARK_ATTACK=50;
 function timing(elapsed=0,delay=0){
  const delta=(MARK_START+delay-MARK_ATTACK-Math.max(0,elapsed))/1000;
  return {delay:Math.max(0,delta),offset:Math.max(0,-delta)};
 }
 function animate(node,delay=0){
  reset(node);
  const started=root.performance.now(),mark=node?.querySelector('.ten-marker'),clause=node?.querySelector('.ten-clause');
  if(!mark||!mark.animate||root.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return {started,reduced:true};
  const opts={delay:delay+MARK_START,duration:MARK_DURATION,fill:'backwards',easing:'linear'};
  const tracks=[mark.animate([{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0 0 0 0)'}],opts),
   clause.animate([{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0 0 0 0)'}],opts)];
  for(const a of tracks)try{a.startTime=started;}catch{}
  motions.set(node,tracks);return {started,reduced:false};
 }
 function gauge(node,value){
  if(!node)return;
  if(!Number.isFinite(value)){node.replaceChildren();node.hidden=true;return;}
  node.hidden=false;
  if(!node.children.length)for(let i=0;i<20;i++)node.append(node.ownerDocument.createElement('i'));
  [...node.children].forEach((el,i)=>el.style.setProperty('--portion',Math.max(0,Math.min(100,(value*2-i)*100))+'%'));
  node.style.setProperty('--ten-position',Math.max(0,Math.min(100,value*10))+'%');
 }
 const api={parse,question,animate,reset,timing,gauge,MARK_START,MARK_DURATION};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.TenDesign=api;
})(typeof window!=='undefined'?window:globalThis);

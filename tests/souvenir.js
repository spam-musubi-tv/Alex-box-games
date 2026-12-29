const assert=require('node:assert/strict');
const {plan,gaugeFill,renderPoster}=require('../public/souvenir');
const atlas={width:720,height:864},eye={width:32,height:32};
const icons=Object.fromEntries(['most','ten','guess'].map(game=>[game,{game,width:600,height:500}]));
function render(data){
 const drawn=[],images=[];
 const ctx={font:'',measureText(s){return {width:String(s).length*(Number(this.font.match(/(\d+)px/)?.[1])||20)*.52}},fillText(s,...args){drawn.push({s:String(s),args})},drawImage(...a){images.push(a)}};
 for(const fn of ['fillRect','strokeRect','beginPath','moveTo','lineTo','closePath','stroke','fill','save','restore','translate','rotate','scale','quadraticCurveTo','ellipse','rect','clip'])ctx[fn]=()=>{};
 const canvas={getContext:()=>ctx};
 assert.equal(renderPoster(canvas,data,atlas,eye,icons[data.game]),canvas);
 assert.equal(canvas.width,1080);assert.equal(canvas.height,1350);
 assert(images.some(a=>a[0]===eye));
 assert.deepEqual(images.filter(a=>Object.values(icons).includes(a[0])),[[icons[data.game],904,134,114,95]]);
 return drawn.map(r=>r.s);
}
for(let n=0;n<=30;n++){
 for(let tied=0;tied<=n;tied++){
  const firstCount=n?Math.max(1,tied):0;
  const rows=Array.from({length:n},(_,i)=>({name:'Joueur '+i,avatar:'🐯',rank:i<firstCount?1:i+1,score:i<firstCount?100:Math.max(0,n-i)}));
  const top=rows.slice(0,5),omittedTies=rows.slice(5).filter(p=>p.rank===top.at(-1)?.rank).length;
  for(const game of ['most','guess']){
   const data={game,top,firstCount,omittedTies,playerCount:n,total:12,teamName:'Test',finishedAt:'2026-12-28T15:00:00Z'};
   const p=plan(data),text=render(data);
   assert.equal(p.leaders.length,Math.min(firstCount,5));
   assert.equal(p.rest.length+p.leaders.length,Math.min(n,5));
   for(const person of top)assert(text.includes(person.name.toUpperCase()));
   if(firstCount>1)assert(text.includes(firstCount+' EX ÆQUO'));
   if(omittedTies>0)assert(text.includes('+ '+omittedTies+' AUTRE'+(omittedTies>1?'S':'')+' EX ÆQUO AU MÊME RANG'));
   if(n===0)assert(text.includes('PARTIE TERMINÉE.'));
   assert(text.includes(game==='most'?'LE COUPABLE IDÉAL':'LES AVEUX'));
  }
 }
}
for(const v of [0,0.1,2.1,6.8,9.3,10]){
 const fill=gaugeFill(v);assert.equal(fill.length,20);
 assert(fill.every(f=>f>=0&&f<=1));
 assert(Math.abs(fill.reduce((a,b)=>a+b,0)-v*2)<1e-8);
}
const base={game:'ten',total:12,playerCount:8,teamName:'Test'};
let text=render({...base,recap:{average:6.8,best:{index:1,average:9.3,question:'Question haute'},worst:{index:2,average:2.1,question:'Question basse'},rounds:12}});
for(const t of ['6,8','9,3','2,1','Question haute','Question basse','MEILLEURE NOTE','PIRE NOTE'])assert(text.includes(t));
assert(!text.includes('/10'));
text=render({...base,recap:{average:5,best:{index:1,average:5,question:'Unique'},worst:{index:1,average:5,question:'Unique'},rounds:1}});
assert(text.includes('QUESTION NOTÉE'));assert(!text.includes('PIRE NOTE'));
text=render({...base,recap:{average:null,best:null,worst:null,rounds:0}});
assert(text.includes('AUCUNE NOTE'));assert(!text.includes('0,0'));
console.log('PASS: souvenir posters, three distinct layouts, all 0–30 player counts and equalities, top five, omitted ties, numerical gauge, exact game emblem in every PNG, no fabricated notes');

/* Participant motion and tactile feedback. No changes to the game clock or socket protocol. */
(function(root){
 'use strict';
 const stageKey=(id,s)=>JSON.stringify([id,s?.code??null,...(['vote','results','finished'].includes(id)?[s?.game,s?.roundId??s?.index,s?.stage]:[])]);
 const sameQuestion=(a,b)=>!!a&&!!b&&a.code===b.code&&a.game===b.game&&(a.roundId??a.index)===(b.roundId??b.index);
 function createHaptics({navigator:nav=root.navigator,document:doc=root.document,now=()=>root.performance.now(),reduced=()=>!!root.matchMedia?.('(prefers-reduced-motion: reduce)').matches}={}){
  let lastStep=-Infinity;
  function pulse(ms){
   if(!nav||typeof nav.vibrate!=='function'||!(nav.maxTouchPoints>0)||doc?.visibilityState==='hidden'||reduced())return false;
   try{return nav.vibrate(ms)!==false;}catch{return false;}
  }
  return {touch:()=>pulse(12),confirm:()=>pulse(24),step(){const t=now();if(t-lastStep<85)return false;lastStep=t;return pulse(8);}};
 }
 function createMobileController(doc=root.document){
  const haptics=createHaptics({document:doc});
  const get=id=>doc.getElementById(id);
  const reduced=()=>!!root.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const ease='cubic-bezier(.16,.84,.3,1)';
  let screen=null,key=null,previous=null,enabled=false,tracks=new Map();
  function cancel(){for(const a of tracks.values())a.cancel();tracks.clear();}
  function run(el,frames,duration,easing=ease){
   if(!el?.animate||reduced())return;
   tracks.get(el)?.cancel();
   const a=el.animate(frames,{duration,easing,fill:'none'});tracks.set(el,a);
   a.onfinish=()=>{if(tracks.get(el)===a)tracks.delete(el);};
  }
  function slide(el,y,duration){run(el,[{opacity:0,transform:`translateY(${y}px)`},{opacity:1,transform:'none'}],duration);}
  function show(id,s,active,live=true){
   const next=stageKey(id,s),last=screen,prior=previous,wasEnabled=enabled;
   if(next===key&&active===enabled)return false;
   cancel();screen=id;key=next;previous=s;enabled=active;
   if(!active||!live||reduced())return true;
   if(id==='waiting'){
    slide(get('waiting').querySelector('.waiting-title'),8,230);
    run(get('waiting').querySelector('.waiting-pass'),[{opacity:0,transform:'translateY(12px) scale(.975) rotate(-.6deg)'},{opacity:1,transform:'none'}],310);
    slide(get('waiting').querySelector('.waiting-status'),6,260);
   }else if(id==='vote'){
    const stageOnly=wasEnabled&&last==='vote'&&sameQuestion(prior,s);
    if(stageOnly){
     slide(get('choices'),10,240);run(get('choicePrompt'),[{opacity:0},{opacity:1}],180);
    }else{
     slide(get('vote').querySelector(':scope > .center'),12,230);
     run(get('choices'),[{opacity:0,transform:'translateY(22px) scale(.98)'},{offset:.3,opacity:1,transform:'translateY(6px) scale(.98)'},{opacity:1,transform:'none'}],310);
    }
   }else if(id==='results'){
    slide(get('results').querySelector('.mobile-verdict-mark'),9,240);
    if(!get('mobileRevealPending').hidden)slide(get('mobileRevealPending'),8,200);
   }else if(id==='finished')slide(get('finished'),12,280);
   return true;
  }
  function verdict(){
   if(!enabled||screen!=='results'||get('mobileRevealOutcome').hidden)return;
   run(get('mobileWinner'),[{opacity:0,transform:'translateY(-6px) rotate(-2deg) scale(1.035)'},{offset:.28,opacity:1,transform:'translateY(3px) rotate(-1deg) scale(1.035)'},{offset:.66,transform:'scale(.99)'},{opacity:1,transform:'none'}],330);
   for(const el of [get('results').querySelector('.mobile-verdict-label'),get('mobileRoundPoints'),get('results').querySelector('.mobile-verdict-hint')]){
    // The personal card owns the timing of the points: show them only
    // after its flip, not during the initial collective verdict.
    if(el===get('mobileRoundPoints')&&get('mobilePersonalEstimate')?.classList?.contains('personal-estimate-reveal'))continue;
    if(el&&!el.hidden)run(el,[{opacity:0},{offset:.4,opacity:0,transform:'translateY(5px)'},{opacity:1,transform:'none'}],330);
   }
  }
  function rating(before,after){
   if(before===after)return;
   // Position follows the native slider immediately; animate only the impact,
   // so rapid changes never queue or delay the number or the filled segments.
   run(get('tenValue'),[{transform:'scale(.94) translateY(3px)'},{offset:.55,transform:'scale(1.035)'},{transform:'none'}],140);
   const segments=get('tenInputSegments')?.children;
   const first=after>before?Math.max(0,after*2-2):after*2;
   for(let i=first;i<first+2;i++)run(segments?.[i],[{transform:'scaleY(1.23)',filter:'brightness(1.45)'},{transform:'none',filter:'none'}],135);
  }
  function confirm(el,selected){
   if(selected)run(selected,[{transform:'translateY(4px) scale(.97)'},{offset:.55,transform:'translateY(2px) scale(1.015)'},{transform:'translateY(2px)'}],240);
   if(el?.id==='tenConfirm')run(el,[{transform:'scale(.96) translateY(3px)'},{offset:.55,transform:'scale(1.015) translateY(-2px)'},{transform:'none'}],250);
   else if(el)run(el,[{opacity:.55,transform:'scale(1.05) translateY(-4px)'},{offset:.45,opacity:1,transform:'scale(.985)'},{opacity:1,transform:'none'}],280);
   haptics.confirm();
  }
  return {show,verdict,rating,confirm,haptics,cancel};
 }
 root.createMobileController=createMobileController;
 if(typeof module!=='undefined'&&module.exports)module.exports={stageKey,sameQuestion,createHaptics,createMobileController};
})(globalThis);

/* The phone's host controls derive their actions from the authoritative room
   phase. This module never sends commands or changes votes. */
(function(root){
 'use strict';
 const games={most:'Le Coupable idéal',ten:'Le Détail qui tue',guess:'Les Aveux'};
 function remoteCommandPlan(s,ui,ready){
  const unavailable={label:'Connexion…',command:null,disabled:true};
  if(!s)return {main:unavailable,back:{command:null,label:'Lobby'},sound:!!ui?.sound};
  let main=unavailable,back={command:null,label:'Lobby'};
  if(s.phase==='lobby'){
   main=ui?.intro?{label:'On joue !',command:'confirm',disabled:!ui.canStart}:{label:'C’est parti !',command:'intro',disabled:!ui?.canStart};
   if(ui?.intro)back={command:'cancel',label:'Retour'};
  }else if(s.phase==='voting'){
   main={label:s.game==='guess'&&s.stage==='answer'?'Aux estimations':'Révéler les résultats',command:'reveal',disabled:false};
   back={command:'reset',label:'Lobby'};
  }else if(s.phase==='reveal'){
   main={label:!ready?'Révélation en cours…':s.index+1>=s.total?(s.game==='ten'?'Terminer la partie':'Voir le classement'):'La suite !',command:'next',disabled:!ready};
   back={command:'reset',label:'Lobby'};
  }else if(s.phase==='finished'){
   main={label:'Retour au lobby',command:'reset',disabled:false};
  }
  return {main,back,sound:!!ui?.sound};
 }
 function remoteScreenKey(s,ui,ready,mode){
  return JSON.stringify([mode,s?.code,s?.phase,s?.game,s?.roundId??s?.index,s?.stage,s?.phase==='lobby'&&!!ui?.intro,s?.phase==='reveal'&&!!ready]);
 }
 function remoteProgress(s){
  const total=Math.max(0,Number(s?.eligible)||0),voted=Math.max(0,Math.min(total,Number(s?.voted)||0)),segments=Math.max(1,Math.min(20,total));
  return {total,voted,segments,filled:total?Math.round(voted/total*segments):0};
 }
 function remoteVerdict(s){
  if(!s||s.phase!=='reveal')return '';
  if(s.game==='ten')return Number.isFinite(s.summary?.average)?s.summary.average.toFixed(1).replace('.',',')+' / 10':'Aucune note';
  if(s.game==='guess')return (s.summary?.yes||0)+(s.summary?.no||0)?s.summary.yes+' OUI':'Aucune réponse';
  const results=s.results||[],max=Math.max(0,...results.map(r=>r.votes));
  return results.filter(r=>r.votes===max&&max>0).map(r=>r.name).join(' & ')||'Personne !';
 }
 function createRemoteMotion(){
  let key=null,tracks=new Map();
  function cancel(){for(const a of tracks.values())a.cancel();tracks.clear();}
  function run(el,frames,duration){
   if(!el?.animate||root.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
   tracks.get(el)?.cancel();const a=el.animate(frames,{duration,easing:'cubic-bezier(.16,.84,.3,1)',fill:'none'});tracks.set(el,a);a.onfinish=()=>{if(tracks.get(el)===a)tracks.delete(el);};
  }
  return {
   update(next,content,button,live=true){
    if(next===key)return false;const first=key===null;key=next;cancel();
    if(live&&!first){
     run(content,[{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'none'}],260);
     run(button,[{opacity:.7,transform:'translateY(2px)'},{opacity:1,transform:'none'}],200);
    }return true;
   },
   // Preserve the last key on disconnect so a reconnect cannot replay it.
   cancel,reset(){cancel();key=null;}
  };
 }
 root.RemoteController={games,remoteCommandPlan,remoteScreenKey,remoteProgress,remoteVerdict,createRemoteMotion};
 if(typeof module!=='undefined'&&module.exports)Object.assign(module.exports,root.RemoteController);
})(globalThis);

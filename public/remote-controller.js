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
 if(typeof module!=='undefined'&&module.exports)module.exports=root.RemoteController;
})(globalThis);

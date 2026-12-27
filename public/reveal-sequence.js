/* A single visual reveal per room/round; updates and reconnections never restart it. */
(function(root){
  const keyOf=s=>s&&s.phase==='reveal'?JSON.stringify([s.code,s.game,s.index,s.stage]):null;
  // Shared reveal timing: phones show the final answer just after the TV.
  function verdictMotionDuration(s){
    if(s?.game==='ten'&&Number.isFinite(s.summary?.average))return 900;
    if(s?.game==='guess'&&Number.isInteger(s.summary?.yes)&&s.summary.yes>0)return 1100;
    return 0;
  }
  function createRevealGate(){
    let key=null, timer=null, ready=false;
    const reset=()=>{
      if(timer!==null)clearTimeout(timer);
      timer=null;key=null;ready=false;
    };
    return {
      get ready(){return ready},
      update(s,onStart,onReady,extra=0){
        const next=keyOf(s);
        if(next===null){reset();return false;}
        if(next===key)return false;
        reset();key=next;
        const delay=Number.isFinite(s.revealDelay)?Math.max(0,Math.min(1250,s.revealDelay)):1250;
        onStart?.();
        const done=()=>{if(key!==next)return;timer=null;ready=true;onReady?.();};
        if(delay===0)done();
        else timer=setTimeout(done,delay+Math.max(0,extra));
        return true;
      },
      reset,
    };
  }
  // A new screen fades in immediately; repeated socket snapshots do not restart it.
  function createScreenMotion(){
    let key=null,animation=null;
    return (element,next)=>{
      if(key===next)return;
      key=next;animation?.cancel();animation=null;
      if(root.matchMedia?.('(prefers-reduced-motion: reduce)').matches||!element?.animate)return;
      animation=element.animate([{opacity:.55},{opacity:1}],{duration:190,easing:'ease-out'});
    };
  }
  const stamps=new WeakMap();
  function stampConfirmation(element){
    if(!element?.animate||root.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
    const prior=stamps.get(element);prior?.cancel();
    const animation=element.animate([
      {transform:'scale(1.055) rotate(-1.5deg)',opacity:.55,offset:0},
      {transform:'scale(.985) rotate(.3deg)',opacity:1,offset:.46},
      {transform:'none',opacity:1,offset:1}
    ],{duration:260,easing:'cubic-bezier(.18,.8,.25,1)'});
    stamps.set(element,animation);
  }
  root.createScreenMotion=createScreenMotion;
  root.stampConfirmation=stampConfirmation;
  root.createRevealGate=createRevealGate;
  root.verdictMotionDuration=verdictMotionDuration;
  if(typeof module!=='undefined'&&module.exports)module.exports={createRevealGate,keyOf,verdictMotionDuration,createScreenMotion,stampConfirmation};
})(globalThis);

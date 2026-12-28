/* A single visual reveal per room/round; updates and reconnections never restart it. */
(function(root){
  const keyOf=s=>s&&s.phase==='reveal'?JSON.stringify([s.code,s.game,s.roundId??s.index,s.stage]):null;
  // Only a clear rating in the question's opening clause can become the starting score.
  // Never pick a number mentioned later in the scenario.
  function initialTenRating(question){
    if(typeof question!=='string')return null;
    const match=question.match(/^\s*c['’‘]est\s+(?:un(?:[.·•-]e|\(e\)|e)?\s+)?(\d+(?:[,.]\d+)?)\s*(?:\/\s*10\s*)?[,;:!?–—-]?\s*mais\b/i);
    if(!match)return null;
    const n=Number(match[1].replace(',','.'));
    return Number.isFinite(n)&&n>=0&&n<=10?Number(n.toFixed(1)):null;
  }
  function tenRatingAtTime(initial,target,elapsed,duration=1200){
    const from=Number(initial.toFixed(1)),to=Number(target.toFixed(1));
    if(elapsed>=duration||duration<=0)return to;
    const hold=Math.min(180,duration*.18);
    const t=Math.max(0,Math.min(1,(elapsed-hold)/(duration-hold)));
    const ease=t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
    const rating=Number((from+(to-from)*ease).toFixed(1));
    // The precise final value and position land on the final beat, not earlier.
    if(from!==to&&rating===to)return Number((to-Math.sign(to-from)*.1).toFixed(1));
    return rating;
  }
  // Choose the signature by the displayed scores, not hidden decimal precision.
  // An unknown starting score (or no votes) cannot be classified as unchanged.
  function tenRevealCue(initial,target){
    if(!Number.isFinite(initial)||!Number.isFinite(target))return null;
    const from=Number(initial.toFixed(1)),to=Number(target.toFixed(1));
    return to>from?'tenUp':to<from?'tenDown':'tenStable';
  }
  // Shared reveal timing: phones show the final answer just after the TV.
  function verdictMotionDuration(s){
    if(s?.game==='ten'&&Number.isFinite(s.summary?.average)&&initialTenRating(s.question)!==null)return 1200;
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
  root.initialTenRating=initialTenRating;
  root.tenRatingAtTime=tenRatingAtTime;
  root.tenRevealCue=tenRevealCue;
  if(typeof module!=='undefined'&&module.exports)module.exports={createRevealGate,keyOf,verdictMotionDuration,initialTenRating,tenRatingAtTime,tenRevealCue,createScreenMotion,stampConfirmation};
})(globalThis);

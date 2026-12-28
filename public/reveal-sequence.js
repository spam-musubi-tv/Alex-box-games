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
  // At most eight batches plus the last anonymous card, regardless of group size.
  const GUESS_FLIP_MS=290,GUESS_STEP_MS=330,GUESS_HOLD_MS=350;
  function guessRevealPlan(total){
    if(!Number.isInteger(total)||total<=0)return {groups:[],duration:0};
    const groups=[],batch=Math.max(1,Math.ceil(total/8));
    let from=0;
    while(from<total-1){
      const to=Math.min(total-1,from+batch);
      const start=GUESS_HOLD_MS+groups.length*GUESS_STEP_MS;
      groups.push({from,to,start,end:start+GUESS_FLIP_MS,final:false});
      from=to;
    }
    const start=GUESS_HOLD_MS+groups.length*GUESS_STEP_MS;
    groups.push({from:total-1,to:total,start,end:start+GUESS_FLIP_MS,final:true});
    return {groups,duration:groups.at(-1).end};
  }
  // Shuffle only the anonymous counts, never the order or identity of respondents.
  // Stable per round so reconnecting screens keep the same card arrangement.
  function guessBallotOrder(summary,roundKey){
    const yes=summary?.yes,no=summary?.no;
    if(!Number.isInteger(yes)||!Number.isInteger(no)||yes<0||no<0)return [];
    const cards=[...Array(yes).fill('yes'),...Array(no).fill('no')];
    let seed=2166136261;
    for(const c of String(roundKey??''))seed=Math.imul(seed^c.charCodeAt(0),16777619)>>>0;
    for(let i=cards.length-1;i>0;i--){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const j=Math.floor(seed/4294967296*(i+1));
      [cards[i],cards[j]]=[cards[j],cards[i]];
    }
    return cards;
  }
  // Shared reveal timing: phones show the final answer just after the TV.
  function verdictMotionDuration(s){
    if(s?.game==='ten'&&Number.isFinite(s.summary?.average)&&initialTenRating(s.question)!==null)return 1200;
    if(s?.game==='guess'&&Number.isInteger(s.summary?.yes)&&Number.isInteger(s.summary?.no))return guessRevealPlan(s.summary.yes+s.summary.no).duration;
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
        // A phone reconnecting during the card animation still waits for
        // the authoritative finish time. Host reconnects remain static.
        const remaining=extra>0&&s.game==='guess'&&Number.isFinite(s.revealMotionRemaining)
          ?Math.max(0,s.revealMotionRemaining)+(s.revealMotionRemaining>0?200:0)
          :delay>0?delay+Math.max(0,extra):0;
        if(!remaining)done();
        else timer=setTimeout(done,remaining);
        return true;
      },
      reset,
    };
  }
  // « Coup de presse »: a 340 ms offset-print impact, only for a new question.
  const QUESTION_ENTRY_MS=340, QUESTION_IMPACT_MS=Math.round(QUESTION_ENTRY_MS*.26);
  const QUESTION_ROUND_ATTACK=0.97, QUESTION_OPENING_ATTACK=0;
  function isQuestionEntrance(previous,next){
    if(!previous||!next||previous.code!==next.code||next.phase!=='voting')return false;
    if(next.roundId!=null)return previous.roundId!==next.roundId;
    return previous.phase!=='voting'&&previous.phase!=='reveal'||previous.index!==next.index||previous.game!==next.game;
  }
  // Existing audio files have different attack points: opening begins on a
  // beat, debut-manche has its first strong hit at .97 s. Align both with
  // the visual stamp without holding the question back.
  function questionCueTiming(first,elapsed=0,reduced=false){
    const impact=(reduced?0:QUESTION_IMPACT_MS)/1000;
    const attack=first?QUESTION_OPENING_ATTACK:QUESTION_ROUND_ATTACK;
    const delta=attack-impact+Math.max(0,elapsed)/1000;
    return {offset:Math.max(0,delta),delay:Math.max(0,-delta)};
  }
  function createQuestionMotion(){
    let animations=[];
    function reset(){for(const a of animations)a.cancel();animations=[];}
    function play(title,heading,game){
      reset();
      const started=root.performance.now();
      const reduced=!!root.matchMedia?.('(prefers-reduced-motion: reduce)').matches||!title?.animate;
      if(reduced)return {started,reduced:true};
      const color=game==='guess'?'#ddf53b':'#fc4c31';
      const shadow=(x,y)=>x+'px '+y+'px 0 '+color;
      const full='inset(-12px -12px -12px -12px)';
      const animation=title.animate([
        {offset:0,opacity:0,clipPath:'inset(0 0 100% 0)',transform:'translateY(-13px) rotate(-.75deg) scale(1.035)',textShadow:shadow(5,4)},
        {offset:.11,opacity:1,clipPath:'inset(0 0 74% 0)',transform:'translateY(-8px) rotate(-.65deg) scale(1.035)',textShadow:shadow(5,4)},
        {offset:.26,opacity:1,clipPath:full,transform:'translateY(3px) rotate(-.35deg) scale(1.034)',textShadow:shadow(5,4),easing:'cubic-bezier(.15,.83,.3,1)'},
        {offset:.56,opacity:1,clipPath:full,transform:'translateY(-1px) rotate(.1deg) scale(.992)',textShadow:shadow(1.5,1.5)},
        {offset:1,opacity:1,clipPath:full,transform:'none',textShadow:shadow(0,0)}
      ],{duration:QUESTION_ENTRY_MS,easing:'linear',fill:'none'});
      animations.push(animation);
      if(heading?.animate)animations.push(heading.animate([
        {transform:'translateX(-11px)',opacity:.45},
        {offset:.4,transform:'translateX(2px)',opacity:1},
        {transform:'none',opacity:1}
      ],{duration:195,easing:'ease-out',fill:'none'}));
      // Synchronize both WAAPI tracks and audio on the same monotonic clock.
      for(const a of animations)try{a.startTime=started;}catch{}
      return {started,reduced:false};
    }
    return {play,reset};
  }
  // A new screen fades in immediately; repeated socket snapshots do not restart it.
  function createScreenMotion(){
    let key=null,animation=null;
    return (element,next,animate=true)=>{
      if(key===next)return;
      key=next;animation?.cancel();animation=null;
      if(!animate||root.matchMedia?.('(prefers-reduced-motion: reduce)').matches||!element?.animate)return;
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
  root.createQuestionMotion=createQuestionMotion;
  root.isQuestionEntrance=isQuestionEntrance;
  root.questionCueTiming=questionCueTiming;
  root.QUESTION_ENTRY_MS=QUESTION_ENTRY_MS;
  root.QUESTION_IMPACT_MS=QUESTION_IMPACT_MS;
  root.stampConfirmation=stampConfirmation;
  root.createRevealGate=createRevealGate;
  root.verdictMotionDuration=verdictMotionDuration;
  root.initialTenRating=initialTenRating;
  root.tenRatingAtTime=tenRatingAtTime;
  root.tenRevealCue=tenRevealCue;
  root.guessRevealPlan=guessRevealPlan;
  root.guessBallotOrder=guessBallotOrder;
  if(typeof module!=='undefined'&&module.exports)module.exports={createRevealGate,keyOf,verdictMotionDuration,initialTenRating,tenRatingAtTime,tenRevealCue,guessRevealPlan,guessBallotOrder,createScreenMotion,stampConfirmation,createQuestionMotion,isQuestionEntrance,questionCueTiming,QUESTION_ENTRY_MS,QUESTION_IMPACT_MS};
})(globalThis);

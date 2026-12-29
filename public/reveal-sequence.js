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
  const GUESS_TOTAL_PAUSE_MS=150,GUESS_TOTAL_STAMP_MS=150,GUESS_NEXT_DELAY_MS=235,GUESS_NEXT_FADE_MS=110;
  function guessRevealPlan(total){
    if(!Number.isInteger(total)||total<=0)return {groups:[],flipEnd:0,totalAt:0,buttonAt:0,duration:0};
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
    const flipEnd=groups.at(-1).end,totalAt=flipEnd+GUESS_TOTAL_PAUSE_MS,buttonAt=totalAt+GUESS_NEXT_DELAY_MS;
    return {groups,flipEnd,totalAt,buttonAt,duration:buttonAt+GUESS_NEXT_FADE_MS};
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
  // Most: only positive vote counts, stable non-ranked wall, bounded sound batches.
  function mostStickerOrder(results,roundKey){
    const cards=(Array.isArray(results)?results:[]).filter(r=>Number.isInteger(r.votes)&&r.votes>0)
      .sort((a,b)=>String(a.id).localeCompare(String(b.id)));
    let seed=2166136261;
    for(const c of String(roundKey??''))seed=Math.imul(seed^c.charCodeAt(0),16777619)>>>0;
    for(let i=cards.length-1;i>0;i--){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const j=Math.floor(seed/4294967296*(i+1));[cards[i],cards[j]]=[cards[j],cards[i]];
    }
    return cards;
  }
  function mostRevealPlan(results){
    const cards=(Array.isArray(results)?results:[]).filter(r=>Number.isInteger(r.votes)&&r.votes>0);
    if(!cards.length)return {avatars:[],scores:[],hit:0,buttonAt:0,duration:0};
    const max=Math.max(...cards.map(r=>r.votes));
    const groups=(n,limit,first,step)=>{
      const batch=Math.max(1,Math.ceil(n/limit)),out=[];
      for(let from=0;from<n;from+=batch)out.push({from,to:Math.min(n,from+batch),at:first+out.length*step});
      return out;
    };
    const avatars=groups(cards.length,4,80,90);
    const scores=groups(cards.filter(r=>r.votes<max).length,6,440,115);
    const hit=440+scores.length*115+180,buttonAt=hit+250;
    return {avatars,scores,hit,buttonAt,duration:buttonAt+110};
  }
  // The final poster has one shared headliner beat, not three podium places.
  const CONCERT_HIT_MS=1990,CONCERT_ACTION_MS=2310;
  function finalRanking(players,scores){
    const ranked=players.map(p=>({name:p.name,avatar:p.avatar,id:p.id,score:scores[p.id]||0})).sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name,'fr')||String(a.id).localeCompare(String(b.id)));
    let rank=0;
    return ranked.map((p,i)=>{if(i===0||p.score!==ranked[i-1].score)rank=i+1;return {...p,rank};});
  }
  function concertFinalPlan(ranking){
    const leaders=ranking.filter(p=>p.rank===1),rest=ranking.filter(p=>p.rank!==1);
    const batch=Math.max(1,Math.ceil(rest.length/6));
    const delays=rest.map((_,i)=>240+Math.floor((rest.length-1-i)/batch)*280);
    const dense=ranking.length>12;
    return {leaders,rest,delays,dense,rows:Math.max(1,Math.ceil(rest.length/(dense?3:2))),hit:CONCERT_HIT_MS,actions:CONCERT_ACTION_MS};
  }
  // Participation cards display only the identity of people who answered.
  const VOTE_CARD_FLIP_MS=250,VOTE_CARD_HOLD_MS=290,VOTE_CARD_SOUND_GAP_MS=145;
  function voteCardKey(s){return s&&s.phase==='voting'?JSON.stringify([s.code,s.game,s.roundId??s.index,s.stage]):null;}
  function voteCardPlan(s,previousKey,previousIds){
    const key=voteCardKey(s),count=Math.max(0,Math.min(30,Math.floor(Number(s?.eligible)||0)));
    const players=new Map((s?.players||[]).map(p=>[p.id,p]));
    const respondents=[...new Set(s?.respondedIds||[])].map(id=>players.get(id)).filter(Boolean).slice(0,count);
    const fresh=key!==previousKey,known=new Set(previousIds||[]);
    return {key,count,respondents,newIds:fresh?[]:respondents.filter(p=>!known.has(p.id)).map(p=>p.id)};
  }
  function voteCardCueTiming(elapsed=0){
    // Mid-flip at 125ms, existing CLAC attack at 25ms.
    const delta=25-VOTE_CARD_FLIP_MS/2+Math.max(0,elapsed);
    return {offset:Math.max(0,delta)/1000,delay:Math.max(0,-delta)/1000};
  }
  // Shared reveal timing: phones show the final answer just after the TV.
  function verdictMotionDuration(s){
    if(s?.game==='ten'&&Number.isFinite(s.summary?.average)&&initialTenRating(s.question)!==null)return 1200;
    if(s?.game==='most')return mostRevealPlan(s.results).duration;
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
        const remaining=extra>0&&['guess','most','ten'].includes(s.game)&&Number.isFinite(s.revealMotionRemaining)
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
  // The game entry only plays on a live lobby -> first question transition.
  // Never on round two, stage changes, remote snapshots, or reconnect.
  const GAME_ENTRY_MS=550, GAME_TEAR_MS=213;
  const entryNames={most:'LE COUPABLE IDÉAL',ten:'LE DÉTAIL QUI TUE',guess:'LES AVEUX'};
  function isGameEntry(previous,next){
    return !!previous&&!!next&&previous.code===next.code&&previous.phase==='lobby'&&
      next.phase==='voting'&&next.index===0&&Object.prototype.hasOwnProperty.call(entryNames,next.game)&&isQuestionEntrance(previous,next);
  }
  function gameEntryCueTiming(cue,elapsed=0){
    const target=cue==='paper'?GAME_TEAR_MS:GAME_ENTRY_MS;
    const delta=(target-Math.max(0,elapsed))/1000;
    return {offset:Math.max(0,-delta),delay:Math.max(0,delta)};
  }
  function createGameEntryMotion(doc=root.document){
    let strip=null,tracks=[],ripTimer=null,finishTimer=null,generation=0;
    function reset(){
      generation++;
      clearTimeout(ripTimer);clearTimeout(finishTimer);ripTimer=finishTimer=null;
      for(const a of tracks)a.cancel();tracks=[];
      strip?.remove();strip=null;
    }
    function play(voting,game){
      reset();
      const started=root.performance.now();
      if(!voting?.animate||!doc?.body||!Object.prototype.hasOwnProperty.call(entryNames,game)||
         root.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return {started,reduced:true};
      const token=generation;
      strip=doc.createElement('div');strip.className='game-entry-strip';strip.dataset.game=game;
      strip.setAttribute('aria-hidden','true');
      strip.innerHTML='<div class="entry-paper"></div><div class="entry-print"></div><div class="entry-content"><span class="entry-icon"><svg viewBox="0 0 120 100" aria-hidden="true" focusable="false"><use href="/art/game-icons.svg?v=1.2.27#game-icon-'+game+'"></use></svg></span><span class="entry-title"></span></div>';
      strip.querySelector('.entry-title').textContent=entryNames[game];
      doc.body.append(strip);
      // A stale stylesheet must never hide the real game.
      if(root.getComputedStyle(strip).position!=='fixed'){reset();return {started,reduced:true};}
      try{
        const pullDistance=Math.max(root.innerWidth*0.785,strip.getBoundingClientRect().width+root.innerWidth*.52);
        // Same 550 ms timeline as the validated preview, with a single pull.
        const pose=(x,slide=0)=>{
          const pull=x*x*(2.25-1.25*x);
          return 'translate(calc(-50% + '+(pullDistance*pull-24*slide)+'px),calc(-50% + '+(8*slide-root.innerHeight*.098*pull)+'px)) rotate('+(-1.65-4.3*pull)+'deg) skewX('+(-5.3*pull)+'deg)';
        };
        const steps=[{offset:0,transform:pose(0,1),opacity:0},{offset:35/GAME_ENTRY_MS,transform:pose(0,.25),opacity:1},{offset:95/GAME_ENTRY_MS,transform:pose(0),opacity:1},{offset:GAME_TEAR_MS/GAME_ENTRY_MS,transform:pose(0),opacity:1}];
        for(let i=1;i<=12;i++)steps.push({offset:(GAME_TEAR_MS+(GAME_ENTRY_MS-GAME_TEAR_MS)*i/12)/GAME_ENTRY_MS,transform:pose(i/12),opacity:1});
        const stripMotion=strip.animate(steps,{duration:GAME_ENTRY_MS,easing:'linear',fill:'none'});
        tracks.push(stripMotion);
        const reveal=voting.animate([{offset:0,opacity:0},{offset:275/GAME_ENTRY_MS,opacity:0},{offset:400/GAME_ENTRY_MS,opacity:1},{offset:1,opacity:1}],{duration:GAME_ENTRY_MS,easing:'linear',fill:'none'});
        tracks.push(reveal);
        // Use the same monotonic clock for the sound, rip edge and WAAPI tracks.
        for(const a of tracks)try{a.startTime=started;}catch{}
        ripTimer=setTimeout(()=>{if(generation===token)strip?.classList.add('is-ripped');},Math.max(0,GAME_TEAR_MS-(root.performance.now()-started)));
        finishTimer=setTimeout(()=>{if(generation===token)reset();},Math.max(0,GAME_ENTRY_MS-(root.performance.now()-started)));
        stripMotion.onfinish=()=>{if(generation===token)reset();};
        return {started,reduced:false};
      }catch{reset();return {started,reduced:true};}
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
  root.createGameEntryMotion=createGameEntryMotion;
  root.isGameEntry=isGameEntry;
  root.gameEntryCueTiming=gameEntryCueTiming;
  root.GAME_ENTRY_MS=GAME_ENTRY_MS;
  root.GAME_TEAR_MS=GAME_TEAR_MS;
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
  root.voteCardKey=voteCardKey;
  root.voteCardPlan=voteCardPlan;
  root.voteCardCueTiming=voteCardCueTiming;
  root.VOTE_CARD_FLIP_MS=VOTE_CARD_FLIP_MS;
  root.VOTE_CARD_HOLD_MS=VOTE_CARD_HOLD_MS;
  root.VOTE_CARD_SOUND_GAP_MS=VOTE_CARD_SOUND_GAP_MS;
  root.finalRanking=finalRanking;
  root.concertFinalPlan=concertFinalPlan;
  root.mostStickerOrder=mostStickerOrder;
  root.mostRevealPlan=mostRevealPlan;
  root.guessRevealPlan=guessRevealPlan;
  root.GUESS_TOTAL_STAMP_MS=GUESS_TOTAL_STAMP_MS;
  root.GUESS_NEXT_FADE_MS=GUESS_NEXT_FADE_MS;
  root.guessBallotOrder=guessBallotOrder;
  if(typeof module!=='undefined'&&module.exports)module.exports={createRevealGate,keyOf,verdictMotionDuration,initialTenRating,tenRatingAtTime,tenRevealCue,voteCardKey,voteCardPlan,voteCardCueTiming,VOTE_CARD_FLIP_MS,VOTE_CARD_HOLD_MS,VOTE_CARD_SOUND_GAP_MS,finalRanking,concertFinalPlan,CONCERT_HIT_MS,CONCERT_ACTION_MS,mostStickerOrder,mostRevealPlan,guessRevealPlan,guessBallotOrder,createScreenMotion,stampConfirmation,createQuestionMotion,isQuestionEntrance,questionCueTiming,QUESTION_ENTRY_MS,QUESTION_IMPACT_MS,createGameEntryMotion,isGameEntry,gameEntryCueTiming,GAME_ENTRY_MS,GAME_TEAR_MS,GUESS_TOTAL_PAUSE_MS,GUESS_TOTAL_STAMP_MS,GUESS_NEXT_DELAY_MS,GUESS_NEXT_FADE_MS};
})(globalThis);

const assert=require('node:assert/strict');
const {initialTenRating,tenRatingAtTime,verdictMotionDuration,tenRevealCue,guessRevealPlan,guessBallotOrder,createRevealGate,isQuestionEntrance,questionCueTiming,QUESTION_ENTRY_MS,QUESTION_IMPACT_MS}=require('../public/reveal-sequence');
const {ten}=require('../games');
for(const q of Object.values(ten).flat())assert.notEqual(initialTenRating(q),null,q);
for(const [q,expected] of [
  ['C’est un.e 10 mais iel parle.',10],
  ["C'est un 4 mais il est drôle.",4],
  ["C'est une 7 mais il y a un détail.",7],
  ["C'est un 2,5 mais iel parle.",2.5],
  ['C’EST UN·E 8.5, MAIS…',8.5],
  ["C'est un(e) 3/10, mais…",3],
  ["C’est un 0 mais…",0],
  ["C'est un 11 mais…",null],
  ["C'est un -1 mais…",null],
  ["C'est un 4ème rendez-vous mais…",null],
  ["Quelqu’un qui a 10 animaux mais…",null],
  ["C’est un 4 mais iel a 10 chats.",4],
  ["C'est une personne incroyable avec 4 chats.",null],
  ["Une question personnalisée sans note.",null],
  [null,null],
])assert.equal(initialTenRating(q),expected,q);
for(const [from,to] of [[4,7.8],[10,2.1],[0,10],[10,0],[4,4],[4.3,4.4]]){
  assert.equal(tenRatingAtTime(from,to,0),from);
  assert.equal(tenRatingAtTime(from,to,179),from);
  assert.equal(tenRatingAtTime(from,to,1200),to);
  let previous=from;
  for(let elapsed=0;elapsed<1200;elapsed+=10){
    const value=tenRatingAtTime(from,to,elapsed);
    assert(value>=0&&value<=10);
    if(to>from)assert(value>=previous&&value<to);
    else if(to<from)assert(value<=previous&&value>to);
    else assert.equal(value,to);
    previous=value;
  }
}
assert.equal(verdictMotionDuration({game:'ten',question:"C'est un 4 mais…",summary:{average:7.8}}),1200);
assert.equal(verdictMotionDuration({game:'ten',question:'Sans note de départ',summary:{average:5}}),0);
assert.equal(verdictMotionDuration({game:'ten',question:"C'est un 4 mais…",summary:{average:null}}),0);
for(let total=0;total<=30;total++){
 const plan=guessRevealPlan(total),groups=plan.groups;
 assert.equal(plan.duration,verdictMotionDuration({game:'guess',summary:{yes:0,no:total}}));
 if(total===0){assert.equal(groups.length,0);assert.equal(plan.duration,0);continue;}
 assert.equal(groups[0].from,0);
 assert.equal(groups.at(-1).to,total);
 assert.equal(groups.at(-1).from,total-1);
 assert.equal(groups.at(-1).final,true);
 assert(groups.length<=9&&plan.flipEnd<=3280);
 assert.equal(plan.flipEnd,groups.at(-1).end);
 assert.equal(plan.totalAt-plan.flipEnd,150);
 assert.equal(plan.buttonAt-plan.totalAt,235);
 assert.equal(plan.duration-plan.buttonAt,110);
 assert(plan.duration<=3775);
 for(let i=0;i<groups.length;i++){
  const g=groups[i];assert(g.to-g.from<=Math.ceil(total/8));
  if(i)assert.equal(g.from,groups[i-1].to);
  if(i<groups.length-1)assert.equal(g.final,false);
 }
 for(let yes=0;yes<=total;yes++){
  const summary={yes,no:total-yes};
  const cards=guessBallotOrder(summary,'round-'+total);
  assert.equal(cards.length,total);
  assert.equal(cards.filter(v=>v==='yes').length,yes);
  assert.equal(cards.filter(v=>v==='no').length,total-yes);
  assert.deepEqual(cards,guessBallotOrder(summary,'round-'+total));
 }
}
assert.deepEqual(guessBallotOrder({yes:0,no:0},'none'),[]);
assert.notDeepEqual(guessBallotOrder({yes:15,no:15},'round-a'),guessBallotOrder({yes:15,no:15},'round-b'));
const gate=createRevealGate();
gate.update({game:'guess',phase:'reveal',code:'test',roundId:'r',stage:'estimate',revealDelay:0,revealMotionRemaining:500},null,()=>{},1000);
assert.equal(gate.ready,false,'reconnecting phone must wait for flip');
gate.reset();
gate.update({game:'guess',phase:'reveal',code:'test',roundId:'r',stage:'estimate',revealDelay:0,revealMotionRemaining:500},null,()=>{},0);
assert.equal(gate.ready,true,'reconnecting host renders final without replay');
gate.reset();
for(const [initial,final,expected] of [
  [4,8,'tenUp'],[10,2,'tenDown'],[4,4,'tenStable'],[2.5,2.54,'tenStable'],
  [0,10,'tenUp'],[10,0,'tenDown'],[null,5,null],[5,null,null],[5,NaN,null],
])assert.equal(tenRevealCue(initial,final),expected);
console.log('PASS: all built-in question ratings, custom formats, no invented starting score, monotone reveal up/down/same, exact landing, sound direction, 0–30 ballots, stable anonymous shuffle, final single card, 150 ms verdict pause and shared timing');

// A real new round is the only trigger; snapshots, stage changes and reloads
// must not restamp the question or replay the synchronized cue.
assert.equal(QUESTION_ENTRY_MS,340);
assert.equal(QUESTION_IMPACT_MS,88);
const lobby={code:'test',phase:'lobby',roundId:null,index:-1};
for(const game of ['most','ten','guess']){
 const first={code:'test',phase:'voting',game,roundId:'r1',index:0,stage:game==='guess'?'answer':'vote'};
 assert.equal(isQuestionEntrance(lobby,first),true);
 assert.equal(isQuestionEntrance(null,first),false);
 assert.equal(isQuestionEntrance(first,{...first,voted:12}),false);
 assert.equal(isQuestionEntrance(first,{...first,stage:'estimate'}),false);
 assert.equal(isQuestionEntrance({...first,phase:'reveal'},{...first,roundId:'r2',index:1}),true);
 assert.equal(isQuestionEntrance(first,{...first,code:'other'}),false);
}
for(const first of [true,false])for(const reduced of [true,false])for(const elapsed of [0,20,88,120,165]){
 const {offset,delay}=questionCueTiming(first,elapsed,reduced);
 assert(offset>=0&&delay>=0);
 const attack=first?0:.97;
 const landed=elapsed+1000*(delay+attack-offset);
 assert(Math.abs(landed-(reduced?0:QUESTION_IMPACT_MS))<.001);
}
console.log('PASS: new question only, 340 ms visual stamp, existing opening and round audio aligned at 88 ms');

// The opening transition is strictly first-round, never an update or reconnect.
const {isGameEntry,gameEntryCueTiming,GAME_ENTRY_MS,GAME_TEAR_MS}=require('../public/reveal-sequence');
assert.equal(GAME_ENTRY_MS,550);assert.equal(GAME_TEAR_MS,213);
for(const game of ['most','ten','guess']){
 const first={code:'test',game,index:0,phase:'voting',roundId:'r1',stage:game==='guess'?'answer':'vote'};
 assert(isGameEntry(lobby,first));
 assert(!isGameEntry(null,first));
 assert(!isGameEntry(first,{...first,voted:12}));
 assert(!isGameEntry(first,{...first,stage:'estimate'}));
 assert(!isGameEntry({...first,phase:'reveal'},{...first,index:1,roundId:'r2'}));
 assert(!isGameEntry(lobby,{...first,code:'other'}));
}
for(const [cue,target] of [['paper',213],['opening',550]])for(const elapsed of [0,20,180,213,250,450,550]){
 const {offset,delay}=gameEntryCueTiming(cue,elapsed);
 assert(offset>=0&&delay>=0);
 assert(Math.abs(elapsed+1000*(delay-offset)-target)<.001);
}
console.log('PASS: first-game entrance only, 550 ms paper strip, 213 ms tear onset, preserved opening cue after tear');

// Sticker wall: no zero-vote candidates, no ranked layout, bounded sound
// batches, shared timing for the TV and phone, including every possible tie.
const {mostStickerOrder,mostRevealPlan}=require('../public/reveal-sequence');
for(let n=0;n<=30;n++){
 for(let tied=0;tied<=n;tied++){
  const results=Array.from({length:30},(_,i)=>({id:String(i),name:'Joueur '+i,votes:i<n?(i<tied?2:1):0}));
  const order=mostStickerOrder(results,'test-round'),plan=mostRevealPlan(results);
  assert.equal(order.length,n);assert(order.every(r=>r.votes>0));
  assert.deepEqual(order,mostStickerOrder([...results].reverse(),'test-round'));
  assert.equal(plan.duration,verdictMotionDuration({game:'most',results}));
  if(!n){assert.equal(plan.duration,0);continue;}
  assert(plan.avatars.length<=4&&plan.scores.length<=6);
  assert.equal(plan.avatars[0].from,0);assert.equal(plan.avatars.at(-1).to,n);
  const max=Math.max(...order.map(r=>r.votes));
  const others=order.filter(r=>r.votes<max).length;
  assert.equal(plan.scores.at(-1)?.to??0,others);
  assert(plan.hit>plan.avatars.at(-1).at);
  if(others)assert(plan.hit>plan.scores.at(-1).at);
  assert.equal(plan.buttonAt-plan.hit,250);
  assert.equal(plan.duration-plan.buttonAt,110);
  assert(plan.duration<=1670);
 }
}
const mostGate=createRevealGate();
mostGate.update({game:'most',phase:'reveal',code:'test',roundId:'m',stage:'vote',revealDelay:0,revealMotionRemaining:800},null,()=>{},1000);
assert(!mostGate.ready,'reconnecting phone must wait for sticker reveal');
mostGate.reset();
mostGate.update({game:'most',phase:'reveal',code:'test',roundId:'m',stage:'vote',revealDelay:0,revealMotionRemaining:800},null,()=>{},0);
assert(mostGate.ready,'reconnecting TV does not replay the verdict');
mostGate.reset();
console.log('PASS: most votes filtered, stable sticker order, up to 30 players, ties, capped audio bursts, one verdict and shared reconnect timing');

// Concert final: ranking remains complete, tied leaders share the same cue,
// other ranks are competition ranks, and the same plan works for both games.
const {finalRanking,concertFinalPlan,CONCERT_HIT_MS,CONCERT_ACTION_MS}=require('../public/reveal-sequence');
assert.equal(CONCERT_HIT_MS,1990);assert.equal(CONCERT_ACTION_MS,2310);
for(let n=0;n<=30;n++){
 for(let tied=0;tied<=n;tied++){
  const players=Array.from({length:n},(_,i)=>({id:String(i),name:'P'+i,avatar:'🐯'}));
  const scores=Object.fromEntries(players.map((p,i)=>[p.id,i<tied?99:Math.max(0,n-i-1)]));
  const ranking=finalRanking(players,scores),plan=concertFinalPlan(ranking);
  assert.equal(plan.leaders.length+plan.rest.length,n);
  assert.equal(plan.leaders.length,n?Math.max(1,tied):0);
  assert(plan.leaders.every(p=>p.rank===1));
  assert(plan.rest.every(p=>p.rank>1));
  if(plan.rest.length)assert.equal(plan.rest[0].rank,plan.leaders.length+1);
  assert(plan.delays.every(t=>t+140<=plan.hit-180));
  assert(new Set(plan.delays).size<=6);
  assert.equal(plan.hit,1990);assert.equal(plan.actions,2310);
  assert.equal(plan.dense,n>12);
  assert.equal(plan.rows,Math.max(1,Math.ceil(plan.rest.length/(n>12?3:2))));
  assert(ranking.every((p,i)=>!i||ranking[i-1].score>=p.score));
 }
}
const zeroFinal=concertFinalPlan(finalRanking([{id:'A',name:'A'},{id:'B',name:'B'}],{}));
assert.equal(zeroFinal.leaders.length,2,'equal zero scores remain jointly first');
console.log('PASS: concert final, complete 0–30 player ranking, shared top rank, all ties, bounded row reveals and 1.99s guitar verdict');

// Participation cards: only new response IDs animate, never the chosen answer.
const {voteCardKey,voteCardPlan,voteCardCueTiming,VOTE_CARD_FLIP_MS,VOTE_CARD_HOLD_MS,VOTE_CARD_SOUND_GAP_MS}=require('../public/reveal-sequence');
const voters=Array.from({length:30},(_,i)=>({id:String(i),name:'P'+i,avatar:'🐯'}));
for(const [game,stage] of [['most','vote'],['ten','vote'],['guess','answer'],['guess','estimate']]){
 const s={code:'test',game,stage,roundId:'one',phase:'voting',eligible:30,players:voters,respondedIds:['2','0','2','missing']};
 const first=voteCardPlan(s,null,[]);
 assert.equal(first.count,30);assert.deepEqual(first.newIds,[]);
 assert.deepEqual(first.respondents.map(p=>p.id),['2','0']);
 const next=voteCardPlan({...s,respondedIds:['2','0','4']},first.key,['2','0']);
 assert.deepEqual(next.newIds,['4']);
 assert.deepEqual(voteCardPlan({...s,respondedIds:['2','0','4']},first.key,['2','0','4']).newIds,[]);
 assert.deepEqual(voteCardPlan({...s,roundId:'two'},first.key,['2']).newIds,[]);
 assert.notEqual(voteCardKey({...s,stage:'other'}),first.key);
 assert.equal(voteCardPlan({...s,eligible:0},first.key,[]).count,0);
}
assert.equal(VOTE_CARD_FLIP_MS,250);assert(VOTE_CARD_HOLD_MS>VOTE_CARD_FLIP_MS);
assert.equal(VOTE_CARD_SOUND_GAP_MS,145);
assert.deepEqual(voteCardCueTiming(0),{offset:0,delay:.1});
assert.deepEqual(voteCardCueTiming(120),{offset:.02,delay:0});
console.log('PASS: participation cards, 30 slots, distinct phases, reconnect and duplicate suppression, midpoint sound timing');

// The phone must not reveal either Ten score before the TV gauge lands,
// even when reconnecting after the initial reveal delay elapsed.
const tenGate=createRevealGate();
const tenSnapshot={game:'ten',phase:'reveal',code:'test',roundId:'t',stage:'vote',revealDelay:0,revealMotionRemaining:600};
tenGate.update(tenSnapshot,null,()=>{},1400);
assert(!tenGate.ready,'reconnecting Ten participant must wait for the gauge');
tenGate.reset();
tenGate.update({...tenSnapshot,revealMotionRemaining:0},null,()=>{},1400);
assert(tenGate.ready,'after the gauge, reconnect shows the verdict immediately');
tenGate.reset();
console.log('PASS: reconnect waits for Ten gauge landing');

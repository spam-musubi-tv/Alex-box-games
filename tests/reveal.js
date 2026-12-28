const assert=require('node:assert/strict');
const {initialTenRating,tenRatingAtTime,verdictMotionDuration,tenRevealCue}=require('../public/reveal-sequence');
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
assert.equal(verdictMotionDuration({game:'guess',summary:{yes:2}}),1100);
for(const [initial,final,expected] of [
  [4,8,'tenUp'],[10,2,'tenDown'],[4,4,'tenStable'],[2.5,2.54,'tenStable'],
  [0,10,'tenUp'],[10,0,'tenDown'],[null,5,null],[5,null,null],[5,NaN,null],
])assert.equal(tenRevealCue(initial,final),expected);
console.log('PASS: all built-in question ratings, custom formats, no invented starting score, monotone reveal up/down/same, exact landing, sound direction and shared timing');

const assert=require('node:assert/strict');
const {parse,timing,MARK_START,MARK_DURATION}=require('../public/ten-design');
const {initialTenRating}=require('../public/reveal-sequence');
const {ten}=require('../games');
for(const q of Object.values(ten).flat()){
 const parsed=parse(q);
 assert.ok(parsed,q);
 assert.equal(parsed.rating,initialTenRating(q),q);
 assert.ok(parsed.detail.length>0,q);
}
for(const [q,n] of [["C'est un 4 mais iel cuisine.",4],["C’est une 0 mais iel est gentil.",0],["C’est un.e 10 mais iel parle mal aux serveurs.",10],["C’est un 7,5 / 10 — mais iel chante.",7.5],["C’est un(e) 3 mais iel a 10 chats.",3]]){
 assert.equal(parse(q).rating,n);assert.equal(initialTenRating(q),n);
}
assert.equal(parse("Iel a 4 chats."),null);
assert.equal(parse("C’est un 11 mais iel cuisine."),null);
assert.equal(parse("C’est un 4 mais"),null);
for(const delay of [0,550])for(const elapsed of [0,30,125,200,600]){
 const t=timing(elapsed,delay);
 assert.ok(Math.abs((elapsed/1000+t.delay-t.offset+.05)-(MARK_START+delay)/1000)<1e-10);
}
assert.equal(MARK_DURATION,260);
console.log('PASS: all built-in Ten posters, arbitrary and decimal scores, malformed fallback, marker attack alignment with and without paper transition');

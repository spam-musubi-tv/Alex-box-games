// In-memory transport: tests actual server handlers without npm dependencies.
const assert=require('node:assert/strict');const vm=require('node:vm');const fs=require('node:fs');const path=require('node:path');const {createRequire}=require('node:module');
const realRequire=createRequire(path.resolve(__dirname,'../server.js'));let connect,expire;const peers=new Map(),groups=new Map(),events=[];
const io={on:(e,f)=>{connect=f},to:id=>({emit:(e,s)=>events.push({id,e,s})}),sockets:{adapter:{rooms:groups},sockets:peers}};
const app={get(){},use(){}};const express=()=>app;express.static=()=>{};
const sandbox={require:n=>n==='express'?express:n==='socket.io'?{Server:function(){return io}}:n==='http'?{createServer:()=>({listen(){}})}:n==='qrcode'?{}:realRequire(n),__dirname:path.resolve(__dirname,'..'),process,console,setTimeout:f=>{expire=f;return 1},clearTimeout(){}};
vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'../server.js'),'utf8'),sandbox);
function peer(id){const handlers={};const p={id,data:{},on:(e,f)=>handlers[e]=f,join:g=>{if(!groups.has(g))groups.set(g,new Set());groups.get(g).add(id)},leave:g=>groups.get(g)?.delete(id),send(e,d={}){let result;handlers[e](d,r=>result=r);return result}};peers.set(id,p);connect(p);return p;}
const h=peer('h'),a=peer('a'),b=peer('b');const {code}=h.send('host:create');
const pa=a.send('player:join',{code,name:'A',avatar:'🐯'}).playerId;
assert.equal(b.send('player:join',{code,name:'B',avatar:'invalid'}).ok,false);
const pb=b.send('player:join',{code,name:'B',avatar:'🤠'}).playerId;
const state=()=>events.filter(x=>x.e==='host:state').at(-1).s;const ok=(p,e,d)=>assert.equal(p.send(e,d).ok,true,e);const vote=(p,v)=>ok(p,'player:vote',{targetId:v,index:state().index,roundId:state().roundId,stage:state().stage});
function start(game){ok(h,'host:game',{game});ok(h,'host:settings',{questions:'Test'});ok(h,'host:start');}
assert.equal(state().players[0].avatar,'🐯');assert.equal(state().players[1].avatar,'🤠');start('most');vote(a,pb);vote(b,pb);assert.equal(state().results[0].votes,2);ok(h,'host:next');assert.equal(state().phase,'finished');ok(h,'host:reset');
start('ten');vote(a,0);vote(b,10);assert.equal(state().summary.average,5);assert.equal(state().summary.counts[0],1);ok(h,'host:reset');
start('guess');vote(a,'yes');vote(b,'no');assert.equal(state().stage,'estimate');assert.equal(state().summary,null);assert.equal(a.send('player:vote',{targetId:'yes',stage:'answer',index:0}).ok,false);vote(a,1);vote(b,2);assert.equal(state().summary.yes,1);assert.equal(state().summary.no,1);assert.equal(state().allTime[pa],100);assert.equal(state().allTime[pb],75);assert.equal(Object.hasOwn(state().summary,'scores'),false);ok(h,'host:next');ok(h,'host:reset');assert.equal(state().players.length,2);assert.equal(state().phase,'lobby');// No fabricated answers at end of countdown.
start('most');
vote(a,pb);
expire();
assert.equal(state().results.find(r=>r.id===pb).votes,1);
ok(h,'host:reset');
start('ten');
a.send('player:draft',{value:6,index:0,roundId:state().roundId,stage:'vote'});
expire();
assert.equal(state().summary.counts[6],1);
assert.equal(state().summary.counts[10],0);
assert.equal(state().summary.count,1);
ok(h,'host:reset');
// A note moved after validation counts at the end of the countdown.
start('ten');
vote(a,10);
a.send('player:draft',{value:3,index:0,roundId:state().roundId,stage:'vote'});
expire();
assert.equal(state().summary.counts[3],1);
ok(h,'host:reset');
// Les Aveux: only a real draft is counted on expiry.
start('guess');
vote(a,'yes');
vote(b,'no');
a.send('player:draft',{value:2,index:0,roundId:state().roundId,stage:'estimate'});
expire();
assert.equal(state().allTime[pa],75);
assert.equal(state().allTime[pb]||0,0);
ok(h,'host:reset');
console.log('PASS: three games, scoring, privacy of public payload, lobby continuity');
// Final explicit answer produces a host-only participation snapshot before
// immediately advancing the authoritative round. No choices are disclosed.
start('most');const from=events.length;vote(a,pb);vote(b,pa);
const completion=events.slice(from).filter(x=>x.s?.participationComplete);
assert.equal(completion.length,1);assert.equal(completion[0].id,'h');assert.equal(completion[0].e,'host:state');
const completed=completion[0].s;
assert.equal(completed.phase,'voting');assert.equal(completed.voted,completed.eligible);
assert.equal(JSON.stringify(completed.respondedIds),JSON.stringify([pa,pb]));
assert.equal(completed.summary,null);assert.equal(completed.results.length,0);
assert.equal(state().phase,'reveal');
console.log('PASS: final participation snapshot is host-only, anonymous and precedes immediate reveal');

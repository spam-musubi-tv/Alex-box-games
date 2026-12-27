// Fit the active game stage, not the setup forms. Never clip question text.
(() => {
 let active=null, frame=0;
 function fit(){
  frame=0;if(!active||active.classList.contains('hidden'))return;
  active.style.zoom='1';active.style.width='';
  // Phones keep accessible touch targets; the user can scroll if content exceeds the viewport.
  if(document.body.classList.contains('player-page'))return;
  const main=active.parentElement, rect=active.getBoundingClientRect();
  const bottom=parseFloat(getComputedStyle(main).paddingBottom)||0;
  const available=Math.max(1,window.innerHeight-rect.top-bottom-12);
  const width=main.clientWidth-parseFloat(getComputedStyle(main).paddingLeft)-parseFloat(getComputedStyle(main).paddingRight);
  active.style.width=`${width}px`;
  const natural=active.getBoundingClientRect().height;
  if(natural>available){active.style.zoom=String(Math.max(.05,Math.min(1,available/natural)));}
  for(let i=0;i<3;i++){const overflow=document.documentElement.scrollHeight-window.innerHeight;if(overflow<=0)break;const height=active.getBoundingClientRect().height;active.style.zoom=String(Math.max(.05,Number(active.style.zoom)*(height-overflow-4)/height));}
 }
 function schedule(){if(!frame)frame=requestAnimationFrame(fit)}
 window.scheduleGameFit=schedule;
 window.fitGame=(id,enabled)=>{
  const next=enabled?document.getElementById(id):null;
  if(active!==next&&active){active.style.zoom='';active.style.width='';}
  active=next;document.body.classList.toggle('game-fit',enabled);schedule();
 };
 window.addEventListener('resize',schedule);
 window.visualViewport?.addEventListener('resize',schedule);
 document.fonts?.ready.then(schedule);
})();

(() => {
  'use strict';
  const q=s=>document.querySelector(s), key='daylight-daily-streak-v1';
  const dateKey=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  const today=()=>dateKey(new Date());
  function shift(s,n){const d=new Date(s+'T12:00:00');d.setDate(d.getDate()+n);return dateKey(d);}
  let records={};
  try {
    const saved=JSON.parse(localStorage.getItem(key)||'{}');
    for(const [date,kinds] of Object.entries(saved))if(/^\d{4}-\d{2}-\d{2}$/.test(date)&&Array.isArray(kinds))records[date]=kinds.filter(k=>['journal','location'].includes(k));
  } catch {}
  const active=d=>Boolean(records[d]?.length);
  function current(){
    let d=today(), count=0;if(!active(d))d=shift(d,-1);
    while(active(d)&&count<10000){count++;d=shift(d,-1);}return count;
  }
  function best(){
    const days=Object.keys(records).filter(active).sort();let longest=0,run=0,prev='';
    for(const d of days){run=prev&&shift(prev,1)===d?run+1:1;longest=Math.max(longest,run);prev=d;}
    return longest;
  }
  const milestones=[3,7,14,30,60,100,200,365];
  let serial=0;
  function flame(){
    const id='flame'+(++serial);
    return '<svg viewBox="0 0 100 120" role="img" aria-label="Daylight flame"><defs>'+
      '<linearGradient id="'+id+'a" x2=".75" y2="1"><stop stop-color="#fff18a"/><stop offset=".32" stop-color="#ffad32"/><stop offset=".72" stop-color="#ff642e"/><stop offset="1" stop-color="#e83b42"/></linearGradient>'+
      '<linearGradient id="'+id+'b" x2=".4" y2="1"><stop stop-color="#fffbd1"/><stop offset=".55" stop-color="#ffe36c"/><stop offset="1" stop-color="#ff962c"/></linearGradient></defs>'+
      '<g class="flame-outer"><path d="M54 4C61 29 84 38 89 62c8 30-10 53-39 54C20 117 4 97 9 73c3-17 15-29 28-41-2 15 2 22 8 26C57 41 48 24 54 4Z" fill="url(#'+id+'a)"/>'+
      '<path d="M54 12c3 21 22 35 28 53" fill="none" stroke="#fff0a0" stroke-opacity=".65" stroke-width="3" stroke-linecap="round"/></g>'+
      '<path class="flame-inner" d="M51 55c6 15 23 23 23 37 0 14-10 23-25 23-16 0-26-10-24-24 1-10 9-20 18-28-1 10 2 16 6 19 5-10 1-18 2-27Z" fill="url(#'+id+'b)"/>'+
      '</svg>';
  }
  function setFlame(selector){q(selector).innerHTML=flame();}
  setFlame('#streakArt');setFlame('#streakBigArt');setFlame('#journalStreakArt');setFlame('#widgetFlame');
  function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
  function render(){
    const n=current(), done=active(today()), next=milestones.find(m=>m>n)||Math.ceil((n+1)/100)*100;
    q('#streakCount').textContent=n+' '+(n===1?'day':'days');
    q('#streakTitle').textContent=n+' day streak';
    q('#streakHint').textContent=done?'Today’s streak is saved.':n?'Log today to keep your streak.':'Journal or choose a location to start.';
    q('#openStreak').classList.toggle('streak-active',done||n>0);
    q('#streakDialog').classList.toggle('streak-active',done||n>0);
    q('#journalStreakText').textContent=done?'Today’s streak is saved · '+n+' days':'Log a journal to start or keep your streak';
    const mini=q('#streakMini'), week=q('#streakWeek');mini.replaceChildren();week.replaceChildren();
    for(let i=6;i>=0;i--){
      const d=shift(today(),-i), on=active(d), label=new Intl.DateTimeFormat(undefined,{weekday:'short'}).format(new Date(d+'T12:00:00'));
      const dot=el('span','streak-dot'+(on?' lit':'')+(i===0?' today':''),on?'✓':i===0?'•':'');
      mini.append(dot);
      const day=el('div','streak-week-day'+(on?' lit':'')+(i===0?' today':''));
      day.append(el('small','',i===0?'Today':label),el('strong','',on?'✓':String(new Date(d+'T12:00:00').getDate())));
      day.setAttribute('aria-label',label+(on?', completed':', no activity'));week.append(day);
    }
    q('#streakDetail').textContent='Best streak · '+best()+' days. Write a journal or choose a location each day to keep the flame going.';
    q('#milestoneTitle').textContent='Next milestone · '+next+' days';
    q('#milestoneProgress').textContent=n+' / '+next;
    q('#milestoneFill').style.width=Math.min(100,n/next*100)+'%';
  }
  function celebrate(n){
    const art=q('#openStreak');art.classList.remove('streak-celebrate');void art.offsetWidth;art.classList.add('streak-celebrate');
    if(typeof toast==='function')toast(milestones.includes(n)?'Milestone reached · '+n+' days!':'Daily streak saved · '+n+' '+(n===1?'day':'days'));
  }
  addEventListener('daylight:activity',e=>{
    const kind=e.detail?.kind;if(!['journal','location'].includes(kind))return;
    const d=today(), was=active(d);
    if(!records[d])records[d]=[];
    if(!records[d].includes(kind)){
      records[d].push(kind);
      try{localStorage.setItem(key,JSON.stringify(records));}catch{return;}
    }
    render();if(!was)celebrate(current());
  });
  q('#openStreak').onclick=q('#journalStreak').onclick=()=>{render();q('#streakDialog').showModal();};
  q('#closeStreak').onclick=()=>q('#streakDialog').close();
  q('#streakJournal').onclick=()=>{q('#streakDialog').close();q('#plannerTab').click();location.hash='planner/journal';window.scrollTo({top:0,behavior:'smooth'});};
  q('#streakLocation').onclick=()=>{
    q('#streakDialog').close();q('#dashboardTab').click();
    requestAnimationFrame(()=>{q('.weather').scrollIntoView({behavior:'smooth'});q('#cityInput').focus({preventScroll:true});});
  };
  q('#widgetGuideButton').onclick=()=>{
    q('#streakDialog').close();
    q('#widgetStreak').textContent=current()+' day streak';
    const tasks=window.DaylightPlanner?.summary().tasks.filter(t=>!t.done)||[];
    q('#widgetTask').textContent=tasks.length?'Next · '+tasks[0].text:'No open tasks today';
    q('#widgetGuide').showModal();
  };
  q('#closeWidgetGuide').onclick=()=>q('#widgetGuide').close();
  if(new URLSearchParams(location.search).get('widget')==='1'){
    document.body.classList.add('compact-mode');q('#compactView').hidden=false;setFlame('#compactFlame');
    const url=new URL(location.href);url.searchParams.delete('widget');url.hash='planner';q('#compactOpen').href=url.href;
  }
  function compact(){
    if(!document.body.classList.contains('compact-mode'))return;
    q('#compactTime').textContent=new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit'}).format(new Date());
    q('#compactStreak').textContent=current()+' day streak';
    const tasks=window.DaylightPlanner?.summary().tasks.filter(t=>!t.done)||[];
    q('#compactTask').textContent=tasks.length?'Next · '+tasks[0].text:'No open tasks today';
  }
  window.DaylightStreak={summary:()=>({days:current(),best:best(),today:active(today())})};
  render();compact();setInterval(()=>{render();compact();},15000);
  addEventListener('storage',e=>{if(e.key===key){try{records=JSON.parse(e.newValue||'{}');render();}catch{}}});
})();

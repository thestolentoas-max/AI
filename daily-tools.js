(() => {
  'use strict';
  const q=s=>document.querySelector(s), key='daylight-planner-v1';
  const empty=()=>({version:1,tasks:[],habits:[],notes:{},checkins:{},sessions:[]});
  let data=empty();
  const id=()=>window.crypto?.randomUUID?.() || Date.now().toString(36)+Math.random().toString(36).slice(2);
  const dateKey=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  const today=()=>dateKey(new Date());
  const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(new Date(s+'T12:00:00').getTime());
  function shift(s,n) { const d=new Date(s+'T12:00:00'); d.setDate(d.getDate()+n); return dateKey(d); }
  function normalize(raw) {
    if (!raw || raw.version!==1 || !Array.isArray(raw.tasks) || !Array.isArray(raw.habits) || !Array.isArray(raw.sessions)) throw new Error('Invalid backup');
    const out=empty(), text=v=>typeof v==='string'?v.slice(0,120):'';
    out.tasks=raw.tasks.slice(0,5000).filter(t=>t&&validDate(t.date)&&text(t.text)).map(t=>({
      id:text(t.id)||id(),text:text(t.text),date:t.date,done:!!t.done,
      priority:['high','normal','low'].includes(t.priority)?t.priority:'normal',
      time:typeof t.time==='string'&&/^\d{2}:\d{2}$/.test(t.time)?t.time:''
    }));
    out.habits=raw.habits.slice(0,500).filter(h=>h&&text(h.text)).map(h=>({
      id:text(h.id)||id(),text:text(h.text).slice(0,80),
      days:Array.isArray(h.days)?[...new Set(h.days.filter(validDate))].slice(-10000):[]
    }));
    for (const [date,note] of Object.entries(raw.notes||{})) if(validDate(date)&&typeof note==='string') out.notes[date]=note.slice(0,12000);
    for (const [date,c] of Object.entries(raw.checkins||{})) if(validDate(date)&&c&&Number.isInteger(c.mood)&&c.mood>=0&&c.mood<5&&Number.isInteger(c.energy)&&c.energy>=1&&c.energy<=5) out.checkins[date]={mood:c.mood,energy:c.energy};
    out.sessions=raw.sessions.slice(-10000).filter(s=>s&&validDate(s.date)&&Number.isFinite(s.seconds)&&s.seconds>0&&s.seconds<=43200).map(s=>({date:s.date,seconds:s.seconds}));
    return out;
  }
  try { const saved=JSON.parse(localStorage.getItem(key)); if(saved?.version===1) data=normalize(saved); } catch {}
  function save() {
    try { localStorage.setItem(key,JSON.stringify(data)); return true; }
    catch { q('#backupStatus').textContent='Storage is full or unavailable. Download a backup to keep your changes.'; return false; }
  }
  function el(tag,cls,txt) { const n=document.createElement(tag); if(cls)n.className=cls; if(txt!==undefined)n.textContent=txt; return n; }
  let day=today(), mood=null, editing=null;
  function showPanel() {
    const section=location.hash.split('/')[1] || 'today';
    const panel=['today','habits','journal','insights'].includes(section)?section:'today';
    q('#plannerView').dataset.panel=panel;
    document.querySelectorAll('[data-plan-panel]').forEach(p=>p.hidden=p.dataset.planPanel!==panel);
    document.querySelectorAll('[data-plan-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.planTab===panel)));
    q('#plannerSubtitle').textContent=({today:'Your day at a glance.',habits:'Your daily routines.',journal:'Your notes and check-ins.',insights:'Your progress over time.'})[panel];
  }
  document.querySelectorAll('[data-plan-tab]').forEach(b=>b.onclick=()=>{location.hash=b.dataset.planTab==='today'?'planner':'planner/'+b.dataset.planTab;showPanel();});
  addEventListener('hashchange',showPanel);
  showPanel();
  const moods=[['😞','Low'],['🙁','Uneasy'],['😐','Okay'],['🙂','Good'],['😄','Great']];
  const taskOrder={high:0,normal:1,low:2};
  function minutes(date) { return Math.round(data.sessions.filter(s=>s.date===date).reduce((sum,s)=>sum+s.seconds,0)/60); }
  function taskRows() {
    const list=q('#taskList'); list.replaceChildren();
    const tasks=data.tasks.filter(t=>t.date===day).sort((a,b)=>Number(a.done)-Number(b.done)||taskOrder[a.priority]-taskOrder[b.priority]||(a.time||'99:99').localeCompare(b.time||'99:99'));
    q('#taskCount').textContent=tasks.filter(t=>t.done).length+' / '+tasks.length+' done';
    if(!tasks.length) list.append(el('li','empty','No tasks for this day yet.'));
    tasks.forEach(t=>{
      const row=el('li','plan-row'+(t.done?' completed':'')), cb=el('input'); cb.type='checkbox';cb.checked=t.done;
      cb.setAttribute('aria-label','Complete '+t.text);
      cb.onchange=()=>{t.done=cb.checked;save();render();};
      const copy=el('span','plan-copy',t.text); if(t.time) copy.append(el('small','',t.time));
      const tag=el('span','priority-tag '+t.priority,t.priority);
      const edit=el('button','name-edit','Edit');edit.type='button';
      edit.onclick=()=>{
        editing=t;q('#editTaskText').value=t.text;q('#editTaskDate').value=t.date;
        q('#editTaskTime').value=t.time;q('#editTaskPriority').value=t.priority;q('#taskEditor').showModal();
      };
      const remove=el('button','remove','×'); remove.type='button';remove.setAttribute('aria-label','Remove '+t.text);
      remove.onclick=()=>{data.tasks=data.tasks.filter(x=>x!==t);save();render();};
      row.append(cb,copy,tag,edit,remove);list.append(row);
    });
  }
  function streak(h) {
    const days=new Set(h.days); let d=day, count=0;
    if(!days.has(d)) d=shift(d,-1);
    while(days.has(d)&&count<10000){count++;d=shift(d,-1);}
    return count;
  }
  function habitRows() {
    const list=q('#habitList');list.replaceChildren();
    if(!data.habits.length)list.append(el('li','empty','Add a habit to start a daily streak.'));
    data.habits.forEach(h=>{
      const row=el('li','plan-row'), cb=el('input');cb.type='checkbox';cb.checked=h.days.includes(day);
      cb.setAttribute('aria-label','Check in '+h.text);
      cb.onchange=()=>{h.days=cb.checked?[...h.days,day]:h.days.filter(d=>d!==day);save();render();};
      const copy=el('span','plan-copy',h.text);copy.append(el('small','',streak(h)+' day streak'));
      const remove=el('button','remove','×');remove.type='button';remove.setAttribute('aria-label','Remove '+h.text);
      remove.onclick=()=>{if(!confirm('Remove this habit and its check-ins?'))return;data.habits=data.habits.filter(x=>x!==h);save();render();};
      row.append(cb,copy,remove);list.append(row);
    });
  }
  function moodButtons() {
    const wrap=q('#moodChoices');wrap.replaceChildren();
    moods.forEach(([icon,label],i)=>{
      const b=el('button');b.type='button';b.setAttribute('aria-pressed',String(i===mood));
      b.append(el('b','',icon),el('span','',label));b.onclick=()=>{mood=i;moodButtons();q('#checkinStatus').textContent='Unsaved';};wrap.append(b);
    });
  }
  function stats() {
    const tasks=data.tasks.filter(t=>t.date===day), done=tasks.filter(t=>t.done).length;
    const habits=data.habits.filter(h=>h.days.includes(day)).length, wrap=q('#planStats');wrap.replaceChildren();
    [['Tasks',done+'/'+tasks.length],['Habits',habits+'/'+data.habits.length],['Focus',minutes(day)+' min']].forEach(([label,val])=>{
      const card=el('div','plan-stat');card.append(el('strong','',val),el('span','',label));wrap.append(card);
    });
  }
  function progress() {
    const days=Array.from({length:7},(_,i)=>shift(today(),i-6)), vals=days.map(minutes), max=Math.max(25,...vals);
    const wrap=q('#progressChart');wrap.replaceChildren();
    days.forEach((d,i)=>{
      const tasks=data.tasks.filter(t=>t.date===d), dayEl=el('div','progress-day');
      const track=el('div','planner-progress-track'), bar=el('div','progress-bar');
      bar.style.height=Math.max(2,vals[i]/max*100)+'%';track.append(bar);
      dayEl.append(el('strong','',vals[i]+'m'),track,el('div','',new Intl.DateTimeFormat(undefined,{weekday:'short'}).format(new Date(d+'T12:00:00'))),el('div','',tasks.filter(t=>t.done).length+'/'+tasks.length));
      wrap.append(dayEl);
    });
  }
  function week() {
    const start=shift(day,-((new Date(day+'T12:00:00').getDay()+6)%7)), wrap=q('#planWeek');
    wrap.replaceChildren();
    for(let i=0;i<7;i++){
      const d=shift(start,i), date=new Date(d+'T12:00:00'), tasks=data.tasks.filter(t=>t.date===d);
      const b=el('button');b.type='button';b.setAttribute('aria-pressed',String(d===day));
      b.append(el('small','',new Intl.DateTimeFormat(undefined,{weekday:'short'}).format(date)),
        el('strong','',String(date.getDate())),el('small','week-count',tasks.length?tasks.filter(t=>t.done).length+'/'+tasks.length:'—'));
      b.onclick=()=>{day=d;render();};wrap.append(b);
    }
  }
  function wellbeing() {
    const wrap=q('#wellbeingChart');wrap.replaceChildren();
    for(let i=0;i<7;i++){
      const d=shift(today(),i-6), check=data.checkins[d], row=el('div','wellbeing-day');
      const track=el('div','wellbeing-track'), bar=el('i');
      bar.style.height=(check?check.energy*20:2)+'%';track.append(bar);
      row.append(el('span','',check?check.energy+'/5':'—'),track,
        el('span','',new Intl.DateTimeFormat(undefined,{weekday:'short'}).format(new Date(d+'T12:00:00'))),
        el('span','',check?moods[check.mood][0]:'·'));wrap.append(row);
    }
  }
  function render() {
    q('#planDate').value=day;taskRows();habitRows();stats();progress();week();wellbeing();
    const check=data.checkins[day];mood=check?check.mood:null;
    q('#energyRange').value=check?check.energy:3;q('#energyValue').textContent=q('#energyRange').value+' / 5';
    q('#checkinStatus').textContent=check?'Saved':'';
    moodButtons();q('#dailyNotes').value=data.notes[day]||'';q('#noteStatus').textContent='Autosaved';q('#journalLogStatus').textContent='';
  }
  q('#planPrev').onclick=()=>{day=shift(day,-1);render();};
  q('#planNext').onclick=()=>{day=shift(day,1);render();};
  q('#planToday').onclick=()=>{day=today();render();};
  q('#planDate').onchange=()=>{if(validDate(q('#planDate').value)){day=q('#planDate').value;render();}};
  q('#taskForm').onsubmit=e=>{
    e.preventDefault();const text=q('#taskText').value.trim();if(!text)return;
    data.tasks.push({id:id(),text,date:day,done:false,priority:q('#taskPriority').value,time:q('#taskTime').value});
    q('#taskText').value='';q('#taskTime').value='';save();render();
  };
  q('#closeTaskEditor').onclick=()=>q('#taskEditor').close();
  q('#editTaskForm').onsubmit=e=>{
    e.preventDefault();const text=q('#editTaskText').value.trim(), date=q('#editTaskDate').value;
    if(!editing||!text||!validDate(date))return;
    Object.assign(editing,{text,date,time:q('#editTaskTime').value,priority:q('#editTaskPriority').value});
    q('#taskEditor').close();editing=null;save();render();
  };
  q('#habitForm').onsubmit=e=>{
    e.preventDefault();const text=q('#habitText').value.trim();if(!text)return;
    data.habits.push({id:id(),text,days:[]});q('#habitText').value='';save();render();
  };
  q('#energyRange').oninput=()=>{q('#energyValue').textContent=q('#energyRange').value+' / 5';q('#checkinStatus').textContent='Unsaved';};
  q('#saveCheckin').onclick=()=>{
    if(mood===null){q('#checkinStatus').textContent='Choose a mood first.';return;}
    data.checkins[day]={mood,energy:Number(q('#energyRange').value)};save();q('#checkinStatus').textContent='Saved';
  };
  q('#dailyNotes').oninput=()=>{
    data.notes[day]=q('#dailyNotes').value; const saved=save();q('#noteStatus').textContent=saved?'Draft autosaved':'Not saved';q('#journalLogStatus').textContent='';
  };
  q('#logJournal').onclick=()=>{
    const note=q('#dailyNotes').value.trim();
    if(!note){q('#journalLogStatus').textContent='Write an entry first.';q('#dailyNotes').focus();return;}
    data.notes[day]=q('#dailyNotes').value;
    if(save()){q('#journalLogStatus').textContent='Journal logged.';dispatchEvent(new CustomEvent('daylight:activity',{detail:{kind:'journal'}}));}
  };
  window.DaylightPlanner={
    summary(date=today()) {
      if(date==='tomorrow')date=shift(today(),1);
      if(!validDate(date))date=today();
      return {
        date,tasks:data.tasks.filter(t=>t.date===date).map(t=>({id:t.id,text:t.text,done:t.done,priority:t.priority,time:t.time})),
        habits:data.habits.map(h=>({id:h.id,text:h.text,done:h.days.includes(date)})),focusMinutes:minutes(date)
      };
    },
    addTask(text,date=today(),options={}) {
      if(date==='tomorrow')date=shift(today(),1);
      if(!validDate(date))date=today();
      text=String(text).trim().slice(0,120);if(!text)return false;
      const priority=['high','normal','low'].includes(options.priority)?options.priority:'normal';
      const time=/^\d{2}:\d{2}$/.test(options.time||'')?options.time:'';
      data.tasks.push({id:id(),text,date,done:false,priority,time});save();render();return true;
    },
    updateTask(taskId,changes) {
      const task=data.tasks.find(t=>t.id===taskId);if(!task)return false;
      if(typeof changes.done==='boolean')task.done=changes.done;
      if(validDate(changes.date))task.date=changes.date;
      if(['high','normal','low'].includes(changes.priority))task.priority=changes.priority;
      if(typeof changes.time==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(changes.time))task.time=changes.time;
      save();render();return true;
    },
    allTasks(){return data.tasks.map(t=>({...t}));},
    checkHabit(habitId,date=today()) {
      const habit=data.habits.find(h=>h.id===habitId);if(!habit)return false;
      if(date==='tomorrow')date=shift(today(),1);
      if(!validDate(date))date=today();
      if(!habit.days.includes(date))habit.days.push(date);
      save();render();return true;
    },
    journal(date=today()) {
      if(date==='tomorrow')date=shift(today(),1);
      return data.notes[validDate(date)?date:today()]||'';
    },
    searchJournal(query) {
      const term=String(query).toLowerCase();
      return Object.entries(data.notes).filter(([,note])=>note.toLowerCase().includes(term))
        .sort(([a],[b])=>b.localeCompare(a)).slice(0,5).map(([date,note])=>({date,note:note.slice(0,240)}));
    },
    appendJournal(text,date=today()) {
      if(date==='tomorrow')date=shift(today(),1);
      if(!validDate(date))date=today();
      text=String(text).trim();if(!text)return false;
      data.notes[date]=((data.notes[date]?data.notes[date]+'\n\n':'')+text).slice(0,12000);
      const saved=save();render();
      if(saved)dispatchEvent(new CustomEvent('daylight:activity',{detail:{kind:'journal'}}));
      return saved;
    },
    selectDate(date) {
      if(date==='tomorrow')date=shift(today(),1);
      day=validDate(date)?date:today();render();
    },
    open(section='today') {
      location.hash=section==='today'?'planner':'planner/'+section;
    }
  };
  const templates={
    morning:'Top priority:\n\nWhat would make today a good day?\n\nWhat do I need to prepare?\n',
    evening:'What went well today?\n\nWhat did I learn?\n\nWhat should I carry into tomorrow?\n'
  };
  document.querySelectorAll('[data-template]').forEach(b=>b.onclick=()=>{
    const note=q('#dailyNotes'), prompt=templates[b.dataset.template];
    note.value=(note.value.trim()?note.value.trimEnd()+'\n\n':'')+prompt;
    note.dispatchEvent(new Event('input'));note.focus();
  });
  addEventListener('daylight:timer-complete',e=>{
    if(e.detail.mode!=='focus'||!Number.isFinite(e.detail.seconds))return;
    data.sessions.push({date:dateKey(new Date(e.detail.at)),seconds:e.detail.seconds});save();stats();progress();
  });
  q('#exportPlanner').onclick=()=>{
    const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}), url=URL.createObjectURL(blob), a=el('a');
    a.href=url;a.download='daylight-planner-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    q('#backupStatus').textContent='Backup downloaded.';
  };
  q('#importPlanner').onclick=()=>q('#backupFile').click();
  q('#backupFile').onchange=async()=>{
    const file=q('#backupFile').files[0];if(!file)return;
    try {
      if(file.size>10000000)throw new Error('Too large');
      const restored=normalize(JSON.parse(await file.text()));
      if(confirm('Replace your current planner with this backup?')){data=restored;save();render();q('#backupStatus').textContent='Planner restored.';}
    } catch {q('#backupStatus').textContent='This file is not a valid Daylight planner backup.';}
    q('#backupFile').value='';
  };
  render();
  addEventListener('storage',e=>{
    if(e.key!==key||!e.newValue)return;
    try{data=normalize(JSON.parse(e.newValue));render();}catch{}
  });
})();

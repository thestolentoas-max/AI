(() => {
  'use strict';
  let pending=null, topic='';
  const dateKey=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  function shift(n){const d=new Date();d.setDate(d.getDate()+n);return dateKey(d);}
  function resolveDate(text){
    const t=text.toLowerCase(), iso=t.match(/\b\d{4}-\d{2}-\d{2}\b/);
    if(iso&&!Number.isNaN(new Date(iso[0]+'T12:00:00').getTime()))return iso[0];
    if(/\btomorrow\b/.test(t))return shift(1);
    if(/\byesterday\b/.test(t))return shift(-1);
    const days=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
    const i=days.findIndex(d=>new RegExp('\\b'+d+'\\b').test(t));
    if(i>=0)return shift((i-new Date().getDay()+7)%7||7);
    return shift(0);
  }
  function label(date){return date===shift(0)?'today':date===shift(1)?'tomorrow':date===shift(-1)?'yesterday':date;}
  function timeFrom(t){
    const m=t.match(/\bat\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i);
    if(!m)return '';
    let h=Number(m[1]),min=Number(m[2]||0);
    if(m[3]){if(h<1||h>12)return '';h=h%12+(m[3].toLowerCase()==='pm'?12:0);}
    if(h>23||min>59)return '';
    return String(h).padStart(2,'0')+':'+String(min).padStart(2,'0');
  }
  function clean(t){
    return t.replace(/\b(?:for\s+)?(?:today|tomorrow|yesterday|(?:next\s+)?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b/gi,'')
      .replace(/\b(?:on\s+)?\d{4}-\d{2}-\d{2}\b/g,'')
      .replace(/\bat\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?\b/gi,'')
      .replace(/\b(?:high|normal|low)\s+priority\b/gi,'')
      .replace(/^[\s:,-]+|[\s:,.!-]+$/g,'').trim();
  }
  function priority(t){return /\b(high|urgent|important)\b/i.test(t)?'high':/\blow priority\b/i.test(t)?'low':'normal';}
  function matchOne(items,term){
    const s=term.toLowerCase().trim();
    if(!s)return null;
    const exact=items.filter(x=>x.text.toLowerCase()===s);
    const matches=exact.length?exact:items.filter(x=>x.text.toLowerCase().includes(s));
    return matches.length===1?matches[0]:null;
  }
  function summarize(text){
    const sentences=text.match(/[^.!?\n]+[.!?]?/g)?.map(s=>s.trim()).filter(Boolean)||[];
    if(sentences.length<=3)return sentences.join('\n');
    const counts=new Map(), words=s=>(s.toLowerCase().match(/\b[a-z]{4,}\b/g)||[]).filter(w=>!['that','this','with','have','were','from','today','what','would','about','will','then'].includes(w));
    sentences.forEach(s=>words(s).forEach(w=>counts.set(w,(counts.get(w)||0)+1)));
    return sentences.map((s,i)=>({s,i,score:words(s).reduce((n,w)=>n+(counts.get(w)||0),0)/Math.sqrt(Math.max(1,words(s).length))}))
      .sort((a,b)=>b.score-a.score).slice(0,3).sort((a,b)=>a.i-b.i).map(x=>x.s).join('\n');
  }
  function reply(input,{openView}){
    const t=input.trim(), lower=t.toLowerCase(), planner=window.DaylightPlanner, reminders=window.DaylightReminders;
    if(!planner)return null;
    const action=(label,run)=>({label,run});
    const openPlan=(date,section='today')=>{planner.selectDate(date);openView(section==='today'?'planner':'planner/'+section);};
    const openJournal=date=>openPlan(date,'journal');
    const date=resolveDate(t), dayLabel=label(date);
    const command=/^(?:please\s+)?(?:add|create|make|schedule|remind me|complete|finish|mark|move|reschedule|check off|log|write|save|search|find|plan|open|start|set|show|review|what|how|cancel)\b/i;
    if(/^(cancel|never mind|stop)\b/i.test(t)&&pending){pending=null;return {text:'Cancelled.'};}
    if(pending&&!command.test(t)){
      const p=pending;pending=null;
      if(p.kind==='task')return taskProposal(t,p.date,p.options);
      if(p.kind==='reminder')return reminderProposal(t,p.date);
      if(p.kind==='journal')return journalProposal(t,p.date);
    }
    if(command.test(t))pending=null;
    function taskProposal(text,d,options={}){
      const name=text.trim().slice(0,120);
      return {text:'Add “'+name+'” for '+label(d)+(options.time?' at '+options.time:'')+' as '+(options.priority||'normal')+' priority?',
        actions:[action('Add task',()=>{planner.addTask(name,d,options);openPlan(d);})]};
    }
    function reminderProposal(text,d){
      const name=text.trim().slice(0,120);
      return {text:'Save the reminder “'+name+'” for '+label(d)+'?',actions:[action('Save reminder',()=>{
        reminders?.add(name,d);openView('dashboard','.reminders');
      })]};
    }
    function journalProposal(text,d){
      return {text:'Append this entry to your journal for '+label(d)+'?\n'+text.slice(0,300),
        actions:[action('Save journal',()=>{planner.appendJournal(text,d);openJournal(d);})]};
    }
    if(/\b(?:search|find)\s+(?:my\s+)?(?:journal|notes)\s+(?:for\s+)?/i.test(t)){
      const term=t.replace(/^.*?\b(?:search|find)\s+(?:my\s+)?(?:journal|notes)\s+(?:for\s+)?/i,'').trim();
      if(!term)return {text:'What phrase should I look for in your journal?'};
      const found=planner.searchJournal(term);
      return {text:found.length?'Matching entries\n'+found.map(x=>x.date+' · '+x.note).join('\n\n'):'No journal entries match “'+term+'”.',
        actions:[action('Open Journal',()=>openJournal(date))]};
    }
    if(/^(?:please\s+)?(?:read|show|review|summari[sz]e)\s+(?:my\s+)?(?:journal|notes)\b/i.test(t)){
      const note=planner.journal(date);
      const content=/summari[sz]e/i.test(t)?summarize(note):note;
      return {text:note?'Journal for '+dayLabel+'\n'+content.slice(0,1600):'There is no journal entry for '+dayLabel+' yet.',
        actions:[action('Open Journal',()=>openJournal(date))]};
    }
    if(/^(?:please\s+)?(?:log|write|save|add)\s+(?:a\s+)?(?:journal(?: entry)?|note)\b/i.test(t)){
      const entry=t.replace(/^(?:please\s+)?(?:log|write|save|add)\s+(?:a\s+)?(?:journal(?: entry)?|note)\b[\s:–-]*/i,'').trim();
      if(entry&&!/^(?:for\s+)?(?:today|tomorrow|yesterday)$/i.test(entry))return journalProposal(entry,date);
      if(/^write\b/i.test(t))return {text:'Open your journal and write an entry.',actions:[action('Open Journal',()=>openJournal(date))]};
      pending={kind:'journal',date};return {text:'What would you like to journal for '+dayLabel+'?'};
    }
    if(/^(?:please\s+)?remind me to\b/i.test(t)){
      const name=clean(t.replace(/^(?:please\s+)?remind me to\s*/i,''));
      if(name)return reminderProposal(name,date);
      pending={kind:'reminder',date};return {text:'What should I remind you about for '+dayLabel+'?'};
    }
    const taskPrefix=/^(?:please\s+)?(?:add|create|make|schedule)\s+(?:a\s+)?(?:(?:high|normal|low|urgent|important)\s+(?:priority\s+)?)?(?:task|to.?do)\b/i;
    if(taskPrefix.test(t)){
      const options={priority:priority(t),time:timeFrom(t)};
      const name=clean(t.replace(taskPrefix,'').replace(/^\s+to\b/i,''));
      if(name)return taskProposal(name,date,options);
      pending={kind:'task',date,options};return {text:'What task should I add for '+dayLabel+'?'};
    }
    if(/^(?:please\s+)?(?:complete|finish|check off|mark)\s+(?!\s*(?:my\s+)?habit\b)(?:the\s+)?(?:task\s+)?/i.test(t)){
      const term=clean(t.replace(/^(?:please\s+)?(?:complete|finish|check off|mark)\s+(?:the\s+)?(?:task\s+)?/i,'').replace(/\s+(?:as\s+)?(?:done|complete)$/i,''));
      const task=matchOne(planner.summary(date).tasks.filter(x=>!x.done),term);
      if(!task)return {text:'I couldn’t find one open task matching that for '+dayLabel+'. Open Planner to choose it.',actions:[action('Open Planner',()=>openPlan(date))]};
      return {text:'Mark “'+task.text+'” as done?',actions:[action('Mark done',()=>{planner.updateTask(task.id,{done:true});openPlan(date);})]};
    }
    if(/^(?:please\s+)?(?:move|reschedule)\s+(?:the\s+)?(?:task\s+)?/i.test(t)){
      const destination=resolveDate(t), term=clean(t.replace(/^(?:please\s+)?(?:move|reschedule)\s+(?:the\s+)?(?:task\s+)?/i,'').replace(/\s+to\s+/i,' '));
      const task=matchOne(planner.summary().tasks,term);
      if(!task)return {text:'I couldn’t identify one of today’s tasks to move. Open Planner to edit its date.',actions:[action('Open Planner',()=>openPlan(shift(0)))]};
      return {text:'Move “'+task.text+'” to '+label(destination)+'?',actions:[action('Move task',()=>{planner.updateTask(task.id,{date:destination});openPlan(destination);})]};
    }
    if(/^(?:please\s+)?(?:check off|log|complete)\s+(?:my\s+)?habit\s+/i.test(t)){
      const term=clean(t.replace(/^(?:please\s+)?(?:check off|log|complete)\s+(?:my\s+)?habit\s+/i,''));
      const habit=matchOne(planner.summary(date).habits,term);
      if(!habit)return {text:'I couldn’t find a single matching habit.',actions:[action('Open Habits',()=>openPlan(date,'habits'))]};
      return {text:'Check off “'+habit.text+'” for '+dayLabel+'?',actions:[action('Check in',()=>{planner.checkHabit(habit.id,date);openPlan(date,'habits');})]};
    }
    if(/\bstreak\b/.test(lower)){
      const s=window.DaylightStreak?.summary();
      return {text:s?s.days+' day streak. Your best is '+s.best+' days. '+(s.today?'Today is saved.':'Journal or choose a location today to keep it going.'):'Your streak is loading.',
        actions:[action('View streak',()=>{document.querySelector('#dashboardTab').click();document.querySelector('#openStreak').click();})]};
    }
    if(/\b(?:schedule|time block|timeblock)\b.*\b(?:my day|today|tomorrow|tasks)\b/i.test(t)){
      const tasks=planner.summary(date).tasks.filter(x=>!x.done), now=new Date();
      let cursor=date===shift(0)?Math.ceil((now.getHours()*60+now.getMinutes())/15)*15:9*60;
      const occupied=tasks.filter(x=>x.time).map(x=>{const [h,m]=x.time.split(':').map(Number);return h*60+m;});
      const slots=[];
      tasks.filter(x=>!x.time).sort((a,b)=>({high:0,normal:1,low:2}[a.priority]-{high:0,normal:1,low:2}[b.priority])).slice(0,8).forEach(task=>{
        while(occupied.some(m=>cursor<m+25&&cursor+25>m))cursor+=15;
        if(cursor+25>24*60)return;
        const time=String(Math.floor(cursor/60)).padStart(2,'0')+':'+String(cursor%60).padStart(2,'0');
        slots.push({task,time});occupied.push(cursor);cursor+=30;
      });
      if(!slots.length)return {text:'There are no unscheduled tasks to time-block for '+dayLabel+'.',actions:[action('Open Planner',()=>openPlan(date))]};
      return {text:'Suggested 25 minute blocks for '+dayLabel+'\n'+slots.map(x=>x.time+' · '+x.task.text).join('\n'),
        actions:[action('Save suggested times',()=>{slots.forEach(x=>planner.updateTask(x.task.id,{time:x.time}));openPlan(date);})]};
    }
    if(/\b(?:review|summary|summari[sz]e|plan)\b.*\b(?:my week|this week|weekly)\b/i.test(t)){
      const end=shift(0), start=shift(-((new Date().getDay()+6)%7));
      const tasks=planner.allTasks().filter(x=>x.date>=start&&x.date<=end);
      const focus=Array.from({length:7},(_,i)=>planner.summary(shift(-i)).focusMinutes).reduce((a,b)=>a+b,0);
      return {text:'Week to date\n'+tasks.filter(x=>x.done).length+' of '+tasks.length+' tasks completed.\n'+
        'Focus time over the last 7 days · '+focus+' minutes.\nCurrent streak · '+(window.DaylightStreak?.summary().days||0)+' days.',
        actions:[action('Open Insights',()=>openPlan(end,'insights'))]};
    }
    if(/\b(?:plan my day|plan for|daily plan|what(?:’|')?s next|what should i do|my tasks|my agenda|summari[sz]e my day)\b/i.test(t)){
      const s=planner.summary(date), tasks=s.tasks.filter(x=>!x.done).sort((a,b)=>({high:0,normal:1,low:2}[a.priority]-{high:0,normal:1,low:2}[b.priority])||(a.time||'99').localeCompare(b.time||'99'));
      const list=tasks.slice(0,5).map((x,i)=>(i+1)+'. '+x.text+(x.time?' · '+x.time:'')+(x.priority==='high'?' · high priority':'')).join('\n');
      const due=(reminders?.list(date)||[]).filter(x=>!x.done);
      return {text:'Plan for '+dayLabel+'\n'+(list||'No open tasks.')+(due.length?'\n\nReminders\n'+due.slice(0,3).map(x=>'• '+x.text).join('\n'):'')+
        '\n\n'+s.focusMinutes+' focus minutes logged. '+(tasks.length?'Start with '+tasks[0].text+'.':'Add a priority when you’re ready.'),
        actions:[action('Open Planner',()=>openPlan(date))]};
    }
    if(/^(?:please\s+)?(?:start|set|begin)\b.*\b(?:timer|focus|pomodoro)\b/i.test(t)){
      const m=t.match(/(\d+)\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?)\b/i);
      const seconds=m?Number(m[1])*(/^h/i.test(m[2])?3600:/^m/i.test(m[2])?60:1):1500;
      if(seconds<1||seconds>43200)return {text:'Choose a duration between 1 second and 12 hours.'};
      return {text:'Start a '+(seconds>=60?Math.round(seconds/60)+' minute':seconds+' second')+' focus timer?',actions:[action('Start timer',()=>{
        openView('dashboard','.timer');dispatchEvent(new CustomEvent('daylight:start-timer',{detail:{seconds}}));
      })]};
    }
    if(/\b(help|what can you do|commands)\b/i.test(t))return {text:'I can plan your day, add or complete tasks, save reminders, search or write journal entries, check habits, start timers and review your streak. Try “add a high priority task to read tomorrow at 9 am” or “search journal for ideas”.'};
    topic=/weather|rain|forecast/i.test(t)?'weather':/timer|focus/i.test(t)?'timer':topic;
    if(topic==='timer'&&/^(?:make it|for)\s+\d+\s*(?:minutes?|mins?|hours?)\b/i.test(t)){
      return reply('start a '+t.replace(/^(?:make it|for)\s+/i,'')+' focus timer',{openView});
    }
    return null;
  }
  window.DaylightCompanion={reply,reset(){pending=null;topic='';}};
})();

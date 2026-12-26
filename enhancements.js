(() => {
  'use strict';
  const q = s => document.querySelector(s);
  const pad = n => String(n).padStart(2, '0');
  const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
  const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };

  // Dashboard and companion
  function showView() {
    const assistant = location.hash === '#assistant', planner = location.hash === '#planner' || location.hash.startsWith('#planner/');
    q('#dashboardView').hidden = assistant || planner;
    q('#plannerView').hidden = !planner;
    q('#assistantView').hidden = !assistant;
    q('#dashboardTab').setAttribute('aria-pressed', String(!assistant && !planner));
    q('#plannerTab').setAttribute('aria-pressed', String(planner));
    q('#assistantTab').setAttribute('aria-pressed', String(assistant));
  }
  function navigate(hash){location.hash=hash;showView();window.scrollTo({top:0,behavior:'instant'});}
  q('#dashboardTab').onclick = () => navigate('dashboard');
  q('#plannerTab').onclick = () => navigate('planner');
  q('#assistantTab').onclick = () => navigate('assistant');
  addEventListener('hashchange', showView);
  showView();
  let aiConnected = false, conversation = [], remoteConversation = [], sending = false;
  let speakReplies = false;
  if (!('speechSynthesis' in window)) q('#readAloud').hidden = true;
  q('#readAloud').onclick = () => {
    speakReplies = !speakReplies;
    q('#readAloud').textContent = 'Read replies aloud: ' + (speakReplies ? 'on' : 'off');
    q('#readAloud').setAttribute('aria-pressed',String(speakReplies));
    if (!speakReplies) window.speechSynthesis?.cancel();
  };
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (Recognition) {
    q('#voiceInput').hidden = false;
    q('#voiceInput').onclick = () => {
      const recognition = new Recognition();
      recognition.lang = navigator.language;
      recognition.onstart = () => { q('#voiceStatus').textContent = 'Listening…'; q('#voiceInput').disabled = true; };
      recognition.onresult = e => { q('#chatInput').value = e.results[0][0].transcript; q('#chatInput').focus(); };
      recognition.onerror = () => { q('#voiceStatus').textContent = 'Microphone unavailable. You can type instead.'; };
      recognition.onend = () => { q('#voiceInput').disabled = false; if(q('#voiceStatus').textContent==='Listening…') q('#voiceStatus').textContent='Review your message before sending.'; };
      q('#voiceStatus').textContent = 'Your browser may use an online speech service.';
      try { recognition.start(); } catch { q('#voiceStatus').textContent='Microphone unavailable. You can type instead.'; }
    };
  }
  function message(role, text) {
    const el = document.createElement('div');
    el.className = 'chat-message ' + role;
    el.textContent = text;
    q('#chatMessages').append(el);
    if (!q('#assistantView').hidden) q('#chatMessages').scrollTop=q('#chatMessages').scrollHeight;
    return el;
  }
  function resetChat() {
    conversation = [];remoteConversation=[];window.DaylightCompanion?.reset();
    q('#chatMessages').replaceChildren();
    pending=null;
    message('assistant', aiConnected ? 'Hi! I’m your Daylight AI companion. What would you like to talk about?' : 'Hi! I can help organize your day, add tasks, start a timer or explain your weather forecast. What would you like to do?');
  }
  let pending=null;
  function openView(hash, target) {
    location.hash=hash;showView();
    if(target)requestAnimationFrame(()=>q(target)?.scrollIntoView({behavior:'smooth',block:'start'}));
    else window.scrollTo({top:0,behavior:'smooth'});
  }
  function guideReply(text) {
    const t=text.toLowerCase(), planner=window.DaylightPlanner;
    const action=(label,run)=>({label,run});
    const openPlan=action('Open Planner',()=>openView('planner'));
    const openWeather=action('Open weather',()=>openView('dashboard','.weather'));
    const date=/\btomorrow\b/.test(t)?'tomorrow':undefined;
    if(pending && !/^(cancel|never mind|stop)\b/.test(t)) {
      const taskDate=pending==='tomorrow'?'tomorrow':undefined;pending=null;
      const task=text.trim().slice(0,120);
      return {text:'Add “'+task+'” to '+(taskDate||'today')+'’s tasks?',actions:[action('Add task',()=>{planner?.addTask(task,taskDate);planner?.selectDate(taskDate);openView('planner');})]};
    }
    if(/^(cancel|never mind|stop)\b/.test(t)){pending=null;return {text:'Okay, I’ve cancelled that.'};}
    const taskMatch=text.match(/(?:add|create|make)\s+(?:a\s+)?(?:task|to.do)(?:\s+|:\s*)(.*)/i);
    if(taskMatch || /\bremind me to\b/i.test(text)) {
      const task=(taskMatch?taskMatch[1]:text.replace(/^.*?\bremind me to\s*/i,''))
        .replace(/^(?:for\s+)?(?:today|tomorrow)[\s:–-]*/i,'').replace(/\s+(today|tomorrow)[.!]?$/i,'').trim();
      if(task)return {text:'Add “'+task.slice(0,120)+'” to '+(date||'today')+'’s Planner tasks?',actions:[
        action('Add task',()=>{planner?.addTask(task,date);planner?.selectDate(date);openView('planner');})
      ]};
    }
    if(/\b(add|create|new)\b.*\b(task|to.do)\b/.test(t)){pending=date||'today';return {text:'What task should I add for '+(date||'today')+'?'};}
    if(/\b(open|show|go to)\b.*\b(planner|tasks)\b/.test(t))return {text:'Here’s your Planner.',actions:[openPlan]};
    if(/\b(plan|organize|prioriti[sz]e|summary|summarize)\b.*\b(day|today|tomorrow|tasks)\b|\bwhat (?:do i (?:have|need to do)|tasks|is next|should i do)\b/.test(t)) {
      const s=planner?.summary(date), tasks=(s?.tasks||[]).filter(x=>!x.done).sort((a,b)=>({high:0,normal:1,low:2})[a.priority]-({high:0,normal:1,low:2})[b.priority]);
      const list=tasks.slice(0,3).map((x,i)=>(i+1)+'. '+x.text+(x.time?' at '+x.time:'')).join('\n');
      return {text:tasks.length?'Your next priorities for '+(date||'today')+' are\n'+list+'\nStart with the first one and use a focus timer if helpful.':'You have no open Planner tasks for '+(date||'today')+' yet. Add a few priorities to get started.',actions:[openPlan]};
    }
    if(/\b(habit|streak)\b/.test(t)){
      const habits=planner?.summary(date).habits||[], remaining=habits.filter(h=>!h.done);
      return {text:habits.length?(remaining.length?'Habits left for '+(date||'today')+'\\n'+remaining.map(h=>'• '+h.text).join('\n'):'All your habits are checked off for '+(date||'today')+'.'):'You can add daily habits in Planner → Habits and check them off to build a streak.',actions:[action('Open Habits',()=>openView('planner/habits'))]};
    }
    if(/\b(why|mean|means|meaning|accurate|accuracy|calculated)\b.*\b(rain|precipitation|chance|forecast)\b|\b(rain|precipitation) chance\b.*\b(mean|accurate|work)\b/.test(t)){
      return {text:'The percentage is the forecast chance of more than 0.1 mm of precipitation in that hour. It can include rain, showers or snow. Open-Meteo uses ensemble forecasts, so local conditions can still differ.',actions:[openWeather]};
    }
    if(/\b(weather|forecast|temperature|rain|raining)\b/.test(t)){
      const w=window.DaylightWeather?.summary();
      const fresh=w&&w.age<60*60000;
      return {text:fresh?'In '+w.name+' it’s '+w.temperature+' with '+w.condition.toLowerCase()+'. The next hourly precipitation chance is '+(Number.isFinite(w.chance)?w.chance+'%':'unavailable')+'. This includes rain, showers or snow.':'Choose a city or use your location in Weather to get a current forecast.',actions:[openWeather]};
    }
    if(/\b(timer|focus|countdown|pomodoro)\b/.test(t)){
      if(/\b(how|use|work|pause|reset)\b/.test(t))return {text:'In Dashboard, set hours, minutes and seconds or choose a preset. Start, pause or reset the countdown there. The 25/5 and 50/10 buttons start a focus cycle.',actions:[action('Open focus timer',()=>openView('dashboard','.timer'))]};
      const m=t.match(/\b(\d+)\s*(minutes?|mins?|hours?|hrs?)\b/), n=m?Number(m[1])*(/^h/.test(m[2])?3600:60):1500;
      const seconds=Math.max(1,Math.min(43200,n));
      return {text:'I can start a '+Math.round(seconds/60)+' minute focus timer. You can pause or reset it from Dashboard.',actions:[
        action('Start timer',()=>{openView('dashboard','.timer');dispatchEvent(new CustomEvent('daylight:start-timer',{detail:{seconds}}));})
      ]};
    }
    if(/install|iphone|android|dock/.test(t))return {text:'Choose Install for an illustrated guide. On iPhone or iPad, open Daylight in Safari, tap Share, then Add to Home Screen.',actions:[action('Open install guide',()=>q('#installButton').click())]};
    if(/notif|alert/.test(t))return {text:'Open Guide to choose weekday and weekend notification times. Alerts are checked while Daylight is open.',actions:[action('Open guide',()=>q('#guideButton').click())]};
    if(/journal|notes|mood|energy/.test(t))return {text:'Use Planner → Journal to record a note, mood and energy check-in for the selected day.',actions:[action('Open Journal',()=>openView('planner/journal'))]};
    if(/remind|calendar|week/.test(t))return {text:'Dashboard has dated reminders. Planner has tasks and a weekly view. Select a day to work on its plan.',actions:[openPlan]};
    if(/\b(time|date|today)\b/.test(t))return {text:'It’s '+new Intl.DateTimeFormat(undefined,{weekday:'long',month:'long',day:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date())+' on this device.'};
    if(/hello|hey|hi\b|good morning/.test(t))return {text:'Hello! I can help plan your day, start a timer, add a task or check your weather.',actions:[openPlan,openWeather]};
    return {text:'I can help with your Daylight tasks, habits, weather and timers. Try “plan my day” or “start a 10 minute timer”. For general conversation, open ChatGPT below.'};
  }
  async function sendMessage(text) {
    if (!text || sending) return;
    message('user', text);
    conversation.push({role:'user', content:text});
    q('#chatInput').value = '';
    sending = true;
    q('#chatSend').disabled = q('#clearChat').disabled = true;
    let reply=window.DaylightCompanion?.reply(text,{openView});
    if (!reply && aiConnected) {
      try {
        const requestMessages=[...remoteConversation,{role:'user',content:text}].slice(-12);
        const res = await fetch('./api/chat', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({messages:requestMessages})});
        if (!res.ok) throw new Error('Unavailable');
        reply = (await res.json()).text;
        if (!reply) throw new Error('Empty reply');
        remoteConversation=[...requestMessages,{role:'assistant',content:reply}].slice(-12);
      } catch {
        const fallback=guideReply(text); reply={text:'The AI connection is unavailable right now. '+fallback.text,actions:fallback.actions};
      }
    } else if(!reply) reply = guideReply(text);
    const answer=typeof reply==='string'?{text:reply}:reply;
    conversation.push({role:'assistant', content:answer.text});
    const bubble=message('assistant', answer.text);
    if(answer.actions?.length){
      const actions=document.createElement('div');actions.className='chat-actions';
      answer.actions.forEach(a=>{const b=document.createElement('button');b.type='button';b.textContent=a.label;
        b.onclick=()=>{a.run();b.disabled=true;};actions.append(b);});
      bubble.append(actions);
    }
    if (speakReplies && 'speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); window.speechSynthesis.speak(new SpeechSynthesisUtterance(answer.text)); } catch {}
    }
    sending = false;
    q('#chatSend').disabled = q('#clearChat').disabled = false;
  }
  q('#chatForm').onsubmit = e => { e.preventDefault(); sendMessage(q('#chatInput').value.trim()); };
  q('#clearChat').onclick = resetChat;
  document.querySelectorAll('.chat-suggestions button').forEach(b => b.onclick = () => sendMessage(b.textContent));
  resetChat();
  if (location.protocol !== 'file:' && !location.hostname.endsWith('github.io')) {
    fetch('./api/status').then(r => r.ok ? r.json() : null).then(data => {
      if (!data?.ai) return;
      aiConnected = true;
      q('#assistantStatus').textContent = 'AI connection · online';
      q('#chatNote').textContent = 'Daylight actions run locally. General questions are sent to the connected AI service for replies.';
      if (!conversation.length) resetChat();
    }).catch(() => {});
  }

  // A deadline keeps the countdown accurate across tab suspension and reloads.
  const timerKey = 'daylight-focus-timer-v2', maxSeconds = 43200;
  let timer = read(timerKey, {duration:1500, remaining:1500000, deadline:0, phase:'ready', sound:true});
  let audio;
  function saveTimer() { write(timerKey, timer); }
  function fields(seconds) {
    q('#hours').value = Math.floor(seconds / 3600);
    q('#minutes').value = Math.floor(seconds % 3600 / 60);
    q('#seconds').value = seconds % 60;
  }
  function readFields() {
    const number = (id, max) => Math.max(0, Math.min(max, Math.floor(Number(q(id).value) || 0)));
    return Math.min(maxSeconds, number('#hours',12)*3600 + number('#minutes',59)*60 + number('#seconds',59));
  }
  function unlockAudio() {
    try { const AC = window.AudioContext || window.webkitAudioContext; if (AC) { audio ||= new AC(); if (audio.state === 'suspended') audio.resume(); } } catch {}
  }
  function chime() {
    if (!timer.sound || !audio) return;
    try {
      [523.25,659.25,783.99].forEach((hz,i) => {
        const osc = audio.createOscillator(), gain = audio.createGain(), at = audio.currentTime + i * .18;
        osc.type = 'sine'; osc.frequency.value = hz;
        gain.gain.setValueAtTime(0,at); gain.gain.linearRampToValueAtTime(.12,at+.025);
        gain.gain.exponentialRampToValueAtTime(.001,at+.55);
        osc.connect(gain); gain.connect(audio.destination); osc.start(at); osc.stop(at+.56);
      });
    } catch {}
  }
  function finish(announce) {
    timer.remaining = 0; timer.deadline = 0; timer.phase = 'done'; saveTimer();
    if (announce) {
      dispatchEvent(new CustomEvent('daylight:timer-complete',{detail:{seconds:timer.duration,mode:timer.mode || 'focus',at:Date.now()}}));
      chime(); if (typeof toast === 'function') toast('Focus timer complete');
      if ('Notification' in window && Notification.permission === 'granted' && 'serviceWorker' in navigator) {
        navigator.serviceWorker.getRegistration().then(r => r?.showNotification('Focus timer complete', {body:'Your countdown has finished.',icon:'./daylight-icon-192.png'})).catch(() => {});
      }
    }
  }
  function drawTimer() {
    if (timer.phase === 'running') {
      timer.remaining = Math.max(0, timer.deadline - Date.now());
      if (!timer.remaining) finish(true);
    }
    const secs = Math.ceil(timer.remaining / 1000);
    q('#timer').textContent = pad(Math.floor(secs/3600)) + ':' + pad(Math.floor(secs%3600/60)) + ':' + pad(secs%60);
    const fraction = timer.duration ? Math.max(0,Math.min(1,timer.remaining/(timer.duration*1000))) : 0;
    q('#timerRing').style.setProperty('--progress', (fraction*100) + '%');
    q('#liquid').style.height = (fraction*100) + '%';
    q('#timerLabel').textContent = ({ready:'Ready when you are',running:'Focusing',paused:'Paused',done:'Complete'})[timer.phase];
    q('#start').textContent = ({ready:'Start',running:'Pause',paused:'Resume',done:'Start again'})[timer.phase];
    ['#hours','#minutes','#seconds'].forEach(id => q(id).disabled = timer.phase === 'running');
    q('#start').disabled = !timer.duration;
    q('#cycleLabel').textContent = timer.mode === 'focus' ? 'Focus session' : timer.mode === 'break' ? 'Break session' : 'Custom timer';
    q('#nextCycle').hidden = timer.phase !== 'done' || !timer.mode;
    q('#nextCycle').textContent = timer.mode === 'focus' ? 'Start break' : 'Start focus';
  }
  function setDuration(n) {
    timer.duration = n; timer.remaining = n*1000; timer.deadline = 0; timer.phase = 'ready'; timer.mode = null;
    fields(n); saveTimer(); drawTimer();
  }
  if (timer.phase === 'running') {
    timer.remaining = Math.max(0,timer.deadline-Date.now());
    if (!timer.remaining) finish(false);
  }
  fields(timer.duration);
  q('#timerSound').checked = timer.sound !== false;
  q('#timerSound').onchange = () => { timer.sound = q('#timerSound').checked; saveTimer(); };
  ['#hours','#minutes','#seconds'].forEach(id => q(id).onchange = () => setDuration(readFields()));
  document.querySelectorAll('[data-seconds]').forEach(b => b.onclick = () => setDuration(Number(b.dataset.seconds)));
  q('#start').onclick = () => {
    unlockAudio();
    if (timer.phase === 'running') {
      timer.remaining = Math.max(0,timer.deadline-Date.now());
      if (!timer.remaining) finish(true); else { timer.phase = 'paused'; timer.deadline = 0; }
    } else {
      if (timer.phase === 'ready') { timer.duration = readFields(); timer.remaining = timer.duration*1000; }
      if (timer.phase === 'done') timer.remaining = timer.duration*1000;
      if (timer.remaining > 0) { timer.deadline = Date.now()+timer.remaining; timer.phase = 'running'; }
    }
    saveTimer(); drawTimer();
  };
  q('#reset').onclick = () => setDuration(timer.duration);
  function startCycle(mode, cycle = timer.cycle || 'standard') {
    const deep = cycle === 'deep';
    setDuration(mode === 'focus' ? (deep ? 3000 : 1500) : (deep ? 600 : 300));
    timer.mode = mode; timer.cycle = cycle;
    unlockAudio();
    timer.deadline = Date.now()+timer.remaining; timer.phase = 'running';
    saveTimer(); drawTimer();
  }
  q('#focusCycle').onclick = () => startCycle('focus','standard');
  q('#deepCycle').onclick = () => startCycle('focus','deep');
  q('#nextCycle').onclick = () => startCycle(timer.mode === 'focus' ? 'break' : 'focus');
  addEventListener('daylight:start-timer',e=>{
    const n=Number(e.detail?.seconds);
    if(!Number.isFinite(n)||n<1||n>maxSeconds)return;
    setDuration(Math.round(n));timer.mode='focus';timer.cycle='standard';
    q('#start').click();
  });
  q('#addMinute').onclick = () => {
    const remaining = timer.phase === 'running' ? Math.max(0,timer.deadline-Date.now()) : timer.remaining;
    timer.remaining = Math.min(maxSeconds*1000,remaining+60000);
    timer.duration = Math.max(timer.duration,Math.ceil(timer.remaining/1000));
    if (timer.phase === 'running') timer.deadline = Date.now()+timer.remaining;
    else if (timer.phase === 'done') timer.phase = 'paused';
    fields(timer.duration); saveTimer(); drawTimer();
  };
  drawTimer();
  setInterval(drawTimer, 250);
  document.addEventListener('visibilitychange', drawTimer);
})();

(() => {
  'use strict';
  const q=s=>document.querySelector(s), supported='serviceWorker' in navigator&&location.protocol!=='file:';
  let hadController=supported&&Boolean(navigator.serviceWorker.controller), registration;
  function ready() {
    q('#updateMessage').textContent='A new Daylight version is ready. Refresh to see it.';
    q('#updateBanner').hidden=false;
    q('#updateApp').hidden=false;
  }
  function watch(reg) {
    registration=reg;
    if(reg.waiting&&hadController)ready();
    reg.addEventListener('updatefound',()=>{
      const worker=reg.installing;
      if(worker)worker.addEventListener('statechange',()=>{
        if(worker.state==='installed'&&navigator.serviceWorker.controller)ready();
      });
    });
    return reg;
  }
  async function register() {
    return watch(await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}));
  }
  if(supported){
    navigator.serviceWorker.addEventListener('controllerchange',()=>{
      if(hadController)ready();
      hadController=true;
    });
    addEventListener('load',()=>register().catch(()=>{}));
    document.addEventListener('visibilitychange',()=>{
      if(document.visibilityState==='visible'&&registration)registration.update().catch(()=>{});
    });
  }
  q('#updateApp').onclick=()=>location.reload();
  q('#checkUpdate').onclick=async()=>{
    if(!supported){toast('Open the published Daylight site to check for updates.');return;}
    const button=q('#checkUpdate');button.disabled=true;button.textContent='Checking…';
    try {
      const reg=registration||await register();
      await reg.update();
      if(reg.waiting||reg.installing||!q('#updateBanner').hidden){
        if(reg.waiting)reg.waiting.postMessage({type:'ACTIVATE'});
        toast('Update found. Refresh when it is ready.');
      } else toast('Daylight is up to date.');
    } catch {toast('Could not check for updates. Try again when online.');}
    finally {button.disabled=false;button.textContent='Check for update';}
  };
})();

(() => {
  'use strict';
  const q = s => document.querySelector(s);
  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const stored = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
  const save = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };
  let fahrenheit = stored('daylight-weather-unit', false), weather = null, request = 0;
  const unit = () => fahrenheit ? '°F' : '°C';
  const temp = n => Number.isFinite(n) ? Math.round(fahrenheit ? n*9/5+32 : n) + '°' : '—';
  const value = (n, suffix) => Number.isFinite(n) ? Math.round(n) + suffix : '—';
  const conditions = code => {
    if (code === 0) return ['☀️','Clear'];
    if (code === 1 || code === 2) return ['🌤️','Partly cloudy'];
    if (code === 3) return ['☁️','Overcast'];
    if (code === 45 || code === 48) return ['🌫️','Fog'];
    if (code >= 51 && code <= 57) return ['🌦️','Drizzle'];
    if (code >= 61 && code <= 67) return ['🌧️','Rain'];
    if (code >= 71 && code <= 77) return ['🌨️','Snow'];
    if (code >= 80 && code <= 82) return ['🌦️','Rain showers'];
    if (code === 85 || code === 86) return ['🌨️','Snow showers'];
    if (code >= 95) return ['⛈️','Thunderstorms'];
    return ['🌡️','Conditions unavailable'];
  };
  function timeLabel(iso) {
    if (!iso || !iso.includes('T')) return '—';
    const [h,m] = iso.split('T')[1].split(':').map(Number);
    return (h%12 || 12) + ':' + String(m).padStart(2,'0') + (h<12 ? ' AM' : ' PM');
  }
  function shortHour(iso) {
    const h = Number(iso.split('T')[1]?.split(':')[0]);
    return (h%12 || 12) + (h<12 ? 'a' : 'p');
  }
  function wallNow(zone) {
    try {
      const parts=new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date());
      return parts.replace(' ','T');
    } catch { return ''; }
  }
  function periodStart(iso) {
    const date=new Date(iso+'Z');
    return Number.isNaN(date.getTime())?iso:new Date(date.getTime()-3600000).toISOString().slice(0,16);
  }
  function dayLabel(iso, i) {
    if (!i) return 'Today';
    return new Intl.DateTimeFormat(undefined,{weekday:'short'}).format(new Date(iso+'T12:00:00'));
  }
  function chart(title, times, numbers, rain) {
    const figure = el('figure','weather-figure'), caption = el('figcaption','',title);
    figure.append(caption);
    const vals = numbers.map(n => Number.isFinite(n) ? n : null), known=vals.filter(n=>n!==null);
    if (!known.length) { figure.append(el('p','hint','No hourly data available.')); return figure; }
    const lo = rain ? 0 : Math.min(...known)-2, hi = rain ? 100 : Math.max(...known)+2;
    const w=360, h=115, left=20, right=340, top=13, bottom=83;
    const x = i => left + (right-left)*i/Math.max(1,vals.length-1);
    const y = n => bottom-(n-lo)/(hi-lo || 1)*(bottom-top);
    let shapes = [top,(top+bottom)/2,bottom].map(n => '<line x1="14" y1="'+n+'" x2="346" y2="'+n+'" stroke="#8db9e5" stroke-opacity=".17" stroke-dasharray="3 4"/>').join('');
    if (rain) {
      const bw = Math.min(17, (right-left)/vals.length*.65);
      shapes += vals.map((n,i) => n===null?'':'<rect x="'+(x(i)-bw/2)+'" y="'+y(n)+'" width="'+bw+'" height="'+Math.max(0,bottom-y(n))+'" rx="3" fill="#58baff" opacity=".85"/>').join('');
    } else {
      const segments=[];let segment=[];
      vals.forEach((n,i)=>{if(n===null){if(segment.length)segments.push(segment);segment=[];}else segment.push([x(i),y(n)]);});
      if(segment.length)segments.push(segment);
      segments.forEach(s=>{
        const points=s.map(p=>p.join(',')).join(' ');
        shapes += '<polygon points="'+s[0][0]+','+bottom+' '+points+' '+s[s.length-1][0]+','+bottom+'" fill="#4aafff" opacity=".13"/>';
        shapes += '<polyline points="'+points+'" fill="none" stroke="#74caff" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>';
      });
      shapes += vals.map((n,i) => n===null?'':'<circle cx="'+x(i)+'" cy="'+y(n)+'" r="2.5" fill="#bfe9ff"/>').join('');
    }
    shapes += times.map((t,i) => i%3 ? '' : '<text x="'+x(i)+'" y="105" text-anchor="middle" fill="#a9bfd7" font-size="10">'+shortHour(t)+'</text>').join('');
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 '+w+' '+h);
    svg.setAttribute('role','img');
    svg.setAttribute('aria-label',title + ': ' + vals.map(n => n===null?'Unavailable':rain ? n+'%' : temp(n)).join(', '));
    svg.innerHTML = shapes;
    figure.append(svg);
    figure.append(el('div','hint',rain ? 'Hourly precipitation probability · 0–100%' : 'Range: '+temp(Math.min(...known))+' to '+temp(Math.max(...known))+' · next 12 hours'));
    return figure;
  }
  function render() {
    if (!weather) return;
    const {data, name} = weather, c=data.current, d=data.daily, h=data.hourly;
    const body=q('#weatherBody');
    body.replaceChildren();
    q('#weatherPlace').textContent = name;
    q('#weatherUnits').textContent = unit()+' · switch';
    const [icon,desc] = conditions(c.weather_code);
    const hero=el('div','weather-hero'), info=el('div');
    hero.append(el('span','weather-icon',icon));
    info.append(el('div','weather-temp',temp(c.temperature_2m)),el('div','weather-desc',desc+' · Feels like '+temp(c.apparent_temperature)));
    hero.append(info); body.append(hero);
    const metrics=el('div','weather-metrics');
    const direction = Number.isFinite(c.wind_direction_10m) ? ['N','NE','E','SE','S','SW','W','NW'][Math.round(c.wind_direction_10m/45)%8] : '—';
    const entries = [
      ['Humidity',value(c.relative_humidity_2m,'%')],
      ['Wind',direction+' '+value(c.wind_speed_10m,' km/h')],
      ['Gusts',value(c.wind_gusts_10m,' km/h')],
      ['Pressure',value(c.pressure_msl,' hPa')],
      ['Cloud cover',value(c.cloud_cover,'%')],
      ['UV peak today',value(d.uv_index_max[0],'')],
      ['Sunrise',timeLabel(d.sunrise[0])],
      ['Sunset',timeLabel(d.sunset[0])]
    ];
    entries.forEach(([label,val]) => { const m=el('div','weather-metric'); m.append(el('span','',label),el('strong','',val)); metrics.append(m); });
    body.append(metrics);
    // Open-Meteo timestamps precipitation at the end of each hour.
    const localTime=wallNow(data.timezone) || c.time;
    const start=h.time.findIndex(t=>t>localTime);
    const end=start<0?0:Math.min(start+12,h.time.length);
    const times=start<0?[]:h.time.slice(start,end).map(periodStart), graphs=el('div','weather-graphs');
    graphs.append(chart('Temperature',start<0?[]:h.time.slice(start,end),start<0?[]:h.temperature_2m.slice(start,end),false),
      chart('Precipitation chance',times,start<0?[]:h.precipitation_probability.slice(start,end),true));
    const detail=el('details','hourly-detail'), summary=el('summary','','Hourly rain details');
    detail.append(summary,el('p','hint','Chance covers rain, showers or snow above 0.1 mm in each hour. Amounts are model estimates.'));
    const rows=el('div','hourly-rows');
    for(let i=start;i>=0&&i<end;i++){
      const rain=Number.isFinite(h.rain?.[i])||Number.isFinite(h.showers?.[i])?(h.rain?.[i]??0)+(h.showers?.[i]??0):null, snow=h.snowfall?.[i];
      const row=el('div','hourly-row');
      row.append(el('span','',timeLabel(periodStart(h.time[i]))),el('strong','',value(h.precipitation_probability[i],'%')),
        el('span','',Number.isFinite(rain)?rain.toFixed(1)+' mm rain':'—'));
      if(Number.isFinite(snow)&&snow>0)row.append(el('span','',snow.toFixed(1)+' cm snow'));
      rows.append(row);
    }
    detail.append(rows);
    body.append(graphs,detail,el('div','forecast-title','Seven-day outlook'));
    const grid=el('div','forecast-grid'), low=Math.min(...d.temperature_2m_min.filter(Number.isFinite)), high=Math.max(...d.temperature_2m_max.filter(Number.isFinite));
    d.time.forEach((date,i) => {
      const card=el('div','forecast-day'), min=d.temperature_2m_min[i], max=d.temperature_2m_max[i];
      card.append(el('small','',dayLabel(date,i)),el('div','day-icon',conditions(d.weather_code[i])[0]));
      const bar=el('div','forecast-range'), fill=el('i');
      if (Number.isFinite(min) && Number.isFinite(max) && high>low) {
        fill.style.left=(min-low)/(high-low)*100+'%';
        fill.style.width=(max-min)/(high-low)*100+'%';
      }
      bar.append(fill);
      card.append(el('div','forecast-temps',temp(max)+' / '+temp(min)),bar,el('small','',value(d.precipitation_probability_max[i],'% peak')));
      grid.append(card);
    });
    body.append(grid);
    q('#weatherNote').textContent='Open-Meteo · '+data.timezone+' · Updated '+new Date(weather.fetched).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})+' on this device. Forecasts can change.';
  }
  function busy(text) {
    q('#weatherNote').textContent=text;
    q('#cityButton').disabled=q('#locationButton').disabled=false;
  }
  async function forecast(lat,lon,name,remember) {
    if(remember)dispatchEvent(new CustomEvent('daylight:activity',{detail:{kind:'location'}}));
    const id=++request;
    q('#cityChoices').hidden=true;
    busy('Loading forecast…');
    q('#cityButton').disabled=q('#locationButton').disabled=true;
    const params=new URLSearchParams({
      latitude:String(lat),longitude:String(lon),timezone:'auto',forecast_days:'7',
      current:'temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m,pressure_msl,cloud_cover,is_day',
      hourly:'temperature_2m,precipitation_probability,rain,showers,snowfall',
      daily:'temperature_2m_max,temperature_2m_min,weather_code,precipitation_probability_max,uv_index_max,sunrise,sunset'
    });
    try {
      const res=await fetch('https://api.open-meteo.com/v1/forecast?'+params,{cache:'no-store'});
      if (!res.ok) throw new Error('Forecast unavailable');
      const data=await res.json();
      if (!data.current || !data.hourly || !data.daily) throw new Error('Incomplete forecast');
      if (id!==request) return;
      weather={data,name,lat,lon,fetched:Date.now()}; if (remember) save('daylight-weather-city',{lat,lon,name});
      render(); q('#cityButton').disabled=q('#locationButton').disabled=false;
    } catch {
      if (id===request) busy('Weather could not be loaded. Check your connection and try again.');
    }
  }
  async function search() {
    const city=q('#cityInput').value.trim();
    if (!city) { q('#cityInput').focus(); return; }
    const id=++request, choices=q('#cityChoices');
    choices.hidden=true; choices.replaceChildren(); busy('Searching for cities…');
    q('#cityButton').disabled=true;
    try {
      const res=await fetch('https://geocoding-api.open-meteo.com/v1/search?'+new URLSearchParams({name:city,count:'5',language:'en',format:'json'}));
      if (!res.ok) throw new Error('Search unavailable');
      const data=await res.json(), results=data.results || [];
      if (id!==request) return;
      busy(results.length ? 'Choose a matching city.' : 'No matching city found. Try a nearby city.');
      if (results.length===1) {
        const r=results[0]; await forecast(r.latitude,r.longitude,[r.name,r.admin1,r.country].filter(Boolean).join(', '),true); return;
      }
      results.forEach(r => {
        const name=[r.name,r.admin1,r.country].filter(Boolean).join(', '), b=el('button','',name);
        b.type='button'; b.onclick=()=>forecast(r.latitude,r.longitude,name,true); choices.append(b);
      });
      choices.hidden=!results.length;
    } catch { if (id===request) busy('City search could not be loaded. Please try again.'); }
  }
  q('#cityButton').onclick=search;
  q('#cityInput').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();search();}});
  q('#locationButton').onclick=()=>{
    if (!navigator.geolocation) { busy('Location is unavailable in this browser. Search for a city instead.'); return; }
    busy('Waiting for location permission…'); q('#locationButton').disabled=true;
    navigator.geolocation.getCurrentPosition(
      p=>{dispatchEvent(new CustomEvent('daylight:activity',{detail:{kind:'location'}}));forecast(p.coords.latitude,p.coords.longitude,'Your current location',false);},
      ()=>busy('Location could not be used. Allow location in browser settings or search for a city.'),
      {timeout:12000,maximumAge:300000}
    );
  };
  q('#weatherUnits').onclick=()=>{fahrenheit=!fahrenheit;save('daylight-weather-unit',fahrenheit);q('#weatherUnits').textContent=unit()+' · switch';render();};
  q('#weatherUnits').textContent=unit()+' · switch';
  const saved=stored('daylight-weather-city',null);
  if (saved && Number.isFinite(saved.lat) && Number.isFinite(saved.lon)) forecast(saved.lat,saved.lon,saved.name,false);
  window.DaylightWeather={summary(){
    if(!weather)return null;
    const {data,name}=weather, now=wallNow(data.timezone)||data.current.time;
    const i=data.hourly.time.findIndex(t=>t>now), chance=i<0?null:data.hourly.precipitation_probability[i];
    return {name,temperature:temp(data.current.temperature_2m),condition:conditions(data.current.weather_code)[1],chance,
      age:Date.now()-weather.fetched};
  }};
  function refreshWeather(){
    if(weather&&document.visibilityState==='visible'&&Date.now()-weather.fetched>=15*60000)
      forecast(weather.lat,weather.lon,weather.name,false);
  }
  setInterval(refreshWeather,15*60000);
  document.addEventListener('visibilitychange',refreshWeather);
})();

(() => {
  'use strict';
  const q=s=>document.querySelector(s), dialog=q('#installGuide');
  const devices={
    ios:{label:'iPhone / iPad',type:'phone',steps:[
      ['Open in Safari','Open the published Daylight link in Safari.','Safari address bar'],
      ['Tap Share','Tap the Share button (a square with an upward arrow).','Share button'],
      ['Add to Home Screen','Scroll through the share sheet and choose Add to Home Screen.','Add to Home Screen'],
      ['Confirm Add','Check the name and tap Add. Daylight will appear on your Home Screen.','Add']
    ]},
    android:{label:'Android',type:'phone',steps:[
      ['Open in Chrome','Open the published Daylight link in Chrome.','Chrome address bar'],
      ['Open the menu','Tap the three dots in the top right corner.','⋮ Menu'],
      ['Install Daylight','Choose Install app or Add to Home screen, then confirm.','Install app']
    ]},
    mac:{label:'Mac Safari',type:'desktop',steps:[
      ['Open in Safari','Visit the published Daylight link in Safari on a recent version of macOS.','Safari address bar'],
      ['Share to Dock','Choose File → Add to Dock, or use the Share menu if available.','Add to Dock'],
      ['Confirm','Review the name and choose Add. Find Daylight in your Dock.','Add']
    ]},
    chrome:{label:'Desktop Chrome',type:'desktop',steps:[
      ['Open in Chrome','Visit the published Daylight link in Chrome.','Chrome address bar'],
      ['Open the menu','Choose the three dots, then Cast, save, and share.','⋮ Menu'],
      ['Install page as app','Choose Install page as app or the install icon in the address bar, then confirm.','Install page as app']
    ]},
    edge:{label:'Microsoft Edge',type:'desktop',steps:[
      ['Open in Edge','Visit the published Daylight link in Edge.','Edge address bar'],
      ['Open Apps','Choose the three dots, then Apps. On some versions, look under More tools.','⋯ Menu → Apps'],
      ['Install this site','Choose Install this site as an app and confirm.','Install this site as an app']
    ]}
  };
  const ua=navigator.userAgent;
  let device=/iPhone|iPad|iPod/.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1)?'ios':
    /Android/.test(ua)?'android':/Edg\//.test(ua)?'edge':/Safari/.test(ua)&&!/Chrome|Chromium/.test(ua)?'mac':'chrome';
  let step=0;
  function diagram(type,label,index) {
    const phone=type==='phone';
    const frame=phone?
      '<rect x="106" y="5" width="108" height="140" rx="17" fill="#102b4d" stroke="#89bdeb" stroke-width="2"/><rect x="113" y="14" width="94" height="121" rx="10" fill="#09182e"/><rect x="143" y="10" width="34" height="4" rx="2" fill="#7ba7d2"/>':
      '<rect x="29" y="12" width="262" height="119" rx="10" fill="#102b4d" stroke="#89bdeb" stroke-width="2"/><rect x="36" y="20" width="248" height="103" rx="5" fill="#09182e"/><path d="M123 132h74l12 9h-98z" fill="#527ca9"/>';
    const controls=phone?
      '<rect x="120" y="24" width="80" height="12" rx="5" fill="#254a72"/><rect x="122" y="45" width="76" height="49" rx="6" fill="#17406b"/><path d="M128 79l17-20 16 16 13-11 18 19" fill="none" stroke="#64baff" stroke-width="2"/><rect x="122" y="105" width="76" height="18" rx="6" fill="#254a72"/>':
      '<circle cx="45" cy="29" r="3" fill="#e68087"/><circle cx="55" cy="29" r="3" fill="#e4bf6d"/><circle cx="65" cy="29" r="3" fill="#6cc6a1"/><rect x="78" y="23" width="190" height="12" rx="5" fill="#254a72"/><rect x="46" y="46" width="226" height="64" rx="6" fill="#17406b"/><path d="M54 97l40-35 30 25 32-31 45 39" fill="none" stroke="#64baff" stroke-width="2"/>';
    const pos=phone?(index===0?[160,30,84,18]:
      device==='ios'&&index===1?[160,114,80,24]:
      device==='android'&&index===1?[198,30,16,18]:[160,88,76,20]):
      (index===0?[173,29,194,19]:index===1&&device!=='mac'?[268,29,24,19]:[177,68,162,23]);
    const menu=phone&&index>=2?
      '<rect x="119" y="42" width="82" height="65" rx="5" fill="#163657" stroke="#5a91c2"/><path d="M127 53h57m-57 11h45m-45 11h51m-51 22h45" stroke="#7199be" stroke-width="2"/><text x="160" y="91" text-anchor="middle" font-size="7" fill="#e5f5ff">'+label+'</text>':
      !phone&&index>0?'<rect x="105" y="42" width="173" height="72" rx="5" fill="#163657" stroke="#5a91c2"/><path d="M116 53h114m-114 25h98m-98 12h106m-106 12h85" stroke="#7199be" stroke-width="2"/><text x="180" y="70" text-anchor="middle" font-size="9" fill="#e5f5ff">'+label+'</text>':'';
    return '<svg viewBox="0 0 320 170" role="img" aria-label="Diagram: '+label+'">'+frame+controls+menu+
      '<rect x="'+(pos[0]-pos[2]/2)+'" y="'+(pos[1]-pos[3]/2)+'" width="'+pos[2]+'" height="'+pos[3]+'" rx="5" fill="#5ebaff" fill-opacity=".18" stroke="#83d3ff" stroke-width="2"/>'+
      '<text x="160" y="162" text-anchor="middle" fill="#b8e2ff" font-size="11" font-family="system-ui">'+label+'</text></svg>';
  }
  function render() {
    const d=devices[device], current=d.steps[step];
    q('#deviceChoices').replaceChildren();
    Object.entries(devices).forEach(([key,item])=>{
      const b=document.createElement('button'); b.type='button'; b.textContent=item.label;
      b.setAttribute('aria-pressed',String(key===device));
      b.onclick=()=>{device=key;step=0;render();}; q('#deviceChoices').append(b);
    });
    q('#installDiagram').innerHTML=diagram(d.type,current[2],step);
    q('#installStepCount').textContent='Step '+(step+1)+' of '+d.steps.length;
    q('#installStepTitle').textContent=current[0]; q('#installStepCopy').textContent=current[1];
    q('#installBack').disabled=step===0;
    q('#installNext').textContent=step===d.steps.length-1?'Done':'Next';
    q('#nativeInstall').hidden=!installPromptEvent;
  }
  installButton.onclick=()=>{step=0;render();dialog.showModal();};
  q('#closeInstallGuide').onclick=()=>dialog.close();
  q('#installBack').onclick=()=>{if(step>0){step--;render();}};
  q('#installNext').onclick=()=>{
    if(step===devices[device].steps.length-1) dialog.close(); else {step++;render();}
  };
  q('#nativeInstall').onclick=async()=>{
    if(!installPromptEvent)return;
    try {
      installPromptEvent.prompt();
      const choice=await installPromptEvent.userChoice;
      installPromptEvent=null;
      if(choice.outcome==='accepted'){dialog.close();installButton.hidden=true;} else render();
    } catch { installPromptEvent=null;render(); }
  };
  addEventListener('beforeinstallprompt',()=>{if(dialog.open)render();});
})();

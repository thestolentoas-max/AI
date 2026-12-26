'use strict';
const $=id=>document.getElementById(id);
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem('daylight:'+key))??fallback}catch{return fallback}};
const write=(key,value)=>{try{localStorage.setItem('daylight:'+key,JSON.stringify(value));return true}catch{toast('Browser storage unavailable');return false}};
const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
const dateKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const dateFrom=k=>{const [y,m,d]=k.split('-').map(Number);return new Date(y,m-1,d)};
const fmtDate=(d,opts)=>d.toLocaleDateString('en-AU',opts);
const el=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e};
const empty=(node,text)=>node.append(el('div','empty',text));
function removeBtn(label,fn){const b=el('button','delete','×');b.setAttribute('aria-label',label);b.addEventListener('click',fn);return b}
let toastTimer;function toast(message){$('toast').textContent=message;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),3200)}

function setIcon(node,name){
  node.dataset.i=name; node.style.setProperty('--icon','url("ui/'+name+'.png")');node.setAttribute('aria-hidden','true');return node
}
function icon(name){return setIcon(el('i'),name)}
document.querySelectorAll('[data-i]').forEach(n=>setIcon(n,n.dataset.i))
function openPanel(id){
  document.querySelectorAll('dialog[open]').forEach(d=>d.close())
  if(id==='widgets') {showPanel('webPanel');renderPicker();$('shortcutView').value=single && single!=='journal'?'widget/'+single:(single||view);shortcutLink()}
  if(id==='durationSettings') $('duration').value=duration/60
  if(id==='weatherSettings') $('cityInput').value=city
  $(id).showModal()
}
document.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>openPanel(b.dataset.open))
document.querySelectorAll('.close').forEach(b=>b.onclick=()=>b.closest('dialog').close())
document.querySelectorAll('dialog:not(#alarmDialog)').forEach(d=>d.onclick=e=>{
  if(e.target!==d)return; const r=d.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()
})
function showPanel(id){
  for(let t of document.querySelectorAll('[data-panel]')){
    const current=t.dataset.panel===id
    $(t.dataset.panel).hidden=!current
    t.classList.toggle('chosen',current); t.setAttribute('aria-pressed',current)
  }
}
document.querySelectorAll('[data-panel]').forEach(b=>b.onclick=()=>showPanel(b.dataset.panel))
function shortcutLink(){
  $('shortcutLink').value='https://thestolentoas-max.github.io/AI/#'+$('shortcutView').value
  $('copyLink').textContent='Copy'
}
$('shortcutView').onchange=shortcutLink
$('copyLink').onclick=async()=>{
  try{ await navigator.clipboard.writeText($('shortcutLink').value);$('copyLink').textContent='Copied' }
  catch{ $('shortcutLink').focus();$('shortcutLink').select();$('copyLink').textContent='Select & copy' }
}
$('shortcutLink').onclick=e=>e.target.select()
const titles={today:'Today',plan:'Planner',journal:'Journal',focus:'Focus'}
const catalog={weather:['Weather','CloudSun'],focus:['Focus timer','Timer'],sounds:['Soundscapes','AudioLines'],calendar:['Calendar','CalendarDays'],tasks:['Tasks','ListChecks'],alarm:['Alarms','AlarmClock'],journal:['Journal','BookOpen']}
const names=Object.keys(catalog)
const defaults=['weather','focus','sounds']
const legacy=read('hiddenWidgets',null)
const initial=Array.isArray(legacy)?names.filter(k=>!legacy.includes(k)):defaults
let visible=read('visibleV2',initial).filter(k=>names.includes(k))
let view='today',single=''
function route(){
  const [main,widget]=location.hash.slice(1).split('/')
  single=main==='widget'&&names.includes(widget)?widget:''
  view=single?'single':Object.keys(titles).includes(main)?main:'today'
  renderView();updateClock()
}
function renderView(){
  document.body.dataset.view=view
  document.title=(single?catalog[single][0]:titles[view])+' · Daylight'
  document.querySelectorAll('nav a').forEach(a=>{
    if(a.dataset.view===view)a.setAttribute('aria-current','page')
    else a.removeAttribute('aria-current')
  })
  let shown={today:visible,plan:['calendar','tasks','alarm'],journal:['journal'],focus:['focus','sounds'],single:[single]}[view]
  $('desk').dataset.count=shown.length
  document.querySelectorAll('[data-widget]').forEach(c=>{c.hidden=!shown.includes(c.dataset.widget)})
}
function renderPicker(){
  $('picker').replaceChildren()
  names.forEach(key=>{
    const [title,img]=catalog[key],row=el('div'),name=el('span','',title)
    const open=el('button','mini'),toggle=el('button','action')
    open.title='Open '+title+' on its own';open.setAttribute('aria-label',open.title);open.append(icon('Maximize2'))
    open.onclick=()=>{$('widgets').close();location.hash='widget/'+key;route();scrollTo(0,0)}
    function update(){
      const checked=visible.includes(key)
      toggle.textContent=checked?'Remove':'Add'
      toggle.setAttribute('aria-pressed',String(checked))
      toggle.setAttribute('aria-label',toggle.textContent+' '+title)
    }
    toggle.onclick=()=>{
      visible=visible.includes(key)?visible.filter(k=>k!==key):[...visible,key]
      write('visibleV2',visible);renderView();update()
    }
    update();row.append(icon(img),name,open,toggle);$('picker').append(row)
  })
}
$('restore').onclick=()=>{visible=defaults.slice();write('visibleV2',visible);renderPicker();renderView()}
$('showToday').onclick=()=>{$('widgets').close();location.hash='today';route();scrollTo(0,0)}
window.addEventListener('hashchange',()=>{route();scrollTo(0,0)})
$('fullscreen').hidden=!document.fullscreenEnabled
$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{toast('Full screen is unavailable in this browser')}}
document.addEventListener('fullscreenchange',()=>{const active=!!document.fullscreenElement;setIcon($('fullscreen').firstElementChild,active?'Minimize':'Maximize');$('fullscreen').title=active?'Exit full screen':'Full screen';$('fullscreen').setAttribute('aria-label',$('fullscreen').title)})
const phases={dawn:'Good morning',day:'Good afternoon',dusk:'Good evening',night:'Good night'}
let themeMode=read('theme','auto');if(!['auto',...Object.keys(phases)].includes(themeMode))themeMode='auto';$('theme').value=themeMode;
function actualPhase(h){return h>=5&&h<9?'dawn':h>=9&&h<17?'day':h>=17&&h<21?'dusk':'night'}
let dayAtOpen=dateKey(new Date())
let use24=read('use24',true)
$('hourToggle').checked=use24
$('hourToggle').onchange=e=>{use24=e.target.checked;write('use24',use24);updateClock()}
function updateClock(){
  const d=new Date(),h=d.getHours(),p=actualPhase(h),key=dateKey(d)
  if(dayAtOpen!==key){
    if(journalDay===dayAtOpen){if(dirty)saveJournal();journalDay=key;$('journalDate').value=key;renderJournal()}
    if(selected===dayAtOpen){selected=key;month=new Date(d.getFullYear(),d.getMonth(),1)}
    dayAtOpen=key;renderCalendar()
  }
  const theme=themeMode==='auto'?p:themeMode
  if(document.documentElement.dataset.theme!==theme)document.documentElement.dataset.theme=theme
  const val=(use24?String(h).padStart(2,'0'):String(h%12||12))+':'+String(d.getMinutes()).padStart(2,'0')
  if($('clock').textContent!==val){
    const [hr,min]=val.split(':')
    $('clock').replaceChildren(document.createTextNode(hr),el('span','',':'),document.createTextNode(min))
  }
  $('ampm').textContent=use24?'':(h>=12?'PM':'AM')
  $('dateLabel').textContent=fmtDate(d,{weekday:'long',day:'numeric',month:'long'})
  $('sampleDate').textContent=String(d.getDate())
  $('greeting').textContent=view==='today'?(h>=5&&h<12?'Good morning':phases[p]):(view==='focus'?'Focus time':titles[view]||'')
}
$('theme').addEventListener('change',e=>{themeMode=e.target.value;write('theme',themeMode);updateClock()});
let tasks=read('tasks',[]);function renderTasks(){const list=$('tasks');list.replaceChildren();const done=tasks.filter(t=>t.done).length;$('taskCount').textContent=done+' / '+tasks.length;$('taskProgress').style.width=(tasks.length?done/tasks.length*100:0)+'%';if(!tasks.length)empty(list,'Nothing on your list yet.');tasks.forEach(t=>{const row=el('div','listrow'+(t.done?' done':'')),check=el('input'),name=el('span','',t.title);check.type='checkbox';check.checked=t.done;check.setAttribute('aria-label','Complete '+t.title);check.onchange=()=>{t.done=check.checked;write('tasks',tasks);renderTasks()};row.append(check,name,removeBtn('Delete '+t.title,()=>{tasks=tasks.filter(x=>x.id!==t.id);write('tasks',tasks);renderTasks()}));list.append(row)})}
$('taskForm').onsubmit=e=>{e.preventDefault();const title=$('taskInput').value.trim();if(!title)return;tasks.push({id:uid(),title,done:false});write('tasks',tasks);$('taskInput').value='';renderTasks()};
let events=read('events',[]),selected=dateKey(new Date()),month=new Date(new Date().getFullYear(),new Date().getMonth(),1);
function renderCalendar(){const cal=$('calendar');cal.replaceChildren();$('monthLabel').textContent=fmtDate(month,{month:'long',year:'numeric'});['M','T','W','T','F','S','S'].forEach(s=>cal.append(el('div','cal-head',s)));const start=(month.getDay()+6)%7,days=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();for(let i=0;i<start;i++)cal.append(el('div'));for(let day=1;day<=days;day++){const d=new Date(month.getFullYear(),month.getMonth(),day),k=dateKey(d),b=el('button','cal-day',String(day));if(k===dateKey(new Date()))b.classList.add('current');if(k===selected)b.classList.add('selected');if(events.some(e=>e.date===k))b.classList.add('has-event');b.setAttribute('aria-label',fmtDate(d,{weekday:'long',day:'numeric',month:'long',year:'numeric'}));b.setAttribute('aria-pressed',String(k===selected));b.onclick=()=>{selected=k;renderCalendar()};cal.append(b)}$('selectedDate').textContent=fmtDate(dateFrom(selected),{weekday:'short',day:'numeric',month:'short'});const list=$('events');list.replaceChildren();const todayEvents=events.filter(e=>e.date===selected);if(!todayEvents.length)empty(list,'No events for this day.');todayEvents.forEach(e=>{const row=el('div','listrow');row.append(el('span','',e.title),removeBtn('Remove '+e.title,()=>{events=events.filter(x=>x.id!==e.id);write('events',events);renderCalendar()}));list.append(row)})}
$('prevMonth').onclick=()=>{month=new Date(month.getFullYear(),month.getMonth()-1,1);selected=dateKey(month);renderCalendar()};$('nextMonth').onclick=()=>{month=new Date(month.getFullYear(),month.getMonth()+1,1);selected=dateKey(month);renderCalendar()};$('todayBtn').onclick=()=>{const now=new Date();selected=dateKey(now);month=new Date(now.getFullYear(),now.getMonth(),1);renderCalendar()};$('eventForm').onsubmit=e=>{e.preventDefault();const title=$('eventInput').value.trim();if(!title)return;events.push({id:uid(),date:selected,title});write('events',events);$('eventInput').value='';renderCalendar()};
let journal=read('journal',{}),journalDay=dateKey(new Date()),mood='',dirty=false;$('journalDate').value=journalDay;
function renderJournal(){const j=journal[journalDay]||{};$('journalText').value=j.text||'';mood=j.mood||'';dirty=false;renderMoods();$('journalStatus').textContent=j.saved?'Entry saved':'Local to this browser'}
function renderMoods(){document.querySelectorAll('[data-mood]').forEach(b=>{b.classList.toggle('chosen',b.dataset.mood===mood);b.setAttribute('aria-pressed',String(b.dataset.mood===mood))})}
function saveJournal(showToast=false){journal[journalDay]={text:$('journalText').value,mood,saved:Date.now()};if(write('journal',journal)){$('journalStatus').textContent='Entry saved';dirty=false;if(showToast)toast('Journal entry saved')}}
$('journalText').oninput=()=>{dirty=true;$('journalStatus').textContent='Unsaved changes'};document.querySelectorAll('[data-mood]').forEach(b=>b.onclick=()=>{mood=mood===b.dataset.mood?'':b.dataset.mood;dirty=true;renderMoods();$('journalStatus').textContent='Unsaved changes'});$('saveJournal').onclick=()=>saveJournal(true);$('journalDate').onchange=e=>{if(!e.target.value){e.target.value=journalDay;return}if(dirty)saveJournal();journalDay=e.target.value;renderJournal()};window.addEventListener('pagehide',()=>{if(dirty)saveJournal()});
let duration=read('length',25)*60,remaining=duration,deadline=null,ringTimer=null
function setDuration(mins){
  if(!Number.isInteger(mins)||mins<1||mins>180)return
  duration=mins*60;remaining=duration;deadline=null
  write('length',mins);renderTimer()
}
function renderTimer(){
  const value=deadline?Math.max(0,Math.ceil((deadline-Date.now())/1000)):remaining
  $('timerValue').textContent=String(Math.floor(value/60)).padStart(2,'0')+':'+String(value%60).padStart(2,'0')
  const state=deadline?'Pause':value===0?'Restart':value===duration?'Start':'Resume'
  const b=$('focusToggle')
  if(b.lastElementChild.textContent!==state){setIcon(b.firstElementChild,deadline?'Pause':'Play');b.lastElementChild.textContent=state}
  $('timerRing').style.setProperty('--progress',((duration-value)/duration*100)+'%')
  $('timerRing').classList.toggle('started',value!==duration)
  document.querySelectorAll('[data-min]').forEach(b=>{
    const selected=Number(b.dataset.min)*60===duration
    b.classList.toggle('chosen',selected);b.setAttribute('aria-pressed',selected)
  })
}
document.querySelectorAll('[data-min]').forEach(b=>b.onclick=()=>setDuration(Number(b.dataset.min)))
$('durationForm').onsubmit=e=>{e.preventDefault();setDuration(Number($('duration').value));$('durationSettings').close()}
$('focusReset').onclick=()=>{deadline=null;remaining=duration;renderTimer()}
$('focusToggle').onclick=()=>{
  unlockAudio()
  if(deadline){remaining=Math.max(0,Math.ceil((deadline-Date.now())/1000));deadline=null}
  else{if(!remaining)remaining=duration;deadline=Date.now()+remaining*1000}
  renderTimer()
}
let ctx=null,source=null,gain=null,osc=null,activeSound='',volume=read('volume',35);$('volume').value=volume;$('volumeValue').textContent=volume+'%';
function unlockAudio(){try{if(!ctx)ctx=new(window.AudioContext||window.webkitAudioContext)();if(ctx.state==='suspended')ctx.resume().catch(()=>{});return ctx}catch{return null}}
function stopSound(){if(source){try{source.stop()}catch{}source.disconnect();source=null}if(osc){try{osc.stop()}catch{}osc.disconnect();osc=null}if(gain){gain.disconnect();gain=null}activeSound='';renderSound()}
function renderSound(){
  document.querySelectorAll('[data-sound]').forEach(b=>{
    const on=b.dataset.sound===activeSound
    b.classList.toggle('playing',on);b.setAttribute('aria-pressed',String(on))
    setIcon(b.querySelector('.play i'),on?'Pause':'Play')
  })
}
function playSound(type){if(type===activeSound){stopSound();return}stopSound();const a=unlockAudio();if(!a){toast('Audio is unavailable in this browser');return}const buf=a.createBuffer(1,a.sampleRate*5,a.sampleRate),data=buf.getChannelData(0);let last=0;for(let i=0;i<data.length;i++){const white=Math.random()*2-1;last=(last+.025*white)/1.025;data[i]=type==='rain'?white*.38:Math.max(-1,Math.min(1,last*4))}source=a.createBufferSource();source.buffer=buf;source.loop=true;const filter=a.createBiquadFilter();filter.type='lowpass';filter.frequency.value=type==='rain'?2300:type==='ocean'?580:350;gain=a.createGain();gain.gain.value=volume/100*.6;source.connect(filter);if(type==='ocean'){const swell=a.createGain();swell.gain.value=.55;osc=a.createOscillator();osc.frequency.value=.14;const depth=a.createGain();depth.gain.value=.35;osc.connect(depth);depth.connect(swell.gain);filter.connect(swell);swell.connect(gain);osc.start()}else filter.connect(gain);gain.connect(a.destination);source.start();activeSound=type;renderSound()}
let sleepEnd=0,lastVolume=volume||35
function sleepTick(){
  if(sleepEnd&&sleepEnd<=Date.now()){stopSound();sleepEnd=0;toast('Sleep timer finished')}
  $('sleepLeft').textContent=sleepEnd?Math.ceil((sleepEnd-Date.now())/60000)+'m':''
}
document.querySelectorAll('[data-stop]').forEach(b=>b.onclick=()=>{
  const min=Number(b.dataset.stop);sleepEnd=min?Date.now()+min*60000:0
  $('sleepSettings').close();sleepTick()
  toast(min?'Sound will stop in '+min+' minutes':'Sleep timer off')
})
function updateVolume(v){
  volume=v;if(v)lastVolume=v
  $('volume').value=v;$('volumeValue').textContent=v+'%';$('volume').style.setProperty('--volume',v+'%')
  if(gain&&ctx)gain.gain.setTargetAtTime(v/100*.6,ctx.currentTime,.04)
  setIcon($('mute').firstElementChild,v?'Volume2':'VolumeX')
  $('mute').setAttribute('aria-label',v?'Mute sounds':'Unmute sounds')
}
document.querySelectorAll('[data-sound]').forEach(b=>b.onclick=()=>playSound(b.dataset.sound))
$('volume').oninput=e=>{updateVolume(Number(e.target.value));write('volume',volume)}
$('mute').onclick=()=>updateVolume(volume?0:lastVolume)
$('alarmOpen').onclick=()=>{unlockAudio();openPanel('alarmSettings')}
document.addEventListener('pointerdown',()=>{if(alarms.some(a=>a.enabled))unlockAudio()},{once:true})
function beep(){const a=unlockAudio();if(!a)return;try{const o=a.createOscillator(),g=a.createGain();o.type='sine';o.frequency.value=660;g.gain.setValueAtTime(.001,a.currentTime);g.gain.exponentialRampToValueAtTime(.12,a.currentTime+.04);g.gain.exponentialRampToValueAtTime(.001,a.currentTime+.45);o.connect(g);g.connect(a.destination);o.start();o.stop(a.currentTime+.5);o.onended=()=>{o.disconnect();g.disconnect()}}catch{}}
let alarms=read('alarms',[]);
function renderAlarms(){
  $('alarmOpen').classList.toggle('live',alarms.some(a=>a.enabled))
  for(let l of [$('alarms'),$('alarmList')]){
    l.replaceChildren()
    if(!alarms.length)empty(l,'No alarms set.')
    for(let a of alarms){
      const row=el('div','listrow'),check=el('input'),label=el('span')
      label.append(el('div','alarm-time',a.time),el('small','',a.label||'Daily'))
      check.type='checkbox';check.checked=a.enabled;check.setAttribute('aria-label','Enable alarm '+a.time)
      check.onchange=()=>{a.enabled=check.checked;unlockAudio();write('alarms',alarms);renderAlarms()}
      row.append(check,label,removeBtn('Remove alarm '+a.time,()=>{alarms=alarms.filter(x=>x.id!==a.id);write('alarms',alarms);renderAlarms()}))
      l.append(row)
    }
  }
}
$('alarmForm').onsubmit=e=>{e.preventDefault();const time=$('alarmTime').value;if(!time)return;unlockAudio();alarms.push({id:uid(),time,label:$('alarmLabel').value.trim(),enabled:true,last:''});write('alarms',alarms);$('alarmLabel').value='';renderAlarms();toast('Daily alarm set for '+time)};
function ring(title,message){$('ringTitle').textContent=title;$('ringText').textContent=message;if(!$('alarmDialog').open)$('alarmDialog').showModal();beep();if(!ringTimer)ringTimer=setInterval(beep,1600)}
function dismiss(){clearInterval(ringTimer);ringTimer=null;if($('alarmDialog').open)$('alarmDialog').close()}$('dismissAlarm').onclick=dismiss;$('alarmDialog').addEventListener('close',()=>{clearInterval(ringTimer);ringTimer=null});
function tick(){updateClock();if(deadline&&Date.now()>=deadline){deadline=null;remaining=0;ring('Focus complete','Take a little break. You earned it.')}renderTimer();const d=new Date(),key=dateKey(d),time=String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');alarms.forEach(a=>{if(a.enabled&&a.time===time&&a.last!==key){a.last=key;write('alarms',alarms);ring(a.label||'Alarm',a.time+' · Your daily alarm')}})}
let city=read('city','Melbourne'),weatherSeq=0;$('cityInput').value=city;
async function fetchJSON(url){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);try{const r=await fetch(url,{signal:controller.signal});if(!r.ok)throw Error('Network response');return await r.json()}finally{clearTimeout(timer)}}
function classify(code,day=true){
  if(code===0)return ['Clear',day?'Sun':'Moon',day?'clear':'clear moon']
  if(code<=2)return ['Partly cloudy',day?'CloudSun':'CloudMoon',day?'part':'part moon']
  if(code===3)return ['Overcast','Cloud','cloudy']
  if(code<=48)return ['Fog','CloudFog','cloudy']
  if(code<=57)return ['Drizzle','CloudDrizzle','wet']
  if(code<=67)return ['Rain','CloudRain','wet']
  if(code<=77)return ['Snow','CloudSnow','cloudy']
  if(code<=82)return ['Showers','CloudRain','wet']
  if(code<=86)return ['Snow showers','CloudSnow','cloudy']
  return ['Thunderstorms','CloudLightning','wet']
}
function showWeather(place,f){
  const c=f.current, hr=f.hourly
  const [condition,,style]=classify(c.weather_code,c.is_day)
  $('cityLabel').textContent=place.name
  $('temperature').textContent=Math.round(c.temperature_2m)+'°'
  $('conditions').textContent=condition
  $('weatherSummary').textContent='Feels like '+Math.round(c.apparent_temperature)+'° · High '+Math.round(f.daily.temperature_2m_max[0])+'° · Low '+Math.round(f.daily.temperature_2m_min[0])+'°'
  $('weatherArt').className='art '+style
  $('weatherArt').hidden=false
  $('hours').replaceChildren()
  const start=hr.time.findIndex(t=>t>c.time)
  for(let i=0;i<5;i++){
    const data=i===0?c:null, j=start+i-1
    const hour=i===0?null:Number(hr.time[j].slice(11,13))
    const time=i===0?'Now':use24?String(hour).padStart(2,'0')+':00':(hour%12||12)+(hour<12?' am':' pm')
    const [label,img]=classify(data?.weather_code??hr.weather_code[j],data?.is_day??hr.is_day[j])
    const temp=Math.round(data?.temperature_2m??hr.temperature_2m[j])+'°'
    const node=el('div');node.title=label;node.setAttribute('aria-label',time+', '+label+', '+temp)
    node.append(el('small','',time),icon(img),el('span','',temp));$('hours').append(node)
  }
}
let forecast
async function loadWeather(query,user=false){
  const seq=++weatherSeq
  $('weatherStatus').textContent='Checking weather…'
  try{
    const geo=await fetchJSON('https://geocoding-api.open-meteo.com/v1/search?name='+encodeURIComponent(query)+'&count=1&language=en&format=json')
    const place=geo.results?.[0];if(!place)throw Error('City not found')
    const f=await fetchJSON('https://api.open-meteo.com/v1/forecast?latitude='+place.latitude+'&longitude='+place.longitude+'&current=temperature_2m,weather_code,is_day,apparent_temperature&daily=temperature_2m_max,temperature_2m_min&hourly=temperature_2m,weather_code,is_day&forecast_days=2&timezone=auto')
    if(seq!==weatherSeq)return
    showWeather(place,f);forecast={place,f}
    city=query;write('city',query)
    $('weatherStatus').textContent=[place.name,place.country].filter(Boolean).join(', ')+' · '+f.current.time.replace('T',' ')
    if(user)$('weatherSettings').close()
  } catch(error) {
    if(seq!==weatherSeq)return
    if(!forecast){
      $('temperature').textContent='—°';$('weatherArt').hidden=true
      $('conditions').textContent='Weather unavailable';$('hours').replaceChildren()
      const retry=el('button','soft','Try again');retry.onclick=()=>loadWeather(city);$('hours').append(retry)
    }
    $('weatherStatus').textContent=error.message==='City not found'?'City not found. Try another name.':'Unable to update. Try again later.'
    if(forecast&&!user)$('conditions').textContent='Last updated '+forecast.f.current.time.slice(11)
  }
}
$('cityLabel').textContent=city
$('weatherForm').onsubmit=e=>{e.preventDefault();const q=$('cityInput').value.trim();if(q)loadWeather(q,true)}
$('weatherRefresh').onclick=()=>loadWeather(city,true)
$('hourToggle').addEventListener('change',()=>{if(forecast)showWeather(forecast.place,forecast.f)})
renderTasks();renderCalendar();renderJournal();renderAlarms();renderSound();updateVolume(volume);route();tick()
setInterval(()=>{tick();sleepTick()},1000)
loadWeather(city);setInterval(()=>loadWeather(city),30*60*1000)

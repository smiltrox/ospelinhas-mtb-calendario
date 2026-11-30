import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cfg = window.PELINHAS_CONFIG || {};
const ready = !!cfg.SUPABASE_URL && !!cfg.SUPABASE_ANON_KEY && !cfg.SUPABASE_URL.includes('TU-PROYECTO') && !cfg.SUPABASE_ANON_KEY.includes('PEGA_AQUI');
const rememberPreferenceKey='ospelinhas-remember-session';
let rememberSession=localStorage.getItem(rememberPreferenceKey)!=='false';
const authStorage={
  getItem(key){return (rememberSession?localStorage:sessionStorage).getItem(key);},
  setItem(key,value){const active=rememberSession?localStorage:sessionStorage,other=rememberSession?sessionStorage:localStorage;active.setItem(key,value);other.removeItem(key);},
  removeItem(key){localStorage.removeItem(key);sessionStorage.removeItem(key);}
};
const sb = ready ? createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY,{auth:{storage:authStorage,persistSession:true}}) : null;
const $ = (s) => document.querySelector(s);
const months = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
let user = null, profile = null, isAdmin = false, season = Number(new URLSearchParams(location.search).get('season')) || new Date().getFullYear(), races = [], attendance = [], availability = [], racePreferences = [], profileMap = {}, profilePhotos = {}, posterUrls = {}, signupMode = false, resetRequestMode = false, recoveryMode = location.hash.includes('type=recovery'), calendarView = 'month', periodIndex = new Date().getMonth(), selectedDate = '', selectedDayRaceId = '', editingRaceId = null, editingRequiresReview = false;
let locationCalculation=Promise.resolve(),locationCalculatedFor='',locationCache=new Map(),lastGeocodeRequestAt=0;
const olivenzaCoordinates=[-7.09959828,38.68566049];
const seasons = Array.from({length: 10}, (_, i) => 2026 + i);
const raceScopes={extremadura:{label:'Extremadura',full:'Carrera en Extremadura'},national:{label:'Nacional',full:'Carrera nacional'},portugal:{label:'Portugal',full:'Carrera en Portugal'}};
function scopeInfo(value){return raceScopes[value]||{label:'Sin ámbito',full:'Sin ámbito',className:'unknown'};}
function scopeBadge(value){const scope=scopeInfo(value),key=raceScopes[value]?value:'unknown';return `<span class="scope-badge ${key}">${escapeHtml(scope.label)}</span>`;}

function toast(msg) { const t=$('#toast'); t.textContent=msg; t.classList.add('show'); setTimeout(()=>t.classList.remove('show'),3000); }
function escapeHtml(s='') { return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function dateObj(d) { return new Date(`${d}T12:00:00`); }
function dateKey(y,m,d) { return `${y}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`; }
function raceDates(r) { return [...new Set([r.race_date,...(Array.isArray(r.stage_dates)?r.stage_dates:[])].filter(Boolean))]; }
function racePoints(r){return Number(r.distance_km||0)*(r.race_type==='Carretera'?1:2)+Math.floor(Number(r.elevation_m||0)/100);}
function raceStages(r){return Array.isArray(r.stage_data)&&r.stage_data.length?r.stage_data:[{date:r.race_date,distance_km:Number(r.distance_km||0),elevation_m:Number(r.elevation_m||0)}];}
function formatTravelTime(minutes){const m=Math.max(1,Math.round(minutes));return m>=60?`${Math.floor(m/60)} h ${m%60?`${m%60} min`:''}`.trim():`${m} min`;}
async function calculateLocationDistance(){
  const input=$('#raceLocality'),locality=input.value.trim(),distance=$('#locationDistance'),time=$('#locationTravelTime'),status=$('#locationDistanceStatus');
  if(!locality){distance.value='';time.value='';locationCalculatedFor='';status.textContent='Escribe el municipio para calcular la ruta.';return;}
  if(locationCalculatedFor===locality&&distance.value&&time.value)return;
  status.textContent='Calculando distancia y tiempo por carretera…';distance.value='';time.value='';
  try{
    let route=locationCache.get(locality.toLocaleLowerCase('es'));
    if(!route){
      const wait=Math.max(0,1100-(Date.now()-lastGeocodeRequestAt));if(wait)await new Promise(resolve=>setTimeout(resolve,wait));lastGeocodeRequestAt=Date.now();
      const geoUrl=`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&accept-language=es&q=${encodeURIComponent(locality)}`;
      const geoResponse=await fetch(geoUrl,{headers:{'Accept':'application/json'}});if(!geoResponse.ok)throw new Error('El servicio de localidades no está disponible ahora.');const places=await geoResponse.json();if(!places.length)throw new Error('No encuentro esa localidad. Prueba con «municipio, provincia».');
      const [lon,lat]=[Number(places[0].lon),Number(places[0].lat)];
      const routeUrl=`https://router.project-osrm.org/route/v1/driving/${olivenzaCoordinates[0]},${olivenzaCoordinates[1]};${lon},${lat}?overview=false&steps=false`;
      const routeResponse=await fetch(routeUrl,{headers:{'Accept':'application/json'}});if(!routeResponse.ok)throw new Error('No se pudo calcular la ruta por carretera.');const routeData=await routeResponse.json();if(routeData.code!=='Ok'||!routeData.routes?.length)throw new Error('No hay una ruta por carretera disponible para esa localidad.');route={km:Math.round(routeData.routes[0].distance/100)/10,minutes:Math.round(routeData.routes[0].duration/60)};locationCache.set(locality.toLocaleLowerCase('es'),route);
    }
    if(input.value.trim()!==locality)return;distance.value=String(route.km);time.value=formatTravelTime(route.minutes);$('#locationTravelMinutes').value=String(route.minutes);locationCalculatedFor=locality;status.innerHTML='Ruta aproximada · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> / OSRM';
  }catch(error){if(input.value.trim()===locality){locationCalculatedFor='';status.textContent=error.message||'No se pudo calcular la ruta.';}throw error;}
}
function resetLocationFields(locality='',km='',minutes=''){const input=$('#raceLocality');if(!input)return;input.value=locality;$('#locationDistance').value=km||'';$('#locationTravelTime').value=minutes?formatTravelTime(minutes):'';$('#locationTravelMinutes').value=minutes||'';locationCalculatedFor=locality&&km&&minutes?locality:'';$('#locationDistanceStatus').innerHTML=locationCalculatedFor?'Ruta aproximada · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> / OSRM':'Cálculo aproximado por carretera · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> / OSRM';}
$('#raceLocality').addEventListener('change',()=>{locationCalculatedFor='';locationCalculation=calculateLocationDistance().catch(()=>{});});
function setError(message='') { $('#authError').textContent=message; }
function authErrorMessage(error){
  const message=error?.message||'No se pudo completar la operación.';
  if(/^load failed$/i.test(message)||/failed to fetch/i.test(message))return 'No se pudo conectar con Supabase. Comprueba la conexión y que la URL y clave pública de Supabase estén configuradas. Para recuperar contraseña, la URL de GitHub Pages también debe estar permitida en Supabase > Authentication > URL Configuration.';
  return message;
}

function showAuthMode(){
  const password=$('#authForm').elements.password;
  $('#nameField').hidden=!signupMode;
  $('#passwordField').hidden=resetRequestMode;
  $('#forgotPassword').hidden=signupMode||resetRequestMode||recoveryMode;
  $('#rememberOption').hidden=signupMode||resetRequestMode||recoveryMode;
  $('#authSwitch').hidden=recoveryMode;
  $('#passwordLabel').textContent=recoveryMode?'Nueva contraseña':'Contraseña';
  password.required=!resetRequestMode;
  password.autocomplete=recoveryMode?'new-password':'current-password';
  $('#authTitle').textContent=recoveryMode?'Crea una contraseña nueva':resetRequestMode?'Restablecer contraseña':signupMode?'Únete al equipo':'Bienvenido al club';
  $('#authIntro').textContent=recoveryMode?'Elige una contraseña nueva para tu cuenta.':resetRequestMode?'Te enviaremos un enlace para crear una contraseña nueva.':signupMode?'Crea tu cuenta para compartir el calendario.':'Entra en tu calendario de temporada.';
  $('#authSubmit').textContent=recoveryMode?'Guardar contraseña →':resetRequestMode?'Enviar enlace →':signupMode?'Crear cuenta →':'Entrar →';
  $('#authSwitchText').textContent=resetRequestMode?'¿Recuerdas tu contraseña?':signupMode?'¿Ya tienes cuenta?':'¿Aún no tienes cuenta?';
  $('#authSwitch').textContent=resetRequestMode?'Inicia sesión':signupMode?'Inicia sesión':'Regístrate';
}
$('#authSwitch').onclick=()=>{if(resetRequestMode){resetRequestMode=false;signupMode=false;}else signupMode=!signupMode;recoveryMode=false;showAuthMode();setError();};
$('#forgotPassword').onclick=()=>{signupMode=false;resetRequestMode=true;showAuthMode();setError();};
if(recoveryMode)showAuthMode();
$('#rememberSession').checked=rememberSession;
$('#rememberSession').addEventListener('change',e=>{rememberSession=e.currentTarget.checked;localStorage.setItem(rememberPreferenceKey,String(rememberSession));});
if(!ready){$('#setupNote').hidden=false;$('#authSubmit').disabled=true;$('#authSwitch').disabled=true;$('#authSubmit').textContent='Configura Supabase para continuar';}

$('#authForm').onsubmit=async e=>{
  e.preventDefault(); if(!sb)return;
  const f=new FormData(e.currentTarget), email=String(f.get('email')).trim().toLowerCase(), password=String(f.get('password'));
  $('#authSubmit').disabled=true;setError('');
  try {
    if(resetRequestMode){
      const {error}=await sb.auth.resetPasswordForEmail(email,{redirectTo:`${location.origin}${location.pathname}`});
      if(error)throw error;
      setError('Si existe una cuenta con ese correo, recibirás un enlace para restablecer la contraseña. Revisa también Spam.');
    } else if(recoveryMode){
      const {data,error}=await sb.auth.updateUser({password});if(error)throw error;
      recoveryMode=false;history.replaceState(null,'',location.pathname+location.search);setError('Contraseña actualizada.');
      if(data.user)await start(data.user);
    } else if(signupMode){
      const {data,error}=await sb.auth.signUp({email,password,options:{data:{display_name:String(f.get('display_name')).trim()},emailRedirectTo:location.href.split('#')[0]}});
      if(error)throw error;
      if(data.session) await start(data.session.user);
      else setError('Cuenta creada. Revisa tu correo para confirmar y luego inicia sesión.');
    } else {
      const {data,error}=await sb.auth.signInWithPassword({email,password}); if(error)throw error; await start(data.user);
    }
  }catch(err){setError(authErrorMessage(err));}
  finally{$('#authSubmit').disabled=false;}
};

async function start(authUser){
  user=authUser;
  const [{data:p,error:pe},{data:r,error:re}]=await Promise.all([sb.from('profiles').select('id,display_name,avatar_path').eq('id',user.id).single(),sb.from('user_roles').select('is_admin').eq('id',user.id).maybeSingle()]);
  if(pe)throw pe; if(re)throw re; profile=p; isAdmin=!!r?.is_admin;
  $('#authGate').style.display='none'; $('.shell').classList.add('ready');
  document.querySelectorAll('.asidefoot b').forEach(x=>x.textContent=profile.display_name);
  document.querySelectorAll('.asidefoot .avatar,.userpill .avatar').forEach(x=>{x.textContent=(profile.display_name||'S').trim().slice(0,1).toUpperCase();if(profile.avatar_path)sb.storage.from('profile-photos').createSignedUrl(profile.avatar_path,86400).then(({data})=>{if(data?.signedUrl){x.textContent='';x.style.backgroundImage=`url("${data.signedUrl}")`;x.classList.add('has-photo');}})});
  $('.userpill').lastChild.textContent=profile.display_name.split(' ')[0];
  if(!seasons.includes(season))season=2026;
  const select=$('#season'), viewSelect=$('#seasonView'); [select,viewSelect].filter(Boolean).forEach(s=>{s.innerHTML='';seasons.forEach(y=>s.insertAdjacentHTML('beforeend',`<option value="${y}">${y}</option>`));}); if(season<2026||season>2035)season=2026;[select,viewSelect].filter(Boolean).forEach(s=>s.value=season);
  $('#profileName').textContent=profile.display_name;$('#profileEmail').textContent=user.email||'';
  $('#profileNameInput').value=profile.display_name;
  await loadAll();
}

async function loadAll(){
  const startDate='2026-01-01', endDate='2035-12-31';
  const [raceResult,busyResult,namesResult]=await Promise.all([
    sb.from('races').select('*').gte('race_date',startDate).lte('race_date',endDate).order('race_date'),
    sb.from('unavailability').select('unavailable_date').eq('user_id',user.id),
    sb.from('profiles').select('id,display_name')
  ]);
  if(raceResult.error)throw raceResult.error;if(busyResult.error)throw busyResult.error;
  races=raceResult.data||[];availability=(busyResult.data||[]).map(x=>x.unavailable_date);profileMap=Object.fromEntries((namesResult.data||[]).map(x=>[x.id,x.display_name]));
  const ids=races.filter(r=>r.status==='approved').map(r=>r.id);
  const prefResult=ids.length?await sb.from('race_preferences').select('race_id,status').eq('user_id',user.id).in('race_id',ids):{data:[],error:null};if(prefResult.error)throw prefResult.error;racePreferences=prefResult.data||[];
  if(ids.length){const ar=await sb.from('attendance').select('race_id,user_id').in('race_id',ids);if(ar.error)throw ar.error;attendance=ar.data||[];}else attendance=[];
  buildCalendar();await renderRaces();renderAvailability();renderMemberPlanning();renderRanking();$('#raceCount').textContent=races.filter(r=>r.status==='approved'&&r.race_date.startsWith(`${season}-`)).length;
  const seasonRaceIds=new Set(races.filter(r=>r.race_date.startsWith(`${season}-`)).map(r=>r.id));const participants=new Set(attendance.filter(a=>seasonRaceIds.has(a.race_id)).map(a=>a.user_id)).size;$('#attCount').textContent=participants;
  const next=races.filter(r=>r.status==='approved'&&r.race_date.startsWith(`${season}-`)&&r.race_date>=new Date().toISOString().slice(0,10)).sort((a,b)=>a.race_date.localeCompare(b.race_date))[0];
  $('.stat:nth-child(2) strong').innerHTML=next?`${Math.max(0,Math.ceil((dateObj(next.race_date)-new Date(new Date().toDateString()))/86400000))} <small style="font:600 11px 'DM Sans'">días</small>`:'—';
  if(isAdmin) await renderAdmin();
}

function visibleMonths(){if(calendarView==='month')return [periodIndex];if(calendarView==='quarter')return [periodIndex*3,periodIndex*3+1,periodIndex*3+2];if(calendarView==='half')return Array.from({length:6},(_,i)=>periodIndex*6+i);return Array.from({length:12},(_,i)=>i);}
function setCalendarView(view){calendarView=view;const currentMonth=Number($('#monthSelect')?.value??new Date().getMonth());periodIndex=view==='month'?currentMonth:view==='quarter'?Math.floor(currentMonth/3):view==='half'?Math.floor(currentMonth/6):0;document.querySelectorAll('[data-calendar-view]').forEach(b=>b.classList.toggle('active',b.dataset.calendarView===view));buildCalendar();}
function shiftPeriod(step){if(calendarView==='month')periodIndex=(periodIndex+step+12)%12;else if(calendarView==='quarter')periodIndex=(periodIndex+step+4)%4;else if(calendarView==='half')periodIndex=(periodIndex+step+2)%2;else {season=Math.min(2035,Math.max(2026,season+step));$('#season').value=season;if($('#seasonView'))$('#seasonView').value=season;loadAll();return;}buildCalendar();}
function buildCalendar(){
  const grid=$('#monthgrid');if(!grid)return;grid.innerHTML='';const shown=visibleMonths();
  for(const m of shown){const offset=(new Date(season,m,1).getDay()+6)%7,count=new Date(season,m+1,0).getDate();let h=`<div class="month ${season===new Date().getFullYear()&&m===new Date().getMonth()?'current':''}"><div class="monthname">${months[m]}</div><div class="week">${['l','m','x','j','v','s','d'].map(x=>`<span>${x}</span>`).join('')}</div><div class="days">`;for(let i=0;i<offset;i++)h+='<span class="day blank"></span>';for(let d=1;d<=count;d++){const key=dateKey(season,m,d),dayRaces=races.filter(r=>raceDates(r).includes(key)&&r.status==='approved'),busy=availability.includes(key),today=key===new Date().toISOString().slice(0,10),types=new Set(dayRaces.map(r=>r.race_type||'MTB')),discipline=types.size>1?'mixed':types.has('Carretera')?'road':dayRaces.length?'mtb':'';h+=`<button type="button" class="day ${dayRaces.length?'race':''} ${discipline} ${busy?'busy':''} ${today?'today':''}" data-date="${key}" aria-label="${dateObj(key).toLocaleDateString('es-ES')}${dayRaces.length?`: ${escapeHtml(dayRaces.map(r=>r.name).join(', '))}`:''}${busy?' · no disponible':''}" title="${dayRaces.length?escapeHtml(dayRaces.map(r=>r.name).join(', ')):busy?'No disponible':''}"><span>${d}</span>${dayRaces.length?`<i class="day-type-dot ${discipline}" aria-hidden="true"></i>`:''}</button>`}h+='</div></div>';grid.insertAdjacentHTML('beforeend',h);}
  const monthSelect=$('#monthSelect');if(monthSelect){if(!monthSelect.options.length)months.forEach((name,i)=>monthSelect.insertAdjacentHTML('beforeend',`<option value="${i}">${name[0].toUpperCase()+name.slice(1)}</option>`));const monthIndex=calendarView==='month'?periodIndex:calendarView==='quarter'?periodIndex*3:calendarView==='half'?periodIndex*6:monthSelect.selectedIndex>=0?Number(monthSelect.value):new Date().getMonth();monthSelect.value=String(monthIndex);}const label=calendarView==='year'?`Año ${season}`:calendarView==='month'?`${months[periodIndex]} ${season}`:calendarView==='quarter'?`Trimestre ${periodIndex+1} · ${season}`:`Semestre ${periodIndex+1} · ${season}`;$('#calendarLabel').textContent=label;document.querySelectorAll('[data-date]').forEach(el=>el.onclick=()=>openDay(el.dataset.date));
}
function openDay(key, selectedRaceId=''){
  selectedDate=key;selectedDayRaceId=selectedRaceId;const date=dateObj(key),dateLabel=date.toLocaleDateString('es-ES',{weekday:'long',day:'numeric',month:'long',year:'numeric'}),dayRaces=races.filter(r=>raceDates(r).includes(key)&&r.status==='approved'),selected=dayRaces.find(r=>r.id===selectedRaceId);
  $('#dayTitle').textContent=selected?selected.name:dayRaces.length===1?dayRaces[0].name:dateLabel;
  $('#daySubtitle').textContent=selected?`${dateLabel} · ${attendance.filter(a=>a.race_id===selected.id).length} socios apuntados`:dayRaces.length===1?`${dateLabel} · ${attendance.filter(a=>a.race_id===dayRaces[0].id).length} socios apuntados`:dayRaces.length>1?`${dayRaces.length} carreras · toca una para ver su ficha y opciones`:'Pruebas y disponibilidad de esta fecha';
  if(dayRaces.length>1&&!selected){
    $('#dayRaces').innerHTML=dayRaces.map(r=>{const road=(r.race_type||'MTB')==='Carretera',kind=road?'road':'mtb',attendees=attendance.filter(a=>a.race_id===r.id),dates=raceDates(r),stageInfo=dates.length>1?` · ${dates.length} etapas`:'';return `<button type="button" class="day-race day-race-select ${kind}" data-select-race="${r.id}">${posterUrls[r.id]?`<img src="${posterUrls[r.id]}" alt="Cartel de ${escapeHtml(r.name)}">`:`<span class="day-race-placeholder ${kind}">${road?'⌁':'▲'}</span>`}<span class="day-race-info"><b>${escapeHtml(r.name)}</b><small>${road?'Carretera':'MTB'} · ${Number(r.distance_km)} km · +${Number(r.elevation_m).toLocaleString('es-ES')} m${stageInfo}</small><small>${attendees.length} ${attendees.length===1?'socio apuntado':'socios apuntados'} · ${scopeInfo(r.race_scope).label}</small></span><span class="day-race-arrow">Ver ficha&nbsp; ›</span></button>`}).join('');
    $('#dayActions').hidden=true;
  }else{
    $('#dayActions').hidden=false;
    const shown=selected?[selected]:dayRaces;
    $('#dayRaces').innerHTML=shown.map(r=>{const road=(r.race_type||'MTB')==='Carretera',kind=road?'road':'mtb',attendees=attendance.filter(a=>a.race_id===r.id),mine=attendees.some(a=>a.user_id===user.id),dates=raceDates(r),stageInfo=dates.length>1?` · Etapa ${dates.indexOf(key)+1} de ${dates.length}`:'',myPref=racePreferences.find(p=>p.race_id===r.id)?.status||'';return `${selected?`<button type="button" class="day-back-link" data-back-to-day>‹ Todas las carreras de este día</button>`:''}<article class="race-detail ${kind}">${posterUrls[r.id]?`<div class="race-hero"><img src="${posterUrls[r.id]}" alt="Cartel de ${escapeHtml(r.name)}"><span class="discipline-chip ${kind}">${road?'CARRETERA':'MTB'}</span></div>`:`<div class="race-hero race-hero-empty ${kind}"><span class="discipline-chip ${kind}">${road?'CARRETERA':'MTB'}</span><span class="hero-mark">${road?'⌁':'▲'}</span></div>`}<div class="race-detail-body"><div class="race-detail-date">${dateLabel}${stageInfo} ${scopeBadge(r.race_scope)}</div><h4>${escapeHtml(r.name)}</h4>${r.locality?`<div class="race-location">📍 ${escapeHtml(r.locality)} · ${r.distance_from_olivenza_km} km desde Olivenza · ${escapeHtml(r.travel_time_from_olivenza||"")} en coche</div>`:""}${dates.length>1?`<div class="subtle">Carrera por etapas · ${dates.length} días</div><div class="stage-summary">${raceStages(r).map((st,i)=>`<span>Etapa ${i+1} · ${dateObj(st.date).toLocaleDateString('es-ES',{day:'2-digit',month:'2-digit'})} · ${Number(st.distance_km||0)} km · +${Number(st.elevation_m||0)} m</span>`).join('')}</div>`:''}${r.observations?`<p class="race-observations"><b>Observaciones</b><br>${escapeHtml(r.observations)}</p>`:''}<div class="race-stats"><div><b>${escapeHtml(String(r.distance_km))}</b><small>KM</small></div><div><b>+${Number(r.elevation_m).toLocaleString('es-ES')}</b><small>DESNIVEL · M</small></div><div><b>${attendees.length}</b><small>SOCIOS</small></div></div><section class="attendees"><div class="attendees-head"><b>En la salida</b>${attendees.length?`<button type="button" class="attendee-count" data-attendees-toggle aria-expanded="false">${attendees.length} ${attendees.length===1?'socio apuntado':'socios apuntados'} <span>⌄</span></button>`:'<span>Sé el primero</span>'}</div>${attendees.length?`<div class="attendee-list" hidden>${attendees.map(a=>{const name=profileMap[a.user_id]||'Socio';return `<span class="attendee-chip"><i>${escapeHtml(name.trim().slice(0,1).toUpperCase())}</i>${escapeHtml(name)}</span>`}).join('')}</div>`:'<p class="attendees-empty">Aún no hay socios apuntados. ¡Abre la lista!</p>'}</section><div class="member-plan-controls"><div class="member-plan-label"><b>Mi plan</b><small>Privado para ti</small></div><button type="button" class="plan-icon ${myPref==='interested'?'active interested':''}" data-plan="interested" data-race="${r.id}" aria-pressed="${myPref==='interested'}"><span>★</span><small>Favorita</small></button><button type="button" class="plan-icon ${myPref==='not_attending'?'active not-attending':''}" data-plan="not_attending" data-race="${r.id}" aria-pressed="${myPref==='not_attending'}"><span class="no-attend-mark">✕</span><small>No asisto</small></button></div><div class="race-detail-actions"><button type="button" class="join-button ${mine?'joined':''}" data-attend="${r.id}">${mine?'✓ Asisto':'Asisto · ¡Me apunto!'}</button>${r.registration_url?`<button type="button" class="registration-button" data-register="${r.id}">Ir a la inscripción <span>↗</span></button>`:`<button type="button" class="registration-button unavailable" disabled>Inscripción no disponible</button>`}<button type="button" class="race-share" data-share="${r.id}">Compartir por WhatsApp</button></div></div></article>`}).join('')||'<p class="hint">Todavía no hay carreras para esta fecha.</p>';
  }
  $('#dayBusyBtn').textContent=availability.includes(key)?'Quitar día no disponible':'Marcar día no disponible';$('#dayModal').classList.add('open');$('#dayRaces').querySelectorAll('[data-select-race]').forEach(b=>b.onclick=()=>openDay(key,b.dataset.selectRace));$('#dayRaces').querySelectorAll('[data-back-to-day]').forEach(b=>b.onclick=()=>openDay(key));$('#dayRaces').querySelectorAll('[data-register]').forEach(b=>b.onclick=()=>openRegistration(races.find(r=>r.id===b.dataset.register)));$('#dayRaces').querySelectorAll('[data-attend]').forEach(b=>b.onclick=()=>toggleAttendance(b.dataset.attend));$('#dayRaces').querySelectorAll('[data-plan]').forEach(b=>b.onclick=()=>setMemberPreference(b.dataset.race,b.dataset.plan));$('#dayRaces').querySelectorAll('[data-share]').forEach(b=>b.onclick=()=>shareRegistration(b.dataset.share));$('#dayRaces').querySelectorAll('[data-attendees-toggle]').forEach(b=>b.onclick=()=>{const list=b.closest('.attendees').querySelector('.attendee-list'),open=b.getAttribute('aria-expanded')!=='true';b.setAttribute('aria-expanded',String(open));list.hidden=!open;b.classList.toggle('open',open);});
}

async function renderRaces(){
  const monthKey=`${season}-${String((Number($('#monthSelect').value)||0)+1).padStart(2,'0')}`,occurrence=r=>raceDates(r).find(d=>d.startsWith(monthKey))||r.race_date;const list=races.filter(r=>raceDates(r).some(d=>d.startsWith(monthKey))&&r.status==='approved').sort((a,b)=>occurrence(a).localeCompare(occurrence(b)));
  posterUrls={};await Promise.all(races.filter(r=>r.poster_path).map(async r=>{const {data}=await sb.storage.from('race-posters').createSignedUrl(r.poster_path,1800);if(data?.signedUrl)posterUrls[r.id]=data.signedUrl;}));
  buildCalendar();
  $('#raceTotalLabel').textContent=`${list.length} pruebas en ${months[Number($('#monthSelect').value)||0]} ${season}`;
  $('#eventlist').innerHTML=list.map(r=>{const eventDate=occurrence(r),d=dateObj(eventDate),mine=attendance.some(a=>a.race_id===r.id&&a.user_id===user.id),count=attendance.filter(a=>a.race_id===r.id).length,myPref=racePreferences.find(p=>p.race_id===r.id)?.status||'';return `<div class="event">${posterUrls[r.id]?`<img class="poster-thumb" src="${posterUrls[r.id]}" alt="Cartel de ${escapeHtml(r.name)}">`:''}<div class="datebox"><b>${String(d.getDate()).padStart(2,'0')}</b><small>${months[d.getMonth()].slice(0,3)}</small></div><div class="eventinfo"><button type="button" class="upcoming-race-link" data-open-upcoming="${r.id}" data-race-date="${eventDate}">${escapeHtml(r.name)} ${scopeBadge(r.race_scope)}</button><small>${escapeHtml(r.race_type||'MTB')} · ${r.distance_km} km · +${Number(r.elevation_m).toLocaleString('es-ES')} m · ${count} apuntados</small>${r.registration_url?`<button type="button" class="reg-link" data-register="${r.id}">Inscribirme ↗</button> <button class="share-link" type="button" data-share="${r.id}">WhatsApp ↗</button>`:''}${r.status==='pending'?'<span class="statusbadge">Pendiente de validar</span>':''}${r.status==='rejected'?'<span class="statusbadge" style="background:#fbe4e3;color:#a3423d">No publicada</span>':''}</div><div class="race-card-actions">${r.status==='approved'?`<button class="plan-quick ${myPref==='interested'?'active interested':''}" type="button" title="Añadir a Mi panel · Me interesa" aria-label="Me interesa" data-plan="interested" data-race="${r.id}">★</button><button class="plan-quick ${myPref==='not_attending'?'active not-attending':''}" type="button" title="Añadir a Mi panel · No asisto" aria-label="No asisto" data-plan="not_attending" data-race="${r.id}"><span class="no-attend-mark">✕</span></button><button class="attend ${mine?'on':''}" data-attend="${r.id}">${mine?'✓ Apuntado':'＋ Me apunto'}</button>`:''}${r.created_by===user.id&&!isAdmin?`<button class="race-edit-own" type="button" data-edit-own="${r.id}">Editar</button>`:''}</div></div>`}).join('');
  $('#empty').style.display=list.length?'none':'block';
  document.querySelectorAll('[data-register]').forEach(b=>b.onclick=()=>openRegistration(races.find(r=>r.id===b.dataset.register)));document.querySelectorAll('[data-open-upcoming]').forEach(b=>b.onclick=()=>openRaceFromListing(b.dataset.openUpcoming,b.dataset.raceDate));
  document.querySelectorAll('[data-share]').forEach(b=>b.onclick=()=>shareRegistration(b.dataset.share));
  document.querySelectorAll('[data-attend]').forEach(b=>b.onclick=()=>toggleAttendance(b.dataset.attend));document.querySelectorAll('#eventlist [data-plan]').forEach(b=>b.onclick=()=>setMemberPreference(b.dataset.race,b.dataset.plan));document.querySelectorAll('[data-edit-own]').forEach(b=>b.onclick=()=>openRaceEditor(b.dataset.editOwn,true));
  const upcoming=list.filter(r=>r.status==='approved').slice(0,4);$('#activity').innerHTML=upcoming.map(r=>`<div class="event"><div class="datebox"><b>${attendance.filter(a=>a.race_id===r.id).length}</b><small>van</small></div><div class="eventinfo"><b>${escapeHtml(r.name)}</b><small>${attendance.filter(a=>a.race_id===r.id).map(a=>escapeHtml(profileMap[a.user_id]||'Socio')).join(', ')||'Sé el primero en apuntarte'}</small></div></div>`).join('');
  renderRaceTable();
  renderGallery();
}

async function renderGallery(){
  const yearSelect=$('#galleryYear'),raceSelect=$('#galleryRace');if(!yearSelect||!raceSelect)return;const previousRace=raceSelect.value;
  const approved=races.filter(r=>r.status==='approved').sort((a,b)=>b.race_date.localeCompare(a.race_date));
  const years=[...new Set(approved.map(r=>r.race_date.slice(0,4)))].sort().reverse();
  if(!yearSelect.options.length){yearSelect.innerHTML=years.map(y=>`<option value="${y}">${y}</option>`).join('');}
  const selectedYear=yearSelect.value||String(season);if(years.length&&!years.includes(selectedYear))yearSelect.value=years[0];
  const filtered=approved.filter(r=>r.race_date.startsWith(yearSelect.value||selectedYear));
  raceSelect.innerHTML='<option value="">Todas las carreras</option>'+filtered.map(r=>`<option value="${r.id}">${escapeHtml(r.name)}</option>`).join('');if(filtered.some(r=>r.id===previousRace))raceSelect.value=previousRace;
  const {data,error}=await sb.from('race_photos').select('id,race_id,storage_path,caption,created_at').order('created_at',{ascending:false});
  if(error){$('#galleryGrid').innerHTML='<p class="hint">La galería necesita que el administrador aplique la actualización de base de datos.</p>';return;}
  const records=(data||[]).filter(x=>{const r=approved.find(q=>q.id===x.race_id);return r&&r.race_date.startsWith(yearSelect.value||selectedYear)&&(!raceSelect.value||x.race_id===raceSelect.value)});
  const signed=await Promise.all(records.map(async x=>{const {data:d}=await sb.storage.from('race-gallery').createSignedUrl(x.storage_path,1800);return {...x,url:d?.signedUrl||'',race:approved.find(r=>r.id===x.race_id)}}));
  galleryPhotos=signed;$('#galleryGrid').innerHTML=signed.filter(x=>x.url).map(x=>`<article class="gallery-card"><img loading="lazy" src="${x.url}" alt="${escapeHtml(x.caption||x.race.name)}"><div><b>${escapeHtml(x.race.name)}</b><small>${x.race.race_date.slice(0,4)} · ${dateObj(x.race.race_date).toLocaleDateString('es-ES',{day:'2-digit',month:'short'})}</small>${x.caption?`<p>${escapeHtml(x.caption)}</p>`:''}</div></article>`).join('')||'<p class="hint">Aún no hay fotos para los filtros seleccionados.</p>';
}
$('#galleryYear')?.addEventListener('change',renderGallery);$('#galleryRace')?.addEventListener('change',renderGallery);$('#uploadGalleryBtn')?.addEventListener('click',()=>{if(!$('#galleryRace').value){toast('Elige la carrera a la que pertenecen las fotos.');return;}$('#galleryUpload').click();});
$('#galleryUpload')?.addEventListener('change',async e=>{const files=[...e.target.files||[]],raceId=$('#galleryRace').value;if(!files.length||!raceId)return;const button=$('#uploadGalleryBtn');button.disabled=true;try{for(const file of files){if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10*1024*1024)throw new Error('Cada foto debe ser JPG, PNG o WebP y no superar 10 MB.');const path=`${user.id}/${raceId}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g,'_')}`;const {error:up}=await sb.storage.from('race-gallery').upload(path,file,{contentType:file.type});if(up)throw up;const {error:row}=await sb.from('race_photos').insert({race_id:raceId,uploaded_by:user.id,storage_path:path});if(row)throw row;}toast('Fotos añadidas a la galería.');await renderGallery();}catch(err){toast(err.message||'No se pudieron subir las fotos.');}finally{e.target.value='';button.disabled=false;}});

function renderRaceTable(){const body=$('#raceTableBody');if(!body)return;const q=$('#filterText').value.trim().toLocaleLowerCase('es'),type=$('#filterType').value,scope=$('#filterScope').value,from=$('#filterFrom').value,to=$('#filterTo').value,minD=$('#filterDistanceMin').value===''?0:Number($('#filterDistanceMin').value),maxD=$('#filterDistanceMax').value===''?Infinity:Number($('#filterDistanceMax').value),minE=$('#filterElevationMin').value===''?0:Number($('#filterElevationMin').value),maxE=$('#filterElevationMax').value===''?Infinity:Number($('#filterElevationMax').value),link=$('#filterRegistration').value;const hasFilters=Boolean(q||type||scope||from||to||minD>0||maxD<Infinity||minE>0||maxE<Infinity||link!=='all'),today=new Date().toISOString().slice(0,10);const rows=races.filter(r=>r.status==='approved').filter(r=>{if(!hasFilters&&r.race_date<today)return false;const text=[r.name,r.race_type,scopeInfo(r.race_scope).label,r.race_date,r.distance_km,r.elevation_m,r.locality||'',r.observations||'',r.registration_url||'',r.status].join(' ').toLocaleLowerCase('es');return(!q||text.includes(q))&&(!type||r.race_type===type)&&(!scope||r.race_scope===scope)&&(!from||r.race_date>=from)&&(!to||r.race_date<=to)&&Number(r.distance_km)>=minD&&Number(r.distance_km)<=maxD&&Number(r.elevation_m)>=minE&&Number(r.elevation_m)<=maxE&&(link==='all'||(link==='yes'?!!r.registration_url:!r.registration_url));}).sort((a,b)=>a.race_date.localeCompare(b.race_date));body.innerHTML=rows.map(r=>`<tr><td>${dateObj(r.race_date).toLocaleDateString('es-ES')}</td><td><div class="table-race">${posterUrls[r.id]?`<img src="${posterUrls[r.id]}" alt="Cartel de ${escapeHtml(r.name)}">`:`<span class="table-poster-placeholder ${r.race_type==='Carretera'?'road':'mtb'}" aria-label="Sin cartel">${r.race_type==='Carretera'?'⌁':'▲'}</span>`}<button type="button" class="table-race-open" data-open-race="${r.id}" aria-label="Abrir la ficha de ${escapeHtml(r.name)}" aria-haspopup="dialog" title="Ver la misma información que en el calendario">${escapeHtml(r.name)}<span class="table-race-hint">Ver ficha completa ↗</span></button></div></td><td>${r.distance_km} km</td><td>${escapeHtml(r.race_type||'MTB')}</td><td>${scopeBadge(r.race_scope)}</td><td>+${Number(r.elevation_m).toLocaleString('es-ES')} m</td><td>${r.registration_url?`<button type="button" class="reg-link" data-register="${r.id}">Inscribirme ↗</button>`:'—'}</td><td>${r.status==='approved'?'Publicada':r.status==='pending'?'Pendiente':'Rechazada'}</td></tr>`).join('')||'<tr><td colspan="8" class="empty-row">No hay carreras que coincidan.</td></tr>';body.querySelectorAll('[data-register]').forEach(b=>b.onclick=()=>openRegistration(races.find(r=>r.id===b.dataset.register)));body.querySelectorAll('[data-open-race]').forEach(b=>b.onclick=()=>openRaceFromListing(b.dataset.openRace));}

function openRaceFromListing(id,when){const r=races.find(x=>x.id===id);if(!r)return;const date=when||r.race_date;season=Number(date.slice(0,4));$('#season').value=season;if($('#seasonView'))$('#seasonView').value=season;const month=Number(date.slice(5,7))-1;calendarView='month';periodIndex=month;$('#monthSelect').value=String(month);document.querySelectorAll('[data-calendar-view]').forEach(x=>x.classList.toggle('active',x.dataset.calendarView==='month'));buildCalendar();openDay(date);}
async function toggleAttendance(raceId){
  const active=attendance.some(a=>a.race_id===raceId&&a.user_id===user.id);
  await saveRacePlan(raceId,active?'none':'attending');
}
async function setMemberPreference(raceId,status){const active=racePreferences.some(p=>p.race_id===raceId&&p.status===status);await saveRacePlan(raceId,active?'none':status);}
async function saveRacePlan(raceId,status){
  const {error}=await sb.rpc('set_my_race_plan',{_race_id:raceId,_status:status});
  if(error){toast(error.message||'No se pudo actualizar tu planificación.');return;}
  toast(status==='attending'?'Asistencia confirmada':status==='interested'?'Añadida a tus carreras de interés':status==='not_attending'?'Marcada como «No asisto»':'Planificación actualizada');
  await loadAll();if($('#dayModal').classList.contains('open'))openDay(selectedDate,selectedDayRaceId);
  if($('#myPanelModal').classList.contains('open'))renderMemberPlanning();
}
function openRegistration(race){
  if(!race.registration_url)return;
  $('#registrationTitle').textContent=`Inscripción · ${race.name}`;
  $('#registrationFrame').src=race.registration_url;
  $('#registrationExternal').href=race.registration_url;
  $('#registrationShare').onclick=()=>shareRegistration(race.id);
  $('#registrationModal').classList.add('open');
}
function shareRegistration(raceId){
  const race=races.find(r=>r.id===raceId);if(!race)return;
  const appLink=new URL(window.location.href);appLink.searchParams.set('season',String(race.race_date).slice(0,4));
  const details=`${race.name} · ${dateObj(race.race_date).toLocaleDateString('es-ES')} · ${race.race_type||'MTB'} · ${race.distance_km} km`;
  const text=race.registration_url?`${details}\nInscripción: ${race.registration_url}`:`${details}\nConsulta la ficha en: ${appLink.toString()}`;
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`,'_blank','noopener,noreferrer');
}
function renderAvailability(){
  $('#busyDates').innerHTML=availability.length?availability.sort().slice(0,3).map(k=>`<span style="display:inline-block;background:#fbe8e7;color:#b24542;padding:5px 8px;border-radius:7px;margin:2px;font-size:9px">${dateObj(k).toLocaleDateString('es-ES',{day:'numeric',month:'short'})}</span>`).join(''):'<span style="font-size:10px;color:#92958a">Ningún día marcado todavía</span>';
  $('#busyPickerList').innerHTML=availability.sort().map(k=>`<button type="button" data-remove="${k}" class="btn" style="margin:3px;font-size:10px">${dateObj(k).toLocaleDateString('es-ES',{day:'numeric',month:'short'})} ×</button>`).join('');
  document.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>changeAvailability(b.dataset.remove));
}
function renderMemberPlanning(){
  const approved=races.filter(r=>r.status==='approved');
  const groups=[
    {id:'planAttending',count:'planAttendCount',rows:approved.filter(r=>attendance.some(a=>a.race_id===r.id&&a.user_id===user.id)),empty:'Aún no has confirmado ninguna carrera.'},
    {id:'planInterested',count:'planInterestCount',rows:approved.filter(r=>racePreferences.some(p=>p.race_id===r.id&&p.status==='interested')),empty:'Guarda aquí las carreras que te gustaría hacer.'},
    {id:'planNotAttending',count:'planNoCount',rows:approved.filter(r=>racePreferences.some(p=>p.race_id===r.id&&p.status==='not_attending')),empty:'No has marcado carreras como «No asisto».'}
  ];
  for(const group of groups){$(`#${group.count}`).textContent=group.rows.length;$( `#${group.id}`).innerHTML=group.rows.length?group.rows.sort((a,b)=>a.race_date.localeCompare(b.race_date)).map(r=>`<button type="button" class="my-plan-row" data-plan-open="${r.id}"><time>${dateObj(r.race_date).toLocaleDateString('es-ES',{day:'2-digit',month:'short'})}</time><span>${escapeHtml(r.name)}</span><small>${scopeInfo(r.race_scope).label}</small></button>`).join(''):`<p class="my-plan-empty">${group.empty}</p>`;}
  const ownPending=races.filter(r=>r.created_by===user.id&&r.status==='pending').sort((a,b)=>a.race_date.localeCompare(b.race_date));$('#myPendingRaces').innerHTML=ownPending.map(r=>`<div class="my-plan-row pending-edit-row"><time>${dateObj(r.race_date).toLocaleDateString('es-ES',{day:'2-digit',month:'short'})}</time><span>${escapeHtml(r.name)}</span><button type="button" class="race-edit-own" data-pending-edit="${r.id}">Editar</button><small>Pendiente de validar</small></div>`).join('')||'<p class="my-plan-empty">No tienes propuestas pendientes.</p>';document.querySelectorAll('[data-pending-edit]').forEach(b=>b.onclick=()=>{const id=b.dataset.pendingEdit;$('#myPanelModal').classList.remove('open');openRaceEditor(id,true);});
  const by=$('#busyYear');if(by){if(!by.options.length)seasons.forEach(y=>by.insertAdjacentHTML('beforeend',`<option value="${y}">${y}</option>`));if(!by.dataset.initialized){by.value=String(seasons.includes(new Date().getFullYear())?new Date().getFullYear():season);by.dataset.initialized='true';}const yy=Number(by.value),days=availability.filter(d=>Number(d.slice(0,4))===yy).sort();$('#busyYearList').innerHTML=days.map(d=>`<span class="busy-year-date">${dateObj(d).toLocaleDateString('es-ES',{day:'2-digit',month:'2-digit'})}</span>`).join(' ')||'<p class="my-plan-empty">No hay días marcados este año.</p>';by.onchange=()=>renderMemberPlanning();}
  document.querySelectorAll('[data-plan-open]').forEach(b=>b.onclick=()=>{const r=races.find(x=>x.id===b.dataset.planOpen);if(!r)return;$('#myPanelModal').classList.remove('open');season=Number(r.race_date.slice(0,4));$('#season').value=season;if($('#seasonView'))$('#seasonView').value=season;openDay(r.race_date);});
}
async function changeAvailability(k){
  if(!k)return;const active=availability.includes(k);const result=active?await sb.from('unavailability').delete().eq('user_id',user.id).eq('unavailable_date',k):await sb.from('unavailability').insert({user_id:user.id,unavailable_date:k});
  if(result.error){toast(result.error.message);return;}availability=active?availability.filter(x=>x!==k):[...availability,k];renderAvailability();buildCalendar();toast(active?'Disponibilidad actualizada':'Día marcado como no disponible');
}

async function renderProfileHistory(){
  const select=$('#profileHistoryYear');if(!select)return;
  if(!select.options.length){seasons.forEach(y=>select.insertAdjacentHTML('beforeend',`<option value="${y}">${y}</option>`));select.value=String(seasons.includes(new Date().getFullYear())?new Date().getFullYear():season);}
  const year=Number(select.value),today=new Date().toISOString().slice(0,10);
  const {data:racesForYear,error}=await sb.from('races').select('id,name,race_date,distance_km,elevation_m,race_type').eq('status','approved').gte('race_date',`${year}-01-01`).lt('race_date',`${year+1}-01-01`).lt('race_date',today).order('race_date');
  if(error){$('#profileHistoryList').innerHTML='<p class="my-plan-empty">No se pudo cargar tu historial.</p>';return;}
  const items=racesForYear||[],ids=items.map(r=>r.id);
  if(!ids.length){$('#profileHistoryRaces').textContent='0';$('#profileHistoryDistance').textContent='0 km';$('#profileHistoryElevation').textContent='0 m';$('#profileHistoryList').innerHTML='<p class="my-plan-empty">Todavía no tienes carreras completadas en este año.</p>';return;}
  const {data:marked,error:attendanceError}=await sb.from('attendance').select('race_id').eq('user_id',user.id).in('race_id',ids);
  if(attendanceError){$('#profileHistoryList').innerHTML='<p class="my-plan-empty">No se pudo cargar tu historial.</p>';return;}
  const attended=new Set((marked||[]).map(a=>a.race_id)),mine=items.filter(r=>attended.has(r.id));
  const fmt=n=>new Intl.NumberFormat('es-ES',{maximumFractionDigits:1}).format(n);
  $('#profileHistoryRaces').textContent=String(mine.length);$('#profileHistoryDistance').textContent=`${fmt(mine.reduce((sum,r)=>sum+Number(r.distance_km||0),0))} km`;$('#profileHistoryElevation').textContent=`${fmt(mine.reduce((sum,r)=>sum+Number(r.elevation_m||0),0))} m`;
  $('#profileHistoryList').innerHTML=mine.map(r=>`<div class="profile-history-row"><time>${dateObj(r.race_date).toLocaleDateString('es-ES',{day:'2-digit',month:'short'})}</time><b>${escapeHtml(r.name)}</b><small>${fmt(Number(r.distance_km||0))} km · +${fmt(Number(r.elevation_m||0))} m</small></div>`).join('')||'<p class="my-plan-empty">Aún no hay asistencias confirmadas este año.</p>';
}
async function renderRanking(){
  const today=new Date().toISOString().slice(0,10),eligible=races.filter(r=>r.status==='approved'&&raceDates(r).some(d=>d.startsWith(`${season}-`))&&raceDates(r).sort().at(-1)<today);if(!eligible.length){$('#ranking').innerHTML='<div class="empty" style="display:block">El ranking sumará puntos al finalizar las carreras.</div>';return;}
  const ids=eligible.map(r=>r.id),{data,error}=await sb.from('attendance').select('race_id,user_id').in('race_id',ids);if(error){$('#ranking').innerHTML='<div class="empty" style="display:block">No se pudo cargar el ranking.</div>';return;}
  const byId=Object.fromEntries(eligible.map(r=>[r.id,r])),points={};for(const a of data||[]){const r=byId[a.race_id];if(!r||raceDates(r).sort().at(-1)>=today)continue;points[a.user_id]=(points[a.user_id]||0)+racePoints(r);}
  const rows=Object.entries(points).sort((a,b)=>b[1]-a[1]||(profileMap[a[0]]||'').localeCompare(profileMap[b[0]]||''));
  $('#ranking').innerHTML=rows.length?rows.slice(0,8).map(([id,pts],i)=>`<div class="event"><span class="ranknum">${i+1}</span><div class="eventinfo"><b>${escapeHtml(profileMap[id]||'Socio')}</b><small>${pts} puntos UCI · carreras finalizadas en ${season}</small></div></div>`).join(''):'<div class="empty" style="display:block">Todavía no hay asistencias registradas esta temporada.</div>';
}

async function renderAdmin(){
  $('#adminSection').hidden=false;
  const {data,error}=await sb.from('races').select('*').eq('status','pending').order('created_at',{ascending:false});
  if(error){$('#adminRaces').innerHTML=`<div class="empty" style="display:block">${escapeHtml(error.message)}</div>`;return;}
  const pendingPosters={};await Promise.all((data||[]).filter(r=>r.poster_path).map(async r=>{const {data:link}=await sb.storage.from('race-posters').createSignedUrl(r.poster_path,1800);if(link?.signedUrl)pendingPosters[r.id]=link.signedUrl;}));
  const pending=(data||[]).map(r=>`<div class="event">${pendingPosters[r.id]?`<img class="poster-thumb" src="${pendingPosters[r.id]}" alt="Cartel">`:''}<div class="datebox"><b>!</b><small>revisar</small></div><div class="eventinfo"><b>${escapeHtml(r.name)}</b><small>${dateObj(r.race_date).toLocaleDateString('es-ES')} · ${escapeHtml(r.race_type||'MTB')} · ${r.distance_km} km · +${Number(r.elevation_m).toLocaleString('es-ES')} m · ${escapeHtml(profileMap[r.created_by]||'Socio')}</small></div><div class="adminactions"><button class="attend" data-edit-race="${r.id}">Editar</button><button class="attend on" data-review="approved" data-id="${r.id}">Validar</button><button class="attend" data-review="rejected" data-id="${r.id}">Rechazar</button></div></div>`).join('');
  const {data:published}=await sb.from('races').select('id,name,race_date').eq('status','approved').gte('race_date',`${season}-01-01`).lte('race_date',`${season}-12-31`).order('race_date');
  const edit=(published||[]).map(r=>`<div class="event"><div class="datebox"><b>${String(dateObj(r.race_date).getDate()).padStart(2,'0')}</b><small>${months[dateObj(r.race_date).getMonth()].slice(0,3)}</small></div><div class="eventinfo"><b>${escapeHtml(r.name)}</b><small>${attendance.filter(a=>a.race_id===r.id).length} asistencias registradas</small></div><button class="attend" data-edit-race="${r.id}">Editar carrera</button><button class="attend" data-edit-att="${r.id}">Editar asistentes</button></div>`).join('');
  $('#adminRaces').innerHTML=`${pending||'<div class="empty" style="display:block">No hay propuestas pendientes.</div>'}<div class="admin-subsection"><b>Editar carreras publicadas · ${season}</b>${edit||'<div class="empty" style="display:block">No hay carreras publicadas.</div>'}</div>`;
  document.querySelectorAll('[data-review]').forEach(b=>b.onclick=async()=>{b.disabled=true;const {data,error:err}=await sb.functions.invoke('admin-review',{body:{raceId:b.dataset.id,decision:b.dataset.review}});if(err||data?.error){toast(data?.error||err.message);b.disabled=false;return;}if(b.dataset.review==='approved'&&data?.race?.race_date){season=Number(data.race.race_date.slice(0,4));$('#season').value=season;if($('#seasonView'))$('#seasonView').value=season;}toast(b.dataset.review==='approved'?'Carrera publicada':'Propuesta rechazada');await loadAll();});
  document.querySelectorAll('[data-edit-att]').forEach(b=>b.onclick=()=>showAttendanceEditor(b.dataset.editAtt));
  document.querySelectorAll('[data-edit-race]').forEach(b=>b.onclick=()=>openRaceEditor(b.dataset.editRace));
  await renderMembers();
}

function addStageDate(value='',km='',elevation=''){const row=document.createElement('div');row.className='stage-date-row';row.innerHTML='<label>Fecha<input required type="date" name="stage_date"></label><label>Km<input required type="number" min="1" step="0.1" name="stage_distance" placeholder="Km"></label><label>Desnivel + m<input required type="number" min="0" name="stage_elevation" placeholder="m"></label><button type="button" class="stage-remove" aria-label="Quitar etapa">×</button>';row.querySelector('[name=stage_date]').value=value;row.querySelector('[name=stage_distance]').value=km;row.querySelector('[name=stage_elevation]').value=elevation;row.querySelectorAll('input').forEach(x=>x.disabled=!$('#multiStageCheck').checked);row.querySelector('button').onclick=()=>row.remove();$('#stageDateList').append(row);}
function resetStageDates(dates=[],stageData=[]){const check=$('#multiStageCheck'),all=stageData.length?stageData:[{date:$('#raceForm').elements.date.value,distance_km:$('#raceForm').elements.distance.value,elevation_m:$('#raceForm').elements.elevation.value},...dates.map(date=>({date,distance_km:'',elevation_m:''}))];check.checked=all.length>1;$('#stageDatesEditor').hidden=!check.checked;$('#stageDateList').replaceChildren();all.slice(1).forEach(x=>addStageDate(x.date,x.distance_km,x.elevation_m));if(all.length){$('#raceForm').elements.distance.value=all[0].distance_km||$('#raceForm').elements.distance.value;$('#raceForm').elements.elevation.value=all[0].elevation_m||$('#raceForm').elements.elevation.value;}document.querySelector('[name=distance]').closest('.field').querySelector('label').textContent=check.checked?'Etapa 1 · Distancia (km)':'Distancia total (km)';document.querySelector('[name=elevation]').closest('.field').querySelector('label').textContent=check.checked?'Etapa 1 · Desnivel positivo (m)':'Desnivel positivo total (m)';}
$('#multiStageCheck').onchange=e=>{const visible=e.target.checked;$('#stageDatesEditor').hidden=!visible;$('#stageDateList').querySelectorAll('input').forEach(x=>x.disabled=!visible);document.querySelector('[name=distance]').closest('.field').querySelector('label').textContent=visible?'Etapa 1 · Distancia (km)':'Distancia total (km)';document.querySelector('[name=elevation]').closest('.field').querySelector('label').textContent=visible?'Etapa 1 · Desnivel positivo (m)':'Desnivel positivo total (m)';if(visible&&!$('#stageDateList').children.length)addStageDate();};
$('#addStageDate').onclick=()=>addStageDate();
function openRaceEditor(id,requireReview=false){const r=races.find(x=>x.id===id);if(!r)return;editingRaceId=id;editingRequiresReview=requireReview;const f=$('#raceForm');f.elements.name.value=r.name;f.elements.date.value=r.race_date;f.elements.distance.value=r.distance_km;f.elements.elevation.value=r.elevation_m;f.elements.race_type.value=r.race_type||'MTB';f.elements.race_scope.value=r.race_scope||'';f.elements.registration_url.value=r.registration_url||'';resetLocationFields(r.locality||'',r.distance_from_olivenza_km||'',r.travel_time_from_olivenza_minutes||'');resetStageDates(r.stage_dates||[],r.stage_data||[]);f.elements.observations.value=r.observations||'';$('#raceModalTitle').textContent='Editar carrera';$('#raceSubmit').textContent='Guardar cambios';$('#raceHint').textContent=editingRequiresReview?'Al guardar, los cambios volverán a quedar pendientes de validación por el administrador.':'Edición administrativa.';$('#raceHint').hidden=!editingRequiresReview;$('#raceModal').classList.add('open');}
async function renderMembers(){const host=$('#memberList');if(!host)return;host.innerHTML='<p class="hint">Cargando socios…</p>';const {data,error}=await sb.functions.invoke('admin-members',{body:{action:'list'}});if(error||data?.error){host.innerHTML=`<p class="hint">No se pudo cargar la lista de socios: ${escapeHtml(data?.error||error.message)}</p>`;return;}host.innerHTML=(data.users||[]).map(m=>`<div class="member-row"><div class="avatar">${escapeHtml((m.display_name||'S').slice(0,1).toUpperCase())}</div><div class="member-info"><b>${escapeHtml(m.display_name||'Socio')}</b><small>${escapeHtml(m.email||'')}</small></div><span class="member-state ${m.banned?'banned':''}">${m.banned?'Bloqueado':'Activo'}</span>${m.is_admin?'<span class="statusbadge">Admin</span>':`<button class="attend" data-member-action="${m.banned?'unban':'ban'}" data-id="${m.id}">${m.banned?'Reactivar':'Bloquear'}</button><button class="attend danger" data-member-action="delete" data-id="${m.id}" data-name="${escapeHtml(m.display_name||'Socio')}">Borrar</button>`}</div>`).join('')||'<p class="hint">Todavía no hay socios.</p>';host.querySelectorAll('[data-member-action]').forEach(b=>b.onclick=()=>manageMember(b));}
async function manageMember(button){const action=button.dataset.memberAction,id=button.dataset.id,name=button.dataset.name||'este socio';if(action==='delete'&&!confirm(`Se borrará la cuenta de ${name}, su perfil y sus asistencias. Sus carreras se conservarán sin autor. Esta acción no se puede deshacer. ¿Continuar?`))return;if(action==='ban'&&!confirm(`¿Bloquear el acceso de ${name} a la app?`))return;button.disabled=true;const {data,error}=await sb.functions.invoke('admin-members',{body:{action,userId:id}});if(error||data?.error){toast(data?.error||error.message);button.disabled=false;return;}toast(action==='delete'?'Cuenta borrada.':action==='ban'?'Socio bloqueado.':'Acceso reactivado.');await renderMembers();}

async function showAttendanceEditor(raceId){
  const race=races.find(r=>r.id===raceId);const [{data:members,error:mErr},{data:marked,error:aErr}]=await Promise.all([sb.from('profiles').select('id,display_name').order('display_name'),sb.from('attendance').select('user_id').eq('race_id',raceId)]);
  if(mErr||aErr){toast((mErr||aErr).message);return;}const checked=new Set((marked||[]).map(x=>x.user_id));
  $('#attendanceEditorTitle').textContent=`Asistencia · ${race.name}`;
  $('#attendanceEditorBody').innerHTML=(members||[]).map(m=>`<label><input type="checkbox" value="${m.id}" ${checked.has(m.id)?'checked':''}> ${escapeHtml(m.display_name)}</label>`).join('');
  $('#attendanceEditor').dataset.raceId=raceId;$('#attendanceEditorModal').classList.add('open');
}
$('#saveAttendance').onclick=async()=>{
  const raceId=$('#attendanceEditor').dataset.raceId,ids=[...$('#attendanceEditorBody').querySelectorAll('input:checked')].map(x=>x.value);
  const {error:delErr}=await sb.from('attendance').delete().eq('race_id',raceId);if(delErr){toast(delErr.message);return;}
  if(ids.length){const {error:insErr}=await sb.from('attendance').insert(ids.map(user_id=>({race_id:raceId,user_id})));if(insErr){toast(insErr.message);return;}}
  $('#attendanceEditorModal').classList.remove('open');toast('Asistencias corregidas');await loadAll();
};

$('#season').onchange=async e=>{season=Number(e.target.value);if($('#seasonView'))$('#seasonView').value=season;await loadAll();};
$('#seasonView').onchange=async e=>{season=Number(e.target.value);$('#season').value=season;await loadAll();};
$('#monthSelect').onchange=e=>{calendarView='month';periodIndex=Number(e.target.value);document.querySelectorAll('[data-calendar-view]').forEach(b=>b.classList.toggle('active',b.dataset.calendarView==='month'));buildCalendar();renderRaces();};
document.querySelectorAll('[data-calendar-view]').forEach(b=>b.onclick=()=>{setCalendarView(b.dataset.calendarView);renderRaces();});
$('#periodPrev').onclick=()=>{shiftPeriod(-1);renderRaces();};$('#periodNext').onclick=()=>{shiftPeriod(1);renderRaces();};
$('#addBtn').onclick=()=>{editingRaceId=null;$('#raceForm').reset();resetStageDates();resetLocationFields();$('#raceModalTitle').textContent='Proponer una carrera';$('#raceSubmit').textContent='Enviar propuesta →';$('#raceHint').hidden=false;$('#raceModal').classList.add('open');};$('#busyBtn').onclick=()=>$('#busyModal').classList.add('open');$('#editBusy').onclick=()=>$('#busyModal').classList.add('open');
$('#markBusy').onclick=()=>changeAvailability($('#busyInput').value);
$('#dayBusyBtn').onclick=async()=>{await changeAvailability(selectedDate);openDay(selectedDate);};
$('#dayAddRace').onclick=()=>{editingRaceId=null;$('#dayModal').classList.remove('open');$('#raceForm').reset();resetStageDates();resetLocationFields();$('#raceForm').elements.date.value=selectedDate;$('#raceModalTitle').textContent='Proponer una carrera';$('#raceSubmit').textContent='Enviar propuesta →';$('#raceHint').hidden=false;$('#raceModal').classList.add('open');};
const openProfile=()=>{ $('#supportMailTools').hidden=!isAdmin;$('#profileModal').classList.add('open');renderProfileHistory(); };$('#profileBtn').onclick=openProfile;$('#profileHistoryYear').onchange=renderProfileHistory;
$('#supportMailTest').onclick=async()=>{const button=$('#supportMailTest');button.disabled=true;button.textContent='Enviando…';try{const {data,error}=await sb.functions.invoke('support-mail',{body:{action:'test'}});if(error)throw error;if(!data?.sent)throw new Error(data?.error||'No se confirmó el envío.');toast('Correo de prueba enviado a tu Gmail.');button.textContent='Correo enviado ✓';}catch(err){console.error('Prueba de correo:',err);toast(err.message||'No se pudo enviar el correo de prueba.');button.textContent='Reintentar envío';}finally{button.disabled=false;}};
$('#signOutBtn').onclick=async()=>{await sb.auth.signOut();location.reload();};
$('#profileForm').onsubmit=async e=>{e.preventDefault();const save=$('#saveProfile');save.disabled=true;try{const name=$('#profileNameInput').value.trim();if(!name)throw new Error('Escribe tu nombre.');let avatarPath=profile.avatar_path||null;const file=$('#profilePhoto').files[0];if(file){if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024)throw new Error('Usa una foto JPG, PNG o WebP de hasta 5 MB.');avatarPath=`${user.id}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g,'_')}`;const {error:uploadError}=await sb.storage.from('profile-photos').upload(avatarPath,file,{contentType:file.type});if(uploadError)throw uploadError;}const {error}=await sb.from('profiles').update({display_name:name,avatar_path:avatarPath}).eq('id',user.id);if(error)throw error;profile={...profile,display_name:name,avatar_path:avatarPath};$('#profileModal').classList.remove('open');toast('Perfil actualizado.');await start(user);}catch(err){toast(err.message||'No se pudo guardar el perfil.');}finally{save.disabled=false;}};
$('#changePasswordForm').onsubmit=async e=>{
  e.preventDefault();const f=new FormData(e.currentTarget),current=String(f.get('current_password')),next=String(f.get('new_password')),confirmPassword=String(f.get('confirm_password')),button=$('#changePasswordBtn');
  if(next.length<8){toast('La nueva contraseña debe tener al menos 8 caracteres.');return;}
  if(next!==confirmPassword){toast('Las nuevas contraseñas no coinciden.');return;}
  button.disabled=true;
  try{const {error:verifyError}=await sb.auth.signInWithPassword({email:user.email,password:current});if(verifyError)throw new Error('La contraseña actual no es correcta.');const {error:updateError}=await sb.auth.updateUser({password:next});if(updateError)throw updateError;e.currentTarget.reset();toast('Contraseña actualizada.');}
  catch(err){toast(authErrorMessage(err));}
  finally{button.disabled=false;}
};
['filterText','filterType','filterScope','filterFrom','filterTo','filterDistanceMin','filterDistanceMax','filterElevationMin','filterElevationMax','filterRegistration'].forEach(id=>{const el=$(`#${id}`);if(el){el.addEventListener('input',renderRaceTable);el.addEventListener('change',renderRaceTable);}});
$('#clearFilters').onclick=()=>{document.querySelectorAll('#raceFilters input').forEach(x=>x.value='');$('#filterType').value='';$('#filterScope').value='';$('#filterRegistration').value='all';renderRaceTable();};
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>document.getElementById(b.dataset.close).classList.remove('open'));
document.querySelectorAll('.modalback').forEach(m=>m.onclick=e=>{if(e.target===m)m.classList.remove('open')});
$('#attendanceClose').onclick=()=>$('#attendanceEditorModal').classList.remove('open');
$('#raceForm').onsubmit=async e=>{
  e.preventDefault();let f=new FormData(e.currentTarget);const year=Number(String(f.get('date')).slice(0,4));if(year<2026||year>2035){toast('La fecha debe estar entre 2026 y 2035.');return;}
  const submit=e.currentTarget.querySelector('[type=submit]');submit.disabled=true;let saved=false,successMessage='';
  try{
    await locationCalculation;if(locationCalculatedFor!==$('#raceLocality').value.trim()){locationCalculation=calculateLocationDistance();await locationCalculation;}if(!$('#locationDistance').value||!$('#locationTravelMinutes').value)throw new Error('No se ha podido calcular el trayecto. Revisa la localidad e inténtalo de nuevo.');f=new FormData(e.currentTarget);
    let posterPath=editingRaceId?races.find(r=>r.id===editingRaceId)?.poster_path||null:null;const file=f.get('poster');
    if(file?.size){if(file.size>5*1024*1024)throw new Error('El cartel no puede superar 5 MB.');if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error('Usa un cartel JPG, PNG o WebP.');posterPath=`${user.id}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g,'_')}`;const {error:upErr}=await sb.storage.from('race-posters').upload(posterPath,file,{contentType:file.type});if(upErr)throw upErr;}
    const registrationUrl=String(f.get('registration_url')||'').trim()||null;
    const mainDate=String(f.get('date'));let stageData=[{date:mainDate,distance_km:Number(f.get('distance')),elevation_m:Number(f.get('elevation'))}];if($('#multiStageCheck').checked){const dates=f.getAll('stage_date').map(String),kms=f.getAll('stage_distance').map(Number),elevs=f.getAll('stage_elevation').map(Number);if(!dates.length)throw new Error('Añade al menos una etapa adicional.');stageData.push(...dates.map((date,i)=>({date,distance_km:kms[i],elevation_m:elevs[i]})));if(stageData.some(x=>!x.date||!(x.distance_km>0)||x.elevation_m<0))throw new Error('Completa fecha, km y desnivel de cada etapa.');}if(stageData.some(x=>Number(x.date.slice(0,4))!==year))throw new Error('Todas las etapas deben pertenecer a la misma temporada.');const stageDates=stageData.slice(1).map(x=>x.date).sort();const totalKm=stageData.reduce((sum,x)=>sum+x.distance_km,0),totalElevation=stageData.reduce((sum,x)=>sum+x.elevation_m,0);
    const requiresReview=editingRequiresReview&&!isAdmin;const values={name:String(f.get('name')).trim(),race_date:mainDate,stage_dates:stageDates,stage_data:$('#multiStageCheck').checked?stageData:[],distance_km:totalKm,elevation_m:totalElevation,observations:String(f.get('observations')||'').trim(),race_type:String(f.get('race_type')),race_scope:String(f.get('race_scope')),locality:String(f.get('locality')).trim(),distance_from_olivenza_km:Number(f.get('distance_from_olivenza_km')),travel_time_from_olivenza:$('#locationTravelTime').value,travel_time_from_olivenza_minutes:Number(f.get('travel_time_from_olivenza_minutes')),registration_url:registrationUrl,poster_path:posterPath};if(requiresReview){values.status='pending';values.reviewed_at=null;values.reviewed_by=null;}let raceId;
    if(editingRaceId){const {data,error}=await sb.from('races').update(values).eq('id',editingRaceId).select('id').single();if(error)throw error;raceId=data.id;saved=true;if(requiresReview){const {error:mailError}=await sb.functions.invoke('notify-race',{body:{raceId}});successMessage=mailError?'Cambios guardados y pendientes de validar; no se pudo enviar el aviso por correo.':'Cambios enviados; quedan pendientes de validar por el administrador.';}else successMessage='Carrera actualizada.';}
    else{const {data,error}=await sb.from('races').insert({...values,created_by:user.id,status:'pending'}).select('id').single();if(error)throw error;raceId=data.id;saved=true;const {error:mailError}=await sb.functions.invoke('notify-race',{body:{raceId}});successMessage=mailError?'Carrera guardada y pendiente de validar; no se pudo enviar el aviso por correo.':'Carrera guardada y pendiente de validar por el administrador.';}
    editingRaceId=null;editingRequiresReview=false;season=year;$('#season').value=year;if($('#seasonView'))$('#seasonView').value=year;$('#raceModal').classList.remove('open');e.currentTarget.reset();resetStageDates();resetLocationFields();toast(successMessage);
    try{await loadAll();}catch(refreshError){toast('Guardado correctamente. Recarga la página si no ves los cambios.');}
  }catch(err){toast(saved?'Los datos se guardaron. Recarga la página para ver el estado actualizado.':err.message||'No se pudo guardar la propuesta.');}finally{submit.disabled=false;}
};$('#bell').onclick=()=>toast('No tienes notificaciones nuevas');
$('#testMailBtn')?.addEventListener('click',async()=>{const b=$('#testMailBtn');b.disabled=true;b.textContent='Enviando prueba…';try{const {data,error}=await sb.functions.invoke('support-mail',{body:{}});if(error||data?.error)throw new Error(data?.error||error.message);toast('Correo de prueba enviado a lopezsanchez.antonio@gmail.com. Revisa Recibidos y Spam.');}catch(err){toast(err.message||'No se pudo enviar el correo de prueba.');}finally{b.disabled=false;b.textContent='Enviar correo de prueba';}});
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-tab]').forEach(x=>x.classList.remove('active'));b.classList.add('active');if(b.dataset.tab==='disponibilidad')$('#busyModal').classList.add('open');else if(b.dataset.tab==='mipanel'){renderMemberPlanning();$('#myPanelModal').classList.add('open');}else if(b.dataset.tab==='carreras')$('#eventlist').scrollIntoView({behavior:'smooth'});else if(b.dataset.tab==='listado')$('#raceTableSection').scrollIntoView({behavior:'smooth'});else if(b.dataset.tab==='galeria'){$('#gallerySection').hidden=false;$('#gallerySection').scrollIntoView({behavior:'smooth'});renderGallery();}else if(b.dataset.tab==='admin'&&isAdmin){$('#adminSection').hidden=false;$('#adminSection').scrollIntoView({behavior:'smooth'});}else if(b.dataset.tab==='perfil')openProfile();});

if(sb)sb.auth.getSession().then(({data:{session}})=>{if(session&&!recoveryMode)start(session.user).catch(e=>{setError(e.message);$('#authGate').style.display='grid'});});
if(sb)sb.auth.onAuthStateChange((event,session)=>{if(event==='PASSWORD_RECOVERY'){recoveryMode=true;showAuthMode();$('#authGate').style.display='grid';$('.shell').classList.remove('ready');}if(!session){user=null;$('#authGate').style.display='grid';$('.shell').classList.remove('ready');}});

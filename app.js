let items = [], displayList = [], searchDebounce = null, currentSection = 'conexion';
let currentHls = null, currentMpegts = null, currentDash = null;
let currentPlaybackItem = null, currentEngineIndex = 0, bufferWatchdogInterval = null;
let lastProxyUsed = '—', connServerUrl = '—', connResponseTime = '—', connListType = '—';
let epgChannels = [], db = null, saveTimeout = null;
let currentPlaylist = null, currentPlaylistIndex = 0;
let subtitleObjectUrls = [], customTrackElements = [], activeSubtitleData = null;
let preferredEngineOverride = 'auto', currentRotation = 0;
let inlineHls = null, inlineMpegts = null, inlineDash = null;
let inlineCurrentItem = null, inlineCurrentEngineIndex = 0, inlineBufferWatchdog = null;
let inlineRotation = 0, inlineMinimized = false;
let favorites = [], currentFilter = 'all', inlineSearchQuery = '';

const naturalCollator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });
const brokenLogoCache = new Set(), preloadedLogoCache = new Set();
const preconnectedOrigins = new Set(['https://image.tmdb.org']);
let navState = { folderMode: true, category: null, seriesKey: null, season: null };
let seriesGroupsMap = new Map(), xtreamSeriesCache = new Map();

const AUDIO_EXTS = new Set(['mp3','aac','ogg','oga','wma','opus','flac','wav','wave','alac','aiff','aif','ape','midi','mid','m4a','m4b','ac3','eac3','dts','ra','ram','rm','3ga','wv','tak','shn','mp2','mp1','mpc','ofr','ofs','spx','tta','mka']);
const VIDEO_EXTS = new Set(['mp4','m4v','mkv','webm','ogv','ogg','avi','mov','qt','wmv','asf','mpg','mpeg','mpe','ts','m2ts','mts','vob','3gp','3g2','f4v','flv','divx','xvid','rm','rmvb','m2v','m4p','m4b','m4r','dv','svi','nsv','roq','smk','bik','drc','gif','gifv','mng','amv','mxf','vcr','vp6','vp8','vp9','av1','hevc','h264','h265','theora','dirac']);
const PLAYLIST_EXTS = new Set(['m3u','m3u8','pls','xspf','wpl','asx','b4s','ram','smil','dpl','kpl','vlc','qtl','zpl','ifo','cue']);
const SUBTITLE_EXTS = new Set(['srt','vtt','ass','ssa','sub','idx','smi','stl','ttml','dfxp','sbv','cap','scc','rt','usf','dks','jss','aqt','pjs','txt','sgml','sgn','mpl','tmp']);

function setActiveNav(type){
  document.querySelectorAll('.bottom-nav-item').forEach(b=>b.classList.toggle('active', b.dataset.view === type));
}
function showView(type){
  const vc = document.getElementById('viewConnection');
  const vt = document.getElementById('viewContent');
  const epgContent = document.getElementById('epgContent');
  const gridWrapper = document.getElementById('gridWrapper');
  const renderInfo = document.getElementById('renderInfo');
  const emptyMsg = document.getElementById('emptyMsg');
  const navBar = document.getElementById('folderNavBar');
  const controls = document.getElementById('originalControls');
  const channelList = document.getElementById('channelList');
  const inlinePlayer = document.getElementById('inlinePlayer');
  const searchInline = document.querySelector('.search-bar-inline');
  const filterChips = document.getElementById('filterChips');

  if(type === 'conexion'){ vc.style.display = 'block'; vt.style.display = 'none'; return; }
  vc.style.display = 'none'; vt.style.display = 'block';

  if(type === 'epg'){
    if(epgContent) epgContent.style.display = 'block';
    if(gridWrapper) gridWrapper.style.display = 'none';
    if(channelList) channelList.style.display = 'none';
    if(inlinePlayer) inlinePlayer.style.display = 'none';
    if(searchInline) searchInline.style.display = 'none';
    if(filterChips) filterChips.style.display = 'none';
    if(renderInfo) renderInfo.style.display = 'none';
    if(emptyMsg) emptyMsg.style.display = 'none';
    if(navBar) navBar.classList.remove('show');
    if(controls) controls.style.display = 'none';
    return;
  }
  if(epgContent) epgContent.style.display = 'none';
  if(gridWrapper) gridWrapper.style.display = 'none';
  if(channelList) channelList.style.display = 'block';
  if(inlinePlayer) inlinePlayer.style.display = inlineCurrentItem ? 'block' : 'none';
  if(searchInline) searchInline.style.display = 'block';
  if(filterChips) filterChips.style.display = 'flex';
  if(renderInfo) renderInfo.style.display = 'block';
  if(emptyMsg) emptyMsg.style.display = 'none';
  if(controls) controls.style.display = 'none';
  if(navBar) navBar.classList.remove('show');
  if(items.length > 0 && displayList.length === 0) setTimeout(()=>applyFilters(), 50);
}
function navigateTo(type){
  currentSection = type;
  setActiveNav(type);
  showView(type);
  navState.category = null; navState.seriesKey = null; navState.season = null;
  const catSel = document.getElementById('categoryFilter'); if(catSel) catSel.value = '';
  if(type === 'epg') renderEPG();
  else if(type !== 'conexion') applyFilters();
  if(type !== 'conexion') window.scrollTo({top:0, behavior:'smooth'});
}

function toggleTopPanel(){
  const panel = document.getElementById('topPanel');
  const btn = document.getElementById('topIconBtn');
  panel.classList.toggle('show');
  btn.classList.toggle('active');
  if(panel.classList.contains('show')){ updateCacheStats(); renderProfiles(); renderHistory(); }
}
function updateCacheStats(){
  const a = document.getElementById('cacheItemCount'); if(a) a.textContent = items.length.toLocaleString();
  const b = document.getElementById('cacheImageCount'); if(b) b.textContent = preloadedLogoCache.size.toLocaleString();
  const c = document.getElementById('cacheEngine'); if(c) c.textContent = db ? 'IndexedDB' : 'localStorage';
}
function renderProfiles(){
  const list = document.getElementById('profileList'); if(!list) return;
  const empty = document.getElementById('profileEmpty');
  const name = (localStorage.getItem('iptv_profile_name') || '').trim();
  if(!name){ list.innerHTML=''; if(empty) empty.style.display='block'; return; }
  if(empty) empty.style.display='none';
  list.innerHTML = `<div class="profile-item active-profile"><span class="profile-avatar">👤</span><span class="profile-name">${escapeHTML(name)}</span><span class="profile-badge">ACTIVO</span></div>`;
}
function saveProfileName(name){
  const clean = (name || '').trim() || 'Perfil Principal';
  localStorage.setItem('iptv_profile_name', clean);
  renderProfiles();
}
function editOrNewProfile(){
  const current=(localStorage.getItem('iptv_profile_name')||'').trim();
  const name=prompt('Nombre del perfil:', current);
  if(name===null) return;
  const clean=name.trim();
  if(!clean){ localStorage.removeItem('iptv_profile_name'); renderProfiles(); showStatus('🗑️ Perfil eliminado','info'); }
  else { saveProfileName(clean); showStatus(`✅ Perfil: <strong>${escapeHTML(clean)}</strong>`,'ok'); }
}

function setAspectRatio(ratio, btn){
  localStorage.setItem('iptv_aspect_ratio', ratio);
  document.querySelectorAll('#aspectRow .seg-btn').forEach(b=>b.classList.toggle('active', b===btn));
  applyAspectRatio();
  showToast('🖼️ Aspecto: ' + (ratio==='auto' ? 'Ajustar' : ratio.replace('/',' : ')));
}
function applyAspectRatio(){
  const video = document.getElementById('videoPlayer'); if(!video) return;
  const ratio = localStorage.getItem('iptv_aspect_ratio') || '16/9';
  if(ratio==='auto'){ video.style.aspectRatio=''; video.style.objectFit='contain'; }
  else { video.style.aspectRatio = ratio; video.style.objectFit='contain'; }
}
function setPlayerOrientation(mode, btn){
  localStorage.setItem('iptv_orientation', mode);
  document.querySelectorAll('#orientationRow .seg-btn').forEach(b=>{
    const on = (b===btn); b.classList.toggle('active', on); b.classList.toggle('pink', on && mode==='vertical');
  });
  const so = screen.orientation || screen.mozOrientation || screen.msOrientation;
  if(so && so.lock){
    const t = mode==='vertical' ? 'portrait' : mode==='horizontal' ? 'landscape' : 'any';
    try{ so.lock(t).catch(()=>{}); }catch(e){}
  }
  applyOrientationRotation();
  showToast(mode==='auto' ? '🧭 Auto' : mode==='vertical' ? '📱 Vertical' : '🖥️ Horizontal');
}
function applyOrientationRotation(){
  const mode = localStorage.getItem('iptv_orientation') || 'auto';
  currentRotation = mode==='vertical' ? 90 : 0;
  applyVideoRotation();
}
function applyHlsToggleFromStorage(){
  const el = document.getElementById('hlsAdaptiveToggle'); if(!el) return;
  const saved = localStorage.getItem('iptv_hls_adaptive');
  el.checked = saved===null ? true : saved==='1';
  preferredEngineOverride = el.checked ? 'auto' : 'mpegts';
}
function onHlsToggleChange(){
  const el = document.getElementById('hlsAdaptiveToggle'); if(!el) return;
  localStorage.setItem('iptv_hls_adaptive', el.checked ? '1' : '0');
  preferredEngineOverride = el.checked ? 'auto' : 'mpegts';
  const es = document.getElementById('engineSelect'); if(es) es.value = preferredEngineOverride;
  showToast(el.checked ? '📡 HLS activado' : '📡 MPEG-TS forzado');
  if(currentPlaybackItem && document.getElementById('modal').classList.contains('open')) playStream(currentPlaybackItem, 0);
}
function getCacheHours(){ const v = parseInt(localStorage.getItem('iptv_cache_hours'),10); return (!isNaN(v) && v>=1 && v<=72) ? v : 12; }
function paintRange(input){
  const min=+input.min, max=+input.max, v=+input.value;
  const p = ((v-min)/(max-min))*100;
  input.style.background = `linear-gradient(90deg,#22d3ee 0 ${p}%, #3a0d1a ${p}% 100%)`;
}
function onCacheHoursChange(){
  const range = document.getElementById('cacheHoursRange'); if(!range) return;
  localStorage.setItem('iptv_cache_hours', range.value);
  document.getElementById('cacheHoursValue').textContent = range.value;
  showToast('💾 Caché: '+range.value+' horas');
}

function pushHistory(item){
  if(!item || !item.url || isSubtitleUrl(item.url)) return;
  let hist=[]; try{ hist=JSON.parse(localStorage.getItem('iptv_history')||'[]'); }catch(e){}
  hist = hist.filter(h=>h.url!==item.url);
  hist.unshift({ name:item.name||'Sin título', url:item.url, category:item.category||'', type:item.type||'live', time:Date.now() });
  hist = hist.slice(0,50);
  localStorage.setItem('iptv_history', JSON.stringify(hist));
  renderHistory();
}
function timeAgo(t){
  const s=Math.floor((Date.now()-t)/1000);
  if(s<60) return 'hace un momento';
  const m=Math.floor(s/60); if(m<60) return `hace ${m} min`;
  const h=Math.floor(m/60); if(h<24) return `hace ${h} h`;
  return `hace ${Math.floor(h/24)} d`;
}
function renderHistory(){
  const list=document.getElementById('historyList'), empty=document.getElementById('historyEmpty');
  if(!list) return;
  let hist=[]; try{ hist=JSON.parse(localStorage.getItem('iptv_history')||'[]'); }catch(e){}
  if(!hist.length){ list.innerHTML=''; if(empty) empty.style.display='block'; return; }
  if(empty) empty.style.display='none';
  list.innerHTML = hist.slice(0,20).map((h,i)=>{
    const icon = h.type==='live'?'📺':h.type==='vod'?'🎬':'🎭';
    return `<button class="history-item" onclick="playFromHistory(${i})"><span class="h-icon">${icon}</span><span class="h-name">${escapeHTML(h.name)}</span><span class="h-time">${timeAgo(h.time)}</span></button>`;
  }).join('');
}
function playFromHistory(i){
  let hist=[]; try{ hist=JSON.parse(localStorage.getItem('iptv_history')||'[]'); }catch(e){}
  const h=hist[i]; if(!h) return;
  const synth={ id:'hist_'+i, name:h.name, logo:'', category:h.category||'Historial', url:h.url, type:h.type||'live', rating:'', added:String(Math.floor(h.time/1000)) };
  currentPlaybackItem=synth; currentEngineIndex=0; currentPlaylist=null; hidePlaylistUI();
  updateModalMeta(synth);
  document.getElementById('modal').classList.add('open'); document.body.style.overflow='hidden';
  playStream(synth,0);
}

function togglePassword(btn){
  const inp = btn.parentElement.querySelector('input'); if(!inp) return;
  if(inp.type === 'password'){ inp.type = 'text'; btn.dataset.show = '1'; }
  else { inp.type = 'password'; btn.dataset.show = '0'; }
}
function optimizeLogoUrl(rawUrl){
  if(!rawUrl || typeof rawUrl !== 'string') return '';
  let u = rawUrl.trim();
  if(!u.startsWith('http')) return '';
  if(u.includes('image.tmdb.org/t/p/')) u = u.replace(/\/t\/p\/(original|w600_and_h900_bestv2|w500|w780|w342|w300)\//, '/t/p/w185/');
  return u;
}
function preconnectImageDomains(list){
  const maxScan = Math.min(list.length, 400);
  for(let i = 0; i < maxScan; i++){
    const logo = list[i].logo;
    if(logo && logo.startsWith('http')){
      try{
        const origin = new URL(logo).origin;
        if(!preconnectedOrigins.has(origin) && preconnectedOrigins.size < 18){
          preconnectedOrigins.add(origin);
          const link = document.createElement('link'); link.rel='preconnect'; link.href=origin; link.crossOrigin='anonymous'; document.head.appendChild(link);
        }
      }catch(e){}
    }
  }
}
function warmUpImageBatch(entries, startIdx, count){
  const end = Math.min(entries.length, startIdx + count);
  for(let i = startIdx; i < end; i++){
    const entry = entries[i]; if(!entry) continue;
    const url = entry.logo;
    if(url && url.startsWith('http') && !brokenLogoCache.has(url) && !preloadedLogoCache.has(url)){
      preloadedLogoCache.add(url);
      const img = new Image(); img.referrerPolicy='no-referrer'; img.decoding='async'; img.src=url;
      if(img.decode) img.decode().catch(()=>{});
    }
  }
}
function cleanCategoryName(raw){
  if(!raw) return 'General';
  let s = String(raw).replace(/^[→←►◄★☆•▪▫❖⚡🔥🎬📺🎭|\-_=~*#<>:\s]+|[→←►◄★☆•▪▫❖⚡🔥🎬📺🎭|\-_=~*#<>:\s]+$/g,'').replace(/\s{2,}/g,' ').trim();
  return s || 'General';
}
function cleanItemName(raw){
  if(!raw) return 'Sin título';
  let s = String(raw).replace(/^[|•▪▫\-_~*]+\s*/,'').replace(/\s{2,}/g,' ').trim();
  return s || 'Sin título';
}

const DB_NAME = 'iptv_extractor_db'; const DB_VERSION = 1;
function initDB(){
  return new Promise((resolve)=>{
    if(!window.indexedDB){ resolve(null); return; }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onerror = ()=>resolve(null);
    request.onsuccess = ()=>{ db = request.result; resolve(db); };
    request.onupgradeneeded = (event)=>{
      const database = event.target.result;
      if(!database.objectStoreNames.contains('items')) database.createObjectStore('items', {keyPath:'_uid'});
      if(!database.objectStoreNames.contains('meta')) database.createObjectStore('meta', {keyPath:'key'});
    };
  });
}
function saveToDB(){
  if(!items || items.length === 0) return;
  if(saveTimeout) clearTimeout(saveTimeout);
  saveTimeout = setTimeout(async ()=>{
    try{
      if(db){
        const transaction = db.transaction(['items','meta'],'readwrite');
        const itemsStore = transaction.objectStore('items'); const metaStore = transaction.objectStore('meta');
        itemsStore.clear();
        const limit = Math.min(items.length, 35000);
        for(let i = 0; i < limit; i++){
          const it = items[i];
          itemsStore.put({_uid:i, id:it.id, name:it.name, logo:it.logo, category:it.category, url:it.url, altUrl:it.altUrl, type:it.type, rating:it.rating, added:it.added, seriesName:it.seriesName, seasonNum:it.seasonNum, episodeNum:it.episodeNum, isXtreamSeries:it.isXtreamSeries, xtHost:it.xtHost, xtUser:it.xtUser, xtPass:it.xtPass, subtitleUrl:it.subtitleUrl});
        }
        metaStore.put({ key:'session', timestamp:Date.now(), count:limit, section: currentSection === 'conexion' ? 'live' : currentSection });
      } else if(items.length <= 1000){
        localStorage.setItem('iptv_items', JSON.stringify(items));
        localStorage.setItem('iptv_meta', JSON.stringify({timestamp:Date.now(), count:items.length}));
      }
    }catch(err){ console.warn('Aviso DB:', err); }
  }, 600);
}
async function loadFromDB(){
  return new Promise((resolve)=>{
    try{
      if(db){
        const transaction = db.transaction(['items','meta'],'readonly');
        const itemsRequest = transaction.objectStore('items').getAll();
        const metaRequest = transaction.objectStore('meta').get('session');
        let loadedItems = [], meta = null;
        itemsRequest.onsuccess = ()=>{ loadedItems = itemsRequest.result || []; };
        metaRequest.onsuccess = ()=>{ meta = metaRequest.result; };
        transaction.oncomplete = ()=>resolve({items:loadedItems, meta});
        transaction.onerror = ()=>resolve({items:[], meta:null});
      } else {
        const saved = localStorage.getItem('iptv_items'); const meta = localStorage.getItem('iptv_meta');
        resolve({items: saved ? JSON.parse(saved) : [], meta: meta ? JSON.parse(meta) : null});
      }
    }catch(err){ resolve({items:[], meta:null}); }
  });
}
async function checkSavedSession(){
  const {items: savedItems, meta} = await loadFromDB();
  if(savedItems && savedItems.length > 0){
    const hours = getCacheHours();
    const ageMs = (meta && meta.timestamp) ? (Date.now() - meta.timestamp) : Infinity;
    if(ageMs > hours*3600*1000){
      try{ if(db){ const t=db.transaction(['items','meta'],'readwrite'); t.objectStore('items').clear(); t.objectStore('meta').clear(); } }catch(e){}
      localStorage.removeItem('iptv_items'); localStorage.removeItem('iptv_meta');
      return;
    }
    document.getElementById('restoreCount').textContent = savedItems.length.toLocaleString();
    document.getElementById('restoreBanner').classList.add('show');
    window._savedSession = {items: savedItems, meta};
  }
}
function restoreSession(){
  if(window._savedSession && window._savedSession.items){
    items = window._savedSession.items;
    indexItemsFast(); refreshEpgFromItems();
    const savedSec = window._savedSession.meta && window._savedSession.meta.section;
    currentSection = (['live','vod','series'].includes(savedSec)) ? savedSec : 'live';
    showStatus(`✅ Sesión restaurada: <strong>${items.length.toLocaleString()}</strong> elementos`,'ok');
    document.getElementById('restoreBanner').classList.remove('show');
    setActiveNav(currentSection); showView(currentSection); render();
  }
}
function dismissRestore(){ document.getElementById('restoreBanner').classList.remove('show'); }
function clearSavedData(){
  if(confirm('¿Borrar todos los datos guardados?')){
    if(db){ const t = db.transaction(['items','meta'],'readwrite'); t.objectStore('items').clear(); t.objectStore('meta').clear(); }
    localStorage.removeItem('iptv_items'); localStorage.removeItem('iptv_meta');
    localStorage.removeItem('iptv_favorites');
    items = []; displayList = []; epgChannels = []; currentPlaylist = null; currentPlaylistIndex = 0; activeSubtitleData = null;
    removeCustomTracks(); seriesGroupsMap.clear(); xtreamSeriesCache.clear(); preloadedLogoCache.clear();
    document.getElementById('viewContent').style.display = 'none';
    document.getElementById('viewConnection').style.display = 'block';
    document.getElementById('restoreBanner').classList.remove('show');
    currentSection = 'conexion'; setActiveNav('conexion');
    hidePlaylistUI(); showStatus('🗑️ Datos eliminados','info'); updateCacheStats();
  }
}

document.querySelectorAll('.tab').forEach(t=>{
  t.addEventListener('click',()=>{
    document.querySelectorAll('.tab').forEach(x=>x.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(x=>x.classList.remove('active'));
    t.classList.add('active');
    const tc = document.querySelector(`.tab-content[data-tab="${t.dataset.tab}"]`); if(tc) tc.classList.add('active');
  });
});

function showStatus(msg,type='info'){ const s=document.getElementById('status'); s.className=`status ${type}`; s.innerHTML=msg; }
function showToast(msg){ const toast=document.getElementById('toast'); document.getElementById('toastMsg').textContent=msg; toast.classList.add('show'); setTimeout(()=>toast.classList.remove('show'),2500); }
function copyUrl(url){
  if(!url) return;
  navigator.clipboard.writeText(url).then(()=>showToast('⛓️‍💥 URL copiada al portapapeles')).catch(()=>{
    const ta=document.createElement('textarea'); ta.value=url; ta.style.position='fixed'; ta.style.opacity='0'; document.body.appendChild(ta); ta.select();
    try{ document.execCommand('copy'); showToast('⛓️‍💥 URL copiada'); }catch(e){} document.body.removeChild(ta);
  });
}
function copyCurrentUrl(){ if(currentPlaybackItem && currentPlaybackItem.url) copyUrl(currentPlaybackItem.url); }
function copyModalUrl(){ if(currentPlaybackItem && currentPlaybackItem.url) copyUrl(currentPlaybackItem.url); }
function copyInlineUrl(){ if(inlineCurrentItem && inlineCurrentItem.url) copyUrl(inlineCurrentItem.url); }
function copyFromCard(event, idx){ event.stopPropagation(); const item = items[idx]; if(item && item.url) copyUrl(item.url); }
function copyFromChannel(event, url){ event.stopPropagation(); if(url) copyUrl(url); }
function openInVLC(){
  const item = inlineCurrentItem || currentPlaybackItem;
  if(!item || !item.url) return;
  const url = item.url; const name = item.name || 'Stream IPTV';
  const iframe = document.createElement('iframe'); iframe.style.display='none'; iframe.src=`vlc://${url}`; document.body.appendChild(iframe);
  setTimeout(()=>{
    document.body.removeChild(iframe);
    const m3uContent = `#EXTM3U\n#EXTINF:-1,${name}\n${url}\n`;
    const blob = new Blob([m3uContent], {type:'audio/x-mpegurl'}); const downloadUrl = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href=downloadUrl; a.download=`${name.replace(/[^a-zA-Z0-9]/g,'_')}.m3u`; document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(()=>URL.revokeObjectURL(downloadUrl),1000); showToast('Playlist descargada. Ábrela con VLC.');
  },500);
}

const PROXIES = [
  { name:'Directa', fn:(u)=>u, extract:(t)=>t },
  { name:'AllOrigins Raw', fn:(u)=>`https://api.allorigins.win/raw?url=${encodeURIComponent(u)}`, extract:(t)=>t },
  { name:'AllOrigins JSON', fn:(u)=>`https://api.allorigins.win/get?url=${encodeURIComponent(u)}`, extract:(text)=>{ try{ const j=JSON.parse(text); if(j&&typeof j.contents==='string'){ if(j.contents.startsWith('data:')){ const bi=j.contents.indexOf(';base64,'); if(bi!==-1) return decodeURIComponent(escape(atob(j.contents.substring(bi+8)))); } return j.contents; } }catch(e){} return text; } },
  { name:'CodeTabs', fn:(u)=>`https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(u)}`, extract:(t)=>t },
  { name:'CorsProxy.io', fn:(u)=>`https://corsproxy.io/?${encodeURIComponent(u)}`, extract:(t)=>t },
  { name:'CorsFix', fn:(u)=>`https://proxy.corsfix.com/?${encodeURIComponent(u)}`, extract:(t)=>t },
  { name:'ThingProxy', fn:(u)=>`https://thingproxy.freeboard.io/fetch/${u}`, extract:(t)=>t },
  { name:'JSONP Afeld', fn:(u)=>`https://jsonp.afeld.me/?url=${encodeURIComponent(u)}`, extract:(t)=>t },
  { name:'Cors.lol', fn:(u)=>`https://api.cors.lol/?url=${encodeURIComponent(u)}`, extract:(t)=>t },
  { name:'CorsProxy.org', fn:(u)=>`https://corsproxy.org/?${encodeURIComponent(u)}`, extract:(t)=>t }
];
function isValidIPTVPayload(text){
  if(!text || typeof text !== 'string') return false;
  const trimmed = text.trim(); if(trimmed.length < 12) return false;
  const low = trimmed.substring(0,800).toLowerCase();
  if((low.includes('<html')||low.includes('<!doctype html')) && !low.includes('#extm3u') && !low.includes('#extinf')) return false;
  if((low.includes('cloudflare')&&low.includes('attention'))||low.includes('just a moment...')||low.includes('error 522')||(low.includes('403 forbidden')&&trimmed.length<300)||(low.includes('404 not found')&&trimmed.length<300)) return false;
  return true;
}
async function fastFetchText(targetUrl, timeoutMs = 20000, logEl = null, progressCb = null){
  const startTime = Date.now(); const controllers = [];
  const attempt = async (proxy, idxGlobal) => {
    const ctrl = new AbortController(); controllers.push(ctrl);
    const tid = setTimeout(()=>ctrl.abort(), timeoutMs);
    try{
      if(progressCb) progressCb(8 + idxGlobal*8);
      if(logEl) logEl.innerHTML += `<div class="try">⚡ Probando <b>${proxy.name}</b>...</div>`;
      const res = await fetch(proxy.fn(targetUrl), { method:'GET', signal:ctrl.signal, credentials:'omit', cache:'no-store' });
      clearTimeout(tid); if(!res.ok) throw new Error(`HTTP ${res.status}`);
      const buffer = await res.arrayBuffer(); let text = decodeAuto(buffer); text = proxy.extract(text);
      if(!isValidIPTVPayload(text)) throw new Error('Respuesta inválida');
      const elapsed = Date.now() - startTime; connResponseTime = `${elapsed} ms`; lastProxyUsed = proxy.name;
      if(progressCb) progressCb(88);
      if(logEl) logEl.innerHTML += `<div class="ok">✅ <b>${proxy.name}</b> (${(text.length/1024).toFixed(1)} KB · ${elapsed}ms)</div>`;
      return { text, proxyName: proxy.name };
    }catch(e){ clearTimeout(tid); if(logEl) logEl.innerHTML += `<div class="fail">❌ <b>${proxy.name}</b>: ${e.name==='AbortError'?'Timeout':e.message}</div>`; throw e; }
  };
  try{ const w1=PROXIES.slice(0,5).map((p,i)=>attempt(p,i)); const winner=await Promise.any(w1); controllers.forEach(c=>c.abort()); return winner; }
  catch(_){ const w2=PROXIES.slice(5).map((p,i)=>attempt(p,i+5)); const winner=await Promise.any(w2); controllers.forEach(c=>c.abort()); return winner; }
}
function decodeAuto(buffer){
  try{ return new TextDecoder('utf-8',{fatal:true}).decode(buffer); }
  catch(e){ try{ return new TextDecoder('windows-1252',{fatal:false}).decode(buffer); } catch(e2){ return new TextDecoder('utf-8',{fatal:false}).decode(buffer); } }
}

function setM3UProgress(pct, text){
  const wrap=document.getElementById('m3uProgressWrap');
  const fill=document.getElementById('m3uProgressFill');
  const percent=document.getElementById('m3uProgressPercent');
  const txt=document.getElementById('m3uProgressText');
  if(!wrap||!fill||!percent) return;
  wrap.classList.add('show');
  fill.style.width=Math.max(0,Math.min(100,pct))+'%';
  percent.textContent=Math.round(Math.max(0,Math.min(100,pct)))+'%';
  if(text&&txt) txt.textContent=text;
}
function hideM3UProgress(){
  const wrap=document.getElementById('m3uProgressWrap');
  if(wrap) setTimeout(()=>wrap.classList.remove('show'),1500);
}

async function fetchM3UViaSmartChunking(url, progressCb){
  const creds = extractXtreamCreds(url); if(!creds) throw new Error('No compatible');
  if(progressCb) progressCb(25);
  const { host, user, pass } = creds;
  const sections = [ {act:'get_live_streams',catAct:'get_live_categories',t:'live'}, {act:'get_vod_streams',catAct:'get_vod_categories',t:'vod'}, {act:'get_series',catAct:'get_series_categories',t:'series'} ];
  const collected = []; const total = sections.length;
  for(let si=0; si<sections.length; si++){
    const sec = sections[si];
    if(progressCb) progressCb(25 + Math.round((si/total)*55));
    const catUrl = `${host}/player_api.php?username=${encodeURIComponent(user)}&password=${encodeURIComponent(pass)}&action=${sec.catAct}`;
    const strUrl = `${host}/player_api.php?username=${encodeURIComponent(user)}&password=${encodeURIComponent(pass)}&action=${sec.act}`;
    const [cRes,sRes] = await Promise.allSettled([ fastFetchText(catUrl,14000), fastFetchText(strUrl,22000) ]);
    const catMap = new Map();
    if(cRes.status==='fulfilled'){ try{ const cArr=JSON.parse(cRes.value.text); if(Array.isArray(cArr)) cArr.forEach(c=>catMap.set(String(c.category_id),cleanCategoryName(c.category_name))); }catch(e){} }
    if(sRes.status==='fulfilled'){ try{ const sArr=JSON.parse(sRes.value.text); if(Array.isArray(sArr)){ const conv=convertXtream(sArr,sec.t,host,user,pass,catMap); for(let i=0;i<conv.length;i++) collected.push(conv[i]); } }catch(e){} }
  }
  if(progressCb) progressCb(85);
  if(collected.length===0) throw new Error('No se pudieron descargar segmentos');
  return collected;
}
async function fetchWithProxy(){
  const inputVal = document.getElementById('urlInput').value.trim();
  if(!inputVal){ showStatus('Introduce una URL válida','err'); return; }
  if(inputVal.startsWith('#EXTM3U') || inputVal.includes('#EXTINF')){ parseAnyFormat(inputVal); return; }
  let url = inputVal; if(!/^https?:\/\//i.test(url)) url = 'http://' + url;
  try{ new URL(url); }catch(e){ showStatus('URL no válida','err'); return; }
  connServerUrl = url; connListType = 'URL M3U';
  const progressCb = (pct)=>setM3UProgress(pct);
  setM3UProgress(5,'Conectando...');
  showStatus('<span class="loader"></span>Descargando lista M3U...','info');
  const candidateUrls = [url]; if(url.includes('type=m3u_plus')) candidateUrls.push(url.replace('type=m3u_plus','type=m3u'));
  for(const targetUrl of candidateUrls){
    try{
      const { text, proxyName } = await fastFetchText(targetUrl, 22000, null, progressCb);
      setM3UProgress(92,'Organizando...');
      showStatus(`✅ Descargado vía <b>${proxyName}</b>.`,'info');
      await parseAnyFormat(text);
      setM3UProgress(100,'✅ Completado'); hideM3UProgress(); return;
    }catch(_){}
  }
  try{
    setM3UProgress(20,'Descargando por segmentos...');
    const segmentedItems = await fetchM3UViaSmartChunking(url, progressCb);
    items = segmentedItems; indexItemsFast(); refreshEpgFromItems();
    setM3UProgress(100,'✅ Completado');
    showStatus(`✅ Lista M3U · <strong>${items.length.toLocaleString()}</strong> elementos`,'ok');
    saveToDB(); render(); hideM3UProgress(); return;
  }catch(_){}
  const wrap=document.getElementById('m3uProgressWrap'); if(wrap) wrap.classList.remove('show');
  showStatus('❌ Servidor rechazó conexiones. Descarga el .m3u y súbelo en "Dispositivo".','err');
}

function extractXtreamCreds(str){
  if(!str) return null; const s = str.trim();
  try{
    const urlMatch = s.match(/https?:\/\/[^\s"'<>]+/i);
    if(urlMatch){
      const u = new URL(urlMatch[0]); const p = u.searchParams;
      const user = p.get('username')||p.get('user'); const pass = p.get('password')||p.get('pass');
      if(user && pass) return { host:`${u.protocol}//${u.host}`, user, pass };
      const pathParts = u.pathname.split('/').filter(Boolean);
      if(pathParts.length>=3 && ['live','movie','series'].includes(pathParts[0].toLowerCase())) return { host:`${u.protocol}//${u.host}`, user:decodeURIComponent(pathParts[1]), pass:decodeURIComponent(pathParts[2]) };
      if(pathParts.length>=2 && !pathParts[0].includes('.')) return { host:`${u.protocol}//${u.host}`, user:decodeURIComponent(pathParts[0]), pass:decodeURIComponent(pathParts[1]) };
    }
  }catch(e){}
  return null;
}
function autoDetectXtream(){
  let raw = document.getElementById('xtHost').value.trim();
  if(!raw || (!raw.includes('?') && !raw.includes('/live/') && !raw.includes('/movie/') && !raw.includes('/series/') && !raw.includes('#EXTINF'))){
    const prompted = prompt('Pega tu enlace Xtream Codes o URL IPTV:', raw || ''); if(prompted !== null) raw = prompted.trim();
  }
  if(!raw) return;
  const xt = extractXtreamCreds(raw);
  if(xt){ document.getElementById('xtHost').value = xt.host; document.getElementById('xtUser').value = xt.user; document.getElementById('xtPass').value = xt.pass; showStatus(`✅ Credenciales detectadas (${xt.host})`,'ok'); return; }
  if(raw.startsWith('#EXTM3U') || raw.includes('#EXTINF')){ parseAnyFormat(raw); return; }
  showStatus('❌ No se detectaron credenciales','err');
}
async function fetchXtream(){
  let hostInput = document.getElementById('xtHost').value.trim();
  let user = document.getElementById('xtUser').value.trim();
  let pass = document.getElementById('xtPass').value.trim();
  const profileEl = document.getElementById('xtProfile');
  const profileName = profileEl ? profileEl.value.trim() : '';
  const typeEl = document.getElementById('xtType');
  const type = (typeEl && typeEl.value) ? typeEl.value : 'all';

  if(hostInput && (!user || !pass)){
    const auto = extractXtreamCreds(hostInput);
    if(auto){ hostInput = auto.host; user = auto.user; pass = auto.pass; document.getElementById('xtHost').value = hostInput; document.getElementById('xtUser').value = user; document.getElementById('xtPass').value = pass; }
    else if(/^https?:\/\//i.test(hostInput)){
      showStatus('<span class="loader"></span>Descargando lista directa...','info');
      try{ const { text } = await fastFetchText(hostInput, 18000); connServerUrl = hostInput; connListType = 'Xtream (URL directa)'; await parseAnyFormat(text); return; }
      catch(e){ showStatus('❌ No se pudo descargar','err'); return; }
    }
  }
  if(!hostInput || !user || !pass){ showStatus('Completa Servidor, Usuario y Contraseña','err'); return; }
  if(!/^https?:\/\//i.test(hostInput)) hostInput = 'http://' + hostInput;
  const host = hostInput.replace(/\/$/,''); connServerUrl = host; connListType = 'Xtream Codes API';
  if(profileName) saveProfileName(profileName);

  const progressWrap = document.getElementById('xtreamProgressWrap');
  const progressFill = document.getElementById('xtreamProgressFill');
  const progressPercent = document.getElementById('xtreamProgressPercent');
  const progressText = document.getElementById('xtreamProgressText');
  progressWrap.classList.add('show'); progressFill.style.width='5%'; progressPercent.textContent='5%'; progressText.textContent='Conectando...';

  const actions = [];
  if(type==='vod'||type==='all') actions.push({action:'get_vod_streams',catAction:'get_vod_categories',t:'vod'});
  if(type==='live'||type==='all') actions.push({action:'get_live_streams',catAction:'get_live_categories',t:'live'});
  if(type==='series'||type==='all') actions.push({action:'get_series',catAction:'get_series_categories',t:'series'});
  const allItems = []; const totalActions = actions.length;

  for(let i = 0; i < actions.length; i++){
    const {action, catAction, t} = actions[i];
    const baseProgress = Math.round((i/totalActions)*100);
    progressText.textContent = `Extrayendo ${t.toUpperCase()}...`; progressFill.style.width = baseProgress+'%'; progressPercent.textContent = baseProgress+'%';
    const catUrl = `${host}/player_api.php?username=${encodeURIComponent(user)}&password=${encodeURIComponent(pass)}&action=${catAction}`;
    const apiUrl = `${host}/player_api.php?username=${encodeURIComponent(user)}&password=${encodeURIComponent(pass)}&action=${action}`;
    const [catResult, streamResult] = await Promise.allSettled([ fastFetchText(catUrl,14000), fastFetchText(apiUrl,22000) ]);
    const catMap = new Map();
    if(catResult.status==='fulfilled'){ try{ const catArr=JSON.parse(catResult.value.text); if(Array.isArray(catArr)) for(let c=0;c<catArr.length;c++) catMap.set(String(catArr[c].category_id),cleanCategoryName(catArr[c].category_name)); }catch(e){} }
    let data = null, usedProxy = 'directo';
    if(streamResult.status==='fulfilled'){ try{ data = JSON.parse(streamResult.value.text); usedProxy = streamResult.value.proxyName; }catch(e){} }
    if(!data || !Array.isArray(data)){
      if(totalActions===1 || i===0){
        try{ const m3uFallbackUrl = `${host}/get.php?username=${encodeURIComponent(user)}&password=${encodeURIComponent(pass)}&type=m3u_plus&output=ts`; const fb = await fastFetchText(m3uFallbackUrl,20000); progressWrap.classList.remove('show'); connListType='Xtream M3U fallback'; await parseAnyFormat(fb.text); return; }catch(e){}
      }
      continue;
    }
    const converted = convertXtream(data, t, host, user, pass, catMap);
    for(let k = 0; k < converted.length; k++) allItems.push(converted[k]);
    const currentProgress = Math.round(((i+1)/totalActions)*100); progressFill.style.width=currentProgress+'%'; progressPercent.textContent=currentProgress+'%'; progressText.textContent=`${allItems.length.toLocaleString()} items vía ${usedProxy}`;
  }
  if(allItems.length===0){ progressWrap.classList.remove('show'); showStatus('❌ No se pudo extraer contenido','err'); return; }
  progressFill.style.width='100%'; progressPercent.textContent='100%'; progressText.textContent='✅ Completado';
  items = allItems; indexItemsFast(); refreshEpgFromItems();
  showStatus(`✅ <strong>${items.length.toLocaleString()}</strong> elementos`,'ok'); saveToDB(); render();
  setTimeout(()=>{ progressWrap.classList.remove('show'); }, 1500);
}
function convertXtream(arr, type, host, user, pass, catMap){
  const result = new Array(arr.length);
  for(let i = 0; i < arr.length; i++){
    const it = arr[i]; const catId = String(it.category_id||'');
    const rawCat = it.category_name || (catMap && catMap.get(catId)) || (type==='vod'?'Películas VOD':type==='live'?'Canales Live':'Series');
    const resolvedCat = cleanCategoryName(rawCat); const cleanName = cleanItemName(it.name);
    if(type==='vod'){
      const id = String(it.stream_id||''); const ext = it.container_extension||'mp4';
      result[i] = { id, name:cleanName, logo:optimizeLogoUrl(it.stream_icon||it.cover||''), category:resolvedCat, url:`${host}/movie/${user}/${pass}/${id}.${ext}`, type:'vod', rating:String(it.rating||it.tmdb_rating||''), added:String(it.added||'') };
    } else if(type==='live'){
      const id = String(it.stream_id||'');
      result[i] = { id, name:cleanName, logo:optimizeLogoUrl(it.stream_icon||''), category:resolvedCat, url:`${host}/live/${user}/${pass}/${id}.m3u8`, altUrl:`${host}/live/${user}/${pass}/${id}.ts`, type:'live', rating:String(it.rating||''), added:String(it.added||'') };
    } else {
      const id = String(it.series_id||'');
      result[i] = { id, name:cleanName, logo:optimizeLogoUrl(it.cover||it.stream_icon||''), category:resolvedCat, url:`${host}/series/${user}/${pass}/${id}`, type:'series', rating:String(it.rating||''), added:String(it.last_modified||''), seriesName:cleanName, isXtreamSeries:true, xtHost:host, xtUser:user, xtPass:pass };
    }
  }
  return result;
}
async function loadXtreamSeriesEpisodes(seriesItem){
  const cacheKey = `${seriesItem.xtHost}_${seriesItem.id}`;
  if(xtreamSeriesCache.has(cacheKey)) return xtreamSeriesCache.get(cacheKey);
  showStatus(`<span class="loader"></span>Cargando temporadas de <b>${escapeHTML(seriesItem.name)}</b>...`,'info');
  const apiUrl = `${seriesItem.xtHost}/player_api.php?username=${encodeURIComponent(seriesItem.xtUser)}&password=${encodeURIComponent(seriesItem.xtPass)}&action=get_series_info&series_id=${encodeURIComponent(seriesItem.id)}`;
  try{
    const { text } = await fastFetchText(apiUrl, 16000); const data = JSON.parse(text);
    const episodesObj = data && data.episodes ? data.episodes : {}; const epList = [];
    Object.keys(episodesObj).forEach(seasonKey=>{
      const seasonArr = episodesObj[seasonKey];
      if(Array.isArray(seasonArr)) seasonArr.forEach(ep=>{
        const epId = String(ep.id||''); const ext = ep.container_extension||'mp4';
        const sNum = Number(ep.season||seasonKey)||1; const eNum = Number(ep.episode_num)||1;
        const epTitle = cleanItemName(ep.title||`Capítulo ${eNum}`);
        const epLogo = optimizeLogoUrl((ep.info&&ep.info.movie_image)||seriesItem.logo||'');
        const epUrl = `${seriesItem.xtHost}/series/${seriesItem.xtUser}/${seriesItem.xtPass}/${epId}.${ext}`;
        const newEpItem = { id:epId, name:`S${String(sNum).padStart(2,'0')}E${String(eNum).padStart(2,'0')} - ${epTitle}`, logo:epLogo, category:seriesItem.category, url:epUrl, type:'series', rating:String((ep.info&&ep.info.rating)||seriesItem.rating||''), added:String(ep.added||seriesItem.added||''), seriesName:seriesItem.name, seasonNum:sNum, episodeNum:eNum, _idx:items.length };
        items.push(newEpItem); epList.push(newEpItem);
      });
    });
    xtreamSeriesCache.set(cacheKey, epList);
    if(epList.length>0){ saveToDB(); showStatus(`✅ <b>${epList.length}</b> capítulos`,'ok'); } else showStatus(`ℹ️ Sin capítulos`,'info');
    return epList;
  }catch(err){ showStatus(`❌ No se pudieron cargar los capítulos`,'err'); return []; }
}

function parsePasted(){ const txt=document.getElementById('pasteInput').value; if(!txt.trim()){showStatus('Pega contenido','err');return} connListType='Texto pegado'; parseAnyFormat(txt); }
function loadExample(){ document.getElementById('pasteInput').value = `#EXTM3U\n#EXTINF:-1 tvg-id="285398" tvg-name="Susurran tu nombre (2026)" tvg-logo="https://image.tmdb.org/t/p/w600_and_h900_bestv2/l8Pi5oRhV14ARUTHrPhFtUg6lP6.jpg" group-title="→ VOD ESTRENOS 2026 ←",Susurran tu nombre (2026)\nhttp://myultratv.com:8080/movie/945736141tv/6y5160/285398.mkv`; }
document.getElementById('fileInput').addEventListener('change',e=>{ const f=e.target.files[0]; if(!f)return; connListType=`Archivo: ${f.name}`; const r=new FileReader(); r.onload=ev=>parseAnyFormat(ev.target.result); r.readAsText(f,'utf-8'); });
document.addEventListener('dragover',e=>e.preventDefault());
document.addEventListener('drop',e=>{ e.preventDefault(); const f=e.dataTransfer.files[0]; if(f){ connListType=`Drag: ${f.name}`; const r=new FileReader(); r.onload=ev=>{ parseAnyFormat(decodeAuto(ev.target.result)); }; r.readAsArrayBuffer(f); } });

async function parseAnyFormat(text){
  if(!text || typeof text !== 'string'){ showStatus('❌ Contenido vacío','err'); return; }
  const trimmed = text.trim(); epgChannels = [];
  if((trimmed.startsWith('[')&&trimmed.endsWith(']'))||(trimmed.startsWith('{')&&trimmed.endsWith('}'))){
    try{
      const data = JSON.parse(trimmed);
      if(Array.isArray(data)){ items=data.map(normalizeJSONItem); connListType='JSON'; indexItemsFast(); refreshEpgFromItems(); showStatus(`✅ JSON · <strong>${items.length.toLocaleString()}</strong>`,'ok'); saveToDB(); render(); return; }
      else if(data && Array.isArray(data.items||data.channels||data.streams)){ const arr=data.items||data.channels||data.streams; items=arr.map(normalizeJSONItem); connListType='JSON'; indexItemsFast(); refreshEpgFromItems(); showStatus(`✅ JSON · <strong>${items.length.toLocaleString()}</strong>`,'ok'); saveToDB(); render(); return; }
    }catch(e){}
  }
  if(trimmed.startsWith('<?xml')||trimmed.startsWith('<tv')||trimmed.includes('<channel')||trimmed.includes('<trackList')){
    const xmlItems = parseXMLTV(trimmed);
    if(xmlItems.length>0){ items=xmlItems; connListType='XMLTV'; indexItemsFast(); refreshEpgFromItems(); showStatus(`✅ XML · <strong>${items.length.toLocaleString()}</strong>`,'ok'); saveToDB(); render(); return; }
  }
  if(trimmed.startsWith('#EXTM3U')||trimmed.includes('#EXTINF')||trimmed.includes('tvg-')||trimmed.includes('group-title')){ connListType='M3U/M3U8'; await parseM3UAsync(trimmed); return; }
  const lines = trimmed.split(/\r?\n/); const parsedUniversal=[]; let pendingTitle=''; let pendingGroup='General';
  for(let i=0;i<lines.length;i++){
    const l = lines[i].trim(); if(!l||l.startsWith('#')) continue;
    const commaUrl = l.match(/^([^,]+),\s*(https?:\/\/.+)$/i);
    if(commaUrl){ parsedUniversal.push(buildUniversalItem(parsedUniversal.length+1, commaUrl[1].trim(), commaUrl[2].trim(), pendingGroup)); pendingTitle=''; continue; }
    if(/^(https?|rtmp|rtsp|mms|udp|rtp):\/\//i.test(l)){ const name=pendingTitle||extractNameFromUrl(l); parsedUniversal.push(buildUniversalItem(parsedUniversal.length+1,name,l,pendingGroup)); pendingTitle=''; }
    else if(l.length<100) pendingTitle=l;
  }
  if(parsedUniversal.length>0){ items=parsedUniversal; connListType='Texto plano / URLs'; indexItemsFast(); refreshEpgFromItems(); showStatus(`✅ Lista reconocida · <strong>${items.length.toLocaleString()}</strong>`,'ok'); saveToDB(); render(); return; }
  showStatus('❌ No se reconoció el formato','err');
}
function buildUniversalItem(id, name, url, category){
  const cleanName=cleanItemName(name); const cleanCat=cleanCategoryName(category); const type=inferType(url,cleanName,cleanCat);
  const item={ id:String(id), name:cleanName, logo:'', category:cleanCat, url, type, rating:'', added:String(Math.floor(Date.now()/1000)) };
  enrichSeriesMetadata(item); return item;
}
function normalizeJSONItem(it, idx){
  const url=it.url||it.stream_url||it.file||''; const name=cleanItemName(it.name||it.title||it.tvg_name||'Sin título'); const category=cleanCategoryName(it.category||it.category_name||it.group||it.group_title||'General');
  const item={ id:String(it.id||it.stream_id||it.series_id||(idx+1)), name, logo:optimizeLogoUrl(it.logo||it.stream_icon||it.cover||it.poster||''), category, url, type:it.type||inferType(url,name,category), rating:String(it.rating||it.imdb||''), added:String(it.added||it.date||''), subtitleUrl:it.subtitle||it.sub||'' };
  enrichSeriesMetadata(item); return item;
}
function extractNameFromUrl(url){ try{ const parts=url.split('/'); const last=parts[parts.length-1].split('?')[0]; return cleanItemName(decodeURIComponent(last.replace(/\.(mkv|mp4|avi|mov|ts|m3u8|mpd|flv|webm|ogv|wmv|asf|mpg|mpeg|3gp|3g2|f4v|rm|rmvb|vob|m2ts|mts)$/i,'').replace(/[-_.]/g,' ')))||'Stream '+Math.floor(Math.random()*1000); }catch(e){ return url.substring(0,50); } }
function parseXMLTV(text){
  const out=[]; epgChannels=[];
  try{
    const parser=new DOMParser(); const doc=parser.parseFromString(text,'text/xml'); if(doc.querySelector('parsererror')) return out;
    doc.querySelectorAll('channel').forEach((ch,idx)=>{
      const id=ch.getAttribute('id')||String(idx+1); const nameEl=ch.querySelector('display-name'); const name=cleanItemName(nameEl?nameEl.textContent:'Sin nombre');
      const iconEl=ch.querySelector('icon'); const logo=optimizeLogoUrl(iconEl?iconEl.getAttribute('src'):'');
      const chItem={ id, name, logo, category:'XMLTV', url:'', type:'live', rating:'', added:String(Math.floor(Date.now()/1000)), _isEpg:true };
      out.push(chItem); epgChannels.push({ _epgType:'channel', id, name, logo, category:'EPG' });
    });
    doc.querySelectorAll('programme').forEach((prog)=>{
      const channel=prog.getAttribute('channel')||''; const titleEl=prog.querySelector('title'); const descEl=prog.querySelector('desc');
      const start=prog.getAttribute('start')||''; const stop=prog.getAttribute('stop')||'';
      if(titleEl) epgChannels.push({ _epgType:'programme', channel, title:cleanItemName(titleEl.textContent||''), desc:descEl?descEl.textContent.trim():'', start, stop });
    });
    doc.querySelectorAll('track').forEach((tr,idx)=>{ const title=tr.querySelector('title')?.textContent||`Canal ${idx+1}`; const loc=tr.querySelector('location')?.textContent||''; if(loc) out.push(buildUniversalItem(idx+1,title,loc,'XSPF')); });
  }catch(e){}
  return out;
}
function refreshEpgFromItems(){
  const hasProgrammes = epgChannels.some(c=>c._epgType==='programme'); if(hasProgrammes) return;
  epgChannels = items.filter(it=>it.type==='live'&&it.id).map(it=>({ _epgType:'channel', id:it.id, name:it.name, logo:it.logo||'', category:it.category||'General' }));
}
async function parseM3UAsync(text){
  const lines=text.split(/\r?\n/); const parsed=[]; let current=null, idCounter=0; const nowSec=String(Math.floor(Date.now()/1000)); const CHUNK_SIZE=25000;
  for(let i=0;i<lines.length;i++){
    if(i>0 && i%CHUNK_SIZE===0){ showStatus(`<span class="loader"></span>Organizando... ${Math.round((i/lines.length)*100)}%`,'info'); await new Promise(r=>setTimeout(r,0)); }
    const line=lines[i].trim(); if(!line) continue; const c0=line.charCodeAt(0);
    if(c0===35){
      if(line.startsWith('#EXTINF')){ current=parseExtInfFast(line); idCounter++; }
      else if(line.startsWith('#EXTGRP') && current){ if(!current.category||current.category==='General') current.category=cleanCategoryName(line.substring(7)); }
    } else if(/^(https?|rtmp|rtsp|mms|udp|rtp):\/\//i.test(line)){
      if(!current) current={ id:String(++idCounter), name:extractNameFromUrl(line), logo:'', category:'General', url:'', type:'live', rating:'', added:nowSec };
      current.url=line; if(!current.id) current.id=String(idCounter); if(!current.category) current.category='General';
      current.type=inferType(line,current.name,current.category); if(!current.added) current.added=nowSec;
      enrichSeriesMetadata(current); parsed.push(current); current=null;
    }
  }
  if(parsed.length===0){ showStatus('❌ No se encontraron entradas válidas','err'); return; }
  items=parsed; indexItemsFast(); refreshEpgFromItems();
  showStatus(`✅ M3U · <strong>${items.length.toLocaleString()}</strong> entradas`,'ok'); saveToDB(); render();
}
const ATTR_REGEX = /([a-zA-Z0-9_-]+)=\s*["']([^"']*)["']/g;
function parseExtInfFast(line){
  const attrs={}; ATTR_REGEX.lastIndex=0; let m;
  while((m=ATTR_REGEX.exec(line))!==null) attrs[m[1].toLowerCase()]=m[2];
  const commaIdx=line.lastIndexOf(','); const title=commaIdx>=0?line.substring(commaIdx+1).trim():'';
  return { id:attrs['tvg-id']||attrs['tvg-chno']||'', name:cleanItemName(title||attrs['tvg-name']||'Sin título'), logo:optimizeLogoUrl(attrs['tvg-logo']||attrs['logo']||''), category:cleanCategoryName(attrs['group-title']||attrs['tvg-group']||attrs['group']||'General'), url:'', type:'vod', rating:attrs['rating']||attrs['imdb']||'', added:attrs['added']||'', subtitleUrl:attrs['subtitle']||attrs['sub']||'' };
}
const SERIES_PATTERN = /(?:^|[\s._\-\[(])(?:S(\d{1,2})[\s._\-]*E(\d{1,3})|(\d{1,2})x(\d{1,3})|(?:Temporada|Season|Temp|T)\s*(\d{1,2})[\s._\-]*(?:Capitulo|Cap|Episodio|Ep|E)\s*(\d{1,3}))\b/i;
const EPISODE_ONLY_PATTERN = /\b(?:Capitulo|Cap|Episodio|Ep|Episode)\s*(\d{1,3})\b/i;
function inferType(url, name='', category=''){
  const u=(url||'').toLowerCase(); const n=(name||''); const c=(category||'').toLowerCase();
  if(/^(rtmp|rtmps?|rtsp|mms|mmsh|mmst|udp|rtp|srt|rist):\/\//i.test(u)) return 'live';
  if(/\/series\//i.test(u)||SERIES_PATTERN.test(n)||(/\bseries?\b|\bnovelas?\b|\bdoramas?\b|\banimes?\b/i.test(c)&&(SERIES_PATTERN.test(n)||EPISODE_ONLY_PATTERN.test(n)))) return 'series';
  if(/\/movie\//i.test(u)||/\/vod\//i.test(u)) { if(SERIES_PATTERN.test(n)) return 'series'; return 'vod'; }
  if(/\/live\//i.test(u)) return 'live';
  if(/\.(mkv|mp4|m4v|avi|mov|wmv|asf|mpg|mpeg|mpe|vob|3gp|3g2|f4v|flv|divx|xvid|rm|rmvb|webm|ogv|ogg|m2ts|mts|ts)(\?|$)/i.test(u)){ if(SERIES_PATTERN.test(n)) return 'series'; return 'vod'; }
  if(/\.(m3u8|ts)(\?|$)/i.test(u)) return 'live';
  if(/\.(mpd)(\?|$)/i.test(u)) return 'vod';
  if(/\b(vod|peliculas?|movies?|cine|films?|estrenos)\b/i.test(c)) return 'vod';
  if(/\b(live|tv|canales?|channels?|en vivo|directo)\b/i.test(c)) return 'live';
  return 'live';
}
function enrichSeriesMetadata(item){
  if(item.type!=='series') return;
  if(item.isXtreamSeries){ item.seriesName=cleanItemName(item.name); return; }
  const rawName=item.name||''; const match=rawName.match(SERIES_PATTERN);
  if(match){
    const sNum=parseInt(match[1]||match[3]||match[5]||'1',10); const eNum=parseInt(match[2]||match[4]||match[6]||'1',10);
    let baseName=cleanItemName(rawName.substring(0,match.index).replace(/[\s._\-\[(]+$/,'')); if(!baseName||baseName.length<2) baseName=item.category||rawName;
    item.seriesName=baseName; item.seasonNum=sNum; item.episodeNum=eNum;
  } else {
    const epMatch=rawName.match(EPISODE_ONLY_PATTERN);
    if(epMatch){ let baseName=cleanItemName(rawName.substring(0,epMatch.index).replace(/[\s._\-\[(]+$/,'')); if(!baseName||baseName.length<2) baseName=item.category||rawName; item.seriesName=baseName; item.seasonNum=1; item.episodeNum=parseInt(epMatch[1],10)||1; }
    else { item.seriesName=cleanItemName(rawName); item.seasonNum=1; item.episodeNum=1; }
  }
}
function indexItemsFast(){
  seriesGroupsMap.clear();
  for(let i=0;i<items.length;i++){
    const it=items[i]; it._idx=i; it.category=cleanCategoryName(it.category); it.name=cleanItemName(it.name); if(it.logo) it.logo=optimizeLogoUrl(it.logo);
    if(it.type==='series'){
      if(!it.seriesName) enrichSeriesMetadata(it);
      const sKey=`${it.category}|||${(it.seriesName||it.name).toLowerCase()}`; let group=seriesGroupsMap.get(sKey);
      if(!group){ group={ key:sKey, name:it.seriesName||it.name, category:it.category, logo:it.logo||'', rating:it.rating||'', added:it.added||'', isXtreamSeries:!!it.isXtreamSeries, xtSeriesItem:it.isXtreamSeries?it:null, episodes:[] }; seriesGroupsMap.set(sKey,group); }
      if(!group.logo && it.logo) group.logo=it.logo; if(!it.isXtreamSeries) group.episodes.push(it);
    }
  }
  preconnectImageDomains(items);
}

let virtualScrollState = { scrollTop:0, itemHeight:0, cols:0, viewportHeight:0, bufferRows:6 };
function calculateVirtualDimensions(){
  const wrapper=document.getElementById('gridWrapper'); if(!wrapper) return;
  const wrapperWidth=wrapper.clientWidth||1000; 
  let minColWidth;
  if(window.innerWidth<=360) minColWidth=70; 
  else if(window.innerWidth<=480) minColWidth=80; 
  else if(window.innerWidth<=768) minColWidth=90;
  else minColWidth=Math.max(95,Math.min(wrapperWidth*0.22,130));
  const gap=window.innerWidth<=600?8:10; 
  const cols=Math.max(2,Math.floor((wrapperWidth+gap)/(minColWidth+gap))); 
  virtualScrollState.cols=cols;
  const colWidth=(wrapperWidth-(cols-1)*gap)/cols; 
  const firstEntry=displayList[0];
  const isCompactRatio=(firstEntry&&firstEntry._entryType==='folder')||currentSection==='live';
  const imgHeight=isCompactRatio?(colWidth*10/16):(colWidth*3/2); 
  virtualScrollState.itemHeight=imgHeight+44; 
  virtualScrollState.viewportHeight=window.innerHeight;
}
function render(){
  if(items.length>0 && currentSection==='conexion') currentSection='live';
  setActiveNav(currentSection); 
  showView(currentSection);
  const catSet=new Set();
  for(let i=0;i<items.length;i++){ const it=items[i]; if(it.category) catSet.add(it.category); }
  const cats=Array.from(catSet).sort((a,b)=>naturalCollator.compare(a,b));
  const catSel=document.getElementById('categoryFilter');
  if(catSel){
    catSel.innerHTML=`<option value="">📁 Ver por Carpetas</option><option value="__ALL__">📋 Ver todos</option>`+cats.map(c=>`<option value="${escapeAttr(c)}">📂 ${escapeHTML(c)}</option>`).join('');
  }
  const lp=document.getElementById('lastProxyUsed'); if(lp) lp.textContent=lastProxyUsed;
  const cs=document.getElementById('connServer'); if(cs) cs.textContent=connServerUrl;
  const crt=document.getElementById('connResponseTime'); if(crt) crt.textContent=connResponseTime;
  const cil=document.getElementById('connItemsLoaded'); if(cil) cil.textContent=items.length.toLocaleString();
  const clt=document.getElementById('connListType'); if(clt) clt.textContent=connListType;
  const cpc=document.getElementById('connProxyCount'); if(cpc) cpc.textContent=PROXIES.length.toString();
  updateCacheStats();
  navState={ folderMode:true, category:null, seriesKey:null, season: null };
  loadFavorites();
  if(currentSection==='epg') renderEPG(); 
  else {
    applyFilters();
    setTimeout(()=>{ calculateVirtualDimensions(); renderChannelList(); setupFilterChips(); }, 100);
  }
}
function navigateToRoot(){ navState.category=null; navState.seriesKey=null; navState.season=null; document.getElementById('categoryFilter').value=''; applyFilters(); }
function navigateToCategory(catName){ navState.category=catName; navState.seriesKey=null; navState.season=null; document.getElementById('categoryFilter').value=catName; applyFilters(); }
async function navigateToSeries(seriesKey){
  const group=seriesGroupsMap.get(seriesKey); if(!group) return;
  if(group.isXtreamSeries && group.xtSeriesItem && group.episodes.length===0){ const loadedEps=await loadXtreamSeriesEpisodes(group.xtSeriesItem); group.episodes=loadedEps; }
  navState.seriesKey=seriesKey; navState.season=null; applyFilters();
}
function navigateToSeason(seasonNum){ navState.season=seasonNum; applyFilters(); }
function renderBreadcrumbs(){
  const navBar=document.getElementById('folderNavBar'); const q=document.getElementById('searchInput').value.trim(); const catFilterVal=document.getElementById('categoryFilter').value;
  if(q||catFilterVal==='__ALL__'){ navBar.classList.remove('show'); return; }
  const crumbs=[]; const secLabel=currentSection==='vod'?'🎬 Películas':currentSection==='live'?'📺 TV en Vivo':currentSection==='series'?'🎭 Series':'📦 Categorías';
  crumbs.push(`<span class="nav-crumb ${!navState.category&&!navState.seriesKey?'current':''}" onclick="navigateToRoot()">📁 ${secLabel}</span>`);
  if(navState.category) crumbs.push(`<span class="nav-sep">›</span>`,`<span class="nav-crumb ${!navState.seriesKey?'current':''}" onclick="navigateToCategory('${escapeAttr(navState.category).replace(/'/g,"\\'")}')">📂 ${escapeHTML(navState.category)}</span>`);
  if(navState.seriesKey){ const group=seriesGroupsMap.get(navState.seriesKey); const sTitle=group?group.name:'Serie'; crumbs.push(`<span class="nav-sep">›</span>`,`<span class="nav-crumb ${navState.season===null?'current':''}" onclick="navigateToSeries('${escapeAttr(navState.seriesKey).replace(/'/g,"\\'")}')">🎭 ${escapeHTML(sTitle)}</span>`); }
  if(navState.season!==null) crumbs.push(`<span class="nav-sep">›</span>`,`<span class="nav-crumb current">💿 Temporada ${navState.season}</span>`);
  navBar.innerHTML=crumbs.join(''); navBar.classList.add('show');
}

function applyFilters(){
  if(currentSection==='epg'||currentSection==='conexion') return;
  const q=document.getElementById('searchInput').value.trim().toLowerCase();
  const catSelect=document.getElementById('categoryFilter').value;
  const sort=document.getElementById('sortBy').value;
  if(catSelect&&catSelect!=='__ALL__') navState.category=catSelect;
  else if(catSelect===''){ if(!navState.category) navState.seriesKey=null; }
  renderBreadcrumbs();

  if(q){
    const matchingItems=[];
    for(let i=0;i<items.length;i++){
      const it=items[i];
      if(currentSection&&it.type!==currentSection) continue;
      const nMatch=it.name.toLowerCase().includes(q);
      const cMatch=(it.category||'').toLowerCase().includes(q);
      const sMatch=(it.seriesName||'').toLowerCase().includes(q);
      if(!nMatch&&!cMatch&&!sMatch) continue;
      matchingItems.push(it);
    }
    matchingItems.sort((a,b)=>{
      switch(sort){
        case 'added-desc': return (Number(b.added)||0)-(Number(a.added)||0);
        case 'added-asc': return (Number(a.added)||0)-(Number(b.added)||0);
        case 'name-asc': return naturalCollator.compare(a.name||'',b.name||'');
        case 'rating-desc': return (Number(b.rating)||0)-(Number(a.rating)||0);
      }
      return 0;
    });
    displayList=matchingItems;
    warmUpImageBatch(displayList,0,48);
    calculateVirtualDimensions();
    renderVisibleItems();
    renderChannelList();
    return;
  }

  if(!q && navState.seriesKey){
    const group=seriesGroupsMap.get(navState.seriesKey);
    if(group){
      const eps=group.episodes||[];
      const seasonsMap=new Map();
      for(let i=0;i<eps.length;i++){
        const ep=eps[i]; const sNum=ep.seasonNum||1;
        if(!seasonsMap.has(sNum)) seasonsMap.set(sNum,[]);
        seasonsMap.get(sNum).push(ep);
      }
      const seasonNumbers=Array.from(seasonsMap.keys()).sort((a,b)=>a-b);
      if(seasonNumbers.length>1 && navState.season===null){
        displayList=seasonNumbers.map(sNum=>({ _entryType:'season_folder', seasonNum:sNum, name:`Temporada ${sNum}`, category:group.name, logo:group.logo, count:seasonsMap.get(sNum).length }));
        calculateVirtualDimensions(); renderVisibleItems(); renderChannelList(); return;
      }
      const targetEpisodes=navState.season!==null?(seasonsMap.get(navState.season)||[]):eps.slice();
      targetEpisodes.sort((a,b)=>((a.seasonNum||1)-(b.seasonNum||1))||((a.episodeNum||1)-(b.episodeNum||1))||naturalCollator.compare(a.name,b.name));
      displayList=targetEpisodes;
      calculateVirtualDimensions(); renderVisibleItems(); renderChannelList(); return;
    }
  }

  const matchingItems=[];
  for(let i=0;i<items.length;i++){
    const it=items[i];
    if(currentSection&&it.type!==currentSection) continue;
    matchingItems.push(it);
  }

  const activeCategory=(catSelect&&catSelect!=='__ALL__')?catSelect:navState.category;

  if(activeCategory){
    const catFiltered=matchingItems.filter(i=>i.category===activeCategory);
    const subfolders=detectSubfolders(catFiltered);
    if(subfolders.size>1 && subfolders.size<=20){
      displayList=Array.from(subfolders.entries()).map(([name, count])=>({
        _entryType:'subfolder', name:name, category:activeCategory, count:count, mainType:currentSection
      }));
    } else {
      const finalDisplay=[];
      const seenSeriesKeys=new Set();
      for(let i=0;i<catFiltered.length;i++){
        const it=catFiltered[i];
        if(it.type==='series'){
          const sKey=`${it.category}|||${(it.seriesName||it.name).toLowerCase()}`;
          if(seenSeriesKeys.has(sKey)) continue;
          seenSeriesKeys.add(sKey);
          const group=seriesGroupsMap.get(sKey);
          if(group&&(group.isXtreamSeries||group.episodes.length>=1)){
            finalDisplay.push({ _entryType:'series_folder', seriesKey:sKey, name:group.name, category:group.category, logo:group.logo, rating:group.rating, added:group.added, count:group.isXtreamSeries?'Completa':`${group.episodes.length} caps.` });
            continue;
          }
        }
        finalDisplay.push(it);
      }
      finalDisplay.sort((a,b)=>{
        switch(sort){
          case 'added-desc': return (Number(b.added)||0)-(Number(a.added)||0);
          case 'added-asc': return (Number(a.added)||0)-(Number(b.added)||0);
          case 'name-asc': return naturalCollator.compare(a.name||'',b.name||'');
          case 'rating-desc': return (Number(b.rating)||0)-(Number(a.rating)||0);
        }
        return 0;
      });
      displayList=finalDisplay;
    }
    warmUpImageBatch(displayList,0,48);
    calculateVirtualDimensions();
    renderVisibleItems();
    renderChannelList();
    return;
  }

  const folderCounts=new Map();
  const folderTypes=new Map();
  const folderPreviewItems=[];
  for(let i=0;i<matchingItems.length;i++){
    const it=matchingItems[i];
    const c=it.category||'General';
    const prev=folderCounts.get(c)||0;
    folderCounts.set(c,prev+1);
    if(prev===0){ folderTypes.set(c,it.type); if(it.logo) folderPreviewItems.push(it); }
  }
  warmUpImageBatch(folderPreviewItems,0,36);
  const sortedFolders=Array.from(folderCounts.keys()).sort((a,b)=>naturalCollator.compare(a,b));
  displayList=sortedFolders.map(c=>({ _entryType:'folder', name:c, count:folderCounts.get(c), mainType:folderTypes.get(c)||'live' }));
  calculateVirtualDimensions();
  renderVisibleItems();
  renderChannelList();
}

function detectSubfolders(items){
  const subfolders=new Map();
  for(let i=0;i<items.length;i++){
    const it=items[i];
    const name=it.name||'';
    let subfolder=null;
    const pipeMatch=name.match(/^[^|\-–—]+[|\-–—]\s*(.+)$/);
    if(pipeMatch) subfolder=pipeMatch[1].trim().split(/[|\-–—]/)[0].trim();
    const keywordMatch=name.match(/^(HD|FHD|4K|SD|HEVC|VIP|PREMIUM|ESPAÑOL|LATINO|CASTELLANO|INFANTIL|DEPORTES|NOTICIAS|MÚSICA|CINE|SERIES|DOCUMENTALES|ADULTOS)\s*[:\-–—]?\s*(.*)/i);
    if(keywordMatch && !subfolder) subfolder=keywordMatch[1].toUpperCase();
    const countryMatch=name.match(/\((COL|MEX|USA|ARG|CHI|PER|ESP|VEN|ECU|BOL|PAR|URU|GUA|HON|NIC|CRC|PAN|DOM|CUB|PRI)\)/i);
    if(countryMatch && !subfolder) subfolder=countryMatch[1].toUpperCase();
    if(subfolder){ const prev=subfolders.get(subfolder)||0; subfolders.set(subfolder,prev+1); }
  }
  return subfolders;
}

function navigateToSubfolder(subfolderName){
  const catSelect=document.getElementById('categoryFilter').value;
  const activeCategory=(catSelect&&catSelect!=='__ALL__')?catSelect:navState.category;
  if(!activeCategory) return;
  const matchingItems=[];
  for(let i=0;i<items.length;i++){
    const it=items[i];
    if(currentSection&&it.type!==currentSection) continue;
    if(it.category!==activeCategory) continue;
    const name=it.name||'';
    let itemSubfolder=null;
    const pipeMatch=name.match(/^[^|\-–—]+[|\-–—]\s*(.+)$/);
    if(pipeMatch) itemSubfolder=pipeMatch[1].trim().split(/[|\-–—]/)[0].trim();
    const keywordMatch=name.match(/^(HD|FHD|4K|SD|HEVC|VIP|PREMIUM|ESPAÑOL|LATINO|CASTELLANO|INFANTIL|DEPORTES|NOTICIAS|MÚSICA|CINE|SERIES|DOCUMENTALES|ADULTOS)\s*[:\-–—]?\s*(.*)/i);
    if(keywordMatch && !itemSubfolder) itemSubfolder=keywordMatch[1].toUpperCase();
    const countryMatch=name.match(/\((COL|MEX|USA|ARG|CHI|PER|ESP|VEN|ECU|BOL|PAR|URU|GUA|HON|NIC|CRC|PAN|DOM|CUB|PRI)\)/i);
    if(countryMatch && !itemSubfolder) itemSubfolder=countryMatch[1].toUpperCase();
    if(itemSubfolder===subfolderName) matchingItems.push(it);
  }
  displayList=matchingItems;
  warmUpImageBatch(displayList,0,48);
  calculateVirtualDimensions();
  renderVisibleItems();
  renderChannelList();
  const navBar=document.getElementById('folderNavBar');
  const crumbs=[];
  const secLabel=currentSection==='vod'?'🎬 Películas':currentSection==='live'?'📺 TV en Vivo':currentSection==='series'?'🎭 Series':'📦 Categorías';
  crumbs.push(`<span class="nav-crumb" onclick="navigateToRoot()">📁 ${secLabel}</span>`);
  crumbs.push(`<span class="nav-sep">›</span>`);
  crumbs.push(`<span class="nav-crumb" onclick="navigateToCategory('${escapeAttr(activeCategory).replace(/'/g,"\\'")}')">📂 ${escapeHTML(activeCategory)}</span>`);
  crumbs.push(`<span class="nav-sep">›</span>`);
  crumbs.push(`<span class="nav-crumb current">📁 ${escapeHTML(subfolderName)}</span>`);
  navBar.innerHTML=crumbs.join('');
  navBar.classList.add('show');
}

function renderVisibleItems(){
  const grid=document.getElementById('grid'); 
  const empty=document.getElementById('emptyMsg'); 
  const info=document.getElementById('renderInfo');
  if(!grid) return;
  if(displayList.length===0){ 
    grid.innerHTML=''; grid.style.minHeight='0'; grid.style.paddingTop='0'; grid.style.paddingBottom='0'; 
    if(empty) empty.style.display='block'; if(info) info.textContent=''; return; 
  }
  if(empty) empty.style.display='none';
  const {cols,itemHeight,viewportHeight,bufferRows}=virtualScrollState;
  const scrollTop=window.scrollY||document.documentElement.scrollTop; 
  const gridRect=grid.getBoundingClientRect(); 
  const gridTop=gridRect.top+scrollTop;
  const visibleTop=Math.max(0,scrollTop-gridTop-(bufferRows*itemHeight)); 
  const visibleBottom=scrollTop+viewportHeight-gridTop+(bufferRows*itemHeight);
  const firstRow=Math.max(0,Math.floor(visibleTop/itemHeight)); 
  const lastRow=Math.min(Math.ceil(displayList.length/cols),Math.ceil(visibleBottom/itemHeight));
  const firstIndex=firstRow*cols; 
  const lastIndex=Math.min(displayList.length,lastRow*cols);
  const totalRows=Math.ceil(displayList.length/cols); 
  const totalHeight=totalRows*itemHeight;
  grid.style.minHeight=totalHeight+'px'; 
  grid.style.paddingTop=(firstRow*itemHeight)+'px'; 
  grid.style.paddingBottom=Math.max(0,(totalRows-lastRow)*itemHeight)+'px';
  const fragment=document.createDocumentFragment(); 
  const visibleItems=displayList.slice(firstIndex,lastIndex);
  for(let i=0;i<visibleItems.length;i++) fragment.appendChild(createCardElement(visibleItems[i]));
  grid.innerHTML=''; grid.appendChild(fragment); 
  warmUpImageBatch(displayList,lastIndex,cols*6);
  if(info) info.textContent=`Mostrando ${visibleItems.length} de ${displayList.length.toLocaleString()} elementos`;
}
function handleImgError(imgEl,url){ brokenLogoCache.add(url); imgEl.classList.add('error'); }
function buildInstantImgTag(logoUrl){ if(!logoUrl||!logoUrl.startsWith('http')||brokenLogoCache.has(logoUrl)) return ''; const safeUrl=escapeAttr(logoUrl); return `<img src="${safeUrl}" alt="" loading="eager" decoding="async" fetchpriority="high" referrerpolicy="no-referrer" onerror="handleImgError(this,'${safeUrl.replace(/'/g,"\\'")}')">`; }
function createCardElement(entry){
  if(entry._entryType==='folder'){ 
    const card=document.createElement('div'); 
    card.className='card is-folder'; 
    card.onclick=()=>navigateToCategory(entry.name); 
    const icon=entry.mainType==='vod'?'🎬':entry.mainType==='series'?'🎭':'📺'; 
    const count = (entry.count !== undefined && entry.count !== null) ? Number(entry.count) : 0;
    card.innerHTML=`<div class="img-wrap"><div class="fallback"><div class="folder-icon">📁</div><div>${escapeHTML(entry.name)}</div></div><div class="type-badge">${icon} CARPETA</div><div class="rating">📊 ${count.toLocaleString()}</div></div><div class="info"><div class="name">${escapeHTML(entry.name)}</div><div class="category">${count.toLocaleString()} elementos</div></div>`; 
    return card; 
  }
  if(entry._entryType==='series_folder'){ 
    const card=document.createElement('div'); 
    card.className='card'; 
    card.onclick=()=>navigateToSeries(entry.seriesKey); 
    const imgHtml=buildInstantImgTag(entry.logo); 
    const count = entry.count || '0';
    card.innerHTML=`<div class="img-wrap">${imgHtml}<div class="fallback"><div class="folder-icon">🎭</div><div>${escapeHTML(entry.name)}</div></div><div class="type-badge">SERIE · 📊 ${escapeHTML(String(count))}</div></div><div class="info"><div class="name">📂 ${escapeHTML(entry.name)}</div><div class="category">${escapeHTML(entry.category||'Series')}</div></div>`; 
    return card; 
  }
  if(entry._entryType==='season_folder'){ 
    const card=document.createElement('div'); 
    card.className='card is-folder'; 
    card.onclick=()=>navigateToSeason(entry.seasonNum); 
    const imgHtml=buildInstantImgTag(entry.logo);
    const count = (entry.count !== undefined && entry.count !== null) ? Number(entry.count) : 0;
    card.innerHTML=`<div class="img-wrap">${imgHtml}<div class="fallback"><div class="folder-icon">💿</div><div>${escapeHTML(entry.name)}</div></div><div class="type-badge">TEMPORADA ${entry.seasonNum}</div></div><div class="info"><div class="name">📂 ${escapeHTML(entry.name)}</div><div class="category">📊 ${count.toLocaleString()} capítulos</div></div>`; 
    return card; 
  }
  const item=entry; 
  const realIdx=item._idx; 
  const rn=parseFloat(item.rating); 
  const ratingDisplay=(isNaN(rn)||rn<=0)?'':rn.toFixed(1); 
  const isLive=item.type==='live';
  const card=document.createElement('div'); 
  card.className=`card ${isLive?'is-live':''}`; 
  card.dataset.idx=realIdx; 
  card.onclick=()=>openModal(realIdx);
  const imgHtml=buildInstantImgTag(item.logo); 
  const badgeLabel=item.type==='vod'?'VOD':item.type==='live'?'LIVE':(item.seasonNum?`S${String(item.seasonNum).padStart(2,'0')}E${String(item.episodeNum||1).padStart(2,'0')}`:'SERIE');
  card.innerHTML=`<div class="img-wrap">${imgHtml}<div class="fallback">${escapeHTML(item.name)}</div><div class="type-badge">${badgeLabel}</div>${ratingDisplay&&!isLive?`<div class="rating">⭐ ${ratingDisplay}</div>`:''}${isLive?'<div class="live-indicator">LIVE</div>':''}<button class="copy-btn" onclick="copyFromCard(event,${realIdx})" title="Copiar URL">⛓️‍💥</button></div><div class="info"><div class="name">${escapeHTML(item.name)}</div><div class="category">${escapeHTML(item.category||'General')}</div></div>`;
  return card;
}
let scrollRAF=null, resizeRAF=null;
window.addEventListener('scroll',()=>{ if(scrollRAF) return; scrollRAF=requestAnimationFrame(()=>{ if(document.getElementById('viewContent').style.display!=='none' && currentSection!=='epg') renderVisibleItems(); scrollRAF=null; }); },{passive:true});
window.addEventListener('resize',()=>{ if(resizeRAF) clearTimeout(resizeRAF); resizeRAF=setTimeout(()=>{ if(document.getElementById('viewContent').style.display!=='none' && currentSection!=='epg'){ calculateVirtualDimensions(); renderVisibleItems(); } },150); });
['searchInput','categoryFilter','sortBy'].forEach(id=>{
  const el=document.getElementById(id);
  if(id==='searchInput') el.addEventListener('input',()=>{ clearTimeout(searchDebounce); searchDebounce=setTimeout(applyFilters,160); });
  else if(id==='categoryFilter') el.addEventListener('change',()=>{ const val=el.value; if(!val||val==='__ALL__'){ navState.category=null; navState.seriesKey=null; navState.season=null; } else { navState.category=val; navState.seriesKey=null; navState.season=null; } applyFilters(); });
  else el.addEventListener('change',applyFilters);
});

function formatEpgTime(raw){ if(!raw) return '—'; const m=String(raw).match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})/); if(!m) return raw; const d=new Date(Date.UTC(Number(m[1]),Number(m[2])-1,Number(m[3]),Number(m[4]),Number(m[5]),Number(m[6]))); return d.toLocaleString(); }
function renderEPG(){
  const epgGrid=document.getElementById('epgGrid');
  if(epgChannels.length===0){ epgGrid.innerHTML='<div class="empty"><div class="icon">📋</div><p>No hay datos EPG.</p></div>'; return; }
  let html=''; const channels=epgChannels.filter(c=>c._epgType==='channel'); const programmes=epgChannels.filter(c=>c._epgType==='programme');
  if(channels.length>0){ html+=`<div style="margin-bottom:12px;font-size:.85rem;color:var(--muted)">📺 Canales: <strong>${channels.length}</strong></div>`; channels.forEach(ch=>{ html+=`<div class="epg-entry"><span class="epg-time">${escapeHTML(ch.id||'—')}</span><span class="epg-channel">${escapeHTML(ch.name)}</span><span class="epg-program">${escapeHTML(ch.category||'')}</span></div>`; }); }
  if(programmes.length>0){ html+=`<div style="margin:16px 0 12px;font-size:.85rem;color:var(--muted)">🕐 Programas: <strong>${programmes.length}</strong></div>`; programmes.forEach(prog=>{ html+=`<div class="epg-entry"><span class="epg-time">${escapeHTML(formatEpgTime(prog.start))}</span><span class="epg-channel">${escapeHTML(prog.title)}</span><span class="epg-program">${escapeHTML(prog.desc||prog.channel||'')}</span></div>`; }); }
  if(!channels.length&&!programmes.length) html='<div class="empty"><div class="icon">📋</div><p>No hay datos EPG.</p></div>';
  epgGrid.innerHTML=html;
}

function loadFavorites(){ try{ favorites = JSON.parse(localStorage.getItem('iptv_favorites')||'[]'); }catch(e){ favorites=[]; } }
function saveFavorites(){ localStorage.setItem('iptv_favorites', JSON.stringify(favorites)); }
function toggleFavorite(item){
  if(!item || !item.url) return;
  const idx = favorites.findIndex(f=>f.url===item.url);
  if(idx>=0){ favorites.splice(idx,1); showToast('💔 Eliminado de favoritos'); }
  else { favorites.push({name:item.name, url:item.url, category:item.category, type:item.type, logo:item.logo}); showToast('❤️ Agregado a favoritos'); }
  saveFavorites(); renderChannelList();
}
function isFavorite(item){ return item && item.url && favorites.some(f=>f.url===item.url); }

function cleanupInlinePlayer(){
  if(inlineBufferWatchdog){ clearInterval(inlineBufferWatchdog); inlineBufferWatchdog=null; }
  if(inlineHls){ try{ inlineHls.destroy(); }catch(e){} inlineHls=null; }
  if(inlineMpegts){ try{ inlineMpegts.destroy(); }catch(e){} inlineMpegts=null; }
  if(inlineDash){ try{ inlineDash.reset(); }catch(e){} inlineDash=null; }
  const video = document.getElementById('inlineVideoPlayer');
  if(!video) return;
  video.pause();
  video.onloadedmetadata=null; video.oncanplay=null; video.onplaying=null;
  video.onwaiting=null; video.onstalled=null; video.onerror=null;
  video.removeAttribute('src'); video.innerHTML=''; video.load();
  video.muted=true;
}
function showInlineError(msg){
  document.getElementById('inlineErrorMsg').textContent=msg;
  document.getElementById('inlinePlayerError').classList.add('show');
  document.getElementById('inlinePlayerLoading').classList.remove('show');
  updateInlineStatus('error','Error');
}
function hideInlineError(){ document.getElementById('inlinePlayerError').classList.remove('show'); }
function showInlineLoading(label='Conectando...'){
  document.getElementById('inlinePlayerLoading').classList.add('show');
  hideInlineError(); updateInlineStatus('connecting',label);
}
function hideInlineLoading(){ document.getElementById('inlinePlayerLoading').classList.remove('show'); }
function updateInlineStatus(state,text){
  const s=document.getElementById('inlinePlayerStatus');
  const d=document.getElementById('inlineStatusDot');
  const t=document.getElementById('inlineStatusText');
  if(!s||!d||!t) return;
  s.style.display='flex'; d.className='dot '+state; t.textContent=text;
}

function minimizeInlinePlayer(){
  const player = document.getElementById('inlinePlayer');
  if(!player) return;
  inlineMinimized = !inlineMinimized;
  player.classList.toggle('minimized', inlineMinimized);
  showToast(inlineMinimized ? '📉 Reproductor minimizado' : '📈 Reproductor restaurado');
}
function rotateInlinePlayer(){
  inlineRotation = (inlineRotation + 90) % 360;
  const videoContainer = document.getElementById('inlinePlayerVideo');
  if(!videoContainer) return;
  videoContainer.classList.remove('rotated-90','rotated-180','rotated-270');
  if(inlineRotation === 90) videoContainer.classList.add('rotated-90');
  else if(inlineRotation === 180) videoContainer.classList.add('rotated-180');
  else if(inlineRotation === 270) videoContainer.classList.add('rotated-270');
  const video = document.getElementById('inlineVideoPlayer');
  if(video){
    if(inlineRotation === 90 || inlineRotation === 270){
      video.style.transform = `rotate(${inlineRotation}deg)`;
    } else if(inlineRotation === 180){
      video.style.transform = `rotate(180deg)`;
    } else {
      video.style.transform = '';
    }
  }
  showToast(`🔄 Rotación: ${inlineRotation}°`);
}
function toggleInlineFullscreen(){
  const player = document.getElementById('inlinePlayer');
  const video = document.getElementById('inlineVideoPlayer');
  const target = player || video;
  if(!target) return;
  const isFullscreen = document.fullscreenElement || document.webkitFullscreenElement || document.msFullscreenElement;
  if(!isFullscreen){
    const req = target.requestFullscreen || target.webkitRequestFullscreen || target.msRequestFullscreen;
    if(req) Promise.resolve(req.call(target)).catch(()=>{});
  } else {
    const exit = document.exitFullscreen || document.webkitExitFullscreen || document.msExitFullscreen;
    if(exit) Promise.resolve(exit.call(document)).catch(()=>{});
  }
}

function playInlineStream(item, startIndex=0){
  if(!item||!item.url){ showInlineError('Sin URL'); return; }
  cleanupInlinePlayer();
  inlineCurrentItem = item;
  inlineCurrentEngineIndex = startIndex;
  inlineRotation = 0;
  inlineMinimized = false;
  const player = document.getElementById('inlinePlayer');
  if(player) player.classList.remove('minimized');
  const videoContainer = document.getElementById('inlinePlayerVideo');
  if(videoContainer) videoContainer.classList.remove('rotated-90','rotated-180','rotated-270');
  const video = document.getElementById('inlineVideoPlayer');
  if(video) video.style.transform = '';
  
  document.getElementById('inlinePlayerTitle').textContent = item.name || 'Reproduciendo';
  document.getElementById('inlinePlayer').style.display='block';
  document.querySelectorAll('.channel-item').forEach(el=>{
    el.classList.toggle('active', el.dataset.url===item.url);
  });
  document.getElementById('inlinePlayer').scrollIntoView({behavior:'smooth', block:'start'});
  const plan = buildPlaybackPlan(item);
  if(startIndex >= plan.length) startIndex = 0;
  const step = plan[startIndex];
  if(step.engine==='external'){ cleanupInlinePlayer(); showInlineError('Formato no fiable. Usa Modal o VLC.'); return; }
  showInlineLoading(`Cargando (${step.label})...`);
  const targetUrl = step.useProxy ? wrapStreamProxy(step.url) : step.url;
  const advanceToNextEngine = (reason)=>{
    console.warn(`Inline [${step.label}]: ${reason}`);
    if(inlineCurrentEngineIndex+1 < plan.length) playInlineStream(item, inlineCurrentEngineIndex+1);
    else showInlineError('No se pudo reproducir. Prueba el botón Modal.');
  };
  if(step.engine==='native'){
    const ext = getUrlExtension(targetUrl);
    const mime = mimeForExt(ext);
    if(mime && !video.canPlayType(mime) && !['m3u8','mpd','ts','m2ts','mts','flv'].includes(ext)){ advanceToNextEngine('Códec no soportado'); return; }
  }
  if(step.engine==='hls'){
    if(typeof Hls!=='undefined' && Hls.isSupported()){
      let mediaRecoveries=0, netRecoveries=0;
      const bufferMB = getMaxBufferMB();
      inlineHls = new Hls({
        debug:false, enableWorker:true, lowLatencyMode:false, startFragPrefetch:true,
        backBufferLength:Math.min(120,bufferMB), maxBufferLength:Math.min(90,bufferMB*0.75),
        maxMaxBufferLength:Math.max(600,bufferMB*5), maxBufferSize:bufferMB*1000*1000,
        maxBufferHole:1.0, highBufferWatchdogPeriod:2, nudgeOffset:0.25, nudgeMaxRetry:10,
        liveSyncDurationCount:4, liveMaxLatencyDurationCount:15, maxLiveSyncPlaybackRate:1.05,
        abrEwmaDefaultEstimate:2500000, startLevel:-1,
        manifestLoadingTimeOut:12000, manifestLoadingMaxRetry:4, manifestLoadingRetryDelay:800,
        levelLoadingTimeOut:12000, levelLoadingMaxRetry:4,
        fragLoadingTimeOut:20000, fragLoadingMaxRetry:6, fragLoadingRetryDelay:800,
        xhrSetup:function(xhr,u){ xhr.withCredentials=false; if(step.useProxy && !u.includes('corsproxy.io')) xhr.open('GET', wrapStreamProxy(u), true); }
      });
      inlineHls.loadSource(targetUrl); inlineHls.attachMedia(video);
      inlineHls.on(Hls.Events.MANIFEST_PARSED, function(){ startInlineVideoPlayback(video, `En vivo · ${step.label}`); });
      inlineHls.on(Hls.Events.ERROR, function(event,data){
        if(!data.fatal){ if(data.details===Hls.ErrorDetails.BUFFER_STALLED_ERROR) inlineHls.startLoad(); return; }
        if(data.type===Hls.ErrorTypes.MEDIA_ERROR && mediaRecoveries<3){ mediaRecoveries++; if(mediaRecoveries===2) inlineHls.swapAudioCodec(); inlineHls.recoverMediaError(); return; }
        if(data.type===Hls.ErrorTypes.NETWORK_ERROR && netRecoveries<2){ netRecoveries++; setTimeout(()=>{ if(inlineHls) inlineHls.startLoad(); }, 600); return; }
        advanceToNextEngine(data.details||'HLS Fatal');
      });
      return;
    } else if(video.canPlayType('application/vnd.apple.mpegurl')){ step.engine='native'; }
    else { advanceToNextEngine('HLS no soportado'); return; }
  }
  if(step.engine==='mpegts' || step.engine==='flv' || step.engine==='mpegts_vod'){
    if(typeof mpegts!=='undefined' && mpegts.isSupported()){
      const isFlv = step.engine==='flv'; const isLive = step.engine!=='mpegts_vod';
      let hasStartedPlaying = false;
      const failTimer = setTimeout(()=>{ if(!hasStartedPlaying) advanceToNextEngine('Timeout MPEG-TS'); }, 10500);
      try{
        inlineMpegts = mpegts.createPlayer({ type:isFlv?'flv':'mpegts', url:targetUrl, isLive:isLive, cors:true, hasAudio:true, hasVideo:true }, { enableWorker:true, enableStashBuffer:true, stashInitialSize:isLive?(1536*1024):(2048*1024), autoCleanupSourceBuffer:true, autoCleanupMaxBackwardDuration:120, autoCleanupMinBackwardDuration:60, liveBufferLatencyChasing:true, liveBufferLatencyMaxLatency:8.0, liveBufferLatencyMinRemain:2.5, fixAudioTimestampGap:true, lazyLoad:!isLive, lazyLoadMaxDuration:5*60, lazyLoadRecoverDuration:60, seekType:'range' });
        inlineMpegts.attachMediaElement(video); inlineMpegts.load();
        video.onloadedmetadata = ()=>{ hasStartedPlaying=true; clearTimeout(failTimer); startInlineVideoPlayback(video, `Stream · ${step.label}`); };
        inlineMpegts.on(mpegts.Events.ERROR, function(errType,errDetail){ clearTimeout(failTimer); if(!hasStartedPlaying) advanceToNextEngine(`${errType}: ${errDetail}`); });
        return;
      }catch(err){ clearTimeout(failTimer); advanceToNextEngine(err.message); return; }
    } else { advanceToNextEngine('MPEG-TS no soportado'); return; }
  }
  if(step.engine==='dash'){
    if(typeof dashjs!=='undefined'){
      try{
        inlineDash = dashjs.MediaPlayer().create();
        inlineDash.updateSettings({ streaming:{ buffer:{ fastSwitchEnabled:true, bufferTimeAtTopQuality:60, bufferTimeAtTopQualityLongForm:120, stableBufferTime:30 } } });
        inlineDash.initialize(video, targetUrl, true);
        inlineDash.on(dashjs.MediaPlayer.events.STREAM_INITIALIZED, function(){ startInlineVideoPlayback(video, 'Reproduciendo DASH'); });
        inlineDash.on(dashjs.MediaPlayer.events.ERROR, function(){ advanceToNextEngine('DASH Error'); });
        return;
      }catch(e){ advanceToNextEngine(e.message); return; }
    }
  }
  let loadedMeta = false;
  const nativeTimeout = setTimeout(()=>{ if(!loadedMeta && video.readyState===0) advanceToNextEngine('Timeout carga nativa'); }, 11000);
  video.preload='auto';
  video.onloadedmetadata = ()=>{ loadedMeta=true; clearTimeout(nativeTimeout); startInlineVideoPlayback(video, `Reproduciendo · ${step.label}`); };
  video.onerror = ()=>{
    clearTimeout(nativeTimeout);
    if(!video.dataset.triedMp4Mime && /\.mkv(\?|$)/i.test(targetUrl)){ video.dataset.triedMp4Mime='1'; video.removeAttribute('src'); video.innerHTML=`<source src="${escapeAttr(targetUrl)}" type="video/mp4"><source src="${escapeAttr(targetUrl)}" type="video/webm">`; video.load(); return; }
    delete video.dataset.triedMp4Mime; advanceToNextEngine('Error de decodificación o bloqueo CORS');
  };
  delete video.dataset.triedMp4Mime; video.src = targetUrl; video.load();
}
function startInlineVideoPlayback(video, statusLabel){
  video.muted = true; video.volume = 1.0;
  if(inlineBufferWatchdog) clearInterval(inlineBufferWatchdog);
  let lastTime=-1, stuckTicks=0;
  inlineBufferWatchdog = setInterval(()=>{
    if(!video||video.paused||video.ended) return;
    const ct = video.currentTime;
    if(Math.abs(ct-lastTime)<0.01){
      stuckTicks++;
      if(stuckTicks>=2 && video.buffered && video.buffered.length>0){
        for(let i=0;i<video.buffered.length;i++){
          const start=video.buffered.start(i), end=video.buffered.end(i);
          if(start>ct && start-ct<=3.0){ video.currentTime=start+0.05; stuckTicks=0; break; }
          else if(ct>=start && ct<end-0.3){ video.play().catch(()=>{}); break; }
        }
      }
      if(stuckTicks>=3 && inlineHls) inlineHls.startLoad();
    } else { if(stuckTicks>0){ hideInlineLoading(); updateInlineStatus('playing',statusLabel); } stuckTicks=0; lastTime=ct; }
  }, 1200);
  video.onplaying = ()=>{ hideInlineLoading(); updateInlineStatus('playing', statusLabel); };
  video.onwaiting = ()=> showInlineLoading('Estabilizando buffer...');
  video.onstalled = ()=>{ if(inlineHls) inlineHls.startLoad(); if(video.paused && !video.ended) video.play().catch(()=>{}); };
  video.oncanplay = ()=>{ hideInlineLoading(); };
  video.play().then(()=>{ hideInlineLoading(); updateInlineStatus('playing', statusLabel); }).catch(()=>{ hideInlineLoading(); updateInlineStatus('playing', 'Listo (pulsa Play)'); });
}
function retryInlinePlayback(){ if(!inlineCurrentItem) return; const plan = buildPlaybackPlan(inlineCurrentItem); playInlineStream(inlineCurrentItem, (inlineCurrentEngineIndex+1)%plan.length); }
function openModalFromInline(){
  if(!inlineCurrentItem) return;
  const idx = items.findIndex(it=>it.url===inlineCurrentItem.url);
  if(idx>=0) openModal(idx);
  else { cleanupInlinePlayer(); currentPlaybackItem = inlineCurrentItem; currentEngineIndex = 0; updateModalMeta(inlineCurrentItem); document.getElementById('modal').classList.add('open'); document.body.style.overflow='hidden'; playStream(inlineCurrentItem, 0); }
}

function renderChannelList(){
  const list = document.getElementById('channelList');
  if(!list) return;
  let filtered = [...displayList];
  if(currentFilter === 'favorites'){ filtered = filtered.filter(item => item._entryType !== 'folder' && item._entryType !== 'subfolder' && item._entryType !== 'series_folder' && item._entryType !== 'season_folder' && isFavorite(item)); }
  if(inlineSearchQuery){
    const q = inlineSearchQuery.toLowerCase();
    filtered = filtered.filter(item => {
      if(item._entryType === 'folder' || item._entryType === 'subfolder') return true;
      const name = (item.name||'').toLowerCase();
      const cat = (item.category||'').toLowerCase();
      return name.includes(q) || cat.includes(q);
    });
  }
  if(filtered.length === 0){ list.innerHTML = '<div class="empty"><div class="icon">🔎</div><p>No se encontraron canales</p></div>'; return; }
  let html = '';
  let itemCounter = 0;
  for(let i=0; i<filtered.length; i++){
    const item = filtered[i];
    const itemCount = (item.count !== undefined && item.count !== null) ? item.count : 0;
    
    if(item._entryType === 'folder'){
      const icon = item.mainType === 'vod' ? '🎬' : item.mainType === 'series' ? '🎭' : '📺';
      html += `<div class="folder-item" onclick="navigateToCategory('${escapeAttr(item.name).replace(/'/g,"\\'")}')">
        <div class="folder-icon-wrap">${icon}</div>
        <div class="folder-info">
          <div class="folder-name">${escapeHTML(item.name)}</div>
          <div class="folder-count">📊 ${Number(itemCount).toLocaleString()} elementos</div>
        </div>
        <svg class="folder-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m9 18 6-6-6-6"/></svg>
      </div>`;
      continue;
    }
    if(item._entryType === 'subfolder'){
      html += `<div class="subfolder-item" onclick="navigateToSubfolder('${escapeAttr(item.name).replace(/'/g,"\\'")}')">
        <div class="subfolder-icon-wrap">📁</div>
        <div class="folder-info">
          <div class="subfolder-name">${escapeHTML(item.name)}</div>
          <div class="subfolder-count">📊 ${Number(itemCount).toLocaleString()} elementos</div>
        </div>
        <svg class="folder-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m9 18 6-6-6-6"/></svg>
      </div>`;
      continue;
    }
    if(item._entryType === 'series_folder'){
      const logoHtml = item.logo && item.logo.startsWith('http') ? `<img src="${escapeAttr(item.logo)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'"><div class="fallback-logo" style="display:none">🎭</div>` : `<div class="fallback-logo">🎭</div>`;
      html += `<div class="channel-item" onclick="navigateToSeries('${escapeAttr(item.seriesKey).replace(/'/g,"\\'")}')">
        <div class="channel-number" style="color:#f43f5e">📂</div>
        <div class="channel-logo">${logoHtml}</div>
        <div class="channel-info">
          <div class="channel-name">${escapeHTML(item.name)}</div>
          <div class="channel-category">${escapeHTML(item.category||'Series')} · 📊 ${escapeHTML(String(item.count||'0'))} caps.</div>
        </div>
        <svg class="folder-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m9 18 6-6-6-6"/></svg>
      </div>`;
      continue;
    }
    if(item._entryType === 'season_folder'){
      const logoHtml = item.logo && item.logo.startsWith('http') ? `<img src="${escapeAttr(item.logo)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'"><div class="fallback-logo" style="display:none">💿</div>` : `<div class="fallback-logo">💿</div>`;
      html += `<div class="channel-item" onclick="navigateToSeason(${item.seasonNum})">
        <div class="channel-number" style="color:#f43f5e">💿</div>
        <div class="channel-logo">${logoHtml}</div>
        <div class="channel-info">
          <div class="channel-name">${escapeHTML(item.name)}</div>
          <div class="channel-category">📊 ${Number(itemCount).toLocaleString()} capítulos</div>
        </div>
        <svg class="folder-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m9 18 6-6-6-6"/></svg>
      </div>`;
      continue;
    }
    itemCounter++;
    const num = String(itemCounter).padStart(3,'0');
    const isLive = item.type === 'live';
    const isFav = isFavorite(item);
    const logoHtml = item.logo && item.logo.startsWith('http') ? `<img src="${escapeAttr(item.logo)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'"><div class="fallback-logo" style="display:none">📺</div>` : `<div class="fallback-logo">📺</div>`;
    const isActive = inlineCurrentItem && inlineCurrentItem.url === item.url;
    const urlEscaped = escapeAttr(item.url||'');
    html += `<div class="channel-item ${isActive?'active':''}" data-url="${urlEscaped}" data-idx="${item._idx||i}" onclick="playChannelFromList(${item._idx||i})">
      <div class="channel-number">${num}</div>
      <div class="channel-logo">${logoHtml}</div>
      <div class="channel-info">
        <div class="channel-name">${escapeHTML(item.name||'Sin nombre')}</div>
        <div class="channel-category">${escapeHTML(item.category||'General')}</div>
      </div>
      ${isLive ? '<div class="channel-live-badge">LIVE</div>' : ''}
      <button class="channel-copy-btn" onclick="event.stopPropagation();copyFromChannel(event,'${urlEscaped}')" title="Copiar enlace">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
      </button>
      <button class="channel-fav-btn ${isFav?'active':''}" onclick="event.stopPropagation();toggleFavorite(items[${item._idx||i}])" title="Favorito">
        <svg viewBox="0 0 24 24" fill="${isFav?'currentColor':'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
      </button>
    </div>`;
  }
  list.innerHTML = html;
}
function playChannelFromList(idx){
  const item = items[idx];
  if(!item) return;
  playInlineStream(item, 0);
  pushHistory(item);
}
function setupFilterChips(){
  const chipsContainer = document.getElementById('filterChips');
  if(!chipsContainer) return;
  const catSet = new Set();
  for(let i=0;i<items.length;i++){ if(items[i].category) catSet.add(items[i].category); }
  const cats = Array.from(catSet).sort((a,b)=>naturalCollator.compare(a,b)).slice(0,10);
  let html = '<button class="chip active" data-filter="all">Todos</button>';
  html += '<button class="chip" data-filter="favorites">Favoritos</button>';
  cats.forEach(c=>{ html += `<button class="chip" data-filter="cat:${escapeAttr(c)}">${escapeHTML(c)}</button>`; });
  chipsContainer.innerHTML = html;
  chipsContainer.querySelectorAll('.chip').forEach(chip=>{
    chip.addEventListener('click', ()=>{
      chipsContainer.querySelectorAll('.chip').forEach(c=>c.classList.remove('active'));
      chip.classList.add('active');
      currentFilter = chip.dataset.filter;
      if(currentFilter.startsWith('cat:')){
        const catName = currentFilter.substring(4);
        document.getElementById('categoryFilter').value = catName;
        navState.category = catName;
      } else if(currentFilter === 'favorites'){
        document.getElementById('categoryFilter').value = '';
        navState.category = null;
      } else {
        document.getElementById('categoryFilter').value = '';
        navState.category = null;
      }
      applyFilters();
    });
  });
}

function getMaxBufferMB(){ const input=document.getElementById('bufferSize'); const value=parseFloat(input?input.value:'120'); if(isNaN(value)||value<=0) return 120; return Math.min(Math.max(value,20),500); }
function getUrlExtension(url){ try{ const clean=String(url||'').split(/[?#]/)[0]; const match=clean.match(/\.([A-Za-z0-9]{1,8})$/); return match?match[1].toLowerCase():''; }catch(e){ return ''; } }
function mimeForExt(ext){ switch(ext){ case 'mp4': case 'm4v': case 'f4v': return 'video/mp4'; case 'webm': return 'video/webm'; case 'ogv': case 'ogg': case 'oga': return 'video/ogg'; case 'mov': case 'qt': return 'video/quicktime'; case 'mkv': return 'video/x-matroska'; case 'avi': case 'divx': case 'xvid': return 'video/x-msvideo'; case 'wmv': return 'video/x-ms-wmv'; case 'asf': return 'video/x-ms-asf'; case 'mpg': case 'mpeg': case 'mpe': case 'vob': return 'video/mpeg'; case 'ts': case 'm2ts': case 'mts': return 'video/mp2t'; case '3gp': return 'video/3gpp'; case '3g2': return 'video/3gpp2'; case 'flv': return 'video/x-flv'; case 'rm': case 'rmvb': return 'application/vnd.rn-realmedia'; case 'mp3': return 'audio/mpeg'; case 'aac': case 'm4a': case 'm4b': return 'audio/mp4'; case 'wma': return 'audio/x-ms-wma'; case 'opus': return 'audio/ogg; codecs=opus'; case 'flac': return 'audio/flac'; case 'wav': case 'wave': return 'audio/wav'; case 'alac': return 'audio/alac'; case 'aiff': case 'aif': return 'audio/aiff'; case 'ape': return 'audio/ape'; case 'midi': case 'mid': return 'audio/midi'; case 'ac3': return 'audio/ac3'; case 'eac3': return 'audio/eac3'; case 'dts': return 'audio/dts'; case 'ra': case 'ram': case 'rm': return 'audio/x-realaudio'; case '3ga': return 'audio/3gpp'; default: return ''; } }
function canNativePlayUrl(url){ try{ const ext=getUrlExtension(url); const mime=mimeForExt(ext); if(!mime) return true; const probe=document.createElement('video'); return !!probe.canPlayType(mime); }catch(e){ return false; } }
function isSubtitleUrl(url){ return SUBTITLE_EXTS.has(getUrlExtension(url)); }
function resolveRelativeUrl(relative, base){ try{ return new URL(relative, base).href; }catch(e){ return relative; } }
function pad2(n){ return String(n).padStart(2,'0'); } function pad3(n){ return String(n).padStart(3,'0'); }
function secondsToVttTime(totalSeconds){ let h=Math.floor(totalSeconds/3600), m=Math.floor((totalSeconds%3600)/60), s=Math.floor(totalSeconds%60), ms=Math.round((totalSeconds-Math.floor(totalSeconds))*1000); if(ms===1000){ms=0;s++;if(s===60){s=0;m++;if(m===60){m=0;h++;}}} return `${pad2(h)}:${pad2(m)}:${pad2(s)}.${pad3(ms)}`; }
function convertSRTToVTT(srt){ const n=String(srt||'').replace(/\r\n/g,'\n').replace(/\r/g,'\n').trim(); if(n.startsWith('WEBVTT')) return n; return 'WEBVTT\n\n'+n.replace(/(\d{1,2}):(\d{2}):(\d{2}),(\d{3})/g,(f,h,m,s,ms)=>`${pad2(h)}:${pad2(m)}:${pad2(s)}.${pad3(ms)}`); }
function assTimeToVtt(time){ const match=String(time||'').match(/(\d+):(\d{2}):(\d{2})[.,](\d{2,3})/); if(!match) return '00:00:00.000'; const h=Number(match[1]),m=Number(match[2]),s=Number(match[3]),frac=match[4],ms=frac.length===2?Number(frac)*10:Number(frac); return `${String(h).padStart(2,'0')}:${pad2(m)}:${pad2(s)}.${pad3(ms)}`; }
function cleanAssText(text){ return String(text||'').replace(/\{[^}]*\}/g,'').replace(/\\N/gi,'\n').replace(/\\h/gi,' ').replace(/\\[BDI]/gi,'').trim(); }
function convertASSToVTT(ass){ const lines=String(ass||'').split(/\r?\n/); let inEvents=false, format=[]; const cues=[]; for(const rawLine of lines){ const line=rawLine.trim(); if(line==='[Events]'){inEvents=true;continue;} if(!inEvents) continue; if(line.startsWith('Format:')){ format=line.substring(7).split(',').map(x=>x.trim()); continue; } if(line.startsWith('Dialogue:')||line.startsWith('Comment:')){ const isComment=line.startsWith('Comment:'); const rest=line.substring(line.indexOf(':')+1); const parts=rest.split(',',Math.max(format.length-1,0)); const gi=name=>format.indexOf(name); const start=parts[gi('Start')]||'0:00:00.00'; const end=parts[gi('End')]||'0:00:00.00'; const ti=gi('Text'); const text=ti>=0?parts.slice(ti).join(','):''; if(isComment) continue; const clean=cleanAssText(text); if(!clean) continue; cues.push({start:assTimeToVtt(start),end:assTimeToVtt(end),text:clean}); } } if(cues.length===0) return 'WEBVTT\n\n'; return 'WEBVTT\n\n'+cues.map(c=>`${c.start} --> ${c.end}\n${c.text}`).join('\n\n'); }
function convertSUBToVTT(sub){ const lines=String(sub||'').split(/\r?\n/); const cues=[]; for(const rawLine of lines){ const line=rawLine.trim(); if(!line) continue; const micro=line.match(/^\{(\d+)\}\{(\d+)\}(.*)$/); if(micro){ const sr=Number(micro[1]),er=Number(micro[2]); const text=micro[3].replace(/\{[^}]*\}/g,'').trim(); if(!text) continue; const sms=sr>100000?sr:sr*40, ems=er>100000?er:er*40; cues.push({start:secondsToVttTime(sms/1000),end:secondsToVttTime(ems/1000),text}); continue; } const sv=line.match(/^\[(\d{2}):(\d{2}):(\d{2})[:.](\d{2,3})\]\s*(.*)$/); if(sv){ const h=Number(sv[1]),m=Number(sv[2]),s=Number(sv[3]),frac=sv[4],ms=frac.length===2?Number(frac)*10:Number(frac); const text=sv[5].trim(); if(!text) continue; const tot=h*3600+m*60+s+(ms/1000); cues.push({start:secondsToVttTime(tot),end:secondsToVttTime(tot+3),text}); } } if(cues.length>0) return 'WEBVTT\n\n'+cues.map(c=>`${c.start} --> ${c.end}\n${c.text}`).join('\n\n'); return convertSRTToVTT(sub); }
function convertSubtitleText(text, ext){ const c=String(text||'').trim(); if(!c) return 'WEBVTT\n\n'; if(c.startsWith('WEBVTT')) return c; if(ext==='srt'||/-->/.test(c)) return convertSRTToVTT(c); if(ext==='ass'||ext==='ssa'||c.includes('[Script Info]')||c.includes('[V4+ Styles]')||c.includes('[Events]')) return convertASSToVTT(c); if(ext==='sub'||/^\{\d+\}\{\d+\}/m.test(c)||/^\[\d{2}:\d{2}:\d{2}[:.]\d{2,3}\]/m.test(c)) return convertSUBToVTT(c); return convertSRTToVTT(c); }
function removeCustomTracks(){ customTrackElements.forEach(t=>{ if(t&&t.parentElement) t.parentElement.removeChild(t); }); customTrackElements=[]; subtitleObjectUrls.forEach(u=>{ try{ URL.revokeObjectURL(u); }catch(e){} }); subtitleObjectUrls=[]; }
function addSubtitleTrack(vttText,label,isRestoring=false){ if(!isRestoring) activeSubtitleData={vttText,label:label||'Subtítulo'}; removeCustomTracks(); const video=document.getElementById('videoPlayer'); if(!video) return; const blob=new Blob([vttText],{type:'text/vtt;charset=utf-8'}); const url=URL.createObjectURL(blob); subtitleObjectUrls.push(url); const track=document.createElement('track'); track.kind='subtitles'; track.label=label||'Subtítulo'; track.srclang='es'; track.src=url; track.default=true; video.appendChild(track); customTrackElements.push(track); setTimeout(()=>{ refreshSubtitleTracks(); if(video.textTracks&&video.textTracks.length>0){ const last=video.textTracks[video.textTracks.length-1]; try{ last.mode='showing'; }catch(e){} } },50); }
function applyStoredSubtitle(){ if(activeSubtitleData&&customTrackElements.length===0) addSubtitleTrack(activeSubtitleData.vttText,activeSubtitleData.label,true); }
async function loadSubtitleFromUrl(url){ try{ showPlayerLoading('Cargando subtítulo...'); const { text }=await fastFetchText(url,15000); const ext=getUrlExtension(url); const vtt=convertSubtitleText(text,ext); const label=(url.split('/').pop()||'').split('?')[0]||'Subtítulo externo'; addSubtitleTrack(vtt,label); showToast('📄 Subtítulo cargado'); hidePlayerLoading(); }catch(err){ showPlayerError('No se pudo cargar el subtítulo: '+(err.message||'Error')); } }
function loadSubtitleFile(input){ const file=input&&input.files&&input.files[0]; if(!file) return; const reader=new FileReader(); reader.onload=ev=>{ try{ const text=String(ev.target.result||''); const ext=getUrlExtension(file.name); addSubtitleTrack(convertSubtitleText(text,ext),file.name); showToast('📄 Subtítulo local cargado'); }catch(err){ showPlayerError('Error al procesar el subtítulo: '+err.message); } }; reader.readAsText(file,'utf-8'); input.value=''; }
function refreshSubtitleTracks(){ const select=document.getElementById('subtitleTrackSelect'); const video=document.getElementById('videoPlayer'); if(!select||!video) return; const tracks=video.textTracks; let html='<option value="-1">Desactivados</option>'; for(let i=0;i<tracks.length;i++){ const t=tracks[i]; if(t.kind!=='subtitles'&&t.kind!=='captions') continue; const label=t.label||`Subtítulo ${i+1}`; const sel=t.mode==='showing'?'selected':''; html+=`<option value="${i}" ${sel}>${escapeHTML(label)}</option>`; } select.innerHTML=html; }
function changeSubtitleTrack(value){ const video=document.getElementById('videoPlayer'); if(!video) return; const index=parseInt(value,10); const tracks=video.textTracks; for(let i=0;i<tracks.length;i++){ try{ tracks[i].mode=(i===index)?'showing':'disabled'; }catch(e){} } showToast(index>=0?'📄 Subtítulo activado':'📄 Subtítulos desactivados'); }
function parseM3UPlaylist(text,baseUrl){ const lines=String(text||'').split(/\r?\n/); const tracks=[]; let current=null,idCounter=0; for(let i=0;i<lines.length;i++){ const line=lines[i].trim(); if(!line) continue; if(line.startsWith('#EXTINF')){ const attrs={}; ATTR_REGEX.lastIndex=0; let m; while((m=ATTR_REGEX.exec(line))!==null) attrs[m[1].toLowerCase()]=m[2]; const ci=line.lastIndexOf(','); const title=ci>=0?line.substring(ci+1).trim():''; const dm=line.match(/#EXTINF:\s*(-?\d+(?:\.\d+)?)/); current={ id:String(++idCounter), title:cleanItemName(title||attrs['tvg-name']||'Pista'), duration:dm?Number(dm[1]):-1, logo:optimizeLogoUrl(attrs['tvg-logo']||attrs['logo']||''), category:cleanCategoryName(attrs['group-title']||attrs['tvg-group']||'Lista'), subtitleUrl:attrs['subtitle']||attrs['sub']||'' }; continue; } if(line.startsWith('#EXTGRP')&&current){ current.category=cleanCategoryName(line.substring(7)); continue; } if(line.startsWith('#EXTVLCOPT')){ const sm=line.match(/--sub-file=(.+)/i); if(sm&&current) current.subtitleUrl=resolveRelativeUrl(sm[1].trim(),baseUrl); continue; } if(line.startsWith('#')) continue; const isUrl=/^(https?|rtmp|rtsp|mms|udp|rtp):\/\//i.test(line); const ext=getUrlExtension(line); if(!isUrl&&SUBTITLE_EXTS.has(ext)){ if(current) current.subtitleUrl=resolveRelativeUrl(line,baseUrl); continue; } if(isUrl||line.includes('/')||line.includes('\\')){ const url=resolveRelativeUrl(line,baseUrl); if(!current) current={ id:String(++idCounter), title:extractNameFromUrl(url), duration:-1, logo:'', category:'Lista', subtitleUrl:'' }; current.url=url; current.type=inferType(url,current.title,current.category); tracks.push(current); current=null; } } return tracks; }
function parsePLSPlaylist(text,baseUrl){ const map=new Map(); const fr=/File(\d+)=(.+)/gi, tr=/Title(\d+)=(.+)/gi, lr=/Length(\d+)=(-?\d+)/gi; let m; while((m=fr.exec(text))!==null){ map.set(m[1],{ id:m[1], title:`Pista ${m[1]}`, url:resolveRelativeUrl(m[2].trim(),baseUrl), duration:-1, category:'PLS' }); } while((m=tr.exec(text))!==null){ if(map.has(m[1])) map.get(m[1]).title=cleanItemName(m[2].trim()); } while((m=lr.exec(text))!==null){ if(map.has(m[1])) map.get(m[1]).duration=Number(m[2]); } return Array.from(map.values()).map(t=>({...t, type:inferType(t.url,t.title,t.category)})); }
function parseXmlPlaylist(text,baseUrl){ try{ const parser=new DOMParser(); const doc=parser.parseFromString(text,'text/xml'); if(doc.querySelector('parsererror')) return []; const tracks=[]; let idCounter=0; const tEls=doc.getElementsByTagName('track'); for(let i=0;i<tEls.length;i++){ const te=tEls[i]; const loc=te.getElementsByTagName('location')[0]; const ti=te.getElementsByTagName('title')[0]; const cr=te.getElementsByTagName('creator')[0]; const al=te.getElementsByTagName('album')[0]; const location=loc?loc.textContent.trim():''; if(location){ tracks.push({ id:String(++idCounter), title:cleanItemName((ti?ti.textContent.trim():'')||(cr?cr.textContent.trim():'')||location), url:resolveRelativeUrl(location,baseUrl), category:cleanCategoryName((al?al.textContent.trim():'')||'XSPF'), duration:-1, type:inferType(location,ti?ti.textContent:'',al?al.textContent:'') }); } } if(tracks.length===0){ const mEls=doc.getElementsByTagName('media'); for(let i=0;i<mEls.length;i++){ const src=mEls[i].getAttribute('src'); if(src) tracks.push({ id:String(++idCounter), title:cleanItemName(src.split('/').pop()||'Pista WPL'), url:resolveRelativeUrl(src,baseUrl), category:'WPL', duration:-1, type:inferType(src,'','WPL') }); } } return tracks; }catch(e){ return []; } }
function parsePlaylistText(text,baseUrl){ const t=String(text||'').trim(); const l=t.toLowerCase(); if(l.includes('<?xml')||l.includes('<playlist')||l.includes('<wpl')){ const x=parseXmlPlaylist(t,baseUrl); if(x.length>0) return x; } if(t.startsWith('#EXTM3U')||t.includes('#EXTINF')) return parseM3UPlaylist(t,baseUrl); if(/File\d+=/i.test(t)) return parsePLSPlaylist(t,baseUrl); return parseM3UPlaylist(t,baseUrl); }
function renderPlaylistUI(){ const box=document.getElementById('playlistBox'); const list=document.getElementById('playlistList'); if(!box||!list) return; if(!currentPlaylist||!currentPlaylist.tracks||currentPlaylist.tracks.length===0){ box.style.display='none'; list.innerHTML=''; return; } box.style.display='block'; const maxVisible=500; const visible=currentPlaylist.tracks.slice(0,maxVisible); list.innerHTML=visible.map((t,i)=>`<button class="playlist-item ${i===currentPlaylistIndex?'active':''}" onclick="playPlaylistIndex(${i})"><span>${escapeHTML(t.title||`Pista ${i+1}`)}</span><small>${escapeHTML(getUrlExtension(t.url)||'stream')}</small></button>`).join(''); if(currentPlaylist.tracks.length>maxVisible) list.innerHTML+=`<div class="render-info">Mostrando ${maxVisible} de ${currentPlaylist.tracks.length.toLocaleString()}</div>`; }
function hidePlaylistUI(){ const box=document.getElementById('playlistBox'); const list=document.getElementById('playlistList'); if(box) box.style.display='none'; if(list) list.innerHTML=''; }
async function loadPlaylistStream(url,parentItem){ try{ showPlayerLoading('Analizando lista...'); const { text }=await fastFetchText(url,18000); const tracks=parsePlaylistText(text,url); if(!tracks||tracks.length===0) throw new Error('La lista no contiene pistas válidas'); currentPlaylist={ url, tracks, parentItem:parentItem||{} }; currentPlaylistIndex=0; renderPlaylistUI(); playPlaylistIndex(0); }catch(err){ showPlayerError('No se pudo cargar la lista: '+(err.message||'Error')); } }
function playPlaylistIndex(idx){ if(!currentPlaylist||!currentPlaylist.tracks[idx]) return; currentPlaylistIndex=idx; const track=currentPlaylist.tracks[idx]; const parent=currentPlaylist.parentItem||{}; const synthItem={ id:String(track.id||idx+1), name:track.title||`Pista ${idx+1}`, logo:track.logo||parent.logo||'', category:track.category||parent.category||'Lista', url:track.url, altUrl:track.altUrl||'', type:track.type||inferType(track.url,track.title,track.category), rating:track.rating||parent.rating||'', added:track.added||parent.added||String(Math.floor(Date.now()/1000)), subtitleUrl:track.subtitleUrl||'', isPlaylistTrack:true }; currentPlaybackItem=synthItem; updateModalMeta(synthItem); renderPlaylistUI(); playStream(synthItem,0); if(synthItem.subtitleUrl) setTimeout(()=>loadSubtitleFromUrl(synthItem.subtitleUrl),900); }
function buildPlaybackPlan(item){
  const url=item.url||''; const u=String(url).toLowerCase(); const ext=getUrlExtension(u); const plan=[];
  if(!url) return [{ engine:'external', url:'', label:'Sin URL' }];
  if(/^(rtmp|rtmps?|rtsp|mms|mmsh|mmst|udp|rtp|srt|rist):\/\//i.test(u)) return [{ engine:'external', url, label:'Stream externo (VLC)' }];
  if(SUBTITLE_EXTS.has(ext)) return [{ engine:'subtitle', url, label:'Subtítulo' }];
  if(PLAYLIST_EXTS.has(ext)&&ext!=='m3u8') return [{ engine:'playlist', url, label:'Lista de reproducción' }];
  if(ext==='mpd'){ plan.push({engine:'dash',url,label:'DASH Buffer+'}); plan.push({engine:'native',url,label:'HTML5 Nativo'}); }
  else if(ext==='m3u8'){ plan.push({engine:'hls',url,useProxy:false,label:'HLS Buffer+'}); if(/\/live\//i.test(u)||item.altUrl){ const ts=item.altUrl||url.replace(/\.m3u8(\?.*)?$/i,'.ts$1'); plan.push({engine:'mpegts',url:ts,useProxy:false,label:'MPEG-TS Buffer+'}); } plan.push({engine:'hls',url,useProxy:true,label:'HLS vía Proxy CORS'}); plan.push({engine:'native',url,useProxy:false,label:'Reproductor Nativo'}); }
  else if(ext==='flv'){ plan.push({engine:'flv',url,useProxy:false,label:'FLV Buffer+'}); plan.push({engine:'hls',url:url+'.m3u8',useProxy:false,label:'HLS fallback'}); plan.push({engine:'native',url,useProxy:false,label:'Nativo'}); }
  else if(ext==='ts'||ext==='m2ts'||ext==='mts'){ const m3u8=url.replace(/\.(ts|m2ts|mts)(\?.*)?$/i,'.m3u8$2'); plan.push({engine:'mpegts',url,useProxy:false,label:'MPEG-TS Buffer+'}); plan.push({engine:'hls',url:m3u8,useProxy:false,label:'HLS Buffer+'}); plan.push({engine:'mpegts',url,useProxy:true,label:'MPEG-TS vía Proxy'}); plan.push({engine:'hls',url:m3u8,useProxy:true,label:'HLS vía Proxy'}); plan.push({engine:'native',url,useProxy:false,label:'Nativo Directo'}); if(item.type!=='live') plan.push({engine:'mpegts_vod',url,useProxy:false,label:'Demuxer MSE Buffer+'}); }
  else if(AUDIO_EXTS.has(ext)){ plan.push({engine:'native',url,useProxy:false,label:'Audio Nativo'}); if(['ac3','eac3','dts','wma','ra','ram','rm','ape','alac','aiff','aif','midi','mid'].includes(ext)) plan.push({engine:'external',url,label:'Audio requiere VLC'}); }
  else if(VIDEO_EXTS.has(ext)){ const nativePossible=canNativePlayUrl(url); plan.push({engine:'native',url,useProxy:false,label:'Video Nativo Buffer+'}); if(!nativePossible||['avi','wmv','asf','vob','mov','qt','divx','xvid','3gp','3g2','rm','rmvb','mpg','mpeg','mpe','vob','m2ts','mts'].includes(ext)) plan.push({engine:'external',url,label:'Contenedor/códec no fiable en navegador'}); if(!nativePossible&&!['mp4','webm','ogg','ogv','m4v'].includes(ext)){ plan.push({engine:'hls',url:url+'.m3u8',useProxy:false,label:'HLS fallback'}); plan.push({engine:'mpegts',url,useProxy:false,label:'MPEG-TS fallback'}); } }
  else { plan.push({engine:'native',url,useProxy:false,label:'Nativo Auto'}); plan.push({engine:'hls',url,useProxy:false,label:'HLS Auto'}); plan.push({engine:'mpegts',url,useProxy:false,label:'MPEG-TS Auto'}); plan.push({engine:'external',url,label:'Abrir en VLC'}); }
  const hasNative=plan.some(p=>p.engine==='native'); if(hasNative&&!plan.some(p=>p.engine==='native'&&p.useProxy)){ const ni=plan.findIndex(p=>p.engine==='native'); plan.splice(ni+1,0,{engine:'native',url,useProxy:true,label:'Nativo vía Proxy CORS'}); }
  if(preferredEngineOverride&&preferredEngineOverride!=='auto'){ const map={hls:['hls'],mpegts:['mpegts','flv','mpegts_vod'],flv:['flv','mpegts'],dash:['dash'],native:['native'],vlc:['external']}; const pt=map[preferredEngineOverride]||[]; if(pt.length>0){ const pref=plan.filter(p=>pt.includes(p.engine)); const rest=plan.filter(p=>!pt.includes(p.engine)); plan.splice(0,plan.length,...pref,...rest); } }
  return plan.length>0?plan:[{engine:'external',url,label:'Formato no soportado'}];
}
function updatePlayerStatus(state,text){ const s=document.getElementById('playerStatus'); const d=document.getElementById('statusDot'); const t=document.getElementById('statusText'); if(!s||!d||!t) return; s.style.display='flex'; d.className='dot '+state; t.textContent=text; }
function showPlayerError(msg){ document.getElementById('errorMsg').textContent=msg; document.getElementById('playerError').classList.add('show'); document.getElementById('playerLoading').classList.remove('show'); updatePlayerStatus('error','Error'); }
function hidePlayerError(){ document.getElementById('playerError').classList.remove('show'); }
function showPlayerLoading(label='Conectando...'){ document.getElementById('playerLoading').classList.add('show'); hidePlayerError(); updatePlayerStatus('connecting',label); }
function hidePlayerLoading(){ document.getElementById('playerLoading').classList.remove('show'); }
function cleanupPlayer(){ if(bufferWatchdogInterval){ clearInterval(bufferWatchdogInterval); bufferWatchdogInterval=null; } if(currentHls){ try{ currentHls.destroy(); }catch(e){} currentHls=null; } if(currentMpegts){ try{ currentMpegts.destroy(); }catch(e){} currentMpegts=null; } if(currentDash){ try{ currentDash.reset(); }catch(e){} currentDash=null; } removeCustomTracks(); const video=document.getElementById('videoPlayer'); if(!video) return; video.pause(); video.onloadedmetadata=null; video.oncanplay=null; video.onplaying=null; video.onwaiting=null; video.onstalled=null; video.onerror=null; video.onclick=null; video.removeAttribute('src'); video.innerHTML=''; video.load(); video.muted=true; video.volume=1.0; currentRotation=0; video.style.transform=''; }
function startBufferWatchdog(video,statusLabel){ if(bufferWatchdogInterval) clearInterval(bufferWatchdogInterval); let lastTime=-1, stuckTicks=0; bufferWatchdogInterval=setInterval(()=>{ if(!video||video.paused||video.ended) return; const ct=video.currentTime; if(Math.abs(ct-lastTime)<0.01){ stuckTicks++; if(stuckTicks>=2&&video.buffered&&video.buffered.length>0){ for(let i=0;i<video.buffered.length;i++){ const start=video.buffered.start(i), end=video.buffered.end(i); if(start>ct&&start-ct<=3.0){ video.currentTime=start+0.05; stuckTicks=0; break; } else if(ct>=start&&ct<end-0.3){ video.play().catch(()=>{}); break; } } } if(stuckTicks>=3&&currentHls) currentHls.startLoad(); } else { if(stuckTicks>0){ hidePlayerLoading(); updatePlayerStatus('playing',statusLabel); } stuckTicks=0; lastTime=ct; } },1200); }
function attachSmoothEvents(video,statusLabel){ video.onplaying=()=>{ hidePlayerLoading(); updatePlayerStatus('playing',statusLabel); refreshSubtitleTracks(); applyStoredSubtitle(); }; video.onwaiting=()=>showPlayerLoading('Estabilizando buffer...'); video.onstalled=()=>{ if(currentHls) currentHls.startLoad(); if(video.paused&&!video.ended) video.play().catch(()=>{}); }; video.oncanplay=()=>{ hidePlayerLoading(); refreshSubtitleTracks(); applyStoredSubtitle(); }; startBufferWatchdog(video,statusLabel); }
function startVideoPlayback(video, statusLabel){
  video.muted = true; video.volume = 1.0;
  attachSmoothEvents(video, statusLabel);
  return video.play().then(()=>{ hidePlayerLoading(); updatePlayerStatus('playing', statusLabel); refreshSubtitleTracks(); applyStoredSubtitle(); }).catch(()=>{ hidePlayerLoading(); updatePlayerStatus('playing', statusLabel); refreshSubtitleTracks(); applyStoredSubtitle(); });
}
function applyVideoRotation(){
  const video = document.getElementById('videoPlayer');
  const container = document.getElementById('playerContainer');
  if(!video) return;
  if(currentRotation === 90 || currentRotation === 270){
    const rect = (container || video).getBoundingClientRect();
    const scale = rect.width && rect.height ? Math.min(rect.width / rect.height, rect.height / rect.width) : 1;
    video.style.transform = `rotate(${currentRotation}deg) scale(${scale})`;
  } else {
    video.style.transform = `rotate(${currentRotation}deg)`;
  }
}
function rotateScreen(){ currentRotation = (currentRotation + 90) % 360; applyVideoRotation(); showToast(`🔄 Rotación: ${currentRotation}°`); }
function toggleFullscreen(){
  const container = document.getElementById('playerContainer');
  const video = document.getElementById('videoPlayer');
  const target = container || video; if(!target) return;
  const isFullscreen = document.fullscreenElement || document.webkitFullscreenElement || document.msFullscreenElement;
  if(!isFullscreen){ const req = target.requestFullscreen || target.webkitRequestFullscreen || target.msRequestFullscreen; if(req) Promise.resolve(req.call(target)).catch(()=>{}); }
  else { const exit = document.exitFullscreen || document.webkitExitFullscreen || document.msExitFullscreen; if(exit) Promise.resolve(exit.call(document)).catch(()=>{}); }
}
document.addEventListener('fullscreenchange', ()=>{ if(currentRotation) applyVideoRotation(); });
document.addEventListener('webkitfullscreenchange', ()=>{ if(currentRotation) applyVideoRotation(); });
function wrapStreamProxy(rawUrl){ return `https://corsproxy.io/?${encodeURIComponent(rawUrl)}`; }
function playStream(item, startIndex=0){
  if(!item||!item.url){ showPlayerError('Este elemento no tiene URL de stream'); return; }
  const plan=buildPlaybackPlan(item); currentPlaybackItem=item; currentPlaybackItem._plan=plan; currentEngineIndex=startIndex%plan.length; const step=plan[currentEngineIndex];
  if(step.engine==='external'){ cleanupPlayer(); showPlayerError(`Formato no fiable: ${step.label}. Usa VLC.`); return; }
  if(step.engine==='subtitle'){ cleanupPlayer(); loadSubtitleFromUrl(step.url); return; }
  if(step.engine==='playlist'){ cleanupPlayer(); loadPlaylistStream(step.url,item); return; }
  cleanupPlayer(); showPlayerLoading(`Cargando buffer (${step.label})...`);
  applyAspectRatio(); applyOrientationRotation();
  const video=document.getElementById('videoPlayer'); const targetUrl=step.useProxy?wrapStreamProxy(step.url):step.url;
  const advanceToNextEngine=(reason)=>{ console.warn(`Cambiando motor [${step.label}]: ${reason}`); if(currentEngineIndex+1<plan.length) playStream(item,currentEngineIndex+1); else showPlayerError('El servidor o códec bloquea la reproducción web. Pulsa "🎬 Abrir en VLC".'); };
  if(step.engine==='native'){ const ext=getUrlExtension(targetUrl); const mime=mimeForExt(ext); if(mime&&!video.canPlayType(mime)&&!['m3u8','mpd','ts','m2ts','mts','flv'].includes(ext)){ advanceToNextEngine('Códec no soportado por el navegador'); return; } }
  if(step.engine==='hls'){
    if(typeof Hls!=='undefined'&&Hls.isSupported()){
      let mediaRecoveries=0, netRecoveries=0; const bufferMB=getMaxBufferMB();
      currentHls=new Hls({ debug:false, enableWorker:true, lowLatencyMode:false, startFragPrefetch:true, backBufferLength:Math.min(120,bufferMB), maxBufferLength:Math.min(90,bufferMB*0.75), maxMaxBufferLength:Math.max(600,bufferMB*5), maxBufferSize:bufferMB*1000*1000, maxBufferHole:1.0, highBufferWatchdogPeriod:2, nudgeOffset:0.25, nudgeMaxRetry:10, liveSyncDurationCount:4, liveMaxLatencyDurationCount:15, maxLiveSyncPlaybackRate:1.05, abrEwmaDefaultEstimate:2500000, startLevel:-1, manifestLoadingTimeOut:12000, manifestLoadingMaxRetry:4, manifestLoadingRetryDelay:800, levelLoadingTimeOut:12000, levelLoadingMaxRetry:4, fragLoadingTimeOut:20000, fragLoadingMaxRetry:6, fragLoadingRetryDelay:800, xhrSetup:function(xhr,u){ xhr.withCredentials=false; if(step.useProxy&&!u.includes('corsproxy.io')) xhr.open('GET',wrapStreamProxy(u),true); } });
      currentHls.loadSource(targetUrl); currentHls.attachMedia(video);
      currentHls.on(Hls.Events.MANIFEST_PARSED,function(){ refreshSubtitleTracks(); applyStoredSubtitle(); startVideoPlayback(video,`En vivo · ${step.label}`).catch(()=>{ hidePlayerLoading(); updatePlayerStatus('playing','Listo (pulsa Play)'); }); });
      currentHls.on(Hls.Events.ERROR,function(event,data){ if(!data.fatal){ if(data.details===Hls.ErrorDetails.BUFFER_STALLED_ERROR) currentHls.startLoad(); return; } if(data.type===Hls.ErrorTypes.MEDIA_ERROR&&mediaRecoveries<3){ mediaRecoveries++; if(mediaRecoveries===2) currentHls.swapAudioCodec(); currentHls.recoverMediaError(); return; } if(data.type===Hls.ErrorTypes.NETWORK_ERROR&&netRecoveries<2){ netRecoveries++; setTimeout(()=>{ if(currentHls) currentHls.startLoad(); },600); return; } advanceToNextEngine(data.details||'HLS Fatal'); });
      return;
    } else if(video.canPlayType('application/vnd.apple.mpegurl')){ step.engine='native'; } else { advanceToNextEngine('HLS no soportado'); return; }
  }
  if(step.engine==='mpegts'||step.engine==='flv'||step.engine==='mpegts_vod'){
    if(typeof mpegts!=='undefined'&&mpegts.isSupported()){
      const isFlv=step.engine==='flv'; const isLive=step.engine!=='mpegts_vod'; let hasStartedPlaying=false;
      const failTimer=setTimeout(()=>{ if(!hasStartedPlaying) advanceToNextEngine('Timeout MPEG-TS'); },10500);
      try{
        currentMpegts=mpegts.createPlayer({ type:isFlv?'flv':'mpegts', url:targetUrl, isLive:isLive, cors:true, hasAudio:true, hasVideo:true }, { enableWorker:true, enableStashBuffer:true, stashInitialSize:isLive?(1536*1024):(2048*1024), autoCleanupSourceBuffer:true, autoCleanupMaxBackwardDuration:120, autoCleanupMinBackwardDuration:60, liveBufferLatencyChasing:true, liveBufferLatencyMaxLatency:8.0, liveBufferLatencyMinRemain:2.5, fixAudioTimestampGap:true, lazyLoad:!isLive, lazyLoadMaxDuration:5*60, lazyLoadRecoverDuration:60, seekType:'range' });
        currentMpegts.attachMediaElement(video); currentMpegts.load();
        video.onloadedmetadata=()=>{ hasStartedPlaying=true; clearTimeout(failTimer); refreshSubtitleTracks(); applyStoredSubtitle(); };
        currentMpegts.on(mpegts.Events.ERROR,function(errType,errDetail){ clearTimeout(failTimer); if(!hasStartedPlaying) advanceToNextEngine(`${errType}: ${errDetail}`); });
        startVideoPlayback(video,`Stream · ${step.label}`).then(()=>{ hasStartedPlaying=true; clearTimeout(failTimer); }).catch(()=>{}); return;
      }catch(err){ clearTimeout(failTimer); advanceToNextEngine(err.message); return; }
    } else { advanceToNextEngine('MPEG-TS no soportado'); return; }
  }
  if(step.engine==='dash'){
    if(typeof dashjs!=='undefined'){ try{ currentDash=dashjs.MediaPlayer().create(); currentDash.updateSettings({ streaming:{ buffer:{ fastSwitchEnabled:true, bufferTimeAtTopQuality:60, bufferTimeAtTopQualityLongForm:120, stableBufferTime:30 } } }); currentDash.initialize(video,targetUrl,true); currentDash.on(dashjs.MediaPlayer.events.STREAM_INITIALIZED,function(){ refreshSubtitleTracks(); applyStoredSubtitle(); startVideoPlayback(video,'Reproduciendo DASH').catch(()=>{}); }); currentDash.on(dashjs.MediaPlayer.events.ERROR,function(){ advanceToNextEngine('DASH Error'); }); return; }catch(e){ advanceToNextEngine(e.message); return; } }
  }
  let loadedMeta=false; const nativeTimeout=setTimeout(()=>{ if(!loadedMeta&&video.readyState===0) advanceToNextEngine('Timeout carga nativa'); },11000);
  video.preload='auto';
  video.onloadedmetadata=()=>{ loadedMeta=true; clearTimeout(nativeTimeout); refreshSubtitleTracks(); applyStoredSubtitle(); startVideoPlayback(video,`Reproduciendo · ${step.label}`).catch(()=>{ hidePlayerLoading(); updatePlayerStatus('playing','Listo (pulsa Play)'); }); };
  video.onerror=()=>{ clearTimeout(nativeTimeout); if(!video.dataset.triedMp4Mime&&/\.mkv(\?|$)/i.test(targetUrl)){ video.dataset.triedMp4Mime='1'; video.removeAttribute('src'); video.innerHTML=`<source src="${escapeAttr(targetUrl)}" type="video/mp4"><source src="${escapeAttr(targetUrl)}" type="video/webm">`; video.load(); return; } delete video.dataset.triedMp4Mime; advanceToNextEngine('Error de decodificación o bloqueo CORS'); };
  delete video.dataset.triedMp4Mime; video.src=targetUrl; video.load();
}
function manualSwitchEngine(engine){ if(!currentPlaybackItem) return; preferredEngineOverride=engine||'auto'; const pe=document.getElementById('preferredEngine'); if(pe) pe.value=engine||'auto'; if(engine==='vlc'){ openInVLC(); return; } playStream(currentPlaybackItem,0); }
function retryPlayback(){ if(!currentPlaybackItem) return; const plan=currentPlaybackItem._plan||buildPlaybackPlan(currentPlaybackItem); playStream(currentPlaybackItem,(currentEngineIndex+1)%plan.length); }
function switchPlayerEngine(){ if(!currentPlaybackItem) return; const plan=currentPlaybackItem._plan||buildPlaybackPlan(currentPlaybackItem); const nextIdx=(currentEngineIndex+1)%plan.length; showToast(`⚙️ Cambiando a motor: ${plan[nextIdx].label}`); playStream(currentPlaybackItem,nextIdx); }
function updateModalMeta(item){
  document.getElementById('modalTitle').textContent=item.name||'Reproduciendo'; document.getElementById('modalLink').href=item.url||'#';
  const addedDate=item.added&&!isNaN(Number(item.added))?new Date(Number(item.added)*1000).toLocaleString():'-';
  const ext=getUrlExtension(item.url||''); const mime=mimeForExt(ext); const nativeSupport=mime?(document.getElementById('videoPlayer').canPlayType(mime)||'no soportado'):'desconocido';
  const subtitleMeta=item.subtitleUrl?`<div class="meta-item"><div class="k">Subtítulo externo</div><div class="v">${escapeHTML(item.subtitleUrl)}</div></div>`:'';
  document.getElementById('modalMeta').innerHTML=`
    <div class="meta-item"><div class="k">ID</div><div class="v">${escapeHTML(item.id||'-')}</div></div>
    <div class="meta-item"><div class="k">Categoría</div><div class="v">${escapeHTML(item.category||'-')}</div></div>
    <div class="meta-item"><div class="k">Tipo</div><div class="v">${escapeHTML((item.type||'stream').toUpperCase())}</div></div>
    <div class="meta-item"><div class="k">Formato</div><div class="v">${escapeHTML(ext||'auto')}</div></div>
    <div class="meta-item"><div class="k">Soporte navegador</div><div class="v">${escapeHTML(nativeSupport)}</div></div>
    <div class="meta-item"><div class="k">Rating</div><div class="v">${escapeHTML(item.rating||'-')}</div></div>
    <div class="meta-item"><div class="k">Añadido</div><div class="v">${escapeHTML(addedDate)}</div></div>
    ${subtitleMeta}
    <div class="meta-item" style="grid-column:1/-1"><div class="k">URL del stream</div><div class="url-copy-box"><input type="text" readonly value="${escapeAttr(item.url||'')}" onclick="this.select()"><button class="btn btn-copy" onclick="copyUrl('${escapeAttr(item.url||'').replace(/'/g,"\\'")}')">⛓️‍💥 Copiar</button></div></div>`;
}
async function openModal(idx){
  const item=items[idx]; if(!item) return;
  if(item.isXtreamSeries){ const sKey=`${item.category}|||${(item.seriesName||item.name).toLowerCase()}`; await navigateToSeries(sKey); return; }
  currentPlaybackItem=item; currentEngineIndex=0; currentPlaylist=null; hidePlaylistUI();
  if(item.url) pushHistory(item);
  updateModalMeta(item);
  const es=document.getElementById('engineSelect'); if(es) es.value=preferredEngineOverride||'auto';
  document.getElementById('modal').classList.add('open'); document.body.style.overflow='hidden';
  if(isSubtitleUrl(item.url)){ showPlayerLoading('Cargando subtítulo...'); await loadSubtitleFromUrl(item.url); return; }
  playStream(item,0); if(item.subtitleUrl) setTimeout(()=>loadSubtitleFromUrl(item.subtitleUrl),1000);
}
function closeModal(){
  document.getElementById('modal').classList.remove('open'); cleanupPlayer(); hidePlayerError(); hidePlayerLoading();
  activeSubtitleData=null; removeCustomTracks(); currentPlaylist=null; currentPlaylistIndex=0; hidePlaylistUI();
  document.getElementById('playerStatus').style.display='none'; document.body.style.overflow=''; currentPlaybackItem=null;
  const ss=document.getElementById('subtitleTrackSelect'); if(ss) ss.innerHTML='<option value="-1">Desactivados</option>';
}
const modalEl=document.getElementById('modal'); if(modalEl) modalEl.addEventListener('click',e=>{ if(e.target.id==='modal') closeModal(); });
document.addEventListener('keydown',e=>{ if(e.key==='Escape') closeModal(); });
const peEl=document.getElementById('preferredEngine'); if(peEl) peEl.addEventListener('change',e=>{ preferredEngineOverride=e.target.value||'auto'; const es=document.getElementById('engineSelect'); if(es) es.value=preferredEngineOverride; if(currentPlaybackItem&&document.getElementById('modal').classList.contains('open')) playStream(currentPlaybackItem,0); });
const esEl=document.getElementById('engineSelect'); if(esEl) esEl.addEventListener('change',e=>{ preferredEngineOverride=e.target.value||'auto'; const pe=document.getElementById('preferredEngine'); if(pe) pe.value=preferredEngineOverride; if(preferredEngineOverride==='vlc'){ openInVLC(); return; } if(currentPlaybackItem&&document.getElementById('modal').classList.contains('open')) playStream(currentPlaybackItem,0); });
const bsEl=document.getElementById('bufferSize'); if(bsEl) bsEl.addEventListener('change',()=>{ if(currentPlaybackItem&&document.getElementById('modal').classList.contains('open')) playStream(currentPlaybackItem,currentEngineIndex); });

function escapeHTML(s){ return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function escapeAttr(s){ return escapeHTML(s); }

document.addEventListener('DOMContentLoaded', async ()=>{
  try{ await initDB(); }catch(err){}
  await checkSavedSession();
  renderProfiles();
  updateCacheStats();
  currentSection='conexion'; setActiveNav('conexion'); showView('conexion');

  const savedRatio = localStorage.getItem('iptv_aspect_ratio') || '16/9';
  document.querySelectorAll('#aspectRow .seg-btn').forEach(b=>b.classList.toggle('active', b.dataset.ratio===savedRatio));
  const savedOrient = localStorage.getItem('iptv_orientation') || 'auto';
  document.querySelectorAll('#orientationRow .seg-btn').forEach(b=>{
    const on = b.dataset.orient===savedOrient;
    b.classList.toggle('active', on);
    b.classList.toggle('pink', on && savedOrient==='vertical');
  });
  applyHlsToggleFromStorage();
  const hrs = getCacheHours();
  const range = document.getElementById('cacheHoursRange');
  if(range){ range.value=hrs; document.getElementById('cacheHoursValue').textContent=hrs; paintRange(range); }
  renderHistory();

  document.querySelectorAll('#aspectRow .seg-btn').forEach(b=>b.addEventListener('click',()=>setAspectRatio(b.dataset.ratio,b)));
  document.querySelectorAll('#orientationRow .seg-btn').forEach(b=>b.addEventListener('click',()=>setPlayerOrientation(b.dataset.orient,b)));
  const hlsEl = document.getElementById('hlsAdaptiveToggle'); if(hlsEl) hlsEl.addEventListener('change', onHlsToggleChange);
  if(range){ range.addEventListener('input',()=>{ paintRange(range); document.getElementById('cacheHoursValue').textContent=range.value; }); range.addEventListener('change', onCacheHoursChange); }

  const searchInlineEl = document.getElementById('searchInputInline');
  if(searchInlineEl){ searchInlineEl.addEventListener('input', (e)=>{ inlineSearchQuery = e.target.value.trim(); renderChannelList(); }); }
});
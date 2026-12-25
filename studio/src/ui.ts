import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';

type ThemeSummary = { pluginDir: string; pluginName: string; themeId: string; themeFile: string; label: string; mode: 'dark' | 'light'; swatch: string[]; isPack: boolean };
type Starter = { id: string; label: string; desc: string; mode: string; swatch: string[] };
type ActiveState = {
  pluginDir: string; themeId: string; themeFile: string; theme: any;
  contrast: Record<string, number>; studio: any; gallery: string[]; mascots: string[];
  audioTracks: Array<{ name: string; sizeBytes: number; mimeType: string }>; historyCount: number;
};

let pluginsDir = '';
let themes: ThemeSummary[] = [];
let active: ActiveState | null = null;
let starters: Starter[] = [];
let draftMode: 'dark' | 'light' = 'dark';
let draftSeeds: Record<string, string> = {};
let draftSyntax: Record<string, string> = {};
let draftStudio: any = {};
let stageMode: 'chat' | 'home' = 'chat';
let strongPreview = false;
let newModeType: 'standalone' | 'pack' = 'standalone';
let newStarter = 'midnight';
let viewMode: 'studio' | 'quick' = 'studio';
let autoApply = false;
let autoApplyTimer: number | null = null;
let inFlightSave = false;
let queuedSave = false;
let autoMatchDone = false;
let lastHostBgKey = '';

const imgCache = new Map<string, string>();
const SEED_FIELDS: Array<[string, string]> = [
  ['background', 'Background'], ['sidebar', 'Sidebar'], ['card', 'Card'],
  ['foreground', 'Body Text'], ['primary', 'Primary Btn'], ['primaryForeground', 'Btn Text'],
  ['codeForeground', 'Inline Code'], ['link', 'Link'], ['success', 'Success'],
  ['warning', 'Warning'], ['error', 'Error'],
];

const $ = (id: string) => document.getElementById(id)!;
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'my-theme';
const esc = (s: string) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function setStatus(s: string) { $('statusPill').textContent = s; }
function notify(msg: string, kind: 'ok' | 'err' | '' = '') {
  const b = $('banner');
  if (!msg) { b.className = 'banner'; b.textContent = ''; return; }
  b.className = `banner ${kind}`;
  b.textContent = msg;
  window.setTimeout(() => { if (b.textContent === msg) b.className = 'banner'; }, 5000);
}
function setSeg(id: string, val: string) {
  $(id).querySelectorAll('button').forEach((btn) => btn.classList.toggle('active', btn.getAttribute('data-val') === val));
}

function hexToRgb(h: string): [number, number, number] {
  let s = (h || '#000000').replace('#', '');
  if (s.length === 3) s = s.split('').map((c) => c + c).join('');
  return [parseInt(s.slice(0, 2), 16) || 0, parseInt(s.slice(2, 4), 16) || 0, parseInt(s.slice(4, 6), 16) || 0];
}
function relLum(h: string): number {
  const [r, g, b] = hexToRgb(h).map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function wcag(a: string, b: string) {
  const l1 = relLum(a), l2 = relLum(b);
  return Number(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)).toFixed(2));
}

function loadDraft() {
  if (!active) return;
  draftMode = String(active.theme.mode || 'dark').toLowerCase() === 'light' ? 'light' : 'dark';
  draftSeeds = { ...(active.theme.seeds || {}) };
  draftSyntax = { ...(active.theme.syntax || {}) };
  draftStudio = { ...(active.studio || {}) };
}

function renderLibrary(container: HTMLElement) {
  container.innerHTML = '';
  for (const t of themes) {
    const btn = document.createElement('button');
    const isAct = active && active.pluginDir === t.pluginDir && active.themeId === t.themeId;
    btn.className = `theme-item ${isAct ? 'active' : ''}`;
    btn.innerHTML = `<span class="t-dots"><i style="background:${t.swatch[0]}"></i><i style="background:${t.swatch[1]}"></i><i style="background:${t.swatch[2]}"></i></span><span class="t-meta"><div class="t-name">${esc(t.label)}</div><div class="t-sub">${esc(t.mode)} · ${esc(t.pluginDir)}</div></span>`;
    btn.addEventListener('click', async () => {
      cancelAutoApply();
      $('pickerPop').classList.remove('open');
      setStatus('LOADING...');
      const res: any = await app.callServerTool({ name: 'ts_get_theme', arguments: { pluginDir: t.pluginDir, themeId: t.themeId } });
      if (res?.structuredContent?.active) {
        themes = res.structuredContent.themes || themes;
        active = res.structuredContent.active;
        loadDraft();
        setStatus('READY');
        render();
      }
    });
    container.appendChild(btn);
  }
}

function updatePathPreview() {
  const name = ($('newName') as HTMLInputElement).value.trim() || 'Kyoto Dusk';
  const s = slugify(name);
  const p = newModeType === 'pack' && active
    ? `${pluginsDir}/${active.pluginDir}/themes/${s}.json`
    : `${pluginsDir}/${s}/themes/${s}.json`;
  $('pathPreview').textContent = `Saves to: ${p}`;
}

function renderStarters() {
  const grid = $('starterGrid');
  grid.innerHTML = '';
  const allStarters = [
    ...(active ? [{ id: 'current', label: 'Copy Current', desc: `Build on ${active.theme.label}`, mode: draftMode, swatch: [draftSeeds.background || '#0b1020', draftSeeds.primary || '#60a5fa', draftSeeds.foreground || '#e2e8f0'] }] : []),
    ...starters,
  ];
  for (const st of allStarters) {
    const c = document.createElement('button');
    c.type = 'button';
    c.className = `starter-card ${newStarter === st.id ? 'active' : ''}`;
    c.innerHTML = `<div class="swatches"><i style="background:${st.swatch[0]}"></i><i style="background:${st.swatch[1]}"></i><i style="background:${st.swatch[2]}"></i></div><div style="font-weight:600; font-size:11.5px;">${esc(st.label)}</div><div class="t-sub">${esc(st.desc)}</div>`;
    c.addEventListener('click', () => { newStarter = st.id; renderStarters(); });
    grid.appendChild(c);
  }
}

async function getAssetUrl(kind: 'background' | 'mascot' | 'theme-home' | 'theme-chat', key: string): Promise<string | null> {
  if (!active) return null;
  const ck = `${active.pluginDir}:${kind}:${key}`;
  if (imgCache.has(ck)) return imgCache.get(ck)!;
  const args: any = { pluginDir: active.pluginDir, kind };
  if (kind === 'theme-home' || kind === 'theme-chat') args.themeId = key;
  else args.name = key;
  try {
    const res: any = await app.callServerTool({ name: 'ts_get_asset', arguments: args });
    const url = res?.structuredContent?.dataUrl;
    if (url) { imgCache.set(ck, url); return url; }
  } catch {}
  return null;
}

function renderFx(el: HTMLElement, fx: string, sp: string, den: string, op: number, link: string, pri: string) {
  const sig = `${fx}:${sp}:${den}:${op}:${link}:${pri}`;
  if (el.getAttribute('data-sig') === sig) return;
  el.setAttribute('data-sig', sig);
  el.innerHTML = '';
  if (fx === 'none') return;
  const n = den === 'light' ? 14 : den === 'heavy' ? 38 : 24;
  const durBase = sp === 'slow' ? 5.6 : sp === 'fast' ? 1.9 : 3.3;
  const anim = fx === 'rain45' ? 'fxRain' : fx === 'snow' ? 'fxSnow' : 'fxDust';
  const glyphs = fx === 'rain45' ? ['/', '/', "'", '.'] : fx === 'snow' ? ['*', '·', '.'] : ['·', '+'];
  for (let i = 0; i < n; i++) {
    const s = document.createElement('span');
    s.className = 'fx-p';
    s.textContent = glyphs[i % glyphs.length];
    s.style.left = `${(i * 37) % 125}%`;
    s.style.top = `${((i * 53) % 125) - 20}%`;
    s.style.color = i % 2 === 0 ? pri : link;
    s.style.fontSize = fx === 'rain45' ? `${11 + (i % 5)}px` : `${9 + (i % 4)}px`;
    s.style.opacity = String((0.35 + ((i * 19) % 55) / 100) * op);
    const dur = durBase + ((i * 7) % 10) * 0.25;
    s.style.animation = `${anim} ${dur.toFixed(2)}s linear -${((i * 1.3) % dur).toFixed(2)}s infinite`;
    el.appendChild(s);
  }
}

async function renderStage() {
  if (!active) return;
  const s = draftSeeds, syn = draftSyntax, st = draftStudio;
  const bg = s.background || '#0b1020', sb = s.sidebar || '#070b17', card = s.card || '#11182c';
  const fg = s.foreground || '#e2e8f0', pri = s.primary || '#60a5fa', pfg = s.primaryForeground || '#07101e';
  const code = s.codeForeground || pri, link = s.link || pri;

  $('stageTitle').textContent = `${active.theme.label} (${active.pluginDir})`;
  $('mockSidebar').style.background = sb;
  $('mockSidebar').style.color = fg;
  $('mockSbActive').style.color = pri;
  $('mockMain').style.background = bg;
  $('mockMain').style.color = fg;
  $('mockUser').style.background = card;
  $('mockInline').style.color = code;
  $('mockLink').style.color = link;
  $('mockCode').innerHTML = `<span style="color:${syn.comment || '#7c93b8'}">// preview</span>\n<span style="color:${syn.keyword || '#a78bfa'}">const</span> ok = <span style="color:${syn.string || '#6ee7b7'}">"${st.effectOverlay || 'none'}"</span>;`;
  $('mockComposer').style.background = card;
  $('mockSend').style.background = pri; $('mockSend').style.color = pfg;
  $('chatVeil').style.background = bg;
  $('chatVeil').classList.toggle('on', strongPreview);
  $('chatScan').style.display = st.crtScanlines ? 'block' : 'none';
  $('homeScan').style.display = st.crtScanlines ? 'block' : 'none';
  $('mockHome').style.background = bg; $('mockHome').style.color = fg;
  $('mockHomeComp').style.background = card;
  $('homeSend').style.background = pri; $('homeSend').style.color = pfg;
  const hb = $('homeBannerPrev');
  hb.style.display = st.homeWallpaper !== 'none' && (st.homeBannerText || '').trim() ? 'block' : 'none';
  hb.textContent = (st.homeBannerText || '').trim(); hb.style.color = link;

  renderFx($('chatFx'), st.effectOverlay || 'none', st.rainSpeed || 'medium', st.rainDensity || 'medium', Number(st.rainOpacity ?? 0.45), link, pri);
  renderFx($('homeFx'), st.homeWallpaper === 'ascii' ? (st.effectOverlay || 'none') : 'none', st.rainSpeed || 'medium', st.rainDensity || 'medium', Math.min(0.9, Number(st.rainOpacity ?? 0.45) + 0.15), link, pri);

  let chatBgUrl: string | null = null;
  let homeBgUrl: string | null = null;
  if (st.backgroundMode === 'gallery' && active.gallery.length) {
    const idx = ((st.galleryIndex || 0) % active.gallery.length + active.gallery.length) % active.gallery.length;
    const gUrl = await getAssetUrl('background', active.gallery[idx]);
    chatBgUrl = gUrl;
    homeBgUrl = gUrl;
  } else {
    homeBgUrl = await getAssetUrl('theme-home', active.themeId);
    chatBgUrl = (await getAssetUrl('theme-chat', active.themeId)) || homeBgUrl;
  }
  const cImg = $('chatBgImg') as HTMLImageElement;
  cImg.style.display = st.chatBackdrop !== 'none' && chatBgUrl ? 'block' : 'none';
  if (chatBgUrl) cImg.src = chatBgUrl;
  const hImg = $('homeBgImg') as HTMLImageElement;
  hImg.style.display = st.homeWallpaper === 'image' && homeBgUrl ? 'block' : 'none';
  if (homeBgUrl) hImg.src = homeBgUrl;

  const mEl = $('stageMascot') as HTMLImageElement;
  if (st.mascotEnabled && active.mascots.length) {
    const pick = active.mascots.includes(st.mascotFile) ? st.mascotFile : active.mascots[0];
    const url = await getAssetUrl('mascot', pick);
    if (url) {
      mEl.src = url; mEl.style.display = 'block';
      const pos = st.mascotPosition === 'left' ? 'left' : 'right';
      mEl.style.left = pos === 'left' ? `${Math.round((st.mascotOffsetX ?? 24) * 0.45)}px` : 'auto';
      mEl.style.right = pos === 'right' ? `${Math.round((st.mascotOffsetX ?? 24) * 0.45)}px` : 'auto';
      mEl.style.bottom = `${Math.max(8, Math.round((st.mascotOffsetY ?? 160) * 0.45))}px`;
      mEl.style.transform = `scale(${st.mascotScale ?? 1})`;
    } else mEl.style.display = 'none';
  } else mEl.style.display = 'none';
}

function renderContrast() {
  const b = $('contrastBadges'); b.innerHTML = '';
  const bg = draftSeeds.background || '#000', card = draftSeeds.card || bg;
  for (const [label, ratio, min] of [
    ['Body', wcag(draftSeeds.foreground || '#fff', bg), 4.5],
    ['Card', wcag(draftSeeds.foreground || '#fff', card), 4.5],
    ['Button', wcag(draftSeeds.primaryForeground || '#000', draftSeeds.primary || '#fff'), 4.5],
    ['Code', wcag(draftSeeds.codeForeground || '#fff', bg), 3.0],
    ['Link', wcag(draftSeeds.link || '#fff', bg), 3.0],
  ] as const) {
    const s = document.createElement('span');
    s.className = `badge ${ratio >= min ? 'pass' : 'warn'}`;
    s.textContent = `${ratio >= min ? '✓' : '!'} ${label} ${ratio}:1`;
    b.appendChild(s);
  }
}

function renderInspector() {
  if (!active) return;
  setSeg('modeSeg', draftMode);
  const grid = $('colorGrid'); grid.innerHTML = '';
  for (const [key, label] of SEED_FIELDS) {
    const raw = (draftSeeds[key] || '#000000').slice(0, 7);
    const d = document.createElement('div'); d.className = 'color-item';
    const inp = document.createElement('input'); inp.type = 'color'; inp.value = raw.length === 7 ? raw : '#60a5fa';
    const info = document.createElement('div');
    info.innerHTML = `<div style="font-size:11px;font-weight:500;">${label}</div><div class="t-sub">${inp.value}</div>`;
    inp.addEventListener('input', () => {
      draftSeeds[key] = inp.value;
      info.querySelector('.t-sub')!.textContent = inp.value;
      renderContrast(); renderStage(); scheduleAutoApply();
    });
    d.append(inp, info); grid.appendChild(d);
  }
  renderContrast();

  const st = draftStudio;
  setSeg('effectSeg', st.effectOverlay || 'none');
  setSeg('speedSeg', st.rainSpeed || 'medium');
  setSeg('densitySeg', st.rainDensity || 'medium');
  setSeg('chatBgSeg', st.chatBackdrop || 'image');
  setSeg('homeWpSeg', st.homeWallpaper || 'image');
  setSeg('bgModeSeg', st.backgroundMode || 'default');
  setSeg('mascotPosSeg', st.mascotPosition || 'right');
  const op = Math.round((st.rainOpacity ?? 0.45) * 100);
  ($('fxOpacity') as HTMLInputElement).value = String(op); $('fxOpacityVal').textContent = `${op}%`;
  $('scanBtn').textContent = st.crtScanlines ? 'ON' : 'OFF'; $('scanBtn').classList.toggle('on', Boolean(st.crtScanlines));
  $('rrBtn').textContent = st.roundRobin ? 'ON' : 'OFF'; $('rrBtn').classList.toggle('on', Boolean(st.roundRobin));
  $('mascotBtn').textContent = st.mascotEnabled ? 'ON' : 'OFF'; $('mascotBtn').classList.toggle('on', Boolean(st.mascotEnabled));
  ($('bannerInput') as HTMLInputElement).value = st.homeBannerText || '';
  ($('mascotX') as HTMLInputElement).value = String(st.mascotOffsetX ?? 24); $('mascotXVal').textContent = `${st.mascotOffsetX ?? 24}px`;
  ($('mascotY') as HTMLInputElement).value = String(st.mascotOffsetY ?? 160); $('mascotYVal').textContent = `${st.mascotOffsetY ?? 160}px`;
  ($('mascotScale') as HTMLInputElement).value = String(Math.round((st.mascotScale ?? 1) * 100)); $('mascotScaleVal').textContent = `${(st.mascotScale ?? 1).toFixed(1)}x`;

  const rb = $('rollbackBtn') as HTMLButtonElement;
  rb.textContent = `Rollback (${active.historyCount || 0})`;
  rb.disabled = !(active.historyCount > 0);

  // Thumbnails
  const bgGrid = $('bgGrid'); bgGrid.innerHTML = '';
  for (let i = 0; i < active.gallery.length; i++) {
    const name = active.gallery[i];
    const c = document.createElement('div');
    c.className = `thumb-card ${st.backgroundMode === 'gallery' && (st.galleryIndex % active.gallery.length) === i ? 'active' : ''}`;
    const im = document.createElement('img'); im.alt = name;
    getAssetUrl('background', name).then((u) => { if (u) im.src = u; });
    const del = document.createElement('button'); del.className = 'thumb-del'; del.textContent = '×';
    del.addEventListener('click', (e) => { e.stopPropagation(); deleteAsset('background', name); });
    c.addEventListener('click', () => { draftStudio.backgroundMode = 'gallery'; draftStudio.galleryIndex = i; draftStudio.chatBackdrop = 'image'; renderInspector(); renderStage(); scheduleAutoApply(); });
    c.append(im, del); bgGrid.appendChild(c);
  }

  const mGrid = $('mascotGrid'); mGrid.innerHTML = '';
  for (const name of active.mascots) {
    const c = document.createElement('div');
    c.className = `thumb-card mascot ${st.mascotFile === name ? 'active' : ''}`;
    const im = document.createElement('img'); im.alt = name;
    getAssetUrl('mascot', name).then((u) => { if (u) im.src = u; });
    const del = document.createElement('button'); del.className = 'thumb-del'; del.textContent = '×';
    del.addEventListener('click', (e) => { e.stopPropagation(); deleteAsset('mascot', name); });
    c.addEventListener('click', () => { draftStudio.mascotEnabled = true; draftStudio.mascotFile = name; renderInspector(); renderStage(); scheduleAutoApply(); });
    c.append(im, del); mGrid.appendChild(c);
  }

  const aList = $('audioList'); aList.innerHTML = '';
  for (const tr of active.audioTracks) {
    const isPlaying = audioEls.has(tr.name);
    const row = document.createElement('div'); row.className = 'list-item';
    row.innerHTML = `<span style="font-size:11.5px;">${esc(tr.name)}</span>`;
    const r = document.createElement('div'); r.className = 'slider-wrap';
    const pb = document.createElement('button'); pb.className = `toggle ${isPlaying ? 'on' : ''}`; pb.textContent = isPlaying ? 'STOP' : 'PLAY';
    pb.addEventListener('click', () => toggleAudio(tr.name));
    const db = document.createElement('button'); db.className = 'btn sm'; db.textContent = '×';
    db.addEventListener('click', () => deleteAsset('audio', tr.name));
    r.append(pb, db); row.append(r); aList.appendChild(row);
  }
}

function render() {
  $('pluginsDirLabel').textContent = pluginsDir;
  if (active) {
    const s = active.theme.seeds || {};
    $('activeDots').innerHTML = `<i style="background:${s.background || '#0b1020'}"></i><i style="background:${s.primary || '#60a5fa'}"></i><i style="background:${s.foreground || '#e2e8f0'}"></i>`;
    $('activeLabel').textContent = active.theme.label || active.themeId;
    $('activeMode').textContent = String(active.theme.mode || 'dark');
  }
  renderLibrary($('libraryList'));
  renderLibrary($('pickerPop'));
  renderInspector();
  renderStage();
  updatePathPreview();
}

// Tabs & UI bindings
document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => {
  document.querySelectorAll('.tab').forEach((x) => x.classList.remove('active'));
  document.querySelectorAll('.panel').forEach((x) => x.classList.remove('active'));
  t.classList.add('active');
  $(`tab-${t.getAttribute('data-tab')}`).classList.add('active');
}));
$('pickerBtn').addEventListener('click', () => $('pickerPop').classList.toggle('open'));
$('previewToggleBtn').addEventListener('click', () => {
  const sc = document.querySelector('.stage-col');
  if (!sc) return;
  const open = sc.classList.toggle('show-mobile');
  $('previewToggleBtn').classList.toggle('primary', open);
  $('previewToggleBtn').textContent = open ? 'Hide' : 'Preview';
  if (open) renderStage();
});
$('newThemeBtn').addEventListener('click', () => {
  const opening = !$('newDrawer').classList.contains('open');
  if (opening && active) newStarter = 'current';
  $('newDrawer').classList.toggle('open');
  renderStarters();
  updatePathPreview();
});
$('createCancelBtn').addEventListener('click', () => $('newDrawer').classList.remove('open'));
$('newName').addEventListener('input', updatePathPreview);
$('newModeType').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
  newModeType = b.getAttribute('data-val') === 'pack' ? 'pack' : 'standalone';
  setSeg('newModeType', newModeType); updatePathPreview();
}));
$('createConfirmBtn').addEventListener('click', async () => {
  const name = ($('newName') as HTMLInputElement).value.trim();
  if (!name) return notify('Enter a theme name first.', 'err');
  setStatus('CREATING...');
  const res: any = await app.callServerTool({
    name: 'ts_create_theme',
    arguments: {
      name, modeType: newModeType,
      targetPack: newModeType === 'pack' && active ? active.pluginDir : undefined,
      starter: newStarter,
      sourcePlugin: active?.pluginDir, sourceThemeId: active?.themeId,
    },
  });
  if (res?.isError) { setStatus('ERROR'); return notify(res.content?.[0]?.text || 'Create failed', 'err'); }
  themes = res.structuredContent.themes; active = res.structuredContent.active; loadDraft();
  ($('newName') as HTMLInputElement).value = ''; $('newDrawer').classList.remove('open');
  setStatus('CREATED'); notify(`Created at ${res.structuredContent.savedPath}`, 'ok'); render();
});

$('stageModeSeg').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
  stageMode = b.getAttribute('data-val') === 'home' ? 'home' : 'chat';
  setSeg('stageModeSeg', stageMode);
  $('mockChat').classList.toggle('hidden', stageMode === 'home');
  $('mockHome').classList.toggle('active', stageMode === 'home');
  renderStage();
}));
$('strongBtn').addEventListener('click', () => { strongPreview = !strongPreview; $('strongBtn').classList.toggle('on', strongPreview); renderStage(); });
function updateAutoApplyBtn() {
  const btn = $('autoApplyBtn');
  btn.textContent = autoApply ? 'AUTO ON' : 'AUTO OFF';
  btn.classList.toggle('on', autoApply);
}
function cancelAutoApply() {
  if (autoApplyTimer !== null) {
    window.clearTimeout(autoApplyTimer);
    autoApplyTimer = null;
  }
  queuedSave = false;
}
function scheduleAutoApply() {
  if (!autoApply || !active) return;
  if (autoApplyTimer !== null) window.clearTimeout(autoApplyTimer);
  setStatus('DIRTY...');
  autoApplyTimer = window.setTimeout(() => {
    autoApplyTimer = null;
    performSave(true);
  }, 450);
}
async function performSave(silent = false) {
  if (!active) return;
  if (inFlightSave) { queuedSave = true; return; }
  inFlightSave = true;
  setStatus('SAVING...');
  try {
    const res: any = await app.callServerTool({
      name: 'ts_save_theme',
      arguments: { pluginDir: active.pluginDir, themeId: active.themeId, mode: draftMode, seeds: draftSeeds, syntax: draftSyntax, studio: draftStudio },
    });
    if (res?.isError) {
      setStatus('ERROR');
      notify(res.content?.[0]?.text || 'Save failed', 'err');
      return;
    }
    themes = res.structuredContent.themes;
    active = res.structuredContent.active;
    if (!queuedSave) {
      loadDraft();
      render();
    }
    setStatus('SAVED');
    if (!silent) notify('Saved & compiled to Antigravity.', 'ok');
  } finally {
    inFlightSave = false;
    if (queuedSave) {
      queuedSave = false;
      performSave(true);
    }
  }
}

$('autoApplyBtn').addEventListener('click', () => {
  autoApply = !autoApply;
  try { localStorage.setItem('ts_auto_apply', autoApply ? '1' : '0'); } catch {}
  updateAutoApplyBtn();
  if (!autoApply) cancelAutoApply();
});
$('modeSeg').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { draftMode = b.getAttribute('data-val') === 'light' ? 'light' : 'dark'; setSeg('modeSeg', draftMode); scheduleAutoApply(); }));

const bindStudioSeg = (id: string, key: string) => $(id).querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
  draftStudio[key] = b.getAttribute('data-val'); setSeg(id, draftStudio[key]); renderStage(); scheduleAutoApply();
}));
bindStudioSeg('effectSeg', 'effectOverlay'); bindStudioSeg('speedSeg', 'rainSpeed');
bindStudioSeg('densitySeg', 'rainDensity'); bindStudioSeg('chatBgSeg', 'chatBackdrop');
bindStudioSeg('homeWpSeg', 'homeWallpaper'); bindStudioSeg('bgModeSeg', 'backgroundMode');
bindStudioSeg('mascotPosSeg', 'mascotPosition');

$('fxOpacity').addEventListener('input', (e) => { const v = Number((e.target as HTMLInputElement).value); $('fxOpacityVal').textContent = `${v}%`; draftStudio.rainOpacity = v / 100; renderStage(); scheduleAutoApply(); });
$('scanBtn').addEventListener('click', () => { draftStudio.crtScanlines = !draftStudio.crtScanlines; renderInspector(); renderStage(); scheduleAutoApply(); });
$('rrBtn').addEventListener('click', () => { draftStudio.roundRobin = !draftStudio.roundRobin; renderInspector(); scheduleAutoApply(); });
$('mascotBtn').addEventListener('click', () => { draftStudio.mascotEnabled = !draftStudio.mascotEnabled; renderInspector(); renderStage(); scheduleAutoApply(); });
$('bannerInput').addEventListener('input', (e) => { draftStudio.homeBannerText = (e.target as HTMLInputElement).value; renderStage(); scheduleAutoApply(); });
$('mascotX').addEventListener('input', (e) => { draftStudio.mascotOffsetX = Number((e.target as HTMLInputElement).value); $('mascotXVal').textContent = `${draftStudio.mascotOffsetX}px`; renderStage(); scheduleAutoApply(); });
$('mascotY').addEventListener('input', (e) => { draftStudio.mascotOffsetY = Number((e.target as HTMLInputElement).value); $('mascotYVal').textContent = `${draftStudio.mascotOffsetY}px`; renderStage(); scheduleAutoApply(); });
$('mascotScale').addEventListener('input', (e) => { draftStudio.mascotScale = Number((e.target as HTMLInputElement).value) / 100; $('mascotScaleVal').textContent = `${draftStudio.mascotScale.toFixed(1)}x`; renderStage(); scheduleAutoApply(); });

// Save / Reset / Rollback / Save As New / Export
$('resetBtn').addEventListener('click', () => { cancelAutoApply(); loadDraft(); renderInspector(); renderStage(); setStatus('RESET'); });
$('saveBtn').addEventListener('click', () => { cancelAutoApply(); performSave(false); });
$('rollbackBtn').addEventListener('click', async () => {
  if (!active) return;
  cancelAutoApply();
  setStatus('ROLLING BACK...');
  const res: any = await app.callServerTool({ name: 'ts_rollback', arguments: { pluginDir: active.pluginDir, themeId: active.themeId } });
  if (res?.isError) { setStatus('ERROR'); return notify(res.content?.[0]?.text || 'Rollback failed', 'err'); }
  themes = res.structuredContent.themes; active = res.structuredContent.active; loadDraft();
  setStatus('ROLLED BACK'); notify('Restored previous snapshot.', 'ok'); render();
});
$('saveAsBtn').addEventListener('click', () => { const r = $('saveAsRow'); r.style.display = r.style.display === 'flex' ? 'none' : 'flex'; });
$('saveAsCancel').addEventListener('click', () => { $('saveAsRow').style.display = 'none'; });
$('saveAsConfirm').addEventListener('click', async () => {
  if (!active) return;
  const newName = ($('saveAsInput') as HTMLInputElement).value.trim();
  if (!newName) return;
  setStatus('SAVING...');
  const res: any = await app.callServerTool({
    name: 'ts_save_as_new',
    arguments: { pluginDir: active.pluginDir, sourceThemeId: active.themeId, newName, modeType: 'standalone', mode: draftMode, seeds: draftSeeds, syntax: draftSyntax },
  });
  if (res?.isError) { setStatus('ERROR'); return notify(res.content?.[0]?.text || 'Save As New failed', 'err'); }
  themes = res.structuredContent.themes; active = res.structuredContent.active; loadDraft();
  ($('saveAsInput') as HTMLInputElement).value = ''; $('saveAsRow').style.display = 'none';
  setStatus('SAVED NEW'); notify(`Created ${res.structuredContent.savedPath}`, 'ok'); render();
});
$('exportBtn').addEventListener('click', async () => {
  if (!active) return;
  const res: any = await app.callServerTool({ name: 'ts_export_theme', arguments: { pluginDir: active.pluginDir } });
  if (res?.isError) return notify(res.content?.[0]?.text || 'Export failed', 'err');
  notify(`Exported to ${res.structuredContent.exportDir}`, 'ok');
});

// Client-side <canvas> resize for crisp lightweight cross-platform backdrops (zero ffmpeg!)
async function makeThumbBase64(file: File): Promise<string | undefined> {
  if (!file.type.startsWith('image/')) return undefined;
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const maxW = 960;
      const scale = Math.min(1, maxW / img.width);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.78));
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(undefined); };
    img.src = url;
  });
}

async function uploadAsset(kind: 'background' | 'mascot' | 'audio', input: HTMLInputElement) {
  const file = input.files?.[0]; input.value = '';
  if (!file || !active) return;
  setStatus('UPLOADING...');
  const thumbBase64 = kind === 'background' ? await makeThumbBase64(file) : undefined;
  const reader = new FileReader();
  reader.onload = async () => {
    const res: any = await app.callServerTool({
      name: 'ts_upload_asset',
      arguments: { pluginDir: active!.pluginDir, themeId: active!.themeId, kind, filename: file.name, base64: String(reader.result || ''), thumbBase64 },
    });
    if (res?.isError) { setStatus('ERROR'); return notify(res.content?.[0]?.text || 'Upload failed', 'err'); }
    themes = res.structuredContent.themes; active = res.structuredContent.active; loadDraft();
    setStatus('UPLOADED'); render();
  };
  reader.readAsDataURL(file);
}
$('bgUpload').addEventListener('change', (e) => uploadAsset('background', e.target as HTMLInputElement));
$('mascotUpload').addEventListener('change', (e) => uploadAsset('mascot', e.target as HTMLInputElement));
$('audioUpload').addEventListener('change', (e) => uploadAsset('audio', e.target as HTMLInputElement));

async function deleteAsset(kind: 'background' | 'mascot' | 'audio', filename: string) {
  if (!active) return;
  imgCache.delete(`${active.pluginDir}:${kind}:${filename}`);
  const res: any = await app.callServerTool({ name: 'ts_delete_asset', arguments: { pluginDir: active.pluginDir, themeId: active.themeId, kind, filename } });
  if (res?.structuredContent?.active) { active = res.structuredContent.active; loadDraft(); render(); }
}

// Lightweight audio playback + rain synth
const audioEls = new Map<string, HTMLAudioElement>();
async function toggleAudio(name: string) {
  if (!active) return;
  const ex = audioEls.get(name);
  if (ex) { ex.pause(); audioEls.delete(name); renderInspector(); return; }
  const res: any = await app.callServerTool({ name: 'ts_get_asset', arguments: { pluginDir: active.pluginDir, kind: 'audio', name } });
  const url = res?.structuredContent?.dataUrl;
  if (!url) return;
  const el = new Audio(url); el.loop = true; el.volume = 0.6;
  await el.play(); audioEls.set(name, el); renderInspector();
}
let actx: AudioContext | null = null, mg: GainNode | null = null, synthOn = false;
$('synthVol').addEventListener('input', (e) => { if (mg && actx) mg.gain.setTargetAtTime(Number((e.target as HTMLInputElement).value) / 100, actx.currentTime, 0.05); });
$('synthBtn').addEventListener('click', () => {
  if (synthOn) { actx?.close().catch(() => {}); actx = null; synthOn = false; $('synthBtn').textContent = 'PLAY'; $('synthBtn').classList.remove('on'); return; }
  const C = window.AudioContext || (window as any).webkitAudioContext;
  actx = new C(); mg = actx.createGain(); mg.gain.value = Number(($('synthVol') as HTMLInputElement).value) / 100; mg.connect(actx.destination);
  const len = actx.sampleRate * 3, buf = actx.createBuffer(2, len, actx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const out = buf.getChannelData(ch); let b0=0,b1=0,b2=0,b3=0,b4=0,b5=0,b6=0;
    for (let i = 0; i < len; i++) { const w = Math.random()*2-1; b0=0.99886*b0+w*0.0555; b1=0.99332*b1+w*0.075; b2=0.969*b2+w*0.1538; b3=0.8665*b3+w*0.3105; b4=0.55*b4+w*0.5329; b5=-0.7616*b5-w*0.0169; out[i]=(b0+b1+b2+b3+b4+b5+b6+w*0.5362)*0.065; b6=w*0.1159; }
  }
  const src = actx.createBufferSource(); src.buffer = buf; src.loop = true;
  const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3000;
  src.connect(lp); lp.connect(mg); src.start();
  synthOn = true; $('synthBtn').textContent = 'STOP'; $('synthBtn').classList.add('on');
});

function parseCssColorToRgb(val: string): [number, number, number] | null {
  const s = (val || '').trim();
  if (!s) return null;
  if (s.startsWith('#')) return hexToRgb(s);
  const m = s.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  return null;
}

function findMatchingRunningTheme(ctx: any): ThemeSummary | null {
  const bgRaw = ctx?.styles?.variables?.['--color-background-primary'];
  const bgRgb = parseCssColorToRgb(String(bgRaw || ''));
  if (!bgRgb || !themes.length) return null;
  const hostMode = ctx?.theme === 'light' ? 'light' : ctx?.theme === 'dark' ? 'dark' : null;
  let best: { theme: ThemeSummary; dist: number } | null = null;
  for (const t of themes) {
    if (hostMode && t.mode !== hostMode) continue;
    const tRgb = parseCssColorToRgb(t.swatch[0] || '');
    if (!tRgb) continue;
    const dist = Math.hypot(bgRgb[0] - tRgb[0], bgRgb[1] - tRgb[1], bgRgb[2] - tRgb[2]);
    if (dist <= 18 && (!best || dist < best.dist)) {
      best = { theme: t, dist };
    }
  }
  return best ? best.theme : null;
}

async function syncToHostTheme(ctx: any, force = false) {
  const bgRaw = String(ctx?.styles?.variables?.['--color-background-primary'] || '');
  const key = `${ctx?.theme || ''}:${bgRaw}`;
  if (!force && key === lastHostBgKey) return;
  lastHostBgKey = key;
  const match = findMatchingRunningTheme(ctx);
  if (!match) return;
  if (active && active.pluginDir === match.pluginDir && active.themeId === match.themeId) return;
  cancelAutoApply();
  const res: any = await app.callServerTool({ name: 'ts_get_theme', arguments: { pluginDir: match.pluginDir, themeId: match.themeId } });
  if (res?.structuredContent?.active) {
    themes = res.structuredContent.themes || themes;
    active = res.structuredContent.active;
    loadDraft();
    render();
  }
}

const app = new App({ name: 'Theme Studio', version: '1.0.0' }, {});
app.ontoolresult = (r: any) => {
  const sc = r?.structuredContent;
  if (!sc) return;
  if (sc.pluginsDir) pluginsDir = sc.pluginsDir;
  if (sc.themes) themes = sc.themes;
  if (sc.starters) starters = sc.starters;
  if (sc.viewMode === 'quick' || sc.viewMode === 'studio') {
    viewMode = sc.viewMode;
    document.body.classList.toggle('quick-mode', viewMode === 'quick');
    if (viewMode === 'quick') {
      document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('active', x.getAttribute('data-tab') === 'backdrop'));
      document.querySelectorAll('.panel').forEach((x) => x.classList.toggle('active', x.id === 'tab-backdrop'));
      try {
        const stored = localStorage.getItem('ts_auto_apply');
        autoApply = stored === null ? true : stored === '1';
      } catch { autoApply = true; }
      updateAutoApplyBtn();
    } else {
      try { autoApply = localStorage.getItem('ts_auto_apply') === '1'; } catch {}
      updateAutoApplyBtn();
    }
  }
  if (sc.active) { active = sc.active; loadDraft(); }
  render();
  if (!autoMatchDone) {
    autoMatchDone = true;
    const ctx: any = app.getHostContext();
    if (ctx) syncToHostTheme(ctx, true);
  }
};
app.onhostcontextchanged = (ctx: any) => {
  if (ctx?.theme) applyDocumentTheme(ctx.theme);
  if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
  if (themes.length) syncToHostTheme(ctx, false);
};
(async () => {
  await app.connect();
  const ctx: any = app.getHostContext();
  if (ctx?.theme) applyDocumentTheme(ctx.theme);
  if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
})();

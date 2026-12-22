import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';

type PackSummary = { slug: string; displayName: string; hasCustomGenerator: boolean };
type VariantInfo = { slug: string; palette: any; contrast: Record<string, number> };
type AudioTrack = { name: string; sizeBytes: number; mimeType: string };
type PackState = {
  slug: string;
  meta: any;
  toggles: any;
  variants: VariantInfo[];
  backgrounds: string[];
  mascots: string[];
  audioTracks: AudioTrack[];
  hasCustomGenerator: boolean;
};

let packs: PackSummary[] = [];
let pack: PackState | null = null;
let selectedVariantSlug = '';
let draftSeeds: Record<string, string> = {};
let draftMode: 'dark' | 'light' = 'dark';

const EDITABLE_SEEDS = [
  'background', 'foreground', 'primary', 'primaryForeground',
  'sidebar', 'card', 'codeForeground', 'link',
  'success', 'warning', 'error',
];

const $ = (id: string) => document.getElementById(id)!;
const statusPill = $('statusPill');
const packSelect = $('packSelect') as HTMLSelectElement;
const variantSelect = $('variantSelect') as HTMLSelectElement;
const palLabel = $('palLabel') as HTMLInputElement;
const colorGrid = $('colorGrid');
const contrastBadges = $('contrastBadges');
const palettePreview = $('palettePreview');
const bgList = $('bgList');
const mascotList = $('mascotList');
const audioList = $('audioList');

function setStatus(msg: string) { statusPill.textContent = msg; }
function setSeg(id: string, val: string) {
  const el = $(id);
  el.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.getAttribute('data-val') === val));
}

// Tabs
document.querySelectorAll('.tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
    document.querySelectorAll('.panel').forEach((p) => p.classList.remove('active'));
    tab.classList.add('active');
    $(`tab-${tab.getAttribute('data-tab')}`).classList.add('active');
  });
});

// New Pack Drawer
$('newPackBtn').addEventListener('click', () => $('newPackDrawer').classList.toggle('open'));
$('createPackCancel').addEventListener('click', () => $('newPackDrawer').classList.remove('open'));
$('createPackConfirm').addEventListener('click', async () => {
  const name = ($('newPackName') as HTMLInputElement).value.trim();
  const template = ($('newPackTemplate') as HTMLSelectElement).value;
  if (!name) return;
  setStatus('CREATING...');
  const res: any = await app.callServerTool({ name: 'ts_create_pack', arguments: { name, template } });
  if (res?.isError) {
    setStatus('ERROR');
    return;
  }
  if (res?.structuredContent?.packs) packs = res.structuredContent.packs;
  if (res?.structuredContent?.pack) {
    pack = res.structuredContent.pack;
    selectedVariantSlug = pack!.variants[0]?.slug || '';
  }
  ($('newPackName') as HTMLInputElement).value = '';
  $('newPackDrawer').classList.remove('open');
  setStatus('CREATED');
  render();
});

$('exportBtn').addEventListener('click', async () => {
  if (!pack) return;
  setStatus('EXPORTING...');
  const res: any = await app.callServerTool({ name: 'ts_export_pack', arguments: { pack: pack.slug } });
  setStatus(res?.structuredContent?.ok ? 'EXPORTED' : 'ERROR');
});

packSelect.addEventListener('change', async () => {
  setStatus('LOADING...');
  const res: any = await app.callServerTool({ name: 'ts_get_pack', arguments: { pack: packSelect.value } });
  if (res?.structuredContent?.pack) {
    pack = res.structuredContent.pack;
    selectedVariantSlug = pack!.variants[0]?.slug || '';
    setStatus('SYNCED');
    render();
  }
});

function renderPreview() {
  const bg = draftSeeds.background || '#0b1020';
  const fg = draftSeeds.foreground || '#e2e8f0';
  const card = draftSeeds.card || '#11182c';
  const primary = draftSeeds.primary || '#60a5fa';
  const pfg = draftSeeds.primaryForeground || '#07101e';
  const code = draftSeeds.codeForeground || primary;
  palettePreview.style.background = bg;
  palettePreview.style.color = fg;
  palettePreview.innerHTML = `<div style="margin-bottom:6px;">Assistant text preview with <code style="color:${code}; background:rgba(128,128,128,0.16); padding:1px 4px; border-radius:4px;">inline_code()</code></div><div style="display:flex; justify-content:space-between; align-items:center; background:${card}; padding:6px 8px; border-radius:6px;"><span>User prompt card</span><span style="background:${primary}; color:${pfg}; padding:2px 8px; border-radius:5px; font-weight:600; font-size:11px;">Send</span></div>`;
}

function renderPaletteTab() {
  if (!pack) return;
  variantSelect.innerHTML = '';
  for (const v of pack.variants) {
    const opt = document.createElement('option');
    opt.value = v.slug;
    opt.textContent = v.palette.label || v.slug;
    opt.selected = v.slug === selectedVariantSlug;
    variantSelect.appendChild(opt);
  }
  const activeV = pack.variants.find((v) => v.slug === selectedVariantSlug) || pack.variants[0];
  if (!activeV) return;
  selectedVariantSlug = activeV.slug;
  palLabel.value = activeV.palette.label || activeV.slug;
  draftMode = activeV.palette.mode === 'light' ? 'light' : 'dark';
  draftSeeds = { ...activeV.palette.seeds };
  setSeg('palModeSeg', draftMode);

  colorGrid.innerHTML = '';
  for (const key of EDITABLE_SEEDS) {
    const raw = (draftSeeds[key] || '#000000').slice(0, 7);
    const div = document.createElement('div');
    div.className = 'color-item';
    div.innerHTML = `<label>${key}</label>`;
    const inp = document.createElement('input');
    inp.type = 'color';
    inp.value = raw.length === 7 ? raw : '#4fc3f7';
    inp.addEventListener('input', () => {
      draftSeeds[key] = inp.value;
      renderPreview();
    });
    div.appendChild(inp);
    colorGrid.appendChild(div);
  }

  contrastBadges.innerHTML = '';
  const checks = [
    ['Body/BG', activeV.contrast.bodyBg, 4.5],
    ['Body/Card', activeV.contrast.bodyCard, 4.5],
    ['PrimaryBtn', activeV.contrast.primaryBtn, 4.5],
    ['Code/BG', activeV.contrast.codeBg, 3.0],
    ['Link/BG', activeV.contrast.linkBg, 3.0],
    ['Comment', activeV.contrast.commentBg, 3.0],
  ] as const;
  for (const [label, ratio, min] of checks) {
    const b = document.createElement('span');
    b.className = `badge ${ratio >= min ? 'pass' : 'warn'}`;
    b.textContent = `${label} ${ratio}:1`;
    contrastBadges.appendChild(b);
  }
  renderPreview();
}

variantSelect.addEventListener('change', () => {
  selectedVariantSlug = variantSelect.value;
  renderPaletteTab();
});
$('palModeSeg').querySelectorAll('button').forEach((btn) => {
  btn.addEventListener('click', () => {
    draftMode = btn.getAttribute('data-val') === 'light' ? 'light' : 'dark';
    setSeg('palModeSeg', draftMode);
  });
});
$('savePaletteBtn').addEventListener('click', async () => {
  if (!pack || !selectedVariantSlug) return;
  setStatus('SYNCING...');
  const res: any = await app.callServerTool({
    name: 'ts_save_palette',
    arguments: { pack: pack.slug, variant: selectedVariantSlug, label: palLabel.value, mode: draftMode, seeds: draftSeeds },
  });
  if (res?.structuredContent?.pack) {
    pack = res.structuredContent.pack;
    setStatus(res.structuredContent.buildOk === false ? 'ERROR' : 'SYNCED');
    render();
  }
});

async function patchToggles(patch: Record<string, any>) {
  if (!pack) return;
  pack.toggles = { ...pack.toggles, ...patch };
  renderToggles();
  setStatus('SYNCING...');
  const res: any = await app.callServerTool({ name: 'ts_update_toggles', arguments: { pack: pack.slug, patch } });
  if (res?.structuredContent?.pack) {
    pack = res.structuredContent.pack;
    setStatus(res.structuredContent.buildOk === false ? 'ERROR' : 'SYNCED');
    render();
  }
}

function renderToggles() {
  if (!pack) return;
  const t = pack.toggles;
  setSeg('effectSeg', t.effectOverlay || 'rain45');
  setSeg('rainSpeedSeg', t.rainSpeed || 'medium');
  setSeg('rainDensitySeg', t.rainDensity || 'medium');
  setSeg('chatBackdropSeg', t.chatBackdrop || 'apartment');
  setSeg('homeWallpaperSeg', t.homeWallpaper || 'official');
  setSeg('bgModeSeg', t.backgroundMode || 'variant');
  setSeg('mascotPosSeg', t.mascotPosition || 'right');

  const op = Math.round((t.rainOpacity ?? 0.45) * 100);
  ($('rainOpacity') as HTMLInputElement).value = String(op);
  $('rainOpacityVal').textContent = `${op}%`;

  $('crtScanlinesBtn').textContent = t.crtScanlines ? 'ON' : 'OFF';
  $('crtScanlinesBtn').classList.toggle('on', Boolean(t.crtScanlines));
  $('roundRobinBtn').textContent = t.roundRobin ? 'ON' : 'OFF';
  $('roundRobinBtn').classList.toggle('on', Boolean(t.roundRobin));
  $('mascotEnabledBtn').textContent = t.mascotEnabled ? 'ON' : 'OFF';
  $('mascotEnabledBtn').classList.toggle('on', Boolean(t.mascotEnabled));

  ($('mascotX') as HTMLInputElement).value = String(t.mascotOffsetX ?? 24);
  $('mascotXVal').textContent = `${t.mascotOffsetX ?? 24}px`;
  ($('mascotY') as HTMLInputElement).value = String(t.mascotOffsetY ?? 160);
  $('mascotYVal').textContent = `${t.mascotOffsetY ?? 160}px`;
  ($('mascotScale') as HTMLInputElement).value = String(Math.round((t.mascotScale ?? 1) * 100));
  $('mascotScaleVal').textContent = `${(t.mascotScale ?? 1).toFixed(1)}x`;
  if (document.activeElement !== $('homeBannerInput')) {
    ($('homeBannerInput') as HTMLInputElement).value = t.homeBannerText || '';
  }
  $('rainSyncLabel').textContent = `Synced: ${t.rainDensity || 'medium'} · ${t.rainSpeed || 'medium'}`;
  updateSynthProfile();
}

function bindSeg(id: string, key: string) {
  $(id).querySelectorAll('button').forEach((b) => {
    b.addEventListener('click', () => patchToggles({ [key]: b.getAttribute('data-val') }));
  });
}
bindSeg('effectSeg', 'effectOverlay');
bindSeg('rainSpeedSeg', 'rainSpeed');
bindSeg('rainDensitySeg', 'rainDensity');
bindSeg('chatBackdropSeg', 'chatBackdrop');
bindSeg('homeWallpaperSeg', 'homeWallpaper');
bindSeg('bgModeSeg', 'backgroundMode');
bindSeg('mascotPosSeg', 'mascotPosition');

$('rainOpacity').addEventListener('input', (e) => ($('rainOpacityVal').textContent = `${(e.target as HTMLInputElement).value}%`));
$('rainOpacity').addEventListener('change', (e) => patchToggles({ rainOpacity: Number((e.target as HTMLInputElement).value) / 100 }));
$('crtScanlinesBtn').addEventListener('click', () => pack && patchToggles({ crtScanlines: !pack.toggles.crtScanlines }));
$('roundRobinBtn').addEventListener('click', () => pack && patchToggles({ roundRobin: !pack.toggles.roundRobin }));
$('mascotEnabledBtn').addEventListener('click', () => pack && patchToggles({ mascotEnabled: !pack.toggles.mascotEnabled }));
$('mascotX').addEventListener('input', (e) => ($('mascotXVal').textContent = `${(e.target as HTMLInputElement).value}px`));
$('mascotX').addEventListener('change', (e) => patchToggles({ mascotOffsetX: Number((e.target as HTMLInputElement).value) }));
$('mascotY').addEventListener('input', (e) => ($('mascotYVal').textContent = `${(e.target as HTMLInputElement).value}px`));
$('mascotY').addEventListener('change', (e) => patchToggles({ mascotOffsetY: Number((e.target as HTMLInputElement).value) }));
$('mascotScale').addEventListener('input', (e) => ($('mascotScaleVal').textContent = `${(Number((e.target as HTMLInputElement).value) / 100).toFixed(1)}x`));
$('mascotScale').addEventListener('change', (e) => patchToggles({ mascotScale: Number((e.target as HTMLInputElement).value) / 100 }));
$('homeBannerBtn').addEventListener('click', () => patchToggles({ homeBannerText: ($('homeBannerInput') as HTMLInputElement).value.trim() }));

function renderLists() {
  if (!pack) return;
  // Backgrounds
  bgList.innerHTML = '';
  if (!pack.backgrounds.length) {
    bgList.innerHTML = '<div class="sub">No custom backgrounds uploaded yet.</div>';
  } else {
    pack.backgrounds.forEach((name, idx) => {
      const active = pack!.toggles.backgroundMode === 'gallery' && (pack!.toggles.galleryIndex % pack!.backgrounds.length) === idx;
      const item = document.createElement('div');
      item.className = `list-item ${active ? 'active' : ''}`;
      item.innerHTML = `<span style="font-family:var(--mono); font-size:11.5px;">${name}</span>`;
      const actions = document.createElement('div');
      actions.style.display = 'flex';
      actions.style.gap = '6px';
      const useBtn = document.createElement('button');
      useBtn.className = 'btn';
      useBtn.textContent = active ? 'Active' : 'Use';
      useBtn.addEventListener('click', () => patchToggles({ backgroundMode: 'gallery', galleryIndex: idx }));
      const delBtn = document.createElement('button');
      delBtn.className = 'btn danger';
      delBtn.textContent = '×';
      delBtn.addEventListener('click', () => deleteAsset('background', name));
      actions.append(useBtn, delBtn);
      item.appendChild(actions);
      bgList.appendChild(item);
    });
  }

  // Mascots
  mascotList.innerHTML = '';
  if (!pack.mascots.length) {
    mascotList.innerHTML = '<div class="sub">Upload a transparent PNG/WebP sprite to use a mascot.</div>';
  } else {
    for (const name of pack.mascots) {
      const active = pack.toggles.mascotFile === name || (!pack.toggles.mascotFile && name === pack.mascots[0]);
      const item = document.createElement('div');
      item.className = `list-item ${active ? 'active' : ''}`;
      item.innerHTML = `<span style="font-family:var(--mono); font-size:11.5px;">${name}</span>`;
      const actions = document.createElement('div');
      actions.style.display = 'flex';
      actions.style.gap = '6px';
      const useBtn = document.createElement('button');
      useBtn.className = 'btn';
      useBtn.textContent = active ? 'Selected' : 'Use';
      useBtn.addEventListener('click', () => patchToggles({ mascotEnabled: true, mascotFile: name }));
      const delBtn = document.createElement('button');
      delBtn.className = 'btn danger';
      delBtn.textContent = '×';
      delBtn.addEventListener('click', () => deleteAsset('mascot', name));
      actions.append(useBtn, delBtn);
      item.appendChild(actions);
      mascotList.appendChild(item);
    }
  }

  // Audio tracks (multi-track mixer)
  audioList.innerHTML = '';
  if (!pack.audioTracks.length) {
    audioList.innerHTML = '<div class="sub">Upload .mp3/.ogg/.wav tracks to layer them in the mixer.</div>';
  } else {
    for (const tr of pack.audioTracks) {
      const isPlaying = activeAudio.has(tr.name);
      const item = document.createElement('div');
      item.className = `list-item ${isPlaying ? 'active' : ''}`;
      const info = document.createElement('div');
      info.innerHTML = `<div style="font-size:12px;">${tr.name}</div><div class="sub">${(tr.sizeBytes / 1024).toFixed(0)} KB</div>`;
      const right = document.createElement('div');
      right.className = 'slider-wrap';
      const vol = document.createElement('input');
      vol.type = 'range';
      vol.min = '0';
      vol.max = '100';
      vol.value = String(trackVols.get(tr.name) ?? 60);
      vol.style.width = '70px';
      vol.addEventListener('input', () => {
        trackVols.set(tr.name, Number(vol.value));
        const el = activeAudio.get(tr.name);
        if (el) el.volume = Number(vol.value) / 100;
      });
      const playBtn = document.createElement('button');
      playBtn.className = `toggle-btn ${isPlaying ? 'on' : ''}`;
      playBtn.textContent = isPlaying ? 'STOP' : 'PLAY';
      playBtn.addEventListener('click', () => toggleTrack(tr.name));
      const delBtn = document.createElement('button');
      delBtn.className = 'btn danger';
      delBtn.textContent = '×';
      delBtn.addEventListener('click', () => deleteAsset('audio', tr.name));
      right.append(vol, playBtn, delBtn);
      item.append(info, right);
      audioList.appendChild(item);
    }
  }
}

async function handleUpload(kind: 'background' | 'mascot' | 'audio', input: HTMLInputElement) {
  const file = input.files?.[0];
  input.value = '';
  if (!file || !pack) return;
  setStatus('UPLOADING...');
  const reader = new FileReader();
  reader.onload = async () => {
    const base64 = String(reader.result || '');
    const res: any = await app.callServerTool({
      name: 'ts_upload_asset',
      arguments: { pack: pack!.slug, kind, filename: file.name, base64 },
    });
    if (res?.isError) {
      setStatus('ERROR');
      return;
    }
    if (res?.structuredContent?.pack) pack = res.structuredContent.pack;
    setStatus('UPLOADED');
    render();
  };
  reader.readAsDataURL(file);
}

$('bgUpload').addEventListener('change', (e) => handleUpload('background', e.target as HTMLInputElement));
$('mascotUpload').addEventListener('change', (e) => handleUpload('mascot', e.target as HTMLInputElement));
$('audioUpload').addEventListener('change', (e) => handleUpload('audio', e.target as HTMLInputElement));

async function deleteAsset(kind: 'background' | 'mascot' | 'audio', filename: string) {
  if (!pack) return;
  setStatus('DELETING...');
  const res: any = await app.callServerTool({ name: 'ts_delete_asset', arguments: { pack: pack.slug, kind, filename } });
  if (res?.structuredContent?.pack) pack = res.structuredContent.pack;
  setStatus('SYNCED');
  render();
}

// Multi-track Audio Mixer
const activeAudio = new Map<string, HTMLAudioElement>();
const trackVols = new Map<string, number>();

async function toggleTrack(name: string) {
  if (!pack) return;
  const existing = activeAudio.get(name);
  if (existing) {
    existing.pause();
    activeAudio.delete(name);
    renderLists();
    return;
  }
  setStatus('LOADING...');
  const res: any = await app.callServerTool({ name: 'ts_get_audio', arguments: { pack: pack.slug, name } });
  const dataUrl = res?.structuredContent?.dataUrl;
  if (!dataUrl) { setStatus('ERROR'); return; }
  const el = new Audio(dataUrl);
  el.loop = true;
  el.volume = (trackVols.get(name) ?? 60) / 100;
  await el.play();
  activeAudio.set(name, el);
  setStatus('PLAYING');
  renderLists();
}

// Built-in Adaptive Rain + Optional CRT Hum
let audioCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let bedFilter: BiquadFilterNode | null = null;
let bedGain: GainNode | null = null;
let humGain: GainNode | null = null;
let synthOn = false;
let humOn = false;

function updateSynthProfile() {
  if (!audioCtx || !synthOn || !pack) return;
  const d = pack.toggles.rainDensity || 'medium';
  const s = pack.toggles.rainSpeed || 'medium';
  const bed = d === 'light' ? 0.25 : d === 'heavy' ? 0.78 : 0.48;
  const lp = (d === 'light' ? 2200 : d === 'heavy' ? 5400 : 3600) * (s === 'slow' ? 0.82 : s === 'fast' ? 1.2 : 1.0);
  if (bedGain) bedGain.gain.setTargetAtTime(bed, audioCtx.currentTime, 0.25);
  if (bedFilter) bedFilter.frequency.setTargetAtTime(lp, audioCtx.currentTime, 0.25);
  if (humGain) humGain.gain.setTargetAtTime(humOn ? 0.008 : 0, audioCtx.currentTime, 0.2);
}

$('synthVol').addEventListener('input', (e) => {
  if (masterGain && audioCtx) masterGain.gain.setTargetAtTime(Number((e.target as HTMLInputElement).value) / 100, audioCtx.currentTime, 0.05);
});
$('crtHumBtn').addEventListener('click', () => {
  humOn = !humOn;
  $('crtHumBtn').textContent = humOn ? 'ON' : 'OFF';
  $('crtHumBtn').classList.toggle('on', humOn);
  updateSynthProfile();
});
$('synthPlayBtn').addEventListener('click', () => {
  if (synthOn) {
    audioCtx?.close().catch(() => {});
    audioCtx = null;
    synthOn = false;
    $('synthPlayBtn').textContent = 'PLAY';
    $('synthPlayBtn').classList.remove('on');
    return;
  }
  const Ctx = window.AudioContext || (window as any).webkitAudioContext;
  audioCtx = new Ctx();
  masterGain = audioCtx.createGain();
  masterGain.gain.value = Number(($('synthVol') as HTMLInputElement).value) / 100;
  masterGain.connect(audioCtx.destination);
  const len = audioCtx.sampleRate * 3;
  const buf = audioCtx.createBuffer(2, len, audioCtx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const out = buf.getChannelData(ch);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520; b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.0168980;
      out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.065; b6 = w * 0.115926;
    }
  }
  const src = audioCtx.createBufferSource();
  src.buffer = buf; src.loop = true;
  bedFilter = audioCtx.createBiquadFilter(); bedFilter.type = 'lowpass'; bedFilter.frequency.value = 3200;
  bedGain = audioCtx.createGain(); bedGain.gain.value = 0.45;
  src.connect(bedFilter); bedFilter.connect(bedGain); bedGain.connect(masterGain); src.start();

  const hum = audioCtx.createOscillator(); hum.type = 'sine'; hum.frequency.value = 120;
  humGain = audioCtx.createGain(); humGain.gain.value = humOn ? 0.008 : 0;
  hum.connect(humGain); humGain.connect(masterGain); hum.start();

  synthOn = true;
  $('synthPlayBtn').textContent = 'STOP';
  $('synthPlayBtn').classList.add('on');
  updateSynthProfile();
});

function render() {
  packSelect.innerHTML = '';
  for (const p of packs) {
    const opt = document.createElement('option');
    opt.value = p.slug;
    opt.textContent = p.displayName;
    opt.selected = pack?.slug === p.slug;
    packSelect.appendChild(opt);
  }
  renderPaletteTab();
  renderToggles();
  renderLists();
}

const app = new App({ name: 'Theme Studio', version: '0.1.0' }, {});
app.ontoolresult = (result: any) => {
  if (result?.structuredContent?.packs) packs = result.structuredContent.packs;
  if (result?.structuredContent?.pack) {
    pack = result.structuredContent.pack;
    selectedVariantSlug = pack!.variants[0]?.slug || '';
  }
  render();
};
app.onhostcontextchanged = (ctx: any) => {
  if (ctx?.theme) applyDocumentTheme(ctx.theme);
  if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
};

(async () => {
  await app.connect();
  const ctx: any = app.getHostContext();
  if (ctx?.theme) applyDocumentTheme(ctx.theme);
  if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
})();

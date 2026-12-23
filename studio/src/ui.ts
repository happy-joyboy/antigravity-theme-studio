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
  historyCount?: number;
  hasCustomGenerator: boolean;
};

let packs: PackSummary[] = [];
let pack: PackState | null = null;
let selectedVariantSlug = '';
let draftSeeds: Record<string, string> = {};
let draftSyntax: Record<string, string> = {};
let draftMode: 'dark' | 'light' = 'dark';
let stageMode: 'chat' | 'home' = 'chat';
let strongContrastPreview = false;

const imgCache = new Map<string, string>();

const SEED_FIELDS: Array<[string, string]> = [
  ['background', 'Background'],
  ['sidebar', 'Sidebar'],
  ['card', 'Card'],
  ['foreground', 'Body Text'],
  ['primary', 'Primary Btn'],
  ['primaryForeground', 'Btn Text'],
  ['codeForeground', 'Inline Code'],
  ['link', 'Link'],
  ['success', 'Success'],
  ['warning', 'Warning'],
  ['error', 'Error'],
];

const $ = (id: string) => document.getElementById(id)!;
const statusPill = $('statusPill');
const packSelect = $('packSelect') as HTMLSelectElement;
const variantSelect = $('variantSelect') as HTMLSelectElement;
const colorGrid = $('colorGrid');
const contrastBadges = $('contrastBadges');
const bgGrid = $('bgGrid');
const mascotGrid = $('mascotGrid');
const audioList = $('audioList');

function setStatus(msg: string) { statusPill.textContent = msg; }
function showError(msg: string) {
  const el = document.getElementById('errBanner');
  if (!el) return;
  if (!msg) { el.style.display = 'none'; el.textContent = ''; return; }
  el.textContent = msg;
  el.style.display = 'block';
  window.setTimeout(() => { if (el.textContent === msg) { el.style.display = 'none'; } }, 6000);
}
function extractToolError(res: any): string {
  return res?.content?.[0]?.text || res?.structuredContent?.buildOutput || 'Operation failed';
}
function setSeg(id: string, val: string) {
  $(id).querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.getAttribute('data-val') === val));
}

function hexToRgb(h: string): [number, number, number] {
  let s = (h || '#000000').replace('#', '');
  if (s.length === 3) s = s.split('').map((c) => c + c).join('');
  s = s.slice(0, 6);
  return [parseInt(s.slice(0, 2), 16) || 0, parseInt(s.slice(2, 4), 16) || 0, parseInt(s.slice(4, 6), 16) || 0];
}
function relLum(h: string): number {
  const [r, g, b] = hexToRgb(h).map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function wcag(c1: string, c2: string): number {
  const l1 = relLum(c1), l2 = relLum(c2);
  return Number(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)).toFixed(2));
}

document.querySelectorAll('.tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
    document.querySelectorAll('.panel').forEach((p) => p.classList.remove('active'));
    tab.classList.add('active');
    $(`tab-${tab.getAttribute('data-tab')}`).classList.add('active');
  });
});

$('stageModeSeg').querySelectorAll('button').forEach((b) => {
  b.addEventListener('click', () => {
    stageMode = b.getAttribute('data-val') === 'home' ? 'home' : 'chat';
    setSeg('stageModeSeg', stageMode);
    $('mockChat').classList.toggle('hidden', stageMode === 'home');
    $('mockHome').classList.toggle('active', stageMode === 'home');
    renderStage();
  });
});
$('strongContrastBtn').addEventListener('click', () => {
  strongContrastPreview = !strongContrastPreview;
  $('strongContrastBtn').classList.toggle('on', strongContrastPreview);
  renderStage();
});
$('collapseStageBtn').addEventListener('click', () => {
  const vp = $('stageViewport');
  vp.classList.toggle('collapsed');
  $('collapseStageBtn').textContent = vp.classList.contains('collapsed') ? '▸' : '▾';
});

$('newPackBtn').addEventListener('click', () => $('newPackDrawer').classList.toggle('open'));
$('createPackCancel').addEventListener('click', () => $('newPackDrawer').classList.remove('open'));
$('createPackConfirm').addEventListener('click', async () => {
  const name = ($('newPackName') as HTMLInputElement).value.trim();
  const template = ($('newPackTemplate') as HTMLSelectElement).value;
  if (!name) return;
  setStatus('CREATING...');
  const res: any = await app.callServerTool({ name: 'ts_create_pack', arguments: { name, template } });
  if (res?.isError) { setStatus('ERROR'); showError(extractToolError(res)); return; }
  showError('');
  if (res?.structuredContent?.packs) packs = res.structuredContent.packs;
  if (res?.structuredContent?.pack) {
    pack = res.structuredContent.pack;
    selectedVariantSlug = pack!.variants[0]?.slug || '';
    loadDraftFromVariant();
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
    loadDraftFromVariant();
    setStatus('SYNCED');
    render();
  }
});

function loadDraftFromVariant() {
  if (!pack) return;
  const v = pack.variants.find((x) => x.slug === selectedVariantSlug) || pack.variants[0];
  if (!v) return;
  selectedVariantSlug = v.slug;
  draftMode = v.palette.mode === 'light' ? 'light' : 'dark';
  draftSeeds = { ...v.palette.seeds };
  draftSyntax = { ...(v.palette.syntax || {}) };
}

async function getPreviewImage(kind: 'background' | 'mascot' | 'variant-home', key: string): Promise<string | null> {
  if (!pack) return null;
  const cacheKey = `${pack.slug}:${kind}:${key}`;
  if (imgCache.has(cacheKey)) return imgCache.get(cacheKey)!;
  try {
    const args: any = { pack: pack.slug, kind };
    if (kind === 'variant-home') args.variant = key;
    else args.name = key;
    const res: any = await app.callServerTool({ name: 'ts_get_image', arguments: args });
    const dataUrl = res?.structuredContent?.dataUrl;
    if (dataUrl) {
      imgCache.set(cacheKey, dataUrl);
      return dataUrl;
    }
  } catch {}
  return null;
}

function renderStageOverlay(container: HTMLElement, effect: string, speed: string, density: string, opacity: number, fg: string, primary: string) {
  const sig = `${effect}:${speed}:${density}:${opacity}:${fg}:${primary}`;
  if (container.getAttribute('data-sig') === sig) return;
  container.setAttribute('data-sig', sig);
  container.innerHTML = '';
  if (effect === 'none') return;

  const count = density === 'light' ? 14 : density === 'heavy' ? 42 : 26;
  const durBase = speed === 'slow' ? 5.5 : speed === 'fast' ? 1.9 : 3.3;
  const animName = effect === 'rain45' ? 'fxRain' : effect === 'snow' ? 'fxSnow' : 'fxDust';
  const glyphs = effect === 'rain45' ? ['/', '/', "'", '.'] : effect === 'snow' ? ['*', '·', '.'] : ['·', '+'];

  for (let i = 0; i < count; i++) {
    const span = document.createElement('span');
    span.className = 'fx-p';
    span.textContent = glyphs[i % glyphs.length];
    span.style.left = `${(i * 37) % 125}%`;
    span.style.top = `${((i * 53) % 125) - 20}%`;
    span.style.color = i % 2 === 0 ? primary : fg;
    span.style.fontSize = effect === 'rain45' ? `${11 + (i % 5)}px` : `${9 + (i % 4)}px`;
    span.style.opacity = String((0.35 + ((i * 19) % 55) / 100) * opacity);
    const dur = durBase + ((i * 7) % 10) * 0.25;
    span.style.animation = `${animName} ${dur.toFixed(2)}s linear -${((i * 1.3) % dur).toFixed(2)}s infinite`;
    container.appendChild(span);
  }
}

async function renderStage() {
  if (!pack) return;
  const t = pack.toggles;
  const s = draftSeeds;
  const syn = draftSyntax;
  const bg = s.background || '#0b1020';
  const sb = s.sidebar || '#070b17';
  const card = s.card || '#11182c';
  const fg = s.foreground || '#e2e8f0';
  const pri = s.primary || '#60a5fa';
  const pfg = s.primaryForeground || '#07101e';
  const code = s.codeForeground || pri;
  const link = s.link || pri;

  const activeV = pack.variants.find((v) => v.slug === selectedVariantSlug);
  $('stageLabel').textContent = `${pack.meta.displayName || pack.slug} · ${activeV?.palette?.label || selectedVariantSlug}`;

  const mockSb = $('mockSidebar');
  mockSb.style.background = sb;
  mockSb.style.color = fg;
  mockSb.style.borderRightColor = s.border || 'rgba(128,128,128,0.22)';
  $('mockSbActive').style.color = pri;

  const mockMain = $('mockMain');
  mockMain.style.background = bg;
  mockMain.style.color = fg;

  const userMsg = $('mockUserMsg');
  userMsg.style.background = card;
  userMsg.style.borderColor = s.cardBorder || 'rgba(128,128,128,0.25)';

  $('mockInlineCode').style.color = code;
  $('mockLink').style.color = link;

  $('mockCodeBlock').innerHTML =
    `<span style="color:${syn.comment || '#7c93b8'}">// live syntax preview</span>\n` +
    `<span style="color:${syn.keyword || '#a78bfa'}">const</span> <span style="color:${syn.variable || fg}">mood</span> = <span style="color:${syn.string || '#6ee7b7'}">"${t.effectOverlay || 'rain45'}"</span>;\n` +
    `<span style="color:${syn.function || pri}">applyTheme</span>(<span style="color:${syn.number || '#fbbf24'}">98</span>);`;

  $('mockOk').style.color = s.success || '#4ade80';
  $('mockWarn').style.color = s.warning || '#fbbf24';
  $('mockErr').style.color = s.error || '#fb7185';

  const comp = $('mockComposer');
  comp.style.background = card;
  comp.style.borderColor = s.cardBorder || 'rgba(128,128,128,0.25)';
  const send = $('mockSend');
  send.style.background = pri;
  send.style.color = pfg;

  const veil = $('chatVeil');
  veil.style.background = bg;
  veil.classList.toggle('on', strongContrastPreview);
  $('chatScan').style.display = t.crtScanlines ? 'block' : 'none';
  $('homeScan').style.display = t.crtScanlines ? 'block' : 'none';

  const mockHome = $('mockHome');
  mockHome.style.background = bg;
  mockHome.style.color = fg;
  $('homeComposer').style.background = card;
  $('homeComposer').style.borderColor = s.cardBorder || 'rgba(128,128,128,0.25)';
  $('homeSend').style.background = pri;
  $('homeSend').style.color = pfg;
  const banner = $('homeBannerPreview');
  if (t.homeWallpaper === 'ascii' && t.homeBannerText) {
    banner.textContent = t.homeBannerText;
    banner.style.color = link;
    banner.style.display = 'block';
  } else {
    banner.style.display = 'none';
  }

  const fx = t.effectOverlay || 'rain45';
  const sp = t.rainSpeed || 'medium';
  const den = t.rainDensity || 'medium';
  const op = Number(t.rainOpacity ?? 0.45);
  renderStageOverlay($('chatFx'), fx, sp, den, op, link, pri);
  renderStageOverlay($('homeFx'), t.homeWallpaper === 'ascii' ? fx : 'none', sp, den, Math.min(0.9, op + 0.15), link, pri);

  const mascotEl = $('stageMascot') as HTMLImageElement;
  if (t.mascotEnabled && pack.mascots.length) {
    const mFile = pack.mascots.includes(t.mascotFile) ? t.mascotFile : pack.mascots[0];
    const mUrl = await getPreviewImage('mascot', mFile);
    if (mUrl) {
      mascotEl.src = mUrl;
      mascotEl.style.display = 'block';
      const pos = t.mascotPosition === 'left' ? 'left' : 'right';
      const ox = Math.round((t.mascotOffsetX ?? 24) * 0.48);
      const oy = Math.round((t.mascotOffsetY ?? 160) * 0.48);
      mascotEl.style.left = pos === 'left' ? `${ox}px` : 'auto';
      mascotEl.style.right = pos === 'right' ? `${ox}px` : 'auto';
      mascotEl.style.bottom = `${Math.max(10, oy)}px`;
      mascotEl.style.transform = `scale(${t.mascotScale ?? 1})`;
    } else {
      mascotEl.style.display = 'none';
    }
  } else {
    mascotEl.style.display = 'none';
  }

  let bgUrl: string | null = null;
  if (t.backgroundMode === 'gallery' && pack.backgrounds.length) {
    const gIdx = ((t.galleryIndex || 0) % pack.backgrounds.length + pack.backgrounds.length) % pack.backgrounds.length;
    bgUrl = await getPreviewImage('background', pack.backgrounds[gIdx]);
  } else {
    bgUrl = await getPreviewImage('variant-home', selectedVariantSlug);
  }

  const chatBg = $('chatBgImg') as HTMLImageElement;
  if (t.chatBackdrop !== 'none' && bgUrl) {
    chatBg.src = bgUrl;
    chatBg.style.display = 'block';
  } else {
    chatBg.style.display = 'none';
  }

  const homeBg = $('homeBgImg') as HTMLImageElement;
  if (t.homeWallpaper === 'official' && bgUrl) {
    homeBg.src = bgUrl;
    homeBg.style.display = 'block';
  } else {
    homeBg.style.display = 'none';
  }
}

function renderContrastBadges() {
  contrastBadges.innerHTML = '';
  const bg = draftSeeds.background || '#000000';
  const card = draftSeeds.card || bg;
  const checks = [
    ['Body/BG', wcag(draftSeeds.foreground || '#fff', bg), 4.5],
    ['Body/Card', wcag(draftSeeds.foreground || '#fff', card), 4.5],
    ['PrimaryBtn', wcag(draftSeeds.primaryForeground || '#000', draftSeeds.primary || '#fff'), 4.5],
    ['Code/BG', wcag(draftSeeds.codeForeground || '#fff', bg), 3.0],
    ['Link/BG', wcag(draftSeeds.link || '#fff', bg), 3.0],
    ['Comment', wcag(draftSyntax.comment || draftSeeds.foreground || '#fff', bg), 3.0],
  ] as const;
  for (const [label, ratio, min] of checks) {
    const b = document.createElement('span');
    b.className = `badge ${ratio >= min ? 'pass' : 'warn'}`;
    b.textContent = `${ratio >= min ? '✓' : '!'} ${label} ${ratio}:1`;
    contrastBadges.appendChild(b);
  }
}

function updateHistoryButton() {
  const n = pack?.historyCount ?? 0;
  const btn = $('rollbackBtn') as HTMLButtonElement;
  btn.textContent = `Rollback (${n})`;
  btn.disabled = n === 0;
  btn.style.opacity = n === 0 ? '0.45' : '1';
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
  setSeg('palModeSeg', draftMode);
  colorGrid.innerHTML = '';
  for (const [key, niceLabel] of SEED_FIELDS) {
    const raw = (draftSeeds[key] || '#000000').slice(0, 7);
    const item = document.createElement('div');
    item.className = 'color-item';
    const inp = document.createElement('input');
    inp.type = 'color';
    inp.value = raw.length === 7 ? raw : '#4fc3f7';
    const meta = document.createElement('div');
    meta.className = 'color-meta';
    const nameEl = document.createElement('div');
    nameEl.className = 'color-name';
    nameEl.textContent = niceLabel;
    const hexEl = document.createElement('div');
    hexEl.className = 'color-hex';
    hexEl.textContent = inp.value;
    meta.append(nameEl, hexEl);
    inp.addEventListener('input', () => {
      draftSeeds[key] = inp.value;
      hexEl.textContent = inp.value;
      renderContrastBadges();
      renderStage();
    });
    item.append(inp, meta);
    colorGrid.appendChild(item);
  }
  renderContrastBadges();
  updateHistoryButton();
}

variantSelect.addEventListener('change', () => {
  selectedVariantSlug = variantSelect.value;
  loadDraftFromVariant();
  renderPaletteTab();
  renderStage();
});
$('palModeSeg').querySelectorAll('button').forEach((btn) => {
  btn.addEventListener('click', () => {
    draftMode = btn.getAttribute('data-val') === 'light' ? 'light' : 'dark';
    setSeg('palModeSeg', draftMode);
  });
});
$('resetPaletteBtn').addEventListener('click', () => {
  loadDraftFromVariant();
  renderPaletteTab();
  renderStage();
  setStatus('RESET');
});

$('rollbackBtn').addEventListener('click', async () => {
  if (!pack) return;
  setStatus('ROLLING BACK...');
  const res: any = await app.callServerTool({ name: 'ts_rollback', arguments: { pack: pack.slug } });
  if (res?.isError) { setStatus('ERROR'); showError(extractToolError(res)); return; }
  showError('');
  if (res?.structuredContent?.pack) {
    pack = res.structuredContent.pack;
    loadDraftFromVariant();
    setStatus('ROLLED BACK');
    render();
  }
});

$('saveAsNewBtn').addEventListener('click', () => {
  const row = $('saveAsRow');
  row.style.display = row.style.display === 'flex' ? 'none' : 'flex';
  if (row.style.display === 'flex') ($('saveAsNameInput') as HTMLInputElement).focus();
});
$('saveAsCancelBtn').addEventListener('click', () => {
  $('saveAsRow').style.display = 'none';
});
$('saveAsConfirmBtn').addEventListener('click', async () => {
  if (!pack) return;
  const newName = ($('saveAsNameInput') as HTMLInputElement).value.trim();
  if (!newName) return;
  setStatus('CREATING...');
  const res: any = await app.callServerTool({
    name: 'ts_save_as_variant',
    arguments: {
      pack: pack.slug,
      newName,
      sourceVariant: selectedVariantSlug,
      mode: draftMode,
      seeds: draftSeeds,
      syntax: draftSyntax,
    },
  });
  if (res?.isError) { setStatus('ERROR'); showError(extractToolError(res)); return; }
  showError('');
  ($('saveAsNameInput') as HTMLInputElement).value = '';
  $('saveAsRow').style.display = 'none';
  if (res?.structuredContent?.pack) {
    pack = res.structuredContent.pack;
    if (res.structuredContent.createdVariant) selectedVariantSlug = res.structuredContent.createdVariant;
    loadDraftFromVariant();
    setStatus('SAVED NEW');
    render();
  }
});

$('savePaletteBtn').addEventListener('click', async () => {
  if (!pack || !selectedVariantSlug) return;
  setStatus('SAVING...');
  const res: any = await app.callServerTool({
    name: 'ts_save_palette',
    arguments: { pack: pack.slug, variant: selectedVariantSlug, mode: draftMode, seeds: draftSeeds },
  });
  if (res?.isError) {
    setStatus('ERROR');
    showError(extractToolError(res));
    return;
  }
  showError('');
  if (res?.structuredContent?.pack) {
    pack = res.structuredContent.pack;
    loadDraftFromVariant();
    setStatus(res.structuredContent.buildOk === false ? 'ERROR' : 'SAVED');
    if (res.structuredContent.buildOk === false) showError(extractToolError(res));
    renderPaletteTab();
    renderStage();
  }
});

async function patchToggles(patch: Record<string, any>) {
  if (!pack) return;
  pack.toggles = { ...pack.toggles, ...patch };
  renderToggles();
  renderStage();
  setStatus('SYNCING...');
  const res: any = await app.callServerTool({ name: 'ts_update_toggles', arguments: { pack: pack.slug, patch } });
  if (res?.structuredContent?.pack) {
    pack = res.structuredContent.pack;
    setStatus(res.structuredContent.buildOk === false ? 'ERROR' : 'SYNCED');
    renderToggles();
    renderThumbGrids();
    renderStage();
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

$('rainOpacity').addEventListener('input', (e) => {
  const v = Number((e.target as HTMLInputElement).value);
  $('rainOpacityVal').textContent = `${v}%`;
  if (pack) { pack.toggles.rainOpacity = v / 100; renderStage(); }
});
$('rainOpacity').addEventListener('change', (e) => patchToggles({ rainOpacity: Number((e.target as HTMLInputElement).value) / 100 }));
$('crtScanlinesBtn').addEventListener('click', () => pack && patchToggles({ crtScanlines: !pack.toggles.crtScanlines }));
$('roundRobinBtn').addEventListener('click', () => pack && patchToggles({ roundRobin: !pack.toggles.roundRobin }));
$('mascotEnabledBtn').addEventListener('click', () => pack && patchToggles({ mascotEnabled: !pack.toggles.mascotEnabled }));
$('mascotX').addEventListener('input', (e) => {
  const v = Number((e.target as HTMLInputElement).value);
  $('mascotXVal').textContent = `${v}px`;
  if (pack) { pack.toggles.mascotOffsetX = v; renderStage(); }
});
$('mascotX').addEventListener('change', (e) => patchToggles({ mascotOffsetX: Number((e.target as HTMLInputElement).value) }));
$('mascotY').addEventListener('input', (e) => {
  const v = Number((e.target as HTMLInputElement).value);
  $('mascotYVal').textContent = `${v}px`;
  if (pack) { pack.toggles.mascotOffsetY = v; renderStage(); }
});
$('mascotY').addEventListener('change', (e) => patchToggles({ mascotOffsetY: Number((e.target as HTMLInputElement).value) }));
$('mascotScale').addEventListener('input', (e) => {
  const v = Number((e.target as HTMLInputElement).value) / 100;
  $('mascotScaleVal').textContent = `${v.toFixed(1)}x`;
  if (pack) { pack.toggles.mascotScale = v; renderStage(); }
});
$('mascotScale').addEventListener('change', (e) => patchToggles({ mascotScale: Number((e.target as HTMLInputElement).value) / 100 }));
$('homeBannerBtn').addEventListener('click', () => {
  const txt = ($('homeBannerInput') as HTMLInputElement).value.trim();
  if (txt) {
    stageMode = 'home';
    setSeg('stageModeSeg', 'home');
    $('mockChat').classList.add('hidden');
    $('mockHome').classList.add('active');
    patchToggles({ homeBannerText: txt, homeWallpaper: 'ascii' });
  } else {
    patchToggles({ homeBannerText: '' });
  }
});

async function renderThumbGrids() {
  if (!pack) return;
  bgGrid.innerHTML = '';
  if (!pack.backgrounds.length) {
    bgGrid.innerHTML = '<div class="sub">No custom images yet.</div>';
  } else {
    pack.backgrounds.forEach((name, idx) => {
      const active = pack!.toggles.backgroundMode === 'gallery' && (pack!.toggles.galleryIndex % pack!.backgrounds.length) === idx;
      const card = document.createElement('div');
      card.className = `thumb-card ${active ? 'active' : ''}`;
      const img = document.createElement('img');
      img.alt = name;
      getPreviewImage('background', name).then((url) => { if (url) img.src = url; });
      const lbl = document.createElement('div');
      lbl.className = 'thumb-label';
      lbl.textContent = name;
      const del = document.createElement('button');
      del.className = 'thumb-del';
      del.textContent = '×';
      del.addEventListener('click', (e) => { e.stopPropagation(); deleteAsset('background', name); });
      card.addEventListener('click', () => patchToggles({ backgroundMode: 'gallery', galleryIndex: idx, chatBackdrop: 'apartment' }));
      card.append(img, lbl, del);
      bgGrid.appendChild(card);
    });
  }

  mascotGrid.innerHTML = '';
  if (!pack.mascots.length) {
    mascotGrid.innerHTML = '<div class="sub">Upload a PNG/WebP sprite.</div>';
  } else {
    for (const name of pack.mascots) {
      const active = pack.toggles.mascotFile === name || (!pack.toggles.mascotFile && name === pack.mascots[0]);
      const card = document.createElement('div');
      card.className = `thumb-card mascot ${active ? 'active' : ''}`;
      const img = document.createElement('img');
      img.alt = name;
      getPreviewImage('mascot', name).then((url) => { if (url) img.src = url; });
      const lbl = document.createElement('div');
      lbl.className = 'thumb-label';
      lbl.textContent = name;
      const del = document.createElement('button');
      del.className = 'thumb-del';
      del.textContent = '×';
      del.addEventListener('click', (e) => { e.stopPropagation(); deleteAsset('mascot', name); });
      card.addEventListener('click', () => patchToggles({ mascotEnabled: true, mascotFile: name }));
      card.append(img, lbl, del);
      mascotGrid.appendChild(card);
    }
  }
}

function renderAudioList() {
  if (!pack) return;
  audioList.innerHTML = '';
  if (!pack.audioTracks.length) {
    audioList.innerHTML = '<div class="sub">Upload .mp3/.ogg/.wav tracks to layer in the mixer.</div>';
    return;
  }
  for (const tr of pack.audioTracks) {
    const isPlaying = activeAudio.has(tr.name);
    const item = document.createElement('div');
    item.className = `list-item ${isPlaying ? 'active' : ''}`;
    const info = document.createElement('div');
    info.innerHTML = `<div style="font-size:11.5px;">${tr.name}</div><div class="sub">${(tr.sizeBytes / 1024).toFixed(0)} KB</div>`;
    const right = document.createElement('div');
    right.className = 'slider-wrap';
    const vol = document.createElement('input');
    vol.type = 'range'; vol.min = '0'; vol.max = '100';
    vol.value = String(trackVols.get(tr.name) ?? 60);
    vol.style.width = '64px';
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
    delBtn.className = 'btn sm';
    delBtn.style.color = '#fb7185';
    delBtn.textContent = '×';
    delBtn.addEventListener('click', () => deleteAsset('audio', tr.name));
    right.append(vol, playBtn, delBtn);
    item.append(info, right);
    audioList.appendChild(item);
  }
}

async function handleUpload(kind: 'background' | 'mascot' | 'audio', input: HTMLInputElement) {
  const file = input.files?.[0];
  input.value = '';
  if (!file || !pack) return;
  setStatus('UPLOADING...');
  const reader = new FileReader();
  reader.onload = async () => {
    const res: any = await app.callServerTool({
      name: 'ts_upload_asset',
      arguments: { pack: pack!.slug, kind, filename: file.name, base64: String(reader.result || '') },
    });
    if (res?.isError) { setStatus('ERROR'); showError(extractToolError(res)); return; }
    showError('');
    if (res?.structuredContent?.pack) pack = res.structuredContent.pack;
    if (res?.structuredContent?.buildOk === false) showError(extractToolError(res));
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
  imgCache.delete(`${pack.slug}:${kind}:${filename}`);
  const res: any = await app.callServerTool({ name: 'ts_delete_asset', arguments: { pack: pack.slug, kind, filename } });
  if (res?.structuredContent?.pack) pack = res.structuredContent.pack;
  setStatus('SYNCED');
  render();
}

const activeAudio = new Map<string, HTMLAudioElement>();
const trackVols = new Map<string, number>();

async function toggleTrack(name: string) {
  if (!pack) return;
  const existing = activeAudio.get(name);
  if (existing) { existing.pause(); activeAudio.delete(name); renderAudioList(); return; }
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
  renderAudioList();
}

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
  renderThumbGrids();
  renderAudioList();
  renderStage();
}

const app = new App({ name: 'Theme Studio', version: '0.2.0' }, {});
app.ontoolresult = (result: any) => {
  if (result?.structuredContent?.packs) packs = result.structuredContent.packs;
  if (result?.structuredContent?.pack) {
    pack = result.structuredContent.pack;
    selectedVariantSlug = pack!.variants[0]?.slug || '';
    loadDraftFromVariant();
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

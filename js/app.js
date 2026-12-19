/**
 * Main SPA Controller for «استوديو أسوة — سؤال قرآني وتفسير وجذر لغوي».
 */

import {
  SCENE_TYPES,
  ARABIC_FONTS,
  createDefaultLogoDataUrl,
  createDemoMushafAsset,
  createSceneTemplate,
  createDemoProject
} from './presets.js';
import { QuranLinguisticsEngine, BASE_W, BASE_H } from './engine.js';
import { AudioEngine, detectBestVideoMime } from './audio-export.js';
import { saveDraft, loadDraft } from './storage.js';

const ARABIC_NUMS = ['١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩', '١٠'];

const state = {
  project: createDemoProject(),
  currentTime: 0,
  isPlaying: false,
  lastRafMs: 0,
  rafId: 0,
  collapsedSceneIds: new Set(['scene-demo-mushaf', 'scene-demo-root', 'scene-demo-tafsir']),

  // Media assets in memory (persisted as blobs in IndexedDB)
  logoBlob: null,
  logoImage: null,
  logoObjectUrl: null,
  demoMushafImage: null,
  demoMushafHighlights: [],
  mushafBlobsMap: new Map(), // sceneId -> Blob
  mushafImagesMap: new Map(), // sceneId -> HTMLImageElement
  mushafUrlsMap: new Map(), // sceneId -> ObjectURL

  mainAudioName: '',
  sfxName: '',

  // Interactive Mushaf Highlight Drawing state
  isDrawHighlightMode: false,
  dragStartNorm: null,
  draftHighlightRect: null,

  // Export & PWA
  isExporting: false,
  exportAbort: null,
  deferredInstallPrompt: null
};

const engine = new QuranLinguisticsEngine();
const audioEngine = new AudioEngine();

const dom = {
  previewCanvas: document.getElementById('previewCanvas'),
  previewCard: document.getElementById('previewCard'),
  activeSceneDot: document.getElementById('activeSceneDot'),
  activeSceneLabel: document.getElementById('activeSceneLabel'),
  toggleDrawHighlightBtn: document.getElementById('toggleDrawHighlightBtn'),
  drawModeBanner: document.getElementById('drawModeBanner'),
  exitDrawModeBtn: document.getElementById('exitDrawModeBtn'),
  toggleSafeZoneBtn: document.getElementById('toggleSafeZoneBtn'),
  expandPreviewBtn: document.getElementById('expandPreviewBtn'),
  timelineSegments: document.getElementById('timelineSegments'),
  timelineScrubber: document.getElementById('timelineScrubber'),
  playPauseBtn: document.getElementById('playPauseBtn'),
  playIcon: document.getElementById('playIcon'),
  pauseIcon: document.getElementById('pauseIcon'),
  playPauseLabel: document.getElementById('playPauseLabel'),
  restartBtn: document.getElementById('restartBtn'),
  currentTimeText: document.getElementById('currentTimeText'),
  totalDurationText: document.getElementById('totalDurationText'),

  offlineStatusPill: document.getElementById('offlineStatusPill'),
  offlineStatusText: document.getElementById('offlineStatusText'),
  installPwaBtn: document.getElementById('installPwaBtn'),
  loadDemoBtn: document.getElementById('loadDemoBtn'),
  saveDraftBtn: document.getElementById('saveDraftBtn'),
  restoreDraftBtn: document.getElementById('restoreDraftBtn'),

  tabButtons: document.querySelectorAll('.tab-btn'),
  tabPanels: {
    scenes: document.getElementById('tabPanelScenes'),
    media: document.getElementById('tabPanelMedia'),
    export: document.getElementById('tabPanelExport')
  },
  scenesCountBadge: document.getElementById('scenesCountBadge'),
  scenesList: document.getElementById('scenesList'),
  addSceneTypeBtns: document.querySelectorAll('.add-scene-type-btn'),
  autoDistributeBtn: document.getElementById('autoDistributeBtn'),

  mainAudioInput: document.getElementById('mainAudioInput'),
  mainAudioName: document.getElementById('mainAudioName'),
  mainAudioMeta: document.getElementById('mainAudioMeta'),
  removeMainAudioBtn: document.getElementById('removeMainAudioBtn'),
  manualDurationField: document.getElementById('manualDurationField'),
  fallbackDurationInput: document.getElementById('fallbackDurationInput'),
  fallbackDurationValue: document.getElementById('fallbackDurationValue'),

  sfxModeSelect: document.getElementById('sfxModeSelect'),
  sfxVolumeInput: document.getElementById('sfxVolumeInput'),
  sfxVolumeValue: document.getElementById('sfxVolumeValue'),
  sfxAudioInput: document.getElementById('sfxAudioInput'),
  sfxAudioName: document.getElementById('sfxAudioName'),
  sfxAudioMeta: document.getElementById('sfxAudioMeta'),
  removeSfxBtn: document.getElementById('removeSfxBtn'),

  logoInput: document.getElementById('logoInput'),
  logoPreviewThumb: document.getElementById('logoPreviewThumb'),
  logoFileName: document.getElementById('logoFileName'),
  resetLogoBtn: document.getElementById('resetLogoBtn'),
  removeLogoBtn: document.getElementById('removeLogoBtn'),
  logoScaleInput: document.getElementById('logoScaleInput'),
  logoScaleValue: document.getElementById('logoScaleValue'),
  logoOpacityInput: document.getElementById('logoOpacityInput'),
  logoOpacityValue: document.getElementById('logoOpacityValue'),
  fontSelect: document.getElementById('fontSelect'),
  fontSampleBox: document.getElementById('fontSampleBox'),

  outroEnabledInput: document.getElementById('outroEnabledInput'),
  outroQuestionInput: document.getElementById('outroQuestionInput'),
  outroSubtextInput: document.getElementById('outroSubtextInput'),
  outroDurationInput: document.getElementById('outroDurationInput'),
  outroDurationValue: document.getElementById('outroDurationValue'),

  supportedCodecBadge: document.getElementById('supportedCodecBadge'),
  qualityCards: document.querySelectorAll('.quality-card'),
  exportProgressBox: document.getElementById('exportProgressBox'),
  exportStatusLabel: document.getElementById('exportStatusLabel'),
  exportPercentText: document.getElementById('exportPercentText'),
  exportProgressFill: document.getElementById('exportProgressFill'),
  exportTimeDetail: document.getElementById('exportTimeDetail'),
  cancelExportBtn: document.getElementById('cancelExportBtn'),
  exportVideoBtn: document.getElementById('exportVideoBtn'),

  toastContainer: document.getElementById('toastContainer')
};

/* ==========================================================================
   Helpers
   ========================================================================== */
function getTotalDuration() {
  if (audioEngine.hasMainAudio()) return Math.max(2, audioEngine.mainAudioDuration);
  return Math.max(8, Number(state.project.fallbackDuration) || 30);
}

function formatTime(sec) {
  const totalTenths = Math.round(Math.max(0, Number(sec) || 0) * 10);
  const mins = Math.floor(totalTenths / 600);
  const whole = Math.floor((totalTenths % 600) / 10);
  const tenths = totalTenths % 10;
  return `${String(mins).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${tenths}`;
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeAttr(str) {
  return escapeHtml(str).replace(/"/g, '&quot;');
}

function showToast(message, type = 'info') {
  const el = document.createElement('div');
  el.className = `toast is-${type}`;
  el.textContent = message;
  dom.toastContainer.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(8px)';
    el.style.transition = 'opacity 220ms, transform 220ms';
    setTimeout(() => el.remove(), 240);
  }, 2900);
}

function loadImageFromSrc(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('تعذر تحميل الصورة'));
    img.src = src;
  });
}

async function rebuildDemoMushafImage() {
  const fontMeta = ARABIC_FONTS.find((f) => f.id === state.project.fontId) || ARABIC_FONTS[0];
  const generated = createDemoMushafAsset(fontMeta.family);
  state.demoMushafHighlights = generated.highlights;
  state.demoMushafImage = await loadImageFromSrc(generated.dataUrl);
}

async function applyDefaultLogo() {
  if (state.logoObjectUrl) {
    URL.revokeObjectURL(state.logoObjectUrl);
    state.logoObjectUrl = null;
  }
  state.logoBlob = null;
  const url = createDefaultLogoDataUrl();
  state.logoImage = await loadImageFromSrc(url);
  state.project.logo.enabled = true;
  state.project.logo.isDefault = true;
  state.project.logo.name = 'شعار أسوة الافتراضي';
  syncLogoUi(url);
}

async function applyUploadedLogoBlob(blob, fileName = 'شعار القناة') {
  if (state.logoObjectUrl) URL.revokeObjectURL(state.logoObjectUrl);
  state.logoBlob = blob;
  state.logoObjectUrl = URL.createObjectURL(blob);
  state.logoImage = await loadImageFromSrc(state.logoObjectUrl);
  state.project.logo.enabled = true;
  state.project.logo.isDefault = false;
  state.project.logo.name = fileName;
  syncLogoUi(state.logoObjectUrl);
}

async function setSceneMushafBlob(sceneId, blob) {
  const prevUrl = state.mushafUrlsMap.get(sceneId);
  if (prevUrl) URL.revokeObjectURL(prevUrl);
  const url = URL.createObjectURL(blob);
  const img = await loadImageFromSrc(url);
  state.mushafBlobsMap.set(sceneId, blob);
  state.mushafUrlsMap.set(sceneId, url);
  state.mushafImagesMap.set(sceneId, img);
}

function clearSceneMushafBlob(sceneId) {
  const prevUrl = state.mushafUrlsMap.get(sceneId);
  if (prevUrl) URL.revokeObjectURL(prevUrl);
  state.mushafUrlsMap.delete(sceneId);
  state.mushafBlobsMap.delete(sceneId);
  state.mushafImagesMap.delete(sceneId);
}

function syncLogoUi(previewSrc) {
  dom.logoFileName.textContent = state.project.logo.enabled
    ? (state.project.logo.name || 'شعار القناة')
    : 'الشعار مخفي حاليًا';
  dom.logoPreviewThumb.innerHTML = '';
  if (state.project.logo.enabled && previewSrc) {
    const img = document.createElement('img');
    img.src = previewSrc;
    img.alt = 'معاينة الشعار';
    dom.logoPreviewThumb.appendChild(img);
  } else {
    dom.logoPreviewThumb.innerHTML = '<span style="font-size:0.7rem;color:var(--text-muted);">مخفي</span>';
  }
}

/* ==========================================================================
   Draw Highlight Mode & Interactive Canvas Pointer Mapping
   ========================================================================== */
function setDrawHighlightMode(enabled) {
  state.isDrawHighlightMode = Boolean(enabled);
  state.dragStartNorm = null;
  state.draftHighlightRect = null;
  dom.toggleDrawHighlightBtn.classList.toggle('is-active', state.isDrawHighlightMode);
  dom.drawModeBanner.classList.toggle('is-visible', state.isDrawHighlightMode);
  dom.previewCanvas.classList.toggle('is-drawing-mode', state.isDrawHighlightMode);
  renderCurrentFrame();
}

function getActiveMushafScene() {
  const info = engine.getSceneInfoAtTime(state.project, state.currentTime);
  if (info.scene && info.scene.type === 'mushaf') {
    return info.scene;
  }
  return null;
}

function pointerEventToMushafNorm(e, scene) {
  const bounds = dom.previewCanvas.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return null;
  const canvasX = ((e.clientX - bounds.left) / bounds.width) * BASE_W;
  const canvasY = ((e.clientY - bounds.top) / bounds.height) * BASE_H;

  const img = state.mushafImagesMap.get(scene.id) || state.demoMushafImage;
  const rect = engine.getMushafDrawRect(img, 1.0);

  const nx = Math.max(0, Math.min(1, (canvasX - rect.x) / rect.w));
  const ny = Math.max(0, Math.min(1, (canvasY - rect.y) / rect.h));
  return { x: nx, y: ny };
}

function initMushafPointerDrawing() {
  const canvas = dom.previewCanvas;

  canvas.addEventListener('pointerdown', (e) => {
    if (!state.isDrawHighlightMode) return;
    const mushafScene = getActiveMushafScene();
    if (!mushafScene) return;

    e.preventDefault();
    pausePlayback();
    canvas.setPointerCapture(e.pointerId);
    const pt = pointerEventToMushafNorm(e, mushafScene);
    if (!pt) return;
    state.dragStartNorm = pt;
    state.draftHighlightRect = { x: pt.x, y: pt.y, w: 0, h: 0 };
    renderCurrentFrame();
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!state.isDrawHighlightMode || !state.dragStartNorm) return;
    const mushafScene = getActiveMushafScene();
    if (!mushafScene) return;

    e.preventDefault();
    const pt = pointerEventToMushafNorm(e, mushafScene);
    if (!pt) return;
    const x = Math.min(state.dragStartNorm.x, pt.x);
    const y = Math.min(state.dragStartNorm.y, pt.y);
    const w = Math.abs(pt.x - state.dragStartNorm.x);
    const h = Math.abs(pt.y - state.dragStartNorm.y);
    state.draftHighlightRect = { x, y, w, h };
    renderCurrentFrame();
  });

  const finishDrag = (e) => {
    if (!state.isDrawHighlightMode || !state.dragStartNorm) return;
    const mushafScene = getActiveMushafScene();
    const draft = state.draftHighlightRect;
    state.dragStartNorm = null;
    state.draftHighlightRect = null;

    if (canvas.hasPointerCapture?.(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }

    if (mushafScene && draft && draft.w >= 0.025 && draft.h >= 0.015) {
      if (!Array.isArray(mushafScene.highlights)) mushafScene.highlights = [];
      const appearT = round1(
        Math.max(mushafScene.startTime, Math.min(mushafScene.endTime - 0.2, state.currentTime))
      );
      mushafScene.highlights.push({
        id: `hl-${Date.now()}`,
        label: `تظليل ${mushafScene.highlights.length + 1}`,
        appearAt: appearT,
        x: Number(draft.x.toFixed(4)),
        y: Number(draft.y.toFixed(4)),
        w: Number(draft.w.toFixed(4)),
        h: Number(draft.h.toFixed(4))
      });
      state.collapsedSceneIds.delete(mushafScene.id);
      renderSceneCards();
      renderCurrentFrame();
      showToast(`تمت إضافة تظليل أخضر عند ${formatTime(appearT)}`, 'success');
    } else {
      renderCurrentFrame();
    }
  };

  canvas.addEventListener('pointerup', finishDrag);
  canvas.addEventListener('pointercancel', finishDrag);
}

/* ==========================================================================
   Rendering & Playback Loop
   ========================================================================== */
function renderCurrentFrame() {
  const total = getTotalDuration();
  state.currentTime = Math.max(0, Math.min(total, state.currentTime));

  engine.renderFrame(dom.previewCanvas, state.project, state.currentTime, total, {
    logoImage: state.logoImage,
    mushafImagesMap: state.mushafImagesMap,
    demoMushafImage: state.demoMushafImage,
    showSafeZone: state.project.showSafeZone,
    draftHighlightRect: state.draftHighlightRect
  });

  dom.currentTimeText.textContent = formatTime(state.currentTime);
  dom.totalDurationText.textContent = formatTime(total);
  dom.timelineScrubber.max = total.toFixed(2);
  dom.timelineScrubber.value = state.currentTime.toFixed(2);

  const outro = state.project.outro;
  const inOutro = outro.enabled && state.currentTime >= total - (outro.duration || 3);
  const info = engine.getSceneInfoAtTime(state.project, state.currentTime);

  const isMushafActive = !inOutro && info.scene?.type === 'mushaf';
  dom.toggleDrawHighlightBtn.hidden = !isMushafActive;
  if (!isMushafActive && state.isDrawHighlightMode) {
    setDrawHighlightMode(false);
  }

  if (inOutro) {
    dom.activeSceneLabel.textContent = 'شاشة الختام';
    dom.activeSceneDot.style.background = '#d4a95e';
  } else if (info.scene) {
    const meta = SCENE_TYPES[info.scene.type] || SCENE_TYPES.hook;
    dom.activeSceneLabel.textContent = meta.label;
    dom.activeSceneDot.style.background = meta.color;
  }

  const cards = dom.scenesList.querySelectorAll('.scene-card');
  cards.forEach((card, idx) => {
    card.classList.toggle('is-playing-now', !inOutro && idx === info.index);
  });
}

function updatePlayButtonUi() {
  dom.playIcon.hidden = state.isPlaying;
  dom.pauseIcon.hidden = !state.isPlaying;
  dom.playPauseLabel.textContent = state.isPlaying ? 'إيقاف' : 'تشغيل';
}

function startPlayback() {
  if (state.isExporting) return;
  if (state.isDrawHighlightMode) setDrawHighlightMode(false);
  const total = getTotalDuration();
  if (state.currentTime >= total - 0.08) state.currentTime = 0;

  state.isPlaying = true;
  state.lastRafMs = performance.now();
  audioEngine.startPreviewPlayback(state.currentTime, state.project);
  updatePlayButtonUi();
  cancelAnimationFrame(state.rafId);
  state.rafId = requestAnimationFrame(playbackTick);
}

function pausePlayback() {
  state.isPlaying = false;
  audioEngine.pausePreviewPlayback();
  cancelAnimationFrame(state.rafId);
  updatePlayButtonUi();
  renderCurrentFrame();
}

function playbackTick(nowMs) {
  if (!state.isPlaying) return;
  const total = getTotalDuration();

  if (audioEngine.hasMainAudio()) {
    const t = audioEngine.getMainAudioCurrentTime();
    if (t !== null) state.currentTime = t;
    if (audioEngine.mainAudioEl.ended || state.currentTime >= total) {
      state.currentTime = total;
      pausePlayback();
      return;
    }
  } else {
    const dt = Math.min(0.1, (nowMs - state.lastRafMs) / 1000);
    state.currentTime += dt;
    if (state.currentTime >= total) {
      state.currentTime = total;
      pausePlayback();
      return;
    }
  }

  state.lastRafMs = nowMs;
  renderCurrentFrame();
  audioEngine.tickPreviewSfx(state.currentTime, total, state.project);
  state.rafId = requestAnimationFrame(playbackTick);
}

/* ==========================================================================
   Timeline Segments Bar
   ========================================================================== */
function renderTimelineSegments() {
  const total = getTotalDuration();
  const outro = state.project.outro;
  const outroDur = outro.enabled ? Math.min(total * 0.45, outro.duration || 3) : 0;
  const scenesArea = Math.max(0.1, total - outroDur);

  dom.timelineSegments.innerHTML = '';

  state.project.scenes.forEach((sc) => {
    const s0 = Math.max(0, Math.min(total, sc.startTime));
    const s1 = Math.max(s0, Math.min(scenesArea, sc.endTime));
    const pct = ((s1 - s0) / total) * 100;
    if (pct <= 0.2) return;

    const meta = SCENE_TYPES[sc.type] || SCENE_TYPES.hook;
    const div = document.createElement('div');
    div.className = 'timeline-seg';
    div.style.width = `${pct}%`;
    div.style.background = meta.color;
    div.title = `${meta.label} (${formatTime(sc.startTime)} - ${formatTime(sc.endTime)})`;
    dom.timelineSegments.appendChild(div);
  });

  if (outroDur > 0) {
    const out = document.createElement('div');
    out.className = 'timeline-seg is-outro';
    out.style.width = `${(outroDur / total) * 100}%`;
    out.title = 'شاشة الختام (Fade to Black)';
    dom.timelineSegments.appendChild(out);
  }
}

/* ==========================================================================
   Timeline Scene Cards UI (4 Ready-Made Scene Types)
   ========================================================================== */
function getScenePreviewSnippet(sc) {
  if (sc.type === 'hook') return sc.question || 'سؤال افتتاحي';
  if (sc.type === 'mushaf') {
    const count = (sc.highlights || []).length;
    return `${sc.caption || 'صفحة المصحف'} (${count} تظليل)`;
  }
  if (sc.type === 'root') {
    const letters = (sc.letters || []).filter(Boolean).join(' - ');
    return `${sc.word || 'كلمة'}${letters ? ` (${letters})` : ''}`;
  }
  return sc.source || sc.heading || 'بطاقة التفسير';
}

function renderSceneCards() {
  const scenes = state.project.scenes;
  dom.scenesCountBadge.textContent = String(scenes.length);
  dom.scenesList.innerHTML = '';

  scenes.forEach((scene, index) => {
    const meta = SCENE_TYPES[scene.type] || SCENE_TYPES.hook;
    const isCollapsed = state.collapsedSceneIds.has(scene.id);

    const card = document.createElement('article');
    card.className = `scene-card${isCollapsed ? ' is-collapsed' : ''}`;
    card.dataset.sceneId = scene.id;

    // Header
    const head = document.createElement('div');
    head.className = 'scene-card-head';
    head.innerHTML = `
      <div class="scene-head-right">
        <span class="scene-type-bar" style="background:${meta.color}"></span>
        <span class="scene-num">${ARABIC_NUMS[index] || index + 1}</span>
        <div class="scene-head-text">
          <span class="scene-head-title">${meta.label}</span>
          <span class="scene-head-sub">
            <span style="direction:ltr;">${formatTime(scene.startTime)} – ${formatTime(scene.endTime)}</span>
            <span>•</span>
            <span class="scene-snippet-text">${escapeHtml(getScenePreviewSnippet(scene))}</span>
          </span>
        </div>
      </div>
      <div class="scene-head-actions">
        <button type="button" class="btn btn-sm btn-soft-emerald jump-scene-btn" title="معاينة هذا المشهد الآن">معاينة</button>
        <button type="button" class="btn btn-sm btn-icon move-up-btn" ${index === 0 ? 'disabled' : ''} title="تحريك لأعلى" aria-label="تحريك لأعلى">↑</button>
        <button type="button" class="btn btn-sm btn-icon move-down-btn" ${index === scenes.length - 1 ? 'disabled' : ''} title="تحريك لأسفل" aria-label="تحريك لأسفل">↓</button>
        <button type="button" class="btn btn-sm btn-danger-ghost delete-scene-btn" ${scenes.length <= 1 ? 'disabled' : ''} title="حذف المشهد" aria-label="حذف المشهد">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="3 6 5 6 21 6"></polyline>
            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
          </svg>
        </button>
        <button type="button" class="btn btn-sm btn-icon" aria-label="طي أو توسيع">
          <svg class="chevron-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="18 15 12 9 6 15"></polyline>
          </svg>
        </button>
      </div>
    `;

    head.addEventListener('click', (e) => {
      if (e.target.closest('button') && !e.target.closest('[aria-label="طي أو توسيع"]')) return;
      if (state.collapsedSceneIds.has(scene.id)) {
        state.collapsedSceneIds.delete(scene.id);
        card.classList.remove('is-collapsed');
      } else {
        state.collapsedSceneIds.add(scene.id);
        card.classList.add('is-collapsed');
      }
    });

    head.querySelector('.jump-scene-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      const targetT = Math.min(getTotalDuration() - 0.1, scene.startTime + Math.min(1.5, (scene.endTime - scene.startTime) * 0.4));
      state.currentTime = Math.max(0, targetT);
      audioEngine.seekPreview(state.currentTime);
      renderCurrentFrame();
    });

    head.querySelector('.move-up-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      if (index <= 0) return;
      swapScenesOrder(index, index - 1);
    });

    head.querySelector('.move-down-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      if (index >= scenes.length - 1) return;
      swapScenesOrder(index, index + 1);
    });

    head.querySelector('.delete-scene-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      if (scenes.length <= 1) {
        showToast('يجب وجود مشهد واحد على الأقل.', 'warn');
        return;
      }
      clearSceneMushafBlob(scene.id);
      scenes.splice(index, 1);
      state.collapsedSceneIds.delete(scene.id);
      renderSceneCards();
      renderTimelineSegments();
      renderCurrentFrame();
      showToast('تم حذف المشهد.', 'info');
    });

    // Body
    const body = document.createElement('div');
    body.className = 'scene-card-body';

    // Common Timing Row
    const timingHtml = `
      <div class="timing-grid">
        <div class="field">
          <label class="field-label">وقت البداية (ثانية)</label>
          <div class="time-input-group">
            <input type="number" step="0.1" min="0" class="input sc-start-input" value="${Number(scene.startTime).toFixed(1)}" />
            <button type="button" class="btn btn-sm btn-soft-gold set-start-now-btn">تحديد من الآن</button>
          </div>
        </div>
        <div class="field">
          <label class="field-label">وقت النهاية (ثانية)</label>
          <div class="time-input-group">
            <input type="number" step="0.1" min="0.5" class="input sc-end-input" value="${Number(scene.endTime).toFixed(1)}" />
            <button type="button" class="btn btn-sm set-end-now-btn">حتى الآن</button>
          </div>
        </div>
      </div>
    `;

    let specificHtml = '';
    if (scene.type === 'hook') {
      specificHtml = `
        <div class="field">
          <label class="field-label">نص السؤال الرئيسي</label>
          <textarea class="textarea quran-text-input hook-q-input" rows="2" placeholder="مثال: لماذا ربكما.. لا ربكم؟">${escapeHtml(scene.question)}</textarea>
        </div>
        <div class="form-grid">
          <div class="field">
            <label class="field-label">الكلمة الأولى للمقارنة (اللفظ القرآني — اختياري)</label>
            <input type="text" class="input quran-text-input hook-a-input" value="${escapeAttr(scene.compareWordA || '')}" placeholder="مثال: رَبِّكُمَا" />
          </div>
          <div class="field">
            <label class="field-label">الكلمة الثانية للمقارنة (اختياري)</label>
            <input type="text" class="input quran-text-input hook-b-input" value="${escapeAttr(scene.compareWordB || '')}" placeholder="مثال: رَبِّكُمْ" />
          </div>
        </div>
      `;
    } else if (scene.type === 'mushaf') {
      const hlList = (scene.highlights || [])
        .map(
          (hl, hlIdx) => `
          <div class="highlight-item" data-hl-id="${hl.id}">
            <span class="highlight-swatch"></span>
            <input type="text" class="input hl-label-input" style="flex:1;min-width:90px;" value="${escapeAttr(hl.label || '')}" placeholder="الكلمة المظللة" />
            <div style="display:flex;align-items:center;gap:4px;">
              <span style="font-size:0.75rem;color:var(--text-secondary);">الظهور (ث):</span>
              <input type="number" step="0.1" min="0" class="input hl-time-input" style="width:74px;direction:ltr;text-align:center;" value="${Number(hl.appearAt).toFixed(1)}" />
              <button type="button" class="btn btn-sm btn-soft-gold hl-now-btn" title="ضبط وقت الظهور من الوقت الحالي">من الآن</button>
            </div>
            <button type="button" class="btn btn-sm btn-danger-ghost hl-del-btn" title="حذف التظليل">حذف</button>
          </div>
        `
        )
        .join('');

      specificHtml = `
        <div class="field">
          <label class="field-label">عنوان أعلى صفحة المصحف (اختياري)</label>
          <input type="text" class="input mushaf-caption-input" value="${escapeAttr(scene.caption || '')}" placeholder="مثال: سورة الرحمن — الآية ١٦" />
        </div>

        <div class="upload-box">
          <div class="upload-info">
            <span class="upload-name">${escapeHtml(scene.imageName || 'صفحة مصحف افتراضية')}</span>
            <span class="upload-meta">ارفع صورة صفحة المصحف أو لقطة الآية (PNG / JPG / WebP)</span>
          </div>
          <div class="upload-actions">
            <label class="btn btn-sm btn-primary">
              رفع صورة المصحف
              <input type="file" class="hidden-file-input mushaf-img-input" accept="image/*" />
            </label>
            <button type="button" class="btn btn-sm mushaf-demo-img-btn">صفحة المثال</button>
          </div>
        </div>

        <div class="field">
          <div class="field-label">
            <span>مستطيلات التظليل الخضراء (${(scene.highlights || []).length})</span>
            <div style="display:flex;gap:6px;">
              <button type="button" class="btn btn-sm btn-soft-emerald start-draw-hl-btn">+ ارسم تظليلًا بالسحب على المعاينة</button>
              ${(scene.highlights || []).length ? '<button type="button" class="btn btn-sm btn-danger-ghost clear-hl-btn">مسح الكل</button>' : ''}
            </div>
          </div>
          <div class="highlights-list">
            ${hlList || '<div class="notice-box">اضغط «ارسم تظليلًا بالسحب» ثم اسحب فوق الكلمة في المعاينة لإضافة مستطيل تظليل أخضر بتوقيت محدد.</div>'}
          </div>
        </div>
      `;
    } else if (scene.type === 'root') {
      const letters = scene.letters || ['', '', '', ''];
      specificHtml = `
        <div class="form-grid">
          <div class="field">
            <label class="field-label">الكلمة الرئيسية</label>
            <input type="text" class="input quran-text-input root-word-input" value="${escapeAttr(scene.word || '')}" placeholder="مثال: آلَاء" />
          </div>
          <div class="field">
            <label class="field-label">توضيح المعنى المختصر (اختياري)</label>
            <input type="text" class="input root-hint-input" value="${escapeAttr(scene.meaningHint || '')}" placeholder="مثال: النِّعَم الظاهرة والباطنة" />
          </div>
        </div>

        <div class="field">
          <label class="field-label">حروف الجذر اللغوي (3 أو 4 خانات — اترك الرابعة فارغة للثلاثي)</label>
          <div class="root-letters-grid">
            ${[0, 1, 2, 3]
              .map(
                (i) => `
              <input type="text" maxlength="4" class="input root-letter-input" data-letter-idx="${i}" value="${escapeAttr(letters[i] || '')}" placeholder="${i === 3 ? 'رابع' : `حرف ${ARABIC_NUMS[i]}`}" />
            `
              )
              .join('')}
          </div>
        </div>

        <div class="form-grid">
          <div class="field">
            <label class="field-label">العدّاد الأول — الرقم (اختياري)</label>
            <input type="number" min="0" class="input root-c1-val" style="direction:ltr;text-align:center;" value="${Number(scene.counter1Value) || 0}" />
          </div>
          <div class="field">
            <label class="field-label">تسمية العدّاد الأول</label>
            <input type="text" class="input root-c1-label" value="${escapeAttr(scene.counter1Label || '')}" placeholder="مثال: مرة في القرآن الكريم" />
          </div>
        </div>

        <div class="form-grid">
          <div class="field">
            <label class="field-label">العدّاد الثاني — الرقم (اختياري)</label>
            <input type="number" min="0" class="input root-c2-val" style="direction:ltr;text-align:center;" value="${Number(scene.counter2Value) || 0}" />
          </div>
          <div class="field">
            <label class="field-label">تسمية العدّاد الثاني</label>
            <input type="text" class="input root-c2-label" value="${escapeAttr(scene.counter2Label || '')}" placeholder="مثال: مرة في سورة الرحمن" />
          </div>
        </div>
      `;
    } else {
      specificHtml = `
        <div class="field">
          <label class="field-label">عنوان البطاقة (اختياري)</label>
          <input type="text" class="input tafsir-heading-input" value="${escapeAttr(scene.heading || '')}" placeholder="مثال: السرّ في التثنية" />
        </div>
        <div class="field">
          <label class="field-label">نص الشرح أو الفائدة المختصرة</label>
          <textarea class="textarea quran-text-input tafsir-body-input" rows="3" placeholder="اكتب التفسير أو الفائدة اللغوية بالتشكيل...">${escapeHtml(scene.body || '')}</textarea>
        </div>
        <div class="field">
          <label class="field-label">المصدر (يظهر في شارة أنيقة أسفل البطاقة)</label>
          <input type="text" class="input tafsir-source-input" value="${escapeAttr(scene.source || '')}" placeholder="مثال: تفسير الطبري • القرطبي • مفردات الراغب" />
        </div>
      `;
    }

    body.innerHTML = specificHtml + timingHtml;

    const refreshHeaderSub = () => {
      head.querySelector('.scene-head-sub').innerHTML = `
        <span style="direction:ltr;">${formatTime(scene.startTime)} – ${formatTime(scene.endTime)}</span>
        <span>•</span>
        <span class="scene-snippet-text">${escapeHtml(getScenePreviewSnippet(scene))}</span>
      `;
    };

    // Common Timing Listeners
    const startInput = body.querySelector('.sc-start-input');
    const endInput = body.querySelector('.sc-end-input');

    startInput.addEventListener('change', (e) => {
      scene.startTime = round1(Math.max(0, parseFloat(e.target.value) || 0));
      if (scene.endTime <= scene.startTime + 0.5) {
        scene.endTime = round1(scene.startTime + 1);
        endInput.value = scene.endTime.toFixed(1);
      }
      refreshHeaderSub();
      renderTimelineSegments();
      renderCurrentFrame();
    });

    endInput.addEventListener('change', (e) => {
      scene.endTime = round1(Math.max(scene.startTime + 0.5, parseFloat(e.target.value) || scene.startTime + 1));
      e.target.value = scene.endTime.toFixed(1);
      refreshHeaderSub();
      renderTimelineSegments();
      renderCurrentFrame();
    });

    body.querySelector('.set-start-now-btn').addEventListener('click', () => {
      const t = round1(state.currentTime);
      scene.startTime = t;
      if (index > 0 && t > scenes[index - 1].startTime + 0.4) {
        scenes[index - 1].endTime = t;
      }
      if (scene.endTime <= scene.startTime + 0.5) {
        scene.endTime = round1(Math.min(getTotalDuration(), scene.startTime + 5));
      }
      renderSceneCards();
      renderTimelineSegments();
      renderCurrentFrame();
      showToast(`تم ضبط بداية المشهد عند ${formatTime(t)}`, 'success');
    });

    body.querySelector('.set-end-now-btn').addEventListener('click', () => {
      const t = round1(Math.max(scene.startTime + 0.5, state.currentTime));
      scene.endTime = t;
      if (index < scenes.length - 1) {
        scenes[index + 1].startTime = t;
        if (scenes[index + 1].endTime <= t + 0.5) {
          scenes[index + 1].endTime = round1(Math.min(getTotalDuration(), t + 5));
        }
      }
      renderSceneCards();
      renderTimelineSegments();
      renderCurrentFrame();
      showToast(`تم ضبط نهاية المشهد عند ${formatTime(t)}`, 'success');
    });

    // Type-Specific Listeners
    if (scene.type === 'hook') {
      body.querySelector('.hook-q-input').addEventListener('input', (e) => {
        scene.question = e.target.value;
        refreshHeaderSub();
        renderCurrentFrame();
      });
      body.querySelector('.hook-a-input').addEventListener('input', (e) => {
        scene.compareWordA = e.target.value;
        renderCurrentFrame();
      });
      body.querySelector('.hook-b-input').addEventListener('input', (e) => {
        scene.compareWordB = e.target.value;
        renderCurrentFrame();
      });
    } else if (scene.type === 'mushaf') {
      body.querySelector('.mushaf-caption-input').addEventListener('input', (e) => {
        scene.caption = e.target.value;
        refreshHeaderSub();
        renderCurrentFrame();
      });

      body.querySelector('.mushaf-img-input').addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          await setSceneMushafBlob(scene.id, file);
          scene.imageName = file.name;
          scene.useDemoImage = false;
          renderSceneCards();
          renderCurrentFrame();
          showToast('تم رفع صورة المصحف — يمكنك الآن رسم مستطيلات التظليل عليها مباشرة.', 'success');
        } catch {
          showToast('تعذر تحميل صورة المصحف.', 'error');
        }
        e.target.value = '';
      });

      body.querySelector('.mushaf-demo-img-btn').addEventListener('click', () => {
        clearSceneMushafBlob(scene.id);
        scene.imageName = 'صفحة سورة الرحمن (مثال جاهز)';
        scene.useDemoImage = true;
        renderSceneCards();
        renderCurrentFrame();
      });

      body.querySelector('.start-draw-hl-btn').addEventListener('click', () => {
        pausePlayback();
        // Jump playhead inside this Mushaf scene so canvas shows it immediately
        if (state.currentTime < scene.startTime || state.currentTime >= scene.endTime) {
          state.currentTime = round1(scene.startTime + Math.min(1.5, (scene.endTime - scene.startTime) * 0.35));
          audioEngine.seekPreview(state.currentTime);
        }
        setDrawHighlightMode(true);
        dom.previewCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        showToast('اضغط واسحب فوق الكلمة في المعاينة لرسم تظليل أخضر.', 'info');
      });

      body.querySelector('.clear-hl-btn')?.addEventListener('click', () => {
        scene.highlights = [];
        renderSceneCards();
        renderCurrentFrame();
      });

      // Individual highlight items
      body.querySelectorAll('.highlight-item').forEach((row) => {
        const hlId = row.dataset.hlId;
        const hl = (scene.highlights || []).find((h) => h.id === hlId);
        if (!hl) return;

        row.querySelector('.hl-label-input').addEventListener('input', (e) => {
          hl.label = e.target.value;
        });

        row.querySelector('.hl-time-input').addEventListener('change', (e) => {
          hl.appearAt = round1(Math.max(0, parseFloat(e.target.value) || 0));
          e.target.value = hl.appearAt.toFixed(1);
          renderCurrentFrame();
        });

        row.querySelector('.hl-now-btn').addEventListener('click', () => {
          hl.appearAt = round1(state.currentTime);
          row.querySelector('.hl-time-input').value = hl.appearAt.toFixed(1);
          renderCurrentFrame();
          showToast(`تم تحديد ظهور التظليل عند ${formatTime(hl.appearAt)}`, 'success');
        });

        row.querySelector('.hl-del-btn').addEventListener('click', () => {
          scene.highlights = (scene.highlights || []).filter((h) => h.id !== hlId);
          renderSceneCards();
          renderCurrentFrame();
        });
      });
    } else if (scene.type === 'root') {
      body.querySelector('.root-word-input').addEventListener('input', (e) => {
        scene.word = e.target.value;
        refreshHeaderSub();
        renderCurrentFrame();
      });
      body.querySelector('.root-hint-input').addEventListener('input', (e) => {
        scene.meaningHint = e.target.value;
        renderCurrentFrame();
      });
      body.querySelectorAll('.root-letter-input').forEach((inp) => {
        inp.addEventListener('input', (e) => {
          const i = Number(inp.dataset.letterIdx);
          if (!Array.isArray(scene.letters)) scene.letters = ['', '', '', ''];
          scene.letters[i] = e.target.value;
          refreshHeaderSub();
          renderCurrentFrame();
        });
      });
      body.querySelector('.root-c1-val').addEventListener('input', (e) => {
        scene.counter1Value = Math.max(0, parseInt(e.target.value, 10) || 0);
        renderCurrentFrame();
      });
      body.querySelector('.root-c1-label').addEventListener('input', (e) => {
        scene.counter1Label = e.target.value;
        renderCurrentFrame();
      });
      body.querySelector('.root-c2-val').addEventListener('input', (e) => {
        scene.counter2Value = Math.max(0, parseInt(e.target.value, 10) || 0);
        renderCurrentFrame();
      });
      body.querySelector('.root-c2-label').addEventListener('input', (e) => {
        scene.counter2Label = e.target.value;
        renderCurrentFrame();
      });
    } else {
      body.querySelector('.tafsir-heading-input').addEventListener('input', (e) => {
        scene.heading = e.target.value;
        refreshHeaderSub();
        renderCurrentFrame();
      });
      body.querySelector('.tafsir-body-input').addEventListener('input', (e) => {
        scene.body = e.target.value;
        renderCurrentFrame();
      });
      body.querySelector('.tafsir-source-input').addEventListener('input', (e) => {
        scene.source = e.target.value;
        refreshHeaderSub();
        renderCurrentFrame();
      });
    }

    card.appendChild(head);
    card.appendChild(body);
    dom.scenesList.appendChild(card);
  });
}

function swapScenesOrder(idxA, idxB) {
  const scenes = state.project.scenes;
  const a = scenes[idxA];
  const b = scenes[idxB];
  // Swap array positions AND redistribute smoothly while keeping their durations intact
  const durA = Math.max(1, a.endTime - a.startTime);
  const durB = Math.max(1, b.endTime - b.startTime);
  scenes[idxA] = b;
  scenes[idxB] = a;

  // Recalculate contiguous start/end times preserving durations
  let cursor = 0;
  scenes.forEach((sc) => {
    const oldStart = sc.startTime;
    const dur = sc === a ? durA : sc === b ? durB : Math.max(1, sc.endTime - sc.startTime);
    sc.startTime = round1(cursor);
    sc.endTime = round1(cursor + dur);
    // Shift highlight timestamps cleanly when a Mushaf scene moves!
    if (sc.type === 'mushaf' && Array.isArray(sc.highlights)) {
      const delta = sc.startTime - oldStart;
      sc.highlights.forEach((hl) => {
        hl.appearAt = round1(Math.max(sc.startTime, Math.min(sc.endTime - 0.1, (Number(hl.appearAt) || oldStart) + delta)));
      });
    }
    cursor += dur;
  });

  renderSceneCards();
  renderTimelineSegments();
  renderCurrentFrame();
}

function distributeSceneTimingsEvenly() {
  const total = getTotalDuration();
  const outroDur = state.project.outro.enabled ? Math.min(total * 0.4, state.project.outro.duration || 3) : 0;
  const usable = Math.max(3, total - outroDur);
  const count = Math.max(1, state.project.scenes.length);
  const slice = usable / count;

  state.project.scenes.forEach((sc, i) => {
    const oldStart = sc.startTime;
    const oldDur = Math.max(0.5, sc.endTime - sc.startTime);
    sc.startTime = round1(i * slice);
    sc.endTime = round1(i === count - 1 ? usable : (i + 1) * slice);
    const newDur = Math.max(0.5, sc.endTime - sc.startTime);

    // Keep Mushaf highlight times proportionally synced inside the scene
    if (sc.type === 'mushaf' && Array.isArray(sc.highlights)) {
      sc.highlights.forEach((hl) => {
        const rel = Math.max(0, Math.min(0.92, ((Number(hl.appearAt) || oldStart) - oldStart) / oldDur));
        hl.appearAt = round1(sc.startTime + rel * newDur);
      });
    }
  });

  renderSceneCards();
  renderTimelineSegments();
  renderCurrentFrame();
}

/* ==========================================================================
   Sync Controls From Project
   ========================================================================== */
function syncControlsFromProject() {
  const p = state.project;

  dom.toggleSafeZoneBtn.classList.toggle('is-active', Boolean(p.showSafeZone));
  dom.toggleSafeZoneBtn.setAttribute('aria-pressed', String(Boolean(p.showSafeZone)));

  dom.fallbackDurationInput.value = String(p.fallbackDuration || 30);
  dom.fallbackDurationValue.textContent = `${p.fallbackDuration || 30} ثانية`;
  dom.manualDurationField.style.display = audioEngine.hasMainAudio() ? 'none' : 'flex';

  if (audioEngine.hasMainAudio()) {
    dom.mainAudioName.textContent = state.mainAudioName || 'ملف صوت مرفوع';
    dom.mainAudioMeta.textContent = `المدة التلقائية: ${formatTime(audioEngine.mainAudioDuration)}`;
    dom.removeMainAudioBtn.hidden = false;
  } else {
    dom.mainAudioName.textContent = 'لم يُرفع ملف صوت بعد (وضع المعاينة التجريبية)';
    dom.mainAudioMeta.textContent = `المدة الافتراضية: ${formatTime(getTotalDuration())}`;
    dom.removeMainAudioBtn.hidden = true;
  }

  dom.sfxModeSelect.value = p.sfx?.mode || 'none';
  dom.sfxVolumeInput.value = String(p.sfx?.volume ?? 30);
  dom.sfxVolumeValue.textContent = `${p.sfx?.volume ?? 30}%`;
  audioEngine.setSfxVolume(p.sfx?.volume ?? 30);
  if (audioEngine.sfxBlob) {
    dom.sfxAudioName.textContent = state.sfxName || p.sfx?.name || 'ملف SFX مرفوع';
    dom.sfxAudioMeta.textContent = 'جاهز للدمج مع المعاينة والتصدير';
    dom.removeSfxBtn.hidden = false;
  } else {
    dom.sfxAudioName.textContent = 'لم يُرفع ملف SFX';
    dom.sfxAudioMeta.textContent = 'MP3 / WAV اختياري';
    dom.removeSfxBtn.hidden = true;
  }

  dom.logoScaleInput.value = String(p.logo?.scale ?? 100);
  dom.logoScaleValue.textContent = `${p.logo?.scale ?? 100}%`;
  dom.logoOpacityInput.value = String(p.logo?.opacity ?? 92);
  dom.logoOpacityValue.textContent = `${p.logo?.opacity ?? 92}%`;

  dom.fontSelect.value = p.fontId || 'amiri';
  applyFontSample(p.fontId || 'amiri');

  dom.outroEnabledInput.checked = Boolean(p.outro?.enabled);
  dom.outroQuestionInput.value = p.outro?.question || '';
  dom.outroSubtextInput.value = p.outro?.subtext || '';
  dom.outroDurationInput.value = String(p.outro?.duration ?? 3.0);
  dom.outroDurationValue.textContent = `${Number(p.outro?.duration ?? 3).toFixed(1)} ث`;

  dom.qualityCards.forEach((card) => {
    card.classList.toggle('is-selected', card.dataset.quality === (p.exportQuality || '720p'));
  });

  renderSceneCards();
  renderTimelineSegments();
  renderCurrentFrame();
}

function applyFontSample(fontId) {
  const fontMeta = ARABIC_FONTS.find((f) => f.id === fontId) || ARABIC_FONTS[0];
  document.documentElement.style.setProperty('--font-quran', fontMeta.family);
  dom.fontSampleBox.style.fontFamily = fontMeta.family;
}

/* ==========================================================================
   Event Wiring
   ========================================================================== */
function initEventListeners() {
  // Tabs
  dom.tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      dom.tabButtons.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', String(active));
      });
      Object.entries(dom.tabPanels).forEach(([key, panel]) => {
        panel.classList.toggle('is-active', key === target);
      });
    });
  });

  // Playback
  dom.playPauseBtn.addEventListener('click', () => {
    if (state.isPlaying) pausePlayback();
    else startPlayback();
  });

  dom.previewCanvas.addEventListener('click', () => {
    if (state.isDrawHighlightMode) return;
    if (state.isPlaying) pausePlayback();
    else startPlayback();
  });

  dom.restartBtn.addEventListener('click', () => {
    state.currentTime = 0;
    audioEngine.seekPreview(0);
    renderCurrentFrame();
  });

  dom.timelineScrubber.addEventListener('input', (e) => {
    state.currentTime = parseFloat(e.target.value) || 0;
    audioEngine.seekPreview(state.currentTime);
    renderCurrentFrame();
  });

  // Draw highlight mode buttons
  dom.toggleDrawHighlightBtn.addEventListener('click', () => {
    setDrawHighlightMode(!state.isDrawHighlightMode);
  });
  dom.exitDrawModeBtn.addEventListener('click', () => setDrawHighlightMode(false));

  // Safe zone & expand
  dom.toggleSafeZoneBtn.addEventListener('click', () => {
    state.project.showSafeZone = !state.project.showSafeZone;
    dom.toggleSafeZoneBtn.classList.toggle('is-active', state.project.showSafeZone);
    dom.toggleSafeZoneBtn.setAttribute('aria-pressed', String(state.project.showSafeZone));
    renderCurrentFrame();
  });

  dom.expandPreviewBtn.addEventListener('click', () => {
    dom.previewCard.classList.toggle('is-expanded');
  });

  // Spacebar shortcut
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !/INPUT|TEXTAREA|SELECT|BUTTON/.test(document.activeElement?.tagName)) {
      e.preventDefault();
      if (state.isPlaying) pausePlayback();
      else startPlayback();
    }
  });

  // Add Scene Type Buttons
  dom.addSceneTypeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const type = btn.dataset.type;
      const last = state.project.scenes[state.project.scenes.length - 1];
      const sc = createSceneTemplate(type, last ? last.endTime : 0, (last ? last.endTime : 0) + 6);
      state.project.scenes.push(sc);
      state.collapsedSceneIds.delete(sc.id);
      distributeSceneTimingsEvenly();
      showToast(`تمت إضافة مشهد «${SCENE_TYPES[type].label}».`, 'success');
    });
  });

  dom.autoDistributeBtn.addEventListener('click', () => {
    distributeSceneTimingsEvenly();
    showToast('تم توزيع أوقات المشاهد بالتساوي.', 'success');
  });

  // Main Audio
  dom.mainAudioInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    pausePlayback();
    try {
      const dur = await audioEngine.loadMainAudioBlob(file);
      state.mainAudioName = file.name;
      state.currentTime = 0;
      distributeSceneTimingsEvenly();
      syncControlsFromProject();
      showToast(`تم رفع الصوت (${formatTime(dur)}) وتحديث توقيت المشاهد تلقائيًا.`, 'success');
    } catch (err) {
      showToast(err.message || 'تعذر قراءة ملف الصوت.', 'error');
    }
    e.target.value = '';
  });

  dom.removeMainAudioBtn.addEventListener('click', () => {
    pausePlayback();
    audioEngine.clearMainAudio();
    state.mainAudioName = '';
    state.currentTime = 0;
    syncControlsFromProject();
    showToast('تمت إزالة ملف الصوت.', 'info');
  });

  dom.fallbackDurationInput.addEventListener('input', (e) => {
    const val = Number(e.target.value) || 30;
    state.project.fallbackDuration = val;
    dom.fallbackDurationValue.textContent = `${val} ثانية`;
    dom.mainAudioMeta.textContent = `المدة الافتراضية: ${formatTime(val)}`;
    renderTimelineSegments();
    renderCurrentFrame();
  });

  // Optional SFX
  dom.sfxModeSelect.addEventListener('change', (e) => {
    state.project.sfx.mode = e.target.value;
    if (e.target.value === 'uploaded' && !audioEngine.sfxBlob) {
      showToast('ارفع ملف SFX أو اختر مؤثرًا مدمجًا.', 'warn');
    }
    if (state.isPlaying) audioEngine.startPreviewSfxLoop(state.project);
  });

  dom.sfxVolumeInput.addEventListener('input', (e) => {
    const v = Number(e.target.value) || 0;
    state.project.sfx.volume = v;
    dom.sfxVolumeValue.textContent = `${v}%`;
    audioEngine.setSfxVolume(v);
  });

  dom.sfxAudioInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await audioEngine.loadSfxBlob(file);
      state.sfxName = file.name;
      state.project.sfx.name = file.name;
      state.project.sfx.mode = 'uploaded';
      syncControlsFromProject();
      showToast('تم رفع المؤثر الصوتي بنجاح.', 'success');
    } catch {
      showToast('تعذر قراءة ملف المؤثر الصوتي.', 'error');
    }
    e.target.value = '';
  });

  dom.removeSfxBtn.addEventListener('click', () => {
    audioEngine.clearSfx();
    state.sfxName = '';
    state.project.sfx.name = '';
    if (state.project.sfx.mode === 'uploaded') state.project.sfx.mode = 'none';
    syncControlsFromProject();
  });

  // Logo
  dom.logoInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await applyUploadedLogoBlob(file, file.name);
      renderCurrentFrame();
      showToast('تم تثبيت شعار القناة داخل منطقة الأمان.', 'success');
    } catch {
      showToast('تعذر تحميل صورة الشعار.', 'error');
    }
    e.target.value = '';
  });

  dom.resetLogoBtn.addEventListener('click', async () => {
    await applyDefaultLogo();
    renderCurrentFrame();
    showToast('تمت استعادة شعار «أسوة» الافتراضي.', 'info');
  });

  dom.removeLogoBtn.addEventListener('click', () => {
    state.project.logo.enabled = false;
    syncLogoUi(null);
    renderCurrentFrame();
  });

  dom.logoScaleInput.addEventListener('input', (e) => {
    state.project.logo.scale = Number(e.target.value) || 100;
    dom.logoScaleValue.textContent = `${state.project.logo.scale}%`;
    renderCurrentFrame();
  });

  dom.logoOpacityInput.addEventListener('input', (e) => {
    state.project.logo.opacity = Number(e.target.value) || 92;
    dom.logoOpacityValue.textContent = `${state.project.logo.opacity}%`;
    renderCurrentFrame();
  });

  // Font
  dom.fontSelect.addEventListener('change', async (e) => {
    state.project.fontId = e.target.value;
    applyFontSample(state.project.fontId);
    if (document.fonts?.ready) await document.fonts.ready;
    await rebuildDemoMushafImage();
    renderCurrentFrame();
  });

  // Outro
  dom.outroEnabledInput.addEventListener('change', (e) => {
    state.project.outro.enabled = e.target.checked;
    renderTimelineSegments();
    renderCurrentFrame();
  });

  dom.outroQuestionInput.addEventListener('input', (e) => {
    state.project.outro.question = e.target.value;
    renderCurrentFrame();
  });

  dom.outroSubtextInput.addEventListener('input', (e) => {
    state.project.outro.subtext = e.target.value;
    renderCurrentFrame();
  });

  dom.outroDurationInput.addEventListener('input', (e) => {
    const v = parseFloat(e.target.value) || 3;
    state.project.outro.duration = v;
    dom.outroDurationValue.textContent = `${v.toFixed(1)} ث`;
    renderTimelineSegments();
    renderCurrentFrame();
  });

  // Export Quality
  dom.qualityCards.forEach((card) => {
    card.addEventListener('click', () => {
      state.project.exportQuality = card.dataset.quality;
      dom.qualityCards.forEach((c) => c.classList.toggle('is-selected', c === card));
    });
  });

  // Load Demo Preset
  dom.loadDemoBtn.addEventListener('click', async () => {
    pausePlayback();
    setDrawHighlightMode(false);
    await rebuildDemoMushafImage();
    state.project = createDemoProject(structuredClone(state.demoMushafHighlights));
    for (const id of Array.from(state.mushafBlobsMap.keys())) {
      clearSceneMushafBlob(id);
    }
    if (audioEngine.hasMainAudio()) distributeSceneTimingsEvenly();
    state.collapsedSceneIds = new Set(['scene-demo-mushaf', 'scene-demo-root', 'scene-demo-tafsir']);
    if (!state.logoBlob) await applyDefaultLogo();
    state.currentTime = 0;
    audioEngine.seekPreview(0);
    syncControlsFromProject();
    showToast('تم تحميل مثال «لماذا ربكما.. لا ربكم؟» وجذر «آلاء» بنجاح!', 'success');
  });

  // Save & Restore Draft (IndexedDB)
  dom.saveDraftBtn.addEventListener('click', async () => {
    const mushafBlobsObj = {};
    state.mushafBlobsMap.forEach((blob, id) => {
      mushafBlobsObj[id] = blob;
    });
    const res = await saveDraft(state.project, {
      mainAudioBlob: audioEngine.mainAudioBlob,
      mainAudioName: state.mainAudioName,
      logoBlob: state.logoBlob,
      sfxBlob: audioEngine.sfxBlob,
      sfxName: state.sfxName,
      mushafBlobsObj
    });
    if (res.ok) {
      showToast('تم حفظ المسودة والصور والصوت محليًا للعمل أوفلاين.', 'success');
    }
  });

  dom.restoreDraftBtn.addEventListener('click', async () => {
    const ok = await restoreSavedProject(false);
    if (!ok) showToast('لا توجد مسودة محفوظة سابقًا.', 'warn');
  });

  // Export Video
  dom.exportVideoBtn.addEventListener('click', handleStartExport);
  dom.cancelExportBtn.addEventListener('click', () => {
    if (state.exportAbort) state.exportAbort.abort();
  });

  // PWA Install & Offline Status
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredInstallPrompt = e;
    dom.installPwaBtn.hidden = false;
  });

  dom.installPwaBtn.addEventListener('click', async () => {
    if (!state.deferredInstallPrompt) return;
    state.deferredInstallPrompt.prompt();
    await state.deferredInstallPrompt.userChoice;
    state.deferredInstallPrompt = null;
    dom.installPwaBtn.hidden = true;
  });

  const syncOnlineBadge = () => {
    const offline = !navigator.onLine;
    dom.offlineStatusPill.classList.toggle('is-offline', offline);
    dom.offlineStatusText.textContent = offline ? 'وضع أوفلاين نشط' : 'جاهز أوفلاين';
  };
  window.addEventListener('online', syncOnlineBadge);
  window.addEventListener('offline', syncOnlineBadge);
  syncOnlineBadge();

  initMushafPointerDrawing();
}

async function restoreSavedProject(silent = false) {
  const record = await loadDraft();
  if (!record || !record.project) return false;

  pausePlayback();
  setDrawHighlightMode(false);
  state.project = record.project;
  state.collapsedSceneIds = new Set(state.project.scenes.slice(1).map((s) => s.id));

  // Restore Mushaf blobs per scene
  for (const id of Array.from(state.mushafBlobsMap.keys())) {
    clearSceneMushafBlob(id);
  }
  const savedMushaf = record.assets?.mushafBlobsObj || {};
  for (const [sceneId, blob] of Object.entries(savedMushaf)) {
    if (blob) {
      try {
        await setSceneMushafBlob(sceneId, blob);
      } catch {
        // ignore broken image
      }
    }
  }

  // Restore main audio & SFX
  if (record.assets?.mainAudioBlob) {
    try {
      await audioEngine.loadMainAudioBlob(record.assets.mainAudioBlob);
      state.mainAudioName = record.assets.mainAudioName || 'ملف صوت محفوظ';
    } catch {
      audioEngine.clearMainAudio();
    }
  } else {
    audioEngine.clearMainAudio();
    state.mainAudioName = '';
  }

  if (record.assets?.sfxBlob) {
    try {
      await audioEngine.loadSfxBlob(record.assets.sfxBlob);
      state.sfxName = record.assets.sfxName || 'مؤثر صوتي محفوظ';
    } catch {
      audioEngine.clearSfx();
    }
  } else {
    audioEngine.clearSfx();
    state.sfxName = '';
  }

  // Restore logo
  if (record.assets?.logoBlob) {
    try {
      await applyUploadedLogoBlob(record.assets.logoBlob, state.project.logo?.name || 'شعار القناة');
    } catch {
      await applyDefaultLogo();
    }
  } else if (state.project.logo?.isDefault !== false && state.project.logo?.enabled) {
    await applyDefaultLogo();
  } else {
    syncLogoUi(null);
  }

  await rebuildDemoMushafImage();
  state.currentTime = 0;
  syncControlsFromProject();
  if (!silent) showToast('تم استرجاع آخر مسودة محفوظة مع الصور والصوت.', 'success');
  return true;
}

async function handleStartExport() {
  if (state.isExporting) return;
  pausePlayback();
  setDrawHighlightMode(false);

  const totalDuration = getTotalDuration();
  const qualityId = state.project.exportQuality || '720p';

  state.isExporting = true;
  state.exportAbort = new AbortController();

  dom.exportVideoBtn.disabled = true;
  dom.exportProgressBox.classList.add('is-visible');
  dom.exportProgressFill.style.width = '0%';
  dom.exportPercentText.textContent = '0%';
  dom.exportStatusLabel.textContent = `جارٍ تصدير الفيديو (${qualityId} — 30fps)...`;
  dom.exportTimeDetail.textContent = `00:00.0 / ${formatTime(totalDuration)}`;

  try {
    const result = await audioEngine.exportVideo({
      engine,
      project: state.project,
      totalDuration,
      qualityId,
      logoImage: state.logoImage,
      mushafImagesMap: state.mushafImagesMap,
      demoMushafImage: state.demoMushafImage,
      signal: state.exportAbort.signal,
      onProgress: (ratio, elapsed, total) => {
        const pct = Math.min(100, Math.round(ratio * 100));
        dom.exportProgressFill.style.width = `${pct}%`;
        dom.exportPercentText.textContent = `${pct}%`;
        dom.exportTimeDetail.textContent = `${formatTime(elapsed)} / ${formatTime(total)}`;
      }
    });

    const url = URL.createObjectURL(result.blob);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `uswah-quran-linguistics-${qualityId}-${stamp}.${result.ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);

    dom.exportStatusLabel.textContent = 'اكتمل التصدير وتم تنزيل الفيديو!';
    dom.exportProgressFill.style.width = '100%';
    dom.exportPercentText.textContent = '100%';
    showToast(`تم تصدير الفيديو بصيغة ${result.ext.toUpperCase()} بنجاح.`, 'success');
  } catch (err) {
    if (err?.name === 'AbortError') {
      dom.exportStatusLabel.textContent = 'تم إلغاء التصدير.';
      showToast('تم إلغاء عملية التصدير.', 'warn');
    } else {
      dom.exportStatusLabel.textContent = 'تعذر إكمال التصدير.';
      showToast(err?.message || 'حدث خطأ أثناء التصدير.', 'error');
    }
  } finally {
    state.isExporting = false;
    state.exportAbort = null;
    dom.exportVideoBtn.disabled = false;
  }
}

/* ==========================================================================
   Bootstrap
   ========================================================================== */
async function bootstrap() {
  dom.fontSelect.innerHTML = ARABIC_FONTS.map(
    (f) => `<option value="${f.id}">${f.label}</option>`
  ).join('');

  dom.supportedCodecBadge.textContent = detectBestVideoMime().label;
  initEventListeners();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  await rebuildDemoMushafImage();

  const restored = await restoreSavedProject(true);
  if (!restored) {
    state.project = createDemoProject(structuredClone(state.demoMushafHighlights));
    await applyDefaultLogo();
    syncControlsFromProject();
  }

  // Re-generate demo Mushaf & re-render once Google Fonts finish loading so Arabic Tashkeel is razor sharp
  if (document.fonts?.ready) {
    document.fonts.ready.then(async () => {
      await rebuildDemoMushafImage();
      // Sync demo highlight boxes if user hasn't customized the demo Mushaf scene
      const demoMushaf = state.project.scenes.find((s) => s.id === 'scene-demo-mushaf' && s.useDemoImage);
      if (demoMushaf && demoMushaf.highlights?.length === 2 && demoMushaf.highlights[0].id === 'hl-demo-1') {
        demoMushaf.highlights = structuredClone(state.demoMushafHighlights);
      }
      renderCurrentFrame();
    });
  }
}

bootstrap();

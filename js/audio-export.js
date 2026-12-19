/**
 * Audio Playback Manager (strictly zero background music; supports uploaded main audio +
 * optional subtle SFX: gentle tap click on scene/highlight transitions, quiet air, or uploaded SFX)
 * and MediaRecorder 480p / 720p / 1080p @ 30fps Video Exporter.
 */

import { QUALITY_PRESETS } from './presets.js';

export function detectBestVideoMime() {
  if (typeof MediaRecorder === 'undefined') {
    return { mimeType: '', ext: 'webm', label: 'غير مدعوم' };
  }
  const candidates = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4', label: 'MP4 (H.264)' },
    { mimeType: 'video/mp4', ext: 'mp4', label: 'MP4' },
    { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm', label: 'WebM (VP9)' },
    { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm', label: 'WebM (VP8)' },
    { mimeType: 'video/webm', ext: 'webm', label: 'WebM' }
  ];
  for (const c of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(c.mimeType)) return c;
    } catch {
      // continue
    }
  }
  return { mimeType: '', ext: 'webm', label: 'WebM' };
}

/**
 * Pure non-musical soft paper/pen tap buffer (filtered noise impulse — zero musical pitch).
 */
function buildSoftClickBuffer(audioCtx) {
  const sr = audioCtx.sampleRate;
  const len = Math.floor(sr * 0.045);
  const buf = audioCtx.createBuffer(1, len, sr);
  const data = buf.getChannelData(0);
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const t = i / len;
    const env = Math.pow(1 - t, 4.2);
    const white = Math.random() * 2 - 1;
    lp += 0.24 * (white - lp);
    data[i] = lp * env * 0.9;
  }
  return buf;
}

/**
 * Pure non-musical very soft quiet room air buffer.
 */
function buildQuietAirBuffer(audioCtx, durationSec = 4) {
  const sr = audioCtx.sampleRate;
  const len = Math.floor(sr * durationSec);
  const buf = audioCtx.createBuffer(1, len, sr);
  const data = buf.getChannelData(0);
  let lp1 = 0;
  let lp2 = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    lp1 += 0.015 * (white - lp1);
    lp2 += 0.007 * (lp1 - lp2);
    const mod = 0.65 + 0.35 * Math.sin((i / len) * Math.PI * 2);
    data[i] = lp2 * 1.2 * mod;
  }
  return buf;
}

/**
 * Collect cue timestamps (scene transitions & Mushaf highlight appearances) for optional soft clicks.
 */
function collectCueTimes(project, totalDuration) {
  const cues = [];
  const scenes = project.scenes || [];
  scenes.forEach((sc, idx) => {
    if (idx > 0 && sc.startTime > 0.05 && sc.startTime < totalDuration - 0.2) {
      cues.push(sc.startTime);
    }
    if (sc.type === 'mushaf' && Array.isArray(sc.highlights)) {
      for (const hl of sc.highlights) {
        const t = Number(hl.appearAt);
        if (Number.isFinite(t) && t >= sc.startTime && t < sc.endTime) {
          cues.push(t);
        }
      }
    }
  });
  return cues.sort((a, b) => a - b);
}

export class AudioEngine {
  constructor() {
    this.mainAudioEl = new Audio();
    this.mainAudioEl.preload = 'auto';
    this.mainAudioEl.crossOrigin = 'anonymous';
    this.mainAudioUrl = null;
    this.mainAudioBlob = null;
    this.mainAudioDuration = 0;

    this.sfxBlob = null;
    this.sfxBuffer = null;

    this.audioCtx = null;
    this.sfxGain = null;
    this.activeSfxSource = null;
    this.clickBuffer = null;
    this.airBuffer = null;
    this.lastTickTime = 0;
  }

  ensureContext() {
    if (!this.audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      this.audioCtx = new Ctx();
      this.sfxGain = this.audioCtx.createGain();
      this.sfxGain.gain.value = 0.3;
      this.sfxGain.connect(this.audioCtx.destination);
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  async loadMainAudioBlob(blob) {
    this.clearMainAudio();
    this.mainAudioBlob = blob;
    this.mainAudioUrl = URL.createObjectURL(blob);
    this.mainAudioEl.src = this.mainAudioUrl;

    const duration = await new Promise((resolve, reject) => {
      const onLoaded = () => {
        cleanup();
        resolve(Number.isFinite(this.mainAudioEl.duration) ? this.mainAudioEl.duration : 0);
      };
      const onErr = () => {
        cleanup();
        reject(new Error('تعذر قراءة ملف الصوت المرفوع.'));
      };
      const cleanup = () => {
        this.mainAudioEl.removeEventListener('loadedmetadata', onLoaded);
        this.mainAudioEl.removeEventListener('error', onErr);
      };
      this.mainAudioEl.addEventListener('loadedmetadata', onLoaded);
      this.mainAudioEl.addEventListener('error', onErr);
      this.mainAudioEl.load();
    });

    this.mainAudioDuration = Math.max(1, duration);
    return this.mainAudioDuration;
  }

  clearMainAudio() {
    this.mainAudioEl.pause();
    this.mainAudioEl.removeAttribute('src');
    this.mainAudioEl.load();
    if (this.mainAudioUrl) {
      URL.revokeObjectURL(this.mainAudioUrl);
      this.mainAudioUrl = null;
    }
    this.mainAudioBlob = null;
    this.mainAudioDuration = 0;
  }

  hasMainAudio() {
    return Boolean(this.mainAudioBlob && this.mainAudioDuration > 0);
  }

  async loadSfxBlob(blob) {
    this.sfxBlob = blob;
    const ctx = this.ensureContext();
    const arr = await blob.arrayBuffer();
    this.sfxBuffer = await ctx.decodeAudioData(arr.slice(0));
    return this.sfxBuffer.duration;
  }

  clearSfx() {
    this.stopPreviewSfx();
    this.sfxBlob = null;
    this.sfxBuffer = null;
  }

  setSfxVolume(volPercent) {
    if (this.sfxGain && this.audioCtx) {
      const v = Math.max(0, Math.min(1, volPercent / 100));
      this.sfxGain.gain.setTargetAtTime(v, this.audioCtx.currentTime, 0.04);
    }
  }

  startPreviewPlayback(fromTime, project) {
    this.lastTickTime = fromTime;
    if (this.hasMainAudio()) {
      this.mainAudioEl.currentTime = Math.min(fromTime, Math.max(0, this.mainAudioDuration - 0.05));
      this.mainAudioEl.play().catch(() => {});
    }
    this.startPreviewSfxLoop(project);
  }

  seekPreview(timeSec) {
    this.lastTickTime = timeSec;
    if (this.hasMainAudio()) {
      this.mainAudioEl.currentTime = Math.min(timeSec, Math.max(0, this.mainAudioDuration - 0.05));
    }
  }

  pausePreviewPlayback() {
    if (this.hasMainAudio()) {
      this.mainAudioEl.pause();
    }
    this.stopPreviewSfx();
  }

  getMainAudioCurrentTime() {
    return this.hasMainAudio() ? this.mainAudioEl.currentTime : null;
  }

  startPreviewSfxLoop(project) {
    this.stopPreviewSfx();
    const mode = project.sfx?.mode || 'none';
    const vol = (project.sfx?.volume ?? 30) / 100;
    if (mode === 'none' || vol <= 0.001) return;

    const ctx = this.ensureContext();
    this.sfxGain.gain.setValueAtTime(vol, ctx.currentTime);

    if (mode === 'uploaded' && this.sfxBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.sfxBuffer;
      src.loop = true;
      src.connect(this.sfxGain);
      src.start();
      this.activeSfxSource = src;
    } else if (mode === 'builtin_air') {
      if (!this.airBuffer) this.airBuffer = buildQuietAirBuffer(ctx, 4.2);
      const src = ctx.createBufferSource();
      src.buffer = this.airBuffer;
      src.loop = true;
      src.connect(this.sfxGain);
      src.start();
      this.activeSfxSource = src;
    } else if (mode === 'builtin_click') {
      if (!this.clickBuffer) this.clickBuffer = buildSoftClickBuffer(ctx);
    }
  }

  tickPreviewSfx(currentTime, totalDuration, project) {
    const mode = project.sfx?.mode || 'none';
    const vol = (project.sfx?.volume ?? 30) / 100;
    if (mode === 'none' || vol <= 0.001 || !this.audioCtx || !this.sfxGain) {
      this.lastTickTime = currentTime;
      return;
    }

    const outroDur = project.outro?.enabled ? (project.outro.duration || 3) : 0;
    const inOutro = project.outro?.enabled && currentTime >= totalDuration - outroDur;

    if (mode === 'builtin_click' && this.clickBuffer) {
      if (currentTime > this.lastTickTime) {
        const cues = collectCueTimes(project, totalDuration);
        for (const cue of cues) {
          if (cue > this.lastTickTime && cue <= currentTime) {
            const src = this.audioCtx.createBufferSource();
            const g = this.audioCtx.createGain();
            g.gain.value = vol;
            src.buffer = this.clickBuffer;
            src.connect(g);
            g.connect(this.audioCtx.destination);
            src.start();
          }
        }
      }
      this.lastTickTime = currentTime;
      return;
    }

    this.sfxGain.gain.setTargetAtTime(inOutro ? 0 : vol, this.audioCtx.currentTime, 0.12);
    this.lastTickTime = currentTime;
  }

  stopPreviewSfx() {
    if (this.activeSfxSource) {
      try {
        this.activeSfxSource.stop();
        this.activeSfxSource.disconnect();
      } catch {
        // ignore
      }
      this.activeSfxSource = null;
    }
  }

  /**
   * Export Video via MediaRecorder (Canvas 30fps stream + Main Audio + optional SFX).
   */
  async exportVideo({
    engine,
    project,
    totalDuration,
    qualityId,
    logoImage,
    mushafImagesMap,
    demoMushafImage,
    onProgress,
    signal
  }) {
    if (typeof MediaRecorder === 'undefined') {
      throw new Error('متصفحك لا يدعم واجهة MediaRecorder لتصدير الفيديو.');
    }

    const q = QUALITY_PRESETS[qualityId] || QUALITY_PRESETS['720p'];
    const mimeInfo = detectBestVideoMime();

    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = q.width;
    exportCanvas.height = q.height;

    engine.renderFrame(exportCanvas, project, 0, totalDuration, {
      logoImage,
      mushafImagesMap,
      demoMushafImage,
      showSafeZone: false,
      draftHighlightRect: null
    });

    const videoStream = exportCanvas.captureStream(q.fps);
    const exportAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (exportAudioCtx.state === 'suspended') {
      await exportAudioCtx.resume();
    }
    const audioDest = exportAudioCtx.createMediaStreamDestination();

    // Keep silent carrier so audio track remains valid even without uploaded audio
    const silentOsc = exportAudioCtx.createOscillator();
    const silentGain = exportAudioCtx.createGain();
    silentGain.gain.value = 0.00001;
    silentOsc.connect(silentGain);
    silentGain.connect(audioDest);
    silentOsc.start();
    const scheduledSources = [silentOsc];

    // Decode Main Audio
    let decodedMain = null;
    if (this.mainAudioBlob) {
      try {
        const buf = await this.mainAudioBlob.arrayBuffer();
        decodedMain = await exportAudioCtx.decodeAudioData(buf.slice(0));
      } catch {
        decodedMain = null;
      }
    }

    // Decode Optional SFX
    const sfxMode = project.sfx?.mode || 'none';
    const sfxVol = (project.sfx?.volume ?? 30) / 100;
    let decodedSfx = null;
    if (sfxMode === 'uploaded' && this.sfxBlob) {
      try {
        const buf = await this.sfxBlob.arrayBuffer();
        decodedSfx = await exportAudioCtx.decodeAudioData(buf.slice(0));
      } catch {
        decodedSfx = null;
      }
    }

    const combinedStream = new MediaStream([
      ...videoStream.getVideoTracks(),
      ...audioDest.stream.getAudioTracks()
    ]);

    const recOpts = { videoBitsPerSecond: q.bitrate };
    if (mimeInfo.mimeType) recOpts.mimeType = mimeInfo.mimeType;

    const recorder = new MediaRecorder(combinedStream, recOpts);
    const chunks = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const startAudioTime = exportAudioCtx.currentTime + 0.08;

    if (decodedMain) {
      const src = exportAudioCtx.createBufferSource();
      src.buffer = decodedMain;
      src.connect(audioDest);
      src.start(startAudioTime, 0, totalDuration);
      scheduledSources.push(src);
    }

    if (sfxMode !== 'none' && sfxVol > 0.001) {
      const outroDur = project.outro?.enabled ? (project.outro.duration || 3) : 0;
      const endSec = Math.max(0, totalDuration - outroDur);

      if ((sfxMode === 'uploaded' && decodedSfx) || sfxMode === 'builtin_air') {
        const src = exportAudioCtx.createBufferSource();
        src.buffer = sfxMode === 'uploaded' ? decodedSfx : buildQuietAirBuffer(exportAudioCtx, 4.2);
        src.loop = true;
        const g = exportAudioCtx.createGain();
        g.gain.setValueAtTime(sfxVol, startAudioTime);
        g.gain.setValueAtTime(sfxVol, startAudioTime + Math.max(0, endSec - 0.5));
        g.gain.linearRampToValueAtTime(0.0001, startAudioTime + endSec + 0.2);
        src.connect(g);
        g.connect(audioDest);
        src.start(startAudioTime, 0, totalDuration);
        scheduledSources.push(src);
      } else if (sfxMode === 'builtin_click') {
        const clickBuf = buildSoftClickBuffer(exportAudioCtx);
        const cues = collectCueTimes(project, totalDuration);
        for (const cue of cues) {
          const s = exportAudioCtx.createBufferSource();
          const g = exportAudioCtx.createGain();
          g.gain.value = sfxVol;
          s.buffer = clickBuf;
          s.connect(g);
          g.connect(audioDest);
          s.start(startAudioTime + cue);
          scheduledSources.push(s);
        }
      }
    }

    return new Promise((resolve, reject) => {
      let rafId = 0;
      let aborted = false;

      const cleanup = () => {
        cancelAnimationFrame(rafId);
        for (const n of scheduledSources) {
          try { n.stop(); } catch { /* ignore */ }
        }
        videoStream.getTracks().forEach((tr) => tr.stop());
        audioDest.stream.getTracks().forEach((tr) => tr.stop());
        exportAudioCtx.close().catch(() => {});
      };

      const onAbort = () => {
        aborted = true;
        if (recorder.state !== 'inactive') {
          try { recorder.stop(); } catch { /* ignore */ }
        }
        cleanup();
        reject(new DOMException('تم إلغاء التصدير.', 'AbortError'));
      };

      if (signal) {
        if (signal.aborted) {
          onAbort();
          return;
        }
        signal.addEventListener('abort', onAbort, { once: true });
      }

      recorder.onerror = (ev) => {
        cleanup();
        reject(new Error(ev?.error?.message || 'حدث خطأ أثناء تسجيل الفيديو.'));
      };

      recorder.onstop = () => {
        if (signal) signal.removeEventListener('abort', onAbort);
        if (aborted) return;
        cleanup();
        const blobType = mimeInfo.mimeType || 'video/webm';
        resolve({
          blob: new Blob(chunks, { type: blobType }),
          ext: mimeInfo.ext,
          mimeType: blobType
        });
      };

      recorder.start(250);
      const wallStart = performance.now();

      const stepFrame = () => {
        if (aborted) return;
        const elapsed = (performance.now() - wallStart) / 1000;
        const t = Math.min(totalDuration, elapsed);

        engine.renderFrame(exportCanvas, project, t, totalDuration, {
          logoImage,
          mushafImagesMap,
          demoMushafImage,
          showSafeZone: false,
          draftHighlightRect: null
        });

        if (onProgress) onProgress(t / Math.max(0.1, totalDuration), t, totalDuration);

        if (elapsed >= totalDuration + 0.08) {
          if (recorder.state !== 'inactive') recorder.stop();
          return;
        }

        rafId = requestAnimationFrame(stepFrame);
      };

      rafId = requestAnimationFrame(stepFrame);
    });
  }
}

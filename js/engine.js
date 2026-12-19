/**
 * Master HTML5 Canvas Video Engine (1080x1920 — 9:16) for «استوديو أسوة اللغوي».
 * Renders calm charcoal/espresso backgrounds with emerald & gold accents across 4 scene types:
 * 1. Hook (Opening Quranic question + comparison words)
 * 2. Mushaf Page + timed emerald green translucent highlights (Fade In sweep)
 * 3. Linguistic Root Breakdown (3 or 4 animated tiles) + Count-up digital counters
 * 4. Tafsir & Source Card with classic source badge
 * Plus Channel Logo in Top-Right Safe Zone, Outro Fade-to-Black, and preview-only Safe Zone guides.
 */

import { ARABIC_FONTS } from './presets.js';

export const BASE_W = 1080;
export const BASE_H = 1920;

export class QuranLinguisticsEngine {
  /**
   * Resolve active scene and smooth entrance/exit transition opacities at timestamp `t`.
   */
  getSceneInfoAtTime(project, t) {
    const scenes = project.scenes || [];
    if (scenes.length === 0) {
      return { index: -1, scene: null, localTime: t, duration: 1, opacity: 0 };
    }

    let activeIdx = scenes.length - 1;
    for (let i = 0; i < scenes.length; i++) {
      if (t >= scenes[i].startTime && t < scenes[i].endTime) {
        activeIdx = i;
        break;
      }
      if (t < scenes[i].startTime) {
        activeIdx = Math.max(0, i - 1);
        break;
      }
    }

    const scene = scenes[activeIdx];
    const localTime = Math.max(0, t - scene.startTime);
    const duration = Math.max(0.5, scene.endTime - scene.startTime);
    const remaining = scene.endTime - t;

    const fadeIn = Math.min(0.55, duration * 0.22);
    const fadeOut = Math.min(0.45, duration * 0.18);

    let opacity = 1;
    if (t < scene.startTime || t > scene.endTime + 0.12) {
      opacity = 0;
    } else if (activeIdx > 0 && localTime < fadeIn) {
      opacity = easeOutCubic(localTime / fadeIn);
    } else if (remaining < fadeOut) {
      opacity = easeOutCubic(Math.max(0, remaining / fadeOut));
    }

    return {
      index: activeIdx,
      scene,
      localTime,
      duration,
      opacity: clamp(opacity, 0, 1)
    };
  }

  /**
   * Deterministic Safe-Zone bounding box for a Mushaf image on the 1080x1920 canvas.
   * Used identically by both rendering and interactive pointer drag-to-highlight!
   */
  getMushafDrawRect(img, zoomScale = 1) {
    // Safe Zone interior: clear of top logo/header (y >= 325), right Shorts buttons (x <= 915), bottom bar (y <= 1430)
    const maxW = 810;
    const maxH = 1040;
    const centerX = 486; // Slightly shifted left from right-side Shorts/Reels buttons
    const centerY = 890;

    const iw = img && img.width ? img.width : 840;
    const ih = img && img.height ? img.height : 1040;
    const ratio = Math.min(maxW / iw, maxH / ih) * zoomScale;
    const w = iw * ratio;
    const h = ih * ratio;
    return {
      x: centerX - w / 2,
      y: centerY - h / 2,
      w,
      h
    };
  }

  /**
   * Render complete 9:16 frame at timestamp `t` onto `targetCanvas`.
   * @param {HTMLCanvasElement} targetCanvas
   * @param {object} project
   * @param {number} t
   * @param {number} totalDuration
   * @param {object} options - { logoImage, mushafImagesMap, showSafeZone, draftHighlightRect }
   */
  renderFrame(targetCanvas, project, t, totalDuration, options = {}) {
    const ctx = targetCanvas.getContext('2d');
    const outW = targetCanvas.width;
    const outH = targetCanvas.height;
    const scaleX = outW / BASE_W;
    const scaleY = outH / BASE_H;

    ctx.save();
    ctx.scale(scaleX, scaleY);
    ctx.imageSmoothingEnabled = true;

    const info = this.getSceneInfoAtTime(project, t);
    const fontMeta = ARABIC_FONTS.find((f) => f.id === project.fontId) || ARABIC_FONTS[0];

    // 1. Serene charcoal-espresso editorial backdrop with subtle emerald/gold aura
    this.drawEditorialBackdrop(ctx, t, info.scene?.type || 'hook');

    // Outro calculation
    const outro = project.outro || { enabled: false, duration: 3 };
    const outroDur = outro.enabled ? clamp(outro.duration || 3, 2, 5) : 0;
    const outroStart = Math.max(0, totalDuration - outroDur);
    const inOutro = outro.enabled && t >= outroStart;
    const outroProgress = inOutro ? clamp((t - outroStart) / Math.max(0.1, outroDur), 0, 1) : 0;

    const sceneAlpha = info.opacity * (inOutro ? Math.max(0, 1 - outroProgress * 2.5) : 1);

    // 2. Render Active Scene
    if (info.scene && sceneAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = sceneAlpha;
      if (info.scene.type === 'hook') {
        this.drawHookScene(ctx, info.scene, info.localTime, fontMeta);
      } else if (info.scene.type === 'mushaf') {
        const img = options.mushafImagesMap?.get(info.scene.id) || options.demoMushafImage || null;
        this.drawMushafScene(ctx, info.scene, t, info.localTime, info.duration, img, fontMeta, options.draftHighlightRect);
      } else if (info.scene.type === 'root') {
        this.drawRootScene(ctx, info.scene, info.localTime, fontMeta);
      } else if (info.scene.type === 'tafsir') {
        this.drawTafsirScene(ctx, info.scene, info.localTime, fontMeta);
      }
      ctx.restore();
    }

    // 3. Fixed Channel Logo in Top-Right Safe Zone
    if (project.logo?.enabled && options.logoImage) {
      this.drawChannelLogo(ctx, options.logoImage, project.logo, inOutro ? Math.max(0.28, 1 - outroProgress * 0.65) : 1);
    }

    // 4. Outro Screen (Fade to Black)
    if (inOutro) {
      this.drawOutroOverlay(ctx, outro, fontMeta, outroProgress);
    }

    // 5. Preview-only Safe Zone Overlay (strictly omitted during video export!)
    if (options.showSafeZone) {
      this.drawSafeZoneOverlay(ctx);
    }

    ctx.restore();
  }

  drawEditorialBackdrop(ctx, t, sceneType) {
    // Rich dark charcoal / espresso vertical base
    const grad = ctx.createLinearGradient(0, 0, 0, BASE_H);
    grad.addColorStop(0, '#14110e');
    grad.addColorStop(0.5, '#0f0d0b');
    grad.addColorStop(1, '#090807');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, BASE_W, BASE_H);

    // Warm emerald & gold soft ambient spotlights shifting gently over time
    const driftX = Math.sin(t * 0.25) * 45;
    const driftY = Math.cos(t * 0.2) * 35;

    const topGlow = ctx.createRadialGradient(
      BASE_W * 0.46 + driftX,
      BASE_H * 0.34 + driftY,
      40,
      BASE_W * 0.46 + driftX,
      BASE_H * 0.34 + driftY,
      680
    );
    if (sceneType === 'mushaf' || sceneType === 'tafsir') {
      topGlow.addColorStop(0, 'rgba(46, 139, 104, 0.16)');
      topGlow.addColorStop(0.6, 'rgba(212, 169, 94, 0.05)');
      topGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    } else {
      topGlow.addColorStop(0, 'rgba(212, 169, 94, 0.14)');
      topGlow.addColorStop(0.55, 'rgba(46, 139, 104, 0.08)');
      topGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    }
    ctx.fillStyle = topGlow;
    ctx.fillRect(0, 0, BASE_W, BASE_H);

    // Delicate geometric Islamic 8-point rosette watermark behind center
    ctx.save();
    ctx.translate(486, 860);
    ctx.rotate(t * 0.018);
    ctx.strokeStyle = 'rgba(212, 169, 94, 0.055)';
    ctx.lineWidth = 2;
    for (let k = 0; k < 2; k++) {
      ctx.save();
      ctx.rotate((k * Math.PI) / 4);
      ctx.strokeRect(-270, -270, 540, 540);
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 385, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Soft floating golden light motes (calm, scholarly ambiance)
    for (let i = 0; i < 16; i++) {
      const seed = i * 19.37;
      const cycle = (t * (0.045 + (i % 4) * 0.012) + (seed % 1)) % 1;
      const px = 90 + ((i * 173) % 820) + Math.sin(t * 0.7 + i) * 18;
      const py = 1520 - cycle * 1250;
      const alpha = Math.sin(cycle * Math.PI) * 0.24;
      const r = i % 3 === 0 ? 3.2 : 2;
      ctx.fillStyle = i % 2 === 0
        ? `rgba(232, 196, 126, ${alpha.toFixed(3)})`
        : `rgba(75, 194, 150, ${(alpha * 0.9).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /**
   * SCENE 1: Hook — Main Quranic Question + Optional 2 Comparison Words
   */
  drawHookScene(ctx, scene, localTime, fontMeta) {
    const cx = 486; // Safe-Zone horizontal center (clear of right Shorts column)
    const uiFont = "'Cairo', 'Tajawal', sans-serif";

    const introP = easeOutCubic(clamp(localTime / 0.7, 0, 1));
    const slideY = (1 - introP) * 32;

    // Small emerald-gold header label
    ctx.save();
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const pillY = 470 + slideY;
    roundRectPath(ctx, cx - 140, pillY - 28, 280, 56, 28);
    ctx.fillStyle = 'rgba(52, 156, 117, 0.16)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(75, 194, 150, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.font = `700 28px ${uiFont}`;
    ctx.fillStyle = '#8ce5c3';
    ctx.fillText('سؤال قرآني', cx, pillY + 2);

    // Main Question Typography
    const q = (scene.question || '').trim();
    const qFontSize = q.length > 42 ? 66 : 80;
    const qLineH = Math.round(qFontSize * 1.65);
    ctx.font = `700 ${qFontSize}px ${fontMeta.family}`;
    const lines = wrapArabicText(ctx, q, 760);

    let cursorY = 640 + slideY;
    ctx.fillStyle = '#faf4e8';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 4;
    for (const line of lines) {
      ctx.fillText(line, cx, cursorY);
      cursorY += qLineH;
    }
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;

    // Ornamental divider
    const divY = Math.max(880, cursorY + 28);
    const divW = 240 * introP;
    ctx.strokeStyle = 'rgba(212, 169, 94, 0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - divW / 2, divY);
    ctx.lineTo(cx + divW / 2, divY);
    ctx.stroke();

    // Two Optional Comparison Words with gentle alternating highlight emphasis
    const wordA = (scene.compareWordA || '').trim();
    const wordB = (scene.compareWordB || '').trim();
    if (wordA || wordB) {
      const compIn = easeOutCubic(clamp((localTime - 0.55) / 0.65, 0, 1));
      if (compIn > 0.01) {
        ctx.save();
        ctx.globalAlpha *= compIn;

        const rowY = divY + 145 + (1 - compIn) * 26;
        // Soft breathing focus highlighting wordA (emerald/gold) vs wordB (muted)
        const pulseA = 1 + 0.045 * Math.sin(localTime * 2.6);
        const pulseB = 1 - 0.02 * Math.sin(localTime * 2.6);

        if (wordA && wordB) {
          // Right card (Word A — the Quranic chosen form in emerald/gold)
          this.drawComparePill(ctx, cx + 195, rowY, 310, 138, wordA, fontMeta, {
            scale: pulseA,
            bg: 'rgba(46, 139, 104, 0.24)',
            border: '#4bc296',
            text: '#f8f3e8',
            tag: 'اللفظ القرآني'
          });

          // Center "vs" ornament
          ctx.font = `700 34px ${uiFont}`;
          ctx.fillStyle = '#d4a95e';
          ctx.fillText('لا', cx, rowY);

          // Left card (Word B — contrasted form in warm charcoal)
          this.drawComparePill(ctx, cx - 195, rowY, 310, 138, wordB, fontMeta, {
            scale: pulseB,
            bg: 'rgba(34, 28, 22, 0.85)',
            border: 'rgba(212, 169, 94, 0.35)',
            text: '#b6aa98',
            tag: ''
          });
        } else {
          this.drawComparePill(ctx, cx, rowY, 380, 144, wordA || wordB, fontMeta, {
            scale: pulseA,
            bg: 'rgba(46, 139, 104, 0.24)',
            border: '#4bc296',
            text: '#f8f3e8',
            tag: ''
          });
        }

        ctx.restore();
      }
    }

    ctx.restore();
  }

  drawComparePill(ctx, cx, cy, w, h, word, fontMeta, style) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(style.scale, style.scale);

    roundRectPath(ctx, -w / 2, -h / 2, w, h, 28);
    ctx.fillStyle = style.bg;
    ctx.fill();
    ctx.strokeStyle = style.border;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 66px ${fontMeta.family}`;
    ctx.fillStyle = style.text;
    ctx.fillText(word, 0, style.tag ? -6 : 4);

    if (style.tag) {
      ctx.font = "700 22px 'Cairo', sans-serif";
      ctx.fillStyle = '#8ce5c3';
      ctx.fillText(style.tag, 0, 44);
    }

    ctx.restore();
  }

  /**
   * SCENE 2: Mushaf Page + Timed Emerald Translucent Highlights (Fade In)
   */
  drawMushafScene(ctx, scene, globalTime, localTime, duration, img, fontMeta, draftHighlightRect) {
    const uiFont = "'Cairo', 'Tajawal', sans-serif";
    // Subtle breathing zoom (disabled while actively drawing so cursor aligns 1:1)
    const zoomScale = draftHighlightRect ? 1.0 : 1.0 + clamp(localTime / Math.max(1, duration), 0, 1) * 0.032;
    const rect = this.getMushafDrawRect(img, zoomScale);

    // Optional caption above Mushaf frame
    const caption = (scene.caption || '').trim();
    if (caption) {
      ctx.save();
      ctx.direction = 'rtl';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 34px ${uiFont}`;
      ctx.fillStyle = '#e8c47e';
      ctx.fillText(caption, rect.x + rect.w / 2, Math.max(290, rect.y - 46));
      ctx.restore();
    }

    // Soft elevated shadow under Mushaf parchment card
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
    ctx.shadowBlur = 42;
    ctx.shadowOffsetY = 18;
    roundRectPath(ctx, rect.x - 10, rect.y - 10, rect.w + 20, rect.h + 20, 26);
    ctx.fillStyle = '#1c1712';
    ctx.fill();
    ctx.restore();

    // Clip Mushaf image cleanly inside rounded frame
    ctx.save();
    roundRectPath(ctx, rect.x, rect.y, rect.w, rect.h, 20);
    ctx.clip();

    if (img && img.width > 0) {
      ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h);
    } else {
      ctx.fillStyle = '#efe3c6';
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
      ctx.direction = 'rtl';
      ctx.textAlign = 'center';
      ctx.font = `700 40px ${fontMeta.family}`;
      ctx.fillStyle = '#5c4b32';
      ctx.fillText('ارفع صورة صفحة المصحف', rect.x + rect.w / 2, rect.y + rect.h / 2);
    }

    // Draw scheduled emerald translucent highlight boxes with smooth Fade-In + RTL marker sweep
    const highlights = scene.highlights || [];
    for (const hl of highlights) {
      const appearAt = Number(hl.appearAt) || scene.startTime;
      const elapsedSince = globalTime - appearAt;
      if (elapsedSince < 0) continue;

      const fadeP = easeOutCubic(clamp(elapsedSince / 0.55, 0, 1));
      const hx = rect.x + hl.x * rect.w;
      const hy = rect.y + hl.y * rect.h;
      const hw = hl.w * rect.w;
      const hh = hl.h * rect.h;

      // Sweeps gracefully from right to left (RTL reading direction!)
      const sweepW = hw * (0.25 + 0.75 * fadeP);
      const sweepX = hx + (hw - sweepW);

      ctx.save();
      ctx.globalAlpha *= fadeP;
      roundRectPath(ctx, sweepX, hy, sweepW, hh, 12);
      ctx.fillStyle = 'rgba(42, 166, 114, 0.36)';
      ctx.fill();

      ctx.strokeStyle = 'rgba(31, 135, 92, 0.85)';
      ctx.lineWidth = 3.5;
      ctx.stroke();

      // Subtle glowing bottom underline accent
      ctx.fillStyle = 'rgba(212, 169, 94, 0.72)';
      ctx.fillRect(sweepX + 8, hy + hh - 5, Math.max(0, sweepW - 16), 4);
      ctx.restore();
    }

    // Live interactive drag rectangle preview (Preview only)
    if (draftHighlightRect) {
      const dx = rect.x + draftHighlightRect.x * rect.w;
      const dy = rect.y + draftHighlightRect.y * rect.h;
      const dw = draftHighlightRect.w * rect.w;
      const dh = draftHighlightRect.h * rect.h;
      ctx.save();
      roundRectPath(ctx, dx, dy, dw, dh, 10);
      ctx.fillStyle = 'rgba(52, 186, 132, 0.34)';
      ctx.fill();
      ctx.strokeStyle = '#5ae0ac';
      ctx.lineWidth = 4;
      ctx.setLineDash([10, 6]);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();

    // Outer subtle gold hairline border around Mushaf frame
    roundRectPath(ctx, rect.x, rect.y, rect.w, rect.h, 20);
    ctx.strokeStyle = 'rgba(212, 169, 94, 0.52)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  /**
   * SCENE 3: Linguistic Root Breakdown (3 or 4 animated tiles) + Animated Digital Counter(s)
   */
  drawRootScene(ctx, scene, localTime, fontMeta) {
    const cx = 486;
    const uiFont = "'Cairo', 'Tajawal', sans-serif";

    const wordIn = easeOutCubic(clamp(localTime / 0.55, 0, 1));
    const lettersIn = easeOutCubic(clamp((localTime - 0.45) / 0.85, 0, 1));
    const countersIn = easeOutCubic(clamp((localTime - 1.05) / 0.65, 0, 1));

    ctx.save();
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Top Tag
    roundRectPath(ctx, cx - 150, 326, 300, 54, 27);
    ctx.fillStyle = 'rgba(212, 169, 94, 0.14)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(212, 169, 94, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.font = `700 27px ${uiFont}`;
    ctx.fillStyle = '#ebd094';
    ctx.fillText('الجذر اللغوي', cx, 355);

    // Main Word Hero Display
    const mainWord = (scene.word || '').trim();
    if (mainWord) {
      ctx.save();
      ctx.globalAlpha *= wordIn;
      const wy = 516 + (1 - wordIn) * 24;
      ctx.font = `700 118px ${fontMeta.family}`;
      ctx.fillStyle = '#faf4e8';
      ctx.shadowColor = 'rgba(212, 169, 94, 0.25)';
      ctx.shadowBlur = 26;
      ctx.fillText(mainWord, cx, wy);
      ctx.shadowColor = 'transparent';
      ctx.restore();
    }

    // Meaning hint subtitle
    const hint = (scene.meaningHint || '').trim();
    if (hint) {
      ctx.save();
      ctx.globalAlpha *= wordIn;
      ctx.font = `600 32px ${uiFont}`;
      ctx.fillStyle = '#b9ad9b';
      ctx.fillText(hint, cx, 634);
      ctx.restore();
    }

    // Animated Root Letter Tiles (3 or 4 letters expanding outward from center in RTL order!)
    const letters = (scene.letters || []).map((l) => (l || '').trim()).filter(Boolean);
    const tileY = 835;
    if (letters.length > 0 && lettersIn > 0.01) {
      const tileSize = letters.length >= 4 ? 148 : 168;
      const gap = letters.length >= 4 ? 32 : 46;
      const totalSpan = letters.length * tileSize + (letters.length - 1) * gap;
      // Right-to-left: index 0 sits rightmost, last index sits leftmost
      const rightMostCenter = cx + totalSpan / 2 - tileSize / 2;

      // Connector vertical stem from main word down to root tiles
      ctx.save();
      ctx.globalAlpha *= lettersIn;
      ctx.strokeStyle = 'rgba(212, 169, 94, 0.42)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, 678);
      ctx.lineTo(cx, 678 + 56 * lettersIn);
      ctx.stroke();

      // Horizontal branch line between outer tiles
      if (letters.length > 1) {
        const halfSpread = ((totalSpan - tileSize) / 2) * lettersIn;
        ctx.beginPath();
        ctx.moveTo(cx - halfSpread, 734);
        ctx.lineTo(cx + halfSpread, 734);
        ctx.stroke();
      }
      ctx.restore();

      letters.forEach((letter, idx) => {
        const targetX = rightMostCenter - idx * (tileSize + gap);
        // Smoothly expand outward from center cx -> targetX
        const curX = cx + (targetX - cx) * lettersIn;
        const curY = tileY - (1 - lettersIn) * 42;

        ctx.save();
        ctx.globalAlpha *= lettersIn;
        ctx.translate(curX, curY);
        const s = 0.72 + 0.28 * lettersIn;
        ctx.scale(s, s);

        // Tile card
        roundRectPath(ctx, -tileSize / 2, -tileSize / 2, tileSize, tileSize, 28);
        const tGrad = ctx.createLinearGradient(0, -tileSize / 2, 0, tileSize / 2);
        tGrad.addColorStop(0, '#252019');
        tGrad.addColorStop(1, '#17130f');
        ctx.fillStyle = tGrad;
        ctx.fill();
        ctx.strokeStyle = idx === 0 ? '#4bc296' : 'rgba(212, 169, 94, 0.62)';
        ctx.lineWidth = 3.5;
        ctx.stroke();

        // Letter glyph
        ctx.font = `700 ${letters.length >= 4 ? 78 : 88}px ${fontMeta.family}`;
        ctx.fillStyle = '#f2d394';
        ctx.fillText(letter, 0, 6);

        ctx.restore();

        // Small golden dash between letters once expanded
        if (idx < letters.length - 1 && lettersIn > 0.6) {
          const nextX = rightMostCenter - (idx + 1) * (tileSize + gap);
          const midX = cx + ((targetX + nextX) / 2 - cx) * lettersIn;
          ctx.save();
          ctx.globalAlpha *= (lettersIn - 0.6) / 0.4;
          ctx.fillStyle = '#4bc296';
          ctx.beginPath();
          ctx.arc(midX, tileY, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      });
    }

    // Optional Animated Count-Up Counters
    const counters = [];
    if (Number(scene.counter1Value) > 0 || (scene.counter1Label || '').trim()) {
      counters.push({
        target: Math.max(0, Math.round(Number(scene.counter1Value) || 0)),
        label: (scene.counter1Label || '').trim(),
        accent: '#4bc296'
      });
    }
    if (Number(scene.counter2Value) > 0 || (scene.counter2Label || '').trim()) {
      counters.push({
        target: Math.max(0, Math.round(Number(scene.counter2Value) || 0)),
        label: (scene.counter2Label || '').trim(),
        accent: '#e8c47e'
      });
    }

    if (counters.length > 0 && countersIn > 0.01) {
      const countProg = easeOutCubic(clamp((localTime - 1.15) / 1.5, 0, 1));
      const boxY = 1125 + (1 - countersIn) * 28;

      ctx.save();
      ctx.globalAlpha *= countersIn;

      if (counters.length === 2) {
        const w = 365;
        const h = 215;
        this.drawCounterBox(ctx, cx + 200, boxY, w, h, counters[0], countProg, uiFont);
        this.drawCounterBox(ctx, cx - 200, boxY, w, h, counters[1], countProg, uiFont);
      } else {
        this.drawCounterBox(ctx, cx, boxY, 540, 225, counters[0], countProg, uiFont);
      }

      ctx.restore();
    }

    ctx.restore();
  }

  drawCounterBox(ctx, cx, cy, w, h, item, countProg, uiFont) {
    ctx.save();
    roundRectPath(ctx, cx - w / 2, cy - h / 2, w, h, 26);
    ctx.fillStyle = 'rgba(26, 22, 18, 0.88)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(232, 208, 168, 0.2)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Accent top bar
    ctx.fillStyle = item.accent;
    roundRectPath(ctx, cx - 44, cy - h / 2 + 18, 88, 5, 3);
    ctx.fill();

    const currentVal = Math.round(item.target * countProg);
    ctx.direction = 'ltr';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 84px ${uiFont}`;
    ctx.fillStyle = item.accent;
    ctx.fillText(String(currentVal), cx, cy - 16);

    ctx.direction = 'rtl';
    ctx.font = `600 28px ${uiFont}`;
    ctx.fillStyle = '#e4dac9';
    const lines = wrapArabicText(ctx, item.label, w - 36);
    lines.slice(0, 2).forEach((ln, idx) => {
      ctx.fillText(ln, cx, cy + 54 + idx * 36);
    });

    ctx.restore();
  }

  /**
   * SCENE 4: Tafsir & Source Card
   */
  drawTafsirScene(ctx, scene, localTime, fontMeta) {
    const uiFont = "'Cairo', 'Tajawal', sans-serif";
    const enter = easeOutCubic(clamp(localTime / 0.65, 0, 1));
    const slideY = (1 - enter) * 28;

    const cardX = 86;
    const cardW = 800; // Keeps clear of right Shorts buttons column
    const cx = cardX + cardW / 2;

    ctx.save();
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    const bodyText = (scene.body || '').trim();
    const fontSize = bodyText.length > 175 ? 44 : (bodyText.length > 115 ? 50 : 56);
    const lineH = Math.round(fontSize * 1.85);
    ctx.font = `700 ${fontSize}px ${fontMeta.family}`;
    const bodyLines = wrapArabicText(ctx, bodyText, cardW - 108);

    const heading = (scene.heading || '').trim();
    const source = (scene.source || '').trim();

    const headingH = heading ? 92 : 20;
    const bodyH = bodyLines.length * lineH + 24;
    const sourceH = source ? 116 : 24;
    const cardH = clamp(70 + headingH + bodyH + sourceH, 360, 1020);
    const topY = Math.max(330, 860 - cardH / 2) + slideY;

    // Main Card Container
    ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
    ctx.shadowBlur = 40;
    ctx.shadowOffsetY = 16;
    roundRectPath(ctx, cardX, topY, cardW, cardH, 34);
    const bgGrad = ctx.createLinearGradient(cardX, topY, cardX, topY + cardH);
    bgGrad.addColorStop(0, 'rgba(30, 25, 20, 0.92)');
    bgGrad.addColorStop(1, 'rgba(18, 15, 12, 0.94)');
    ctx.fillStyle = bgGrad;
    ctx.fill();
    ctx.shadowColor = 'transparent';

    // Emerald & gold double edge frame
    ctx.strokeStyle = 'rgba(212, 169, 94, 0.36)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Top Emerald Accent Bar
    ctx.fillStyle = '#3fae84';
    roundRectPath(ctx, cx - 72, topY + 24, 144, 6, 3);
    ctx.fill();

    let cursorY = topY + 54;

    if (heading) {
      ctx.font = `800 44px ${uiFont}`;
      ctx.fillStyle = '#ebd094';
      ctx.fillText(heading, cx, cursorY);
      cursorY += 86;
    }

    // Tafsir body text with generous line spacing for Tashkeel
    ctx.font = `700 ${fontSize}px ${fontMeta.family}`;
    ctx.fillStyle = '#faf4e8';
    for (const ln of bodyLines) {
      ctx.fillText(ln, cx, cursorY);
      cursorY += lineH;
    }

    // Classic Source Badge Pill at bottom of card
    if (source) {
      const badgeIn = easeOutCubic(clamp((localTime - 0.45) / 0.5, 0, 1));
      ctx.save();
      ctx.globalAlpha *= badgeIn;
      const badgeY = topY + cardH - 86;
      ctx.font = `700 30px ${uiFont}`;
      const srcW = Math.min(cardW - 80, Math.max(290, ctx.measureText(source).width + 82));
      const srcH = 58;

      roundRectPath(ctx, cx - srcW / 2, badgeY, srcW, srcH, 29);
      ctx.fillStyle = 'rgba(46, 139, 104, 0.2)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(75, 194, 150, 0.52)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#a4efd2';
      ctx.fillText(source, cx, badgeY + srcH / 2 + 1);
      ctx.restore();
    }

    ctx.restore();
  }

  drawChannelLogo(ctx, img, logoCfg, extraFade = 1) {
    if (!img || !img.width || !img.height) return;
    const scale = (logoCfg.scale ?? 100) / 100;
    const opacity = ((logoCfg.opacity ?? 92) / 100) * extraFade;

    const baseMaxW = 216 * scale;
    const baseMaxH = 110 * scale;
    const ratio = Math.min(baseMaxW / img.width, baseMaxH / img.height);
    const drawW = img.width * ratio;
    const drawH = img.height * ratio;

    // Top-right corner inside Safe Zone
    const rightMargin = 62;
    const topSafeY = 176;
    const x = BASE_W - rightMargin - drawW;
    const y = topSafeY;

    ctx.save();
    ctx.globalAlpha = clamp(opacity, 0, 1);
    ctx.drawImage(img, x, y, drawW, drawH);
    ctx.restore();
  }

  drawOutroOverlay(ctx, outro, fontMeta, progress) {
    const uiFont = "'Cairo', 'Tajawal', sans-serif";
    const blackout = easeInOutQuad(clamp(progress / 0.44, 0, 1));

    ctx.save();
    ctx.fillStyle = `rgba(8, 7, 6, ${(blackout * 0.96).toFixed(3)})`;
    ctx.fillRect(0, 0, BASE_W, BASE_H);

    const textIn = easeOutCubic(clamp((progress - 0.16) / 0.34, 0, 1));
    const textOut = progress > 0.88 ? 1 - (progress - 0.88) / 0.12 : 1;
    const alpha = clamp(textIn * textOut, 0, 1);

    if (alpha > 0.01) {
      ctx.globalAlpha = alpha;
      ctx.direction = 'rtl';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const cx = 486;
      const cy = BASE_H * 0.46 + (1 - textIn) * 26;

      // Emerald + gold bar
      ctx.fillStyle = '#3fae84';
      roundRectPath(ctx, cx - 58, cy - 138, 116, 5, 3);
      ctx.fill();

      const q = (outro.question || '').trim();
      if (q) {
        ctx.font = `700 66px ${fontMeta.family}`;
        ctx.fillStyle = '#f7f1e5';
        const lines = wrapArabicText(ctx, q, 760);
        const lh = 112;
        const startY = cy - ((lines.length - 1) * lh) / 2;
        lines.forEach((ln, idx) => ctx.fillText(ln, cx, startY + idx * lh));
      }

      const sub = (outro.subtext || '').trim();
      if (sub) {
        ctx.font = `700 36px ${uiFont}`;
        ctx.fillStyle = '#e8c47e';
        ctx.fillText(sub, cx, cy + 165);
      }
    }

    ctx.restore();
  }

  drawSafeZoneOverlay(ctx) {
    ctx.save();
    const topDangerH = 165;
    const bottomDangerH = 420;
    const rightDangerW = 162;

    ctx.fillStyle = 'rgba(212, 92, 92, 0.15)';
    ctx.fillRect(0, 0, BASE_W, topDangerH);
    ctx.fillRect(0, BASE_H - bottomDangerH, BASE_W, bottomDangerH);
    ctx.fillRect(BASE_W - rightDangerW, BASE_H * 0.44, rightDangerW, BASE_H * 0.56 - bottomDangerH);

    // Safe Zone dashed rectangle
    ctx.strokeStyle = 'rgba(75, 194, 150, 0.78)';
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 10]);
    ctx.strokeRect(48, topDangerH, BASE_W - 48 - rightDangerW, BASE_H - topDangerH - bottomDangerH);
    ctx.setLineDash([]);

    // Right Shorts/Reels button mockups
    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(BASE_W - 82, 960 + i * 130, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.font = "700 26px 'Cairo', sans-serif";
    ctx.fillStyle = 'rgba(255, 198, 198, 0.86)';
    ctx.fillText('منطقة الشريط العلوي (يوتيوب / ريلز)', BASE_W / 2, 92);
    ctx.fillText('منطقة الوصف واسم القناة في الأسفل', BASE_W / 2, BASE_H - 210);

    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(140, 232, 196, 0.92)';
    ctx.fillText('منطقة الأمان ✓', 66, topDangerH + 38);

    // Logo safe area box
    ctx.strokeStyle = 'rgba(235, 200, 130, 0.65)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(BASE_W - 284, 170, 228, 118);
    ctx.setLineDash([]);

    ctx.restore();
  }
}

function wrapArabicText(ctx, text, maxWidth) {
  if (!text) return [];
  const paragraphs = text.split('\n');
  const lines = [];
  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function easeOutCubic(x) {
  return 1 - Math.pow(1 - x, 3);
}

function easeInOutQuad(x) {
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

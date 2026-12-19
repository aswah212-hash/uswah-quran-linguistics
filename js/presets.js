/**
 * Scene metadata, fonts, quality presets, default «أسوة» emblem,
 * procedural demo Mushaf page renderer, and «لماذا ربكما.. لا ربكم؟» demo project.
 */

export const SCENE_TYPES = {
  hook: {
    id: 'hook',
    label: 'السؤال الافتتاحي',
    shortLabel: 'سؤال (Hook)',
    color: '#d4a95e'
  },
  mushaf: {
    id: 'mushaf',
    label: 'صفحة المصحف والتظليل',
    shortLabel: 'المصحف',
    color: '#349c75'
  },
  root: {
    id: 'root',
    label: 'تفكيك الجذر والعدّاد',
    shortLabel: 'جذر وعدّاد',
    color: '#c98e46'
  },
  tafsir: {
    id: 'tafsir',
    label: 'بطاقة التفسير والمصدر',
    shortLabel: 'التفسير',
    color: '#4c8f7d'
  }
};

export const ARABIC_FONTS = [
  {
    id: 'amiri',
    label: 'أميري (Amiri — ممتاز للآيات والتشكيل)',
    family: "'Amiri', 'Traditional Arabic', 'Geeza Pro', serif"
  },
  {
    id: 'scheherazade',
    label: 'شهرزاد (Scheherazade New — طابع مصحفي أصيل)',
    family: "'Scheherazade New', 'Amiri', 'Traditional Arabic', serif"
  },
  {
    id: 'noto_naskh',
    label: 'نوتو نسخ (Noto Naskh Arabic — واضح ومتوازن)',
    family: "'Noto Naskh Arabic', 'Amiri', 'Geeza Pro', serif"
  },
  {
    id: 'cairo',
    label: 'كايرو (Cairo — عصري واضح)',
    family: "'Cairo', 'Tahoma', sans-serif"
  },
  {
    id: 'tajawal',
    label: 'تجوال (Tajawal — هادئ وبسيط)',
    family: "'Tajawal', 'Tahoma', sans-serif"
  }
];

export const QUALITY_PRESETS = {
  '480p': { id: '480p', width: 480, height: 854, fps: 30, bitrate: 2_800_000 },
  '720p': { id: '720p', width: 720, height: 1280, fps: 30, bitrate: 5_200_000 },
  '1080p': { id: '1080p', width: 1080, height: 1920, fps: 30, bitrate: 8_500_000 }
};

/**
 * Clean transparent emerald-gold «أسوة» channel emblem SVG data URL.
 */
export function createDefaultLogoDataUrl() {
  const svg = `
  <svg xmlns="http://www.w3.org/2000/svg" width="248" height="96" viewBox="0 0 248 96">
    <rect x="6" y="8" width="236" height="80" rx="22" fill="#13100d" fill-opacity="0.78" stroke="#d4a95e" stroke-opacity="0.58" stroke-width="2.5"/>
    <circle cx="204" cy="48" r="22" fill="#2e8b68" fill-opacity="0.22" stroke="#45b58c" stroke-opacity="0.65" stroke-width="2"/>
    <polygon points="204,33 207.5,44.5 219,48 207.5,51.5 204,63 200.5,51.5 189,48 200.5,44.5" fill="#e8c47e"/>
    <text x="166" y="60" text-anchor="end" font-family="Amiri, Cairo, Tahoma, serif" font-weight="700" font-size="42" fill="#f5efe4">أسوة</text>
  </svg>`.trim();
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

/**
 * Generates an authentic, crisp parchment Mushaf page canvas image for Surah Ar-Rahman
 * so the Demo Preset works immediately offline AND measures exact word rectangles for «آلَاءِ» and «رَبِّكُمَا».
 */
export function createDemoMushafAsset(fontFamily = "'Amiri', 'Traditional Arabic', serif") {
  const w = 840;
  const h = 1040;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Warm parchment paper gradient
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 90, w * 0.5, h * 0.5, 680);
  bg.addColorStop(0, '#f7efdc');
  bg.addColorStop(0.75, '#efe2c5');
  bg.addColorStop(1, '#e1cfa9');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle parchment grain speckles
  ctx.fillStyle = 'rgba(115, 86, 46, 0.035)';
  for (let i = 0; i < 420; i++) {
    const px = ((i * 197) % w);
    const py = ((i * 353) % h);
    ctx.fillRect(px, py, 2, 2);
  }

  // Classic outer ornamental double frame (emerald & antique gold)
  ctx.strokeStyle = '#2c6e55';
  ctx.lineWidth = 5;
  ctx.strokeRect(24, 24, w - 48, h - 48);

  ctx.strokeStyle = '#b48a46';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(36, 36, w - 72, h - 72);

  // Corner gold medallions
  const corners = [
    [36, 36],
    [w - 36, 36],
    [36, h - 36],
    [w - 36, h - 36]
  ];
  for (const [cx, cy] of corners) {
    ctx.fillStyle = '#2c6e55';
    ctx.beginPath();
    ctx.arc(cx, cy, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e7c680';
    ctx.beginPath();
    ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Surah Header Cartouche
  ctx.fillStyle = 'rgba(44, 110, 85, 0.13)';
  ctx.strokeStyle = '#b48a46';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(110, 74, w - 220, 82, 18);
  ctx.fill();
  ctx.stroke();

  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 44px ${fontFamily}`;
  ctx.fillStyle = '#1f4d3b';
  ctx.fillText('سُورَةُ الرَّحْمَٰنِ', w / 2, 116);

  // Quranic verses from Surah Ar-Rahman (14–18)
  const lines = [
    'خَلَقَ الْإِنسَانَ مِن صَلْصَالٍ كَالْفَخَّارِ ۝١٤',
    'وَخَلَقَ الْجَانَّ مِن مَّارِجٍ مِّن نَّارٍ ۝١٥',
    'فَبِأَيِّ آلَاءِ رَبِّكُمَا تُكَذِّبَانِ ۝١٦',
    'رَبُّ الْمَشْرِقَيْنِ وَرَبُّ الْمَغْرِبَيْنِ ۝١٧',
    'فَبِأَيِّ آلَاءِ رَبِّكُمَا تُكَذِّبَانِ ۝١٨'
  ];

  ctx.font = `700 47px ${fontFamily}`;
  ctx.fillStyle = '#1d1812';
  const startY = 265;
  const lineStep = 142;
  const wordBoxes = {};

  lines.forEach((line, idx) => {
    const y = startY + idx * lineStep;
    // Soft manuscript guide hairline
    ctx.strokeStyle = 'rgba(180, 138, 70, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(76, y + 54);
    ctx.lineTo(w - 76, y + 54);
    ctx.stroke();

    ctx.fillStyle = '#1d1812';
    if (idx === 2) {
      // Draw Ayah 16 word-by-word RTL so highlight rectangles match exact glyph widths
      const words = ['فَبِأَيِّ', 'آلَاءِ', 'رَبِّكُمَا', 'تُكَذِّبَانِ', '۝١٦'];
      const spaceW = 20;
      const widths = words.map((wd) => ctx.measureText(wd).width);
      const totalLineW = widths.reduce((a, b) => a + b, 0) + spaceW * (words.length - 1);
      let curRight = w / 2 + totalLineW / 2;

      ctx.save();
      ctx.textAlign = 'right';
      words.forEach((wd, wi) => {
        const ww = widths[wi];
        ctx.fillText(wd, curRight, y);
        wordBoxes[wd] = { left: curRight - ww, right: curRight, width: ww, y };
        curRight -= ww + spaceW;
      });
      ctx.restore();
    } else {
      ctx.fillText(line, w / 2, y);
    }
  });

  // Page footer ornament
  ctx.font = `700 26px ${fontFamily}`;
  ctx.fillStyle = '#7e653d';
  ctx.fillText('— سورة الرحمن • الآيات ١٤–١٨ —', w / 2, h - 66);

  const alaaBox = wordBoxes['آلَاءِ'];
  const rabbBox = wordBoxes['رَبِّكُمَا'];
  const padX = 8;
  const boxH = 84;
  const boxTop = alaaBox.y - boxH / 2 - 4;

  const measuredHighlights = [
    {
      id: 'hl-demo-1',
      label: 'آلَاءِ',
      appearAt: 7.4,
      x: Math.max(0.05, (alaaBox.left - padX) / w),
      y: boxTop / h,
      w: (alaaBox.width + padX * 2) / w,
      h: boxH / h
    },
    {
      id: 'hl-demo-2',
      label: 'رَبِّكُمَا',
      appearAt: 9.6,
      x: Math.max(0.05, (rabbBox.left - padX) / w),
      y: boxTop / h,
      w: (rabbBox.width + padX * 2) / w,
      h: boxH / h
    }
  ];

  return {
    dataUrl: canvas.toDataURL('image/png'),
    highlights: measuredHighlights
  };
}

export function createSceneTemplate(type, startTime = 0, endTime = 6) {
  const id = `scene-${type}-${Date.now()}-${Math.floor(Math.random() * 999)}`;
  if (type === 'hook') {
    return {
      id,
      type: 'hook',
      startTime,
      endTime,
      question: 'لماذا جاءت هذه الكلمة بهذا اللفظ؟',
      compareWordA: 'الكلمة الأولى',
      compareWordB: 'الكلمة الثانية'
    };
  }
  if (type === 'mushaf') {
    return {
      id,
      type: 'mushaf',
      startTime,
      endTime,
      caption: 'تأمّل موضع الكلمة في الآية الكريمة',
      imageName: 'صفحة مصحف افتراضية',
      useDemoImage: true,
      highlights: []
    };
  }
  if (type === 'root') {
    return {
      id,
      type: 'root',
      startTime,
      endTime,
      word: 'آلَاء',
      meaningHint: 'النِّعَم الكثيرة المتتابعة',
      letters: ['أ', 'ل', 'ي', ''],
      counter1Value: 34,
      counter1Label: 'مرة في القرآن الكريم',
      counter2Value: 31,
      counter2Label: 'مرة في سورة الرحمن'
    };
  }
  return {
    id,
    type: 'tafsir',
    startTime,
    endTime,
    heading: 'الفائدة والتفسير',
    body: 'اكتب هنا خلاصة التفسير أو اللطيفة اللغوية بإيجاز ووضوح...',
    source: 'تفسير الطبري • القرطبي'
  };
}

export function createDemoProject(demoHighlights = []) {
  return {
    version: 1,
    fallbackDuration: 30,
    fontId: 'amiri',
    showSafeZone: true,
    logo: {
      enabled: true,
      isDefault: true,
      name: 'شعار أسوة الافتراضي',
      scale: 100,
      opacity: 92
    },
    sfx: {
      mode: 'none',
      volume: 30,
      name: ''
    },
    outro: {
      enabled: true,
      question: 'أيُّ نعمةٍ تستشعرها اليوم وتشكر الله عليها؟',
      subtext: 'قناة أسوة',
      duration: 3.0
    },
    exportQuality: '720p',
    scenes: [
      {
        id: 'scene-demo-hook',
        type: 'hook',
        startTime: 0,
        endTime: 6.0,
        question: 'لماذا «رَبِّكُمَا».. لا «رَبِّكُمْ»؟',
        compareWordA: 'رَبِّكُمَا',
        compareWordB: 'رَبِّكُمْ'
      },
      {
        id: 'scene-demo-mushaf',
        type: 'mushaf',
        startTime: 6.0,
        endTime: 13.5,
        caption: 'سورة الرحمن — الآية ١٦',
        imageName: 'صفحة سورة الرحمن (مثال جاهز)',
        useDemoImage: true,
        highlights: demoHighlights.length
          ? demoHighlights
          : [
              { id: 'hl-demo-1', label: 'آلَاءِ', appearAt: 7.4, x: 0.49, y: 0.485, w: 0.14, h: 0.08 },
              { id: 'hl-demo-2', label: 'رَبِّكُمَا', appearAt: 9.6, x: 0.30, y: 0.485, w: 0.18, h: 0.08 }
            ]
      },
      {
        id: 'scene-demo-root',
        type: 'root',
        startTime: 13.5,
        endTime: 21.0,
        word: 'آلَاء',
        meaningHint: 'الجذر اللغوي — النِّعَم الظاهرة والباطنة',
        letters: ['أ', 'ل', 'ي', ''],
        counter1Value: 34,
        counter1Label: 'مرة في القرآن الكريم',
        counter2Value: 31,
        counter2Label: 'مرة في سورة الرحمن'
      },
      {
        id: 'scene-demo-tafsir',
        type: 'tafsir',
        startTime: 21.0,
        endTime: 27.0,
        heading: 'السرّ في التثنية',
        body: 'جاء الخطاب بصيغة المثنّى «رَبِّكُمَا» لأن الله يخاطب الثَّقَلَيْن معًا: الإنسَ والجِنّ؛ فكلاهما مكلَّف ومغمورٌ بآلاء الله ونِعَمه الظاهرة والباطنة.',
        source: 'تفسير الطبري • القرطبي • مفردات الراغب'
      }
    ]
  };
}

/* Лампа накаливания — элемент схемы.
   Вертикальная ориентация: стеклянная колба сверху, цоколь снизу.
   Внутри колбы — два держателя-контакта, расходящиеся как рогатка,
   на верхних концах — спираль накала.

   Выводы (pins) — на металлических штырьках.

   Физика свечения (поля, которые выставляет main.js в computeLit()):
     - ratedVoltage — номинальное напряжение, В (по умолчанию 9);
     - brightness   — V_лампы / ratedVoltage, 0..2+;
     - lit          — горит ли (brightness ≥ 0.2);
     - burned       — перегорела ли (brightness ≥ 2);
     - color        — цвет лампы: 'warm' (по умолчанию), 'red', 'orange',
                      'green', 'blue', 'purple' или HEX ('#ff5500').

   Радиус ореола и плотность свечения растут ЛИНЕЙНО с brightness.
   Чем выше напряжение на лампе — тем шире и ярче ореол.

   Регистрируется в window.SchematicComponents под ключом 'lamp'.
*/
(function () {
  'use strict';

  window.SchematicComponents = window.SchematicComponents || {};

  const COL = {
    glassFill:    'rgba(255, 255, 255, 0.35)',
    glassEdge:    '#9aa0a6',
    wire:         '#7a7d82',
    baseBody:     '#2a2a2c',
    baseTop:      '#1e1e20',
    baseEdge:     '#111112',
    baseHi:       'rgba(255,255,255,0.10)',
    pin:          '#a8a8a8',
    pinDark:      '#5c5c5c',
    pinEdge:      '#2a2a2a',
    pinHi:        '#dcdcdc',

    burnedBody:   'rgba(120, 120, 130, 0.55)',
    burnedEdge:   '#5a5a66'
  };

  // Палитра предустановленных цветов (RGB)
  const COLOR_PRESETS = {
    red:    { r: 255, g: 55,  b: 55  },
    orange: { r: 255, g: 140, b: 30  },
    green:  { r: 50,  g: 235, b: 95  },
    blue:   { r: 55,  g: 145, b: 255 },
    purple: { r: 195, g: 75,  b: 255 }
  };

  const W = 56;
  const H = 104;

  // Парсер HEX (#RGB или #RRGGBB) в { r, g, b }
  function parseColor(colorKey) {
    if (!colorKey || colorKey === 'warm') return null;
    const key = String(colorKey).trim().toLowerCase();
    if (COLOR_PRESETS[key]) return COLOR_PRESETS[key];

    if (key.startsWith('#')) {
      let hex = key.slice(1);
      if (hex.length === 3) {
        hex = hex.split('').map(ch => ch + ch).join('');
      }
      if (hex.length === 6) {
        const num = parseInt(hex, 16);
        if (!Number.isNaN(num)) {
          return {
            r: (num >> 16) & 255,
            g: (num >> 8) & 255,
            b: num & 255
          };
        }
      }
    }
    return null;
  }

  // Классический цвет нагрева вольфрамовой спирали
  function warmFilamentColor(b) {
    const t = Math.max(0, Math.min(2, b));
    let r, g, bl;
    if (t <= 0.4) {
      const k = (t - 0.2) / 0.2;
      r = 130 + 50 * k;   g = 20 + 20 * k;   bl = 15;
    } else if (t <= 0.7) {
      const k = (t - 0.4) / 0.3;
      r = 180 + 50 * k;   g = 40 + 80 * k;   bl = 15 + 10 * k;
    } else if (t <= 1.0) {
      const k = (t - 0.7) / 0.3;
      r = 230 + 25 * k;   g = 120 + 100 * k; bl = 25 + 35 * k;
    } else if (t <= 1.5) {
      const k = (t - 1.0) / 0.5;
      r = 255;            g = 220 + 20 * k;  bl = 60 + 40 * k;
    } else {
      const k = (t - 1.5) / 0.5;
      r = 255;            g = 240 + 15 * k;  bl = 100 + 130 * k;
    }
    return { r: Math.round(r), g: Math.round(g), b: Math.round(bl) };
  }

  function mixRgb(c1, c2, t) {
    const k = Math.max(0, Math.min(1, t));
    return {
      r: Math.round(c1.r + (c2.r - c1.r) * k),
      g: Math.round(c1.g + (c2.g - c1.g) * k),
      b: Math.round(c1.b + (c2.b - c1.b) * k)
    };
  }

  // Палитра свечения крашеной колбы: сохраняет чистый цвет краски, с мягким нейтрально-тёплым высветлением
  function getPaintedGlowPalette(b, customRgb) {
    const t = Math.max(0, Math.min(2, b));
    const norm = Math.max(0, Math.min(1, (t - 0.15) / 1.85));
    const curve = Math.pow(norm, 0.78);

    // Ослабляем влияние жёлтого спектра спирали, чтобы внутреннее свечение не уходило в желтизну
    const warm = warmFilamentColor(Math.min(2, t * 1.15));
    const softWarm = mixRgb(warm, { r: 255, g: 248, b: 244 }, 0.62);

    // 1. Внутреннее ядро: светлеет мягким нейтрально-тёплым оттенком без сильной желтизны
    const coreWarm = mixRgb(customRgb, softWarm, 0.14 + curve * 0.24);
    const core = mixRgb(coreWarm, { r: 255, g: 252, b: 250 }, curve * 0.42);

    // 2. Средняя зона: чистый, яркий и сочный цвет краски
    const midWarm = mixRgb(customRgb, softWarm, 0.05 + curve * 0.10);
    const mid = mixRgb(midWarm, { r: 255, g: 253, b: 252 }, curve * 0.22);

    // 3. Края колбы: насыщенный цвет окрашенного стекла
    const edge = {
      r: Math.round(customRgb.r * (0.86 + 0.14 * curve)),
      g: Math.round(customRgb.g * (0.86 + 0.14 * curve)),
      b: Math.round(customRgb.b * (0.86 + 0.14 * curve))
    };

    // 4. Шейка у цоколя: естественное лёгкое затенение вдали от нити
    const neck = {
      r: Math.round(customRgb.r * (0.64 + 0.22 * curve)),
      g: Math.round(customRgb.g * (0.64 + 0.22 * curve)),
      b: Math.round(customRgb.b * (0.64 + 0.22 * curve))
    };

    // 5. Ореол вокруг лампы: чистый цвет краски с лёгким светлым оттенком при перекале
    const halo = mixRgb(mid, { r: 255, g: 252, b: 250 }, curve * 0.18);

    return { core, mid, edge, neck, halo };
  }

  function buildBulbPath(ctx, cx, bulbTopY, bulbMidY, bulbMaxR, neckY, neckHalfW) {
    ctx.beginPath();
    ctx.moveTo(cx - neckHalfW, neckY);

    ctx.bezierCurveTo(
      cx - neckHalfW - 1.5, neckY - 3,
      cx - neckHalfW - 1.5, neckY - 7,
      cx - neckHalfW - 3,   neckY - 11
    );
    ctx.bezierCurveTo(
      cx - neckHalfW - 6,   neckY - 17,
      cx - bulbMaxR * 0.95, bulbMidY + 8,
      cx - bulbMaxR,        bulbMidY
    );
    ctx.bezierCurveTo(
      cx - bulbMaxR,        bulbMidY - 14,
      cx - bulbMaxR * 0.78, bulbTopY + 1,
      cx - bulbMaxR * 0.35, bulbTopY
    );
    ctx.bezierCurveTo(
      cx - bulbMaxR * 0.12, bulbTopY - 1,
      cx + bulbMaxR * 0.12, bulbTopY - 1,
      cx + bulbMaxR * 0.35, bulbTopY
    );
    ctx.bezierCurveTo(
      cx + bulbMaxR * 0.78, bulbTopY + 1,
      cx + bulbMaxR,        bulbMidY - 14,
      cx + bulbMaxR,        bulbMidY
    );
    ctx.bezierCurveTo(
      cx + bulbMaxR * 0.95, bulbMidY + 8,
      cx + neckHalfW + 6,   neckY - 17,
      cx + neckHalfW + 3,   neckY - 11
    );
    ctx.bezierCurveTo(
      cx + neckHalfW + 1.5, neckY - 7,
      cx + neckHalfW + 1.5, neckY - 3,
      cx + neckHalfW,       neckY
    );
    ctx.closePath();
  }

  function drawGlassHighlights(ctx, cx, bulbTopY, bulbMidY, bulbMaxR, neckY, neckHalfW, lit, isPainted, clampedB) {
    ctx.save();

    // Основной дуговой блик на левом верхнем изгибе колбы
    const mainAlpha = lit
      ? (isPainted ? Math.min(0.75, 0.45 + clampedB * 0.15) : Math.min(0.80, 0.52 + clampedB * 0.14))
      : (isPainted ? 0.38 : 0.62);

    ctx.beginPath();
    ctx.moveTo(cx - bulbMaxR * 0.44, bulbTopY + 4.5);
    ctx.bezierCurveTo(
      cx - bulbMaxR * 0.78, bulbTopY + 8.5,
      cx - bulbMaxR * 0.85, bulbMidY - 3.5,
      cx - bulbMaxR * 0.75, bulbMidY + 6.5
    );
    ctx.strokeStyle = `rgba(255, 255, 255, ${mainAlpha})`;
    ctx.lineWidth = 2.1;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Короткий нижний блик у шейки
    ctx.beginPath();
    ctx.moveTo(cx - bulbMaxR * 0.63, bulbMidY + 12.5);
    ctx.quadraticCurveTo(
      cx - neckHalfW - 4.2, neckY - 11,
      cx - neckHalfW - 1.8, neckY - 5
    );
    ctx.strokeStyle = `rgba(255, 255, 255, ${mainAlpha * 0.62})`;
    ctx.lineWidth = 1.35;
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.restore();
  }

  function drawSpiralPath(ctx, x1, x2, yTop, yBot, loops) {
    const dx = (x2 - x1) / loops;
    ctx.beginPath();
    ctx.moveTo(x1, yTop);
    for (let i = 0; i < loops; i++) {
      const xm = x1 + dx * (i + 0.5);
      const xe = x1 + dx * (i + 1);
      ctx.quadraticCurveTo(xm, yBot, xe, yTop);
    }
    ctx.stroke();
  }

  window.SchematicComponents.lamp = {
    w: W,
    h: H,

    hitPadX: 2,
    hitPadY: 12,

    defaults: {
      type: 'lamp',
      label: 'Лампа',
      color: 'warm',
      ratedVoltage: 9,
      brightness: 0,
      lit: false,
      burned: false
    },

    pins: [
      { id: 'a', x: -5, y: 37, label: 'a' },
      { id: 'b', x:  5, y: 37, label: 'b' }
    ],

    draw(ctx) {
      const burned     = !!this.burned;
      const brightness = Math.max(0, this.brightness || 0);
      const lit        = !burned && brightness >= 0.2;
      const customRgb  = parseColor(this.color);
      const isPainted  = !!customRgb;
      const warmCol    = warmFilamentColor(brightness);
      const palette    = isPainted ? getPaintedGlowPalette(brightness, customRgb) : null;
      const haloCol    = isPainted ? palette.halo : warmCol;

      const cx  = 0;
      const top = -H / 2;

      const bulbTopY   = top + 2;
      const bulbMaxR   = 25;
      const bulbMidY   = bulbTopY + 26;
      const neckY      = top + 68;
      const neckHalfW  = 11;

      const holderBottomY = neckY - 2;
      const holderTopY    = top + 24;
      const spiralTopY    = holderTopY;
      const spiralBotY    = holderTopY + 6;
      const spiralCenterY = (spiralTopY + spiralBotY) * 0.5;

      const baseW      = 26;
      const baseH      = 22;
      const baseTopY   = neckY - 3;
      const baseBotY   = baseTopY + baseH;

      const pinH       = 7;
      const pinR       = 3.2;

      // ---- Усиленный многослойный ореол внешнего свечения ----
      const clampedB = Math.min(brightness, 2.0);
      const glowR    = bulbMaxR * (1.20 + clampedB * 4.3);
      const glowA    = Math.min(1.0, 0.30 + clampedB * 0.48);

      if (lit) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';

        // 1. Широкое мягкое атмосферное рассеивание
        const outerG = ctx.createRadialGradient(
          cx, spiralCenterY, bulbMaxR * 0.25,
          cx, bulbMidY,      glowR
        );
        outerG.addColorStop(0,    `rgba(${haloCol.r}, ${haloCol.g}, ${haloCol.b}, ${glowA})`);
        outerG.addColorStop(0.32, `rgba(${haloCol.r}, ${haloCol.g}, ${haloCol.b}, ${Math.min(1, glowA * 0.70)})`);
        outerG.addColorStop(0.66, `rgba(${haloCol.r}, ${haloCol.g}, ${haloCol.b}, ${glowA * 0.28})`);
        outerG.addColorStop(1,    `rgba(${haloCol.r}, ${haloCol.g}, ${haloCol.b}, 0)`);
        ctx.fillStyle = outerG;
        ctx.beginPath();
        ctx.arc(cx, bulbMidY, glowR, 0, Math.PI * 2);
        ctx.fill();

        // 2. Усиленное ближнее оптическое гало вокруг стекла
        const innerR = bulbMaxR * (1.42 + clampedB * 0.72);
        const innerA = Math.min(0.95, 0.32 + clampedB * 0.38);
        const innerG = ctx.createRadialGradient(
          cx, spiralCenterY, bulbMaxR * 0.2,
          cx, bulbMidY,      innerR
        );
        innerG.addColorStop(0,    `rgba(${haloCol.r}, ${haloCol.g}, ${haloCol.b}, ${innerA})`);
        innerG.addColorStop(0.58, `rgba(${haloCol.r}, ${haloCol.g}, ${haloCol.b}, ${innerA * 0.44})`);
        innerG.addColorStop(1,    `rgba(${haloCol.r}, ${haloCol.g}, ${haloCol.b}, 0)`);
        ctx.fillStyle = innerG;
        ctx.beginPath();
        ctx.arc(cx, bulbMidY, innerR, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }

      // ---- Колба: базовая подложка ----
      ctx.save();
      buildBulbPath(ctx, cx, bulbTopY, bulbMidY, bulbMaxR, neckY, neckHalfW);

      if (burned) {
        if (isPainted) {
          const dr = Math.round(customRgb.r * 0.34);
          const dg = Math.round(customRgb.g * 0.34);
          const db = Math.round(customRgb.b * 0.34);
          ctx.fillStyle = `rgba(${dr}, ${dg}, ${db}, 0.88)`;
        } else {
          ctx.fillStyle = COL.burnedBody;
        }
      } else if (lit) {
        if (isPainted) {
          // Плотная базовая заливка окрашенного стекла (без прозрачных дыр)
          ctx.fillStyle = `rgb(${palette.edge.r}, ${palette.edge.g}, ${palette.edge.b})`;
        } else {
          // Стандартная прозрачная лампа (исходная логика + усиленная яркость)
          const alphaIn = Math.min(0.92, 0.28 + clampedB * 0.36);
          const g = ctx.createRadialGradient(
            cx - bulbMaxR * 0.3, bulbMidY - bulbMaxR * 0.3, 2,
            cx,                bulbMidY,                 bulbMaxR
          );
          g.addColorStop(0,   `rgba(${Math.min(255, warmCol.r + 50)}, ${Math.min(255, warmCol.g + 50)}, ${Math.min(255, warmCol.b + 50)}, ${alphaIn})`);
          g.addColorStop(0.6, `rgba(${warmCol.r}, ${warmCol.g}, ${warmCol.b}, ${alphaIn * 0.58})`);
          g.addColorStop(1,   'rgba(255, 255, 255, 0)');
          ctx.fillStyle = g;
        }
      } else {
        if (isPainted) {
          // Объёмная крашеная колба в выключенном состоянии (чуть светлее и выразительнее)
          const offG = ctx.createRadialGradient(
            cx - bulbMaxR * 0.25, bulbMidY - bulbMaxR * 0.25, 2,
            cx,                   bulbMidY,                   bulbMaxR * 1.15
          );
          offG.addColorStop(0,   `rgba(${Math.round(customRgb.r * 0.56)}, ${Math.round(customRgb.g * 0.56)}, ${Math.round(customRgb.b * 0.56)}, 0.88)`);
          offG.addColorStop(0.7, `rgba(${Math.round(customRgb.r * 0.42)}, ${Math.round(customRgb.g * 0.42)}, ${Math.round(customRgb.b * 0.42)}, 0.92)`);
          offG.addColorStop(1,   `rgba(${Math.round(customRgb.r * 0.30)}, ${Math.round(customRgb.g * 0.30)}, ${Math.round(customRgb.b * 0.30)}, 0.95)`);
          ctx.fillStyle = offG;
        } else {
          ctx.fillStyle = COL.glassFill;
        }
      }
      ctx.fill();
      ctx.restore();

      // ===================== ДЕРЖАТЕЛИ-КОНТАКТЫ =====================
      const holderBottomLeftX  = cx - 4;
      const holderBottomRightX = cx + 4;
      const holderTopLeftX     = cx - 13;
      const holderTopRightX    = cx + 13;

      ctx.save();
      if (isPainted) {
        // В крашеной лампе держатели едва проступают сквозь плотную краску
        ctx.globalAlpha = burned ? 0.25 : (lit ? 0.14 : 0.18);
      }

      const holderColor = burned ? '#5a5a66'
                        : lit ? (isPainted ? '#1d1d22' : `rgb(${warmCol.r}, ${warmCol.g}, ${warmCol.b})`)
                        : (isPainted ? '#1d1d22' : COL.wire);

      ctx.beginPath();
      ctx.moveTo(holderBottomLeftX, holderBottomY);
      ctx.lineTo(holderTopLeftX, holderTopY);
      ctx.strokeStyle = holderColor;
      ctx.lineWidth = lit ? 2 : 1.4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(holderBottomRightX, holderBottomY);
      ctx.lineTo(holderTopRightX, holderTopY);
      ctx.stroke();
      ctx.restore();

      // ===================== СПИРАЛЬ НАКАЛА =====================
      const spiralLoops = 6;
      const spiralWidth = 1.6 + Math.min(brightness, 2) * 0.55;
      const shadowBlur  = 6 + Math.min(brightness, 2) * 12;

      ctx.save();
      if (isPainted) {
        // В крашеной лампе нить накала почти не видна сквозь слой краски
        ctx.globalAlpha = burned ? 0.22 : (lit ? 0.18 : 0.17);
      }

      if (burned) {
        ctx.strokeStyle = isPainted ? '#1a1a20' : '#3a3a44';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(holderTopLeftX, spiralTopY);
        ctx.lineTo(holderTopLeftX + 8, spiralBotY);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(holderTopRightX - 8, spiralBotY);
        ctx.lineTo(holderTopRightX, spiralTopY);
        ctx.stroke();
      } else if (lit) {
        ctx.save();
        ctx.shadowColor = `rgba(${warmCol.r}, ${warmCol.g}, ${warmCol.b}, 1)`;
        ctx.shadowBlur = shadowBlur;
        ctx.strokeStyle = `rgb(${warmCol.r}, ${warmCol.g}, ${warmCol.b})`;
        ctx.lineWidth = spiralWidth;
        drawSpiralPath(
          ctx,
          holderTopLeftX, holderTopRightX,
          spiralTopY, spiralBotY,
          spiralLoops
        );
        ctx.restore();

        if (!isPainted && brightness > 0.65) {
          const w = Math.min(1, (brightness - 0.65) / 0.65);
          ctx.strokeStyle = `rgba(255, 255, 255, ${w})`;
          ctx.lineWidth = 1.1;
          drawSpiralPath(
            ctx,
            holderTopLeftX, holderTopRightX,
            spiralTopY, spiralBotY,
            spiralLoops
          );
        }
      } else {
        ctx.strokeStyle = isPainted ? '#1d1d22' : COL.wire;
        ctx.lineWidth = 1.3;
        drawSpiralPath(
          ctx,
          holderTopLeftX, holderTopRightX,
          spiralTopY, spiralBotY,
          spiralLoops
        );
      }
      ctx.restore();

      // ---- Рассеивающий слой краски, копоть, рефракция и классические блики ----
      ctx.save();
      buildBulbPath(ctx, cx, bulbTopY, bulbMidY, bulbMaxR, neckY, neckHalfW);

      if (burned) {
        // Тёмная копоть на верхней внутренней стенке стекла при перегорании
        const sootG = ctx.createRadialGradient(
          cx, bulbTopY + 12, 2,
          cx, bulbMidY,      bulbMaxR
        );
        sootG.addColorStop(0,   'rgba(25, 25, 30, 0.55)');
        sootG.addColorStop(0.6, 'rgba(35, 35, 42, 0.25)');
        sootG.addColorStop(1,   'rgba(40, 40, 48, 0)');
        ctx.fillStyle = sootG;
        ctx.fill();
      } else if (isPainted && lit) {
        // 1. Радиальное распределение света из зоны спирали по всей колбе
        const radG = ctx.createRadialGradient(
          cx, spiralCenterY, 2,
          cx, bulbMidY + 4,  bulbMaxR * 1.48
        );
        radG.addColorStop(0,    `rgba(${palette.core.r}, ${palette.core.g}, ${palette.core.b}, 0.94)`);
        radG.addColorStop(0.55, `rgba(${palette.mid.r},  ${palette.mid.g},  ${palette.mid.b},  0.86)`);
        radG.addColorStop(1,    `rgba(${palette.edge.r}, ${palette.edge.g}, ${palette.edge.b}, 0.72)`);
        ctx.fillStyle = radG;
        ctx.fill();

        // 2. Вертикальное затенение к шейке у цоколя
        const vertG = ctx.createLinearGradient(cx, bulbTopY, cx, neckY);
        vertG.addColorStop(0,    `rgba(${palette.mid.r},  ${palette.mid.g},  ${palette.mid.b},  0.10)`);
        vertG.addColorStop(0.62, `rgba(${palette.mid.r},  ${palette.mid.g},  ${palette.mid.b},  0)`);
        vertG.addColorStop(1,    `rgba(${palette.neck.r}, ${palette.neck.g}, ${palette.neck.b}, 0.45)`);
        ctx.fillStyle = vertG;
        ctx.fill();

        // 3. Внутренняя рефракция света по толщине стеклянной стенки
        ctx.save();
        ctx.clip();
        ctx.strokeStyle = `rgba(${palette.core.r}, ${palette.core.g}, ${palette.core.b}, ${Math.min(0.62, 0.24 + clampedB * 0.20)})`;
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.restore();
      } else if (isPainted && !lit) {
        // Полупрозрачная тонирующая вуаль краски, слегка приглушающая спираль внутри
        ctx.fillStyle = `rgba(${Math.round(customRgb.r * 0.38)}, ${Math.round(customRgb.g * 0.38)}, ${Math.round(customRgb.b * 0.38)}, 0.42)`;
        ctx.fill();
      } else if (!isPainted && lit) {
        // Лёгкая внутренняя подсветка стенок обычной прозрачной лампы
        ctx.save();
        ctx.clip();
        ctx.strokeStyle = `rgba(${warmCol.r}, ${warmCol.g}, ${warmCol.b}, ${Math.min(0.45, 0.14 + clampedB * 0.16)})`;
        ctx.lineWidth = 2.0;
        ctx.stroke();
        ctx.restore();
      }

      // Контур колбы
      if (burned) {
        ctx.strokeStyle = isPainted
          ? `rgb(${Math.round(customRgb.r * 0.26)}, ${Math.round(customRgb.g * 0.26)}, ${Math.round(customRgb.b * 0.26)})`
          : COL.burnedEdge;
      } else if (lit) {
        ctx.strokeStyle = isPainted
          ? `rgb(${Math.round(palette.edge.r * 0.84)}, ${Math.round(palette.edge.g * 0.84)}, ${Math.round(palette.edge.b * 0.84)})`
          : `rgb(${Math.round(warmCol.r * 0.72)}, ${Math.round(warmCol.g * 0.72)}, ${Math.round(warmCol.b * 0.72)})`;
      } else {
        ctx.strokeStyle = isPainted
          ? `rgb(${Math.round(customRgb.r * 0.34)}, ${Math.round(customRgb.g * 0.34)}, ${Math.round(customRgb.b * 0.34)})`
          : COL.glassEdge;
      }
      ctx.lineWidth = lit ? 1.6 : 1.3;
      ctx.stroke();

      // Классические стеклянные блики поверх колбы
      if (!burned) {
        drawGlassHighlights(ctx, cx, bulbTopY, bulbMidY, bulbMaxR, neckY, neckHalfW, lit, isPainted, clampedB);
      }

      ctx.restore();

      // ===================== ЦОКОЛЬ =====================
      ctx.fillStyle = COL.baseTop;
      const rimY = baseTopY;

      ctx.beginPath();
      ctx.moveTo(cx - baseW / 2, rimY + 4);
      ctx.quadraticCurveTo(cx, rimY - 4, cx + baseW / 2, rimY + 4);
      ctx.lineTo(cx + baseW / 2, rimY + 8);
      ctx.quadraticCurveTo(cx, rimY + 2, cx - baseW / 2, rimY + 8);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = COL.baseBody;
      ctx.strokeStyle = COL.baseEdge;
      ctx.lineWidth = 1;

      const rBot = 6;
      const rTop = 4;
      ctx.beginPath();
      ctx.moveTo(cx - baseW / 2, rimY + rTop);
      ctx.arcTo(cx - baseW / 2, rimY,        cx - baseW / 2 + rTop, rimY, rTop);
      ctx.lineTo(cx + baseW / 2 - rTop, rimY);
      ctx.arcTo(cx + baseW / 2, rimY,        cx + baseW / 2, rimY + rTop, rTop);
      ctx.lineTo(cx + baseW / 2, baseBotY - rBot);
      ctx.arcTo(cx + baseW / 2, baseBotY,    cx + baseW / 2 - rBot, baseBotY, rBot);
      ctx.lineTo(cx - baseW / 2 + rBot, baseBotY);
      ctx.arcTo(cx - baseW / 2, baseBotY,    cx - baseW / 2, baseBotY - rBot, rBot);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Рефлекс света от горящей лампы на верхнем ободке и грани цоколя
      if (lit) {
        const reflAlpha = Math.min(0.55, 0.18 + clampedB * 0.20);
        ctx.strokeStyle = `rgba(${haloCol.r}, ${haloCol.g}, ${haloCol.b}, ${reflAlpha})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(cx - baseW / 2 + 3, rimY + 0.8);
        ctx.lineTo(cx + baseW / 2 - 3, rimY + 0.8);
        ctx.stroke();
      }

      ctx.fillStyle = COL.baseHi;
      ctx.fillRect(cx - baseW / 2 + 2.5, rimY + 4, 1.5, baseH - 8);

      // ===================== ШТЫРЬКИ =====================
      const pinY = baseBotY - 1;
      const pinXs = [cx - 5, cx + 5];

      for (const px of pinXs) {
        ctx.fillStyle = COL.pin;
        ctx.strokeStyle = COL.pinEdge;
        ctx.lineWidth = 1;

        ctx.beginPath();
        ctx.moveTo(px - pinR, pinY);
        ctx.lineTo(px - pinR, pinY + pinH - pinR);
        ctx.arcTo(px - pinR, pinY + pinH, px - pinR + pinR, pinY + pinH, pinR);
        ctx.lineTo(px + pinR - pinR, pinY + pinH);
        ctx.arcTo(px + pinR, pinY + pinH, px + pinR, pinY + pinH - pinR, pinR);
        ctx.lineTo(px + pinR, pinY);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = COL.pinDark;
        ctx.fillRect(px - pinR, pinY + pinH * 0.55, pinR * 2, 1.5);

        ctx.fillStyle = COL.pinHi;
        ctx.fillRect(px - pinR + 0.8, pinY + 1.5, 0.8, pinH - 3);
      }
    }
  };
})();

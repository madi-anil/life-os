import { WALLPAPER_MODES, dayOfYear2027, getSeason, getSkyBand } from '@life-os/shared';
import { cloudinaryOptimizedUrl } from '../../lib/utils.js';

export const WALLPAPER_DIMENSIONS = {
  portrait: { width: 1320, height: 2868 },
  landscape: { width: 1920, height: 1080 },
};

// Middle 60% vertical safe zone for 1320x2868 portrait wallpapers:
// keeps top 20% (0..573, clock/Dynamic Island) and bottom 20% (2295..2868, lockscreen controls) clear.
export const PORTRAIT_SAFE_ZONE = {
  top: 574,
  bottom: 2294,
  height: 1720,
  x: 72,
  width: 1176,
};

export const WALLPAPER_MODE_LABELS = {
  collage: 'Vision Collage',
  dots: '365-Day Grid',
  hybrid: 'Hybrid',
};

const BAND_COLORS = {
  dawn: { stops: ['#A9C4EB', '#F7B8A0'], darkText: true },
  day: { stops: ['#7EB6F0', '#DDEEFF'], darkText: true },
  dusk: { stops: ['#5B4B8A', '#F28C6F'], darkText: false },
  night: { stops: ['#0F1B3D', '#2A3A6B'], darkText: false },
};

const DISPLAY_FONT = '"Bricolage Grotesque", system-ui, -apple-system, sans-serif';
const SANS_FONT = 'Figtree, system-ui, -apple-system, sans-serif';

function normalizeMode(mode) {
  return WALLPAPER_MODES.includes(mode) ? mode : 'collage';
}

function drawRoundedRectPath(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawSeasonalSkyAccent(ctx, { width, height, season, darkText }) {
  ctx.save();
  if (season === 'summer') {
    const grad = ctx.createRadialGradient(
      width * 0.82,
      height * 0.16,
      10,
      width * 0.82,
      height * 0.16,
      Math.min(width, height) * 0.45,
    );
    grad.addColorStop(0, 'rgba(242, 166, 29, 0.24)');
    grad.addColorStop(1, 'rgba(242, 166, 29, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else if (season === 'autumn') {
    const grad = ctx.createRadialGradient(
      width * 0.18,
      height * 0.22,
      10,
      width * 0.18,
      height * 0.22,
      Math.min(width, height) * 0.42,
    );
    grad.addColorStop(0, 'rgba(217, 119, 43, 0.18)');
    grad.addColorStop(1, 'rgba(217, 119, 43, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else if (season === 'winter') {
    ctx.fillStyle = darkText ? 'rgba(255, 255, 255, 0.35)' : 'rgba(255, 255, 255, 0.24)';
    const pts = [
      [0.12, 0.08, 4],
      [0.28, 0.14, 3],
      [0.45, 0.07, 4],
      [0.64, 0.12, 5],
      [0.82, 0.09, 3],
      [0.91, 0.16, 4],
      [0.15, 0.88, 4],
      [0.39, 0.92, 3],
      [0.72, 0.89, 5],
      [0.87, 0.85, 3],
    ];
    for (const [rx, ry, rad] of pts) {
      ctx.beginPath();
      ctx.arc(width * rx, height * ry, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (season === 'monsoon') {
    ctx.strokeStyle = darkText ? 'rgba(20, 33, 61, 0.12)' : 'rgba(232, 237, 247, 0.14)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (let i = 0; i < 10; i += 1) {
      const sx = width * (0.08 + i * 0.09);
      const sy = height * (i % 2 === 0 ? 0.07 : 0.13);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - 12, sy + 28);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function wrapTextLines(ctx, text, maxWidth, maxLines = 4) {
  const cleaned = String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return [];

  const words = cleaned.split(' ');
  const lines = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
      continue;
    }

    if (current) {
      lines.push(current);
      if (lines.length >= maxLines) break;
      current = word;
    } else {
      current = word;
    }

    // Truncate single token wider than maxWidth so it never overflows.
    while (ctx.measureText(current).width > maxWidth && current.length > 1) {
      current = current.slice(0, -1);
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  if (lines.length === maxLines) {
    const lastIdx = maxLines - 1;
    let last = lines[lastIdx];
    const joined = lines.join(' ');
    if (joined.length < cleaned.length) {
      while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) {
        last = last.slice(0, -1);
      }
      lines[lastIdx] = `${last}…`;
    }
  }

  return lines;
}

async function loadCorsImage(url) {
  let objectUrl = null;
  try {
    const optimizedUrl = cloudinaryOptimizedUrl(url, 800);
    const response = await fetch(optimizedUrl, { mode: 'cors' });
    if (!response.ok) {
      throw new Error(`Image fetch failed (${response.status})`);
    }
    const blob = await response.blob();
    objectUrl = URL.createObjectURL(blob);
    const img = await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Image decode failed'));
      image.src = objectUrl;
    });
    return img;
  } catch {
    return null;
  } finally {
    if (objectUrl) {
      const urlToRevoke = objectUrl;
      setTimeout(() => URL.revokeObjectURL(urlToRevoke), 1000);
    }
  }
}

function drawCoverImage(ctx, img, x, y, width, height, radius) {
  ctx.save();
  drawRoundedRectPath(ctx, x, y, width, height, radius);
  ctx.clip();

  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const boxRatio = width / height;
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;

  if (imgRatio > boxRatio) {
    sw = img.naturalHeight * boxRatio;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / boxRatio;
    sy = (img.naturalHeight - sh) / 2;
  }

  ctx.drawImage(img, sx, sy, sw, sh, x, y, width, height);
  ctx.restore();
}

function drawCategoryCard(ctx, { cat, x, y, width, height, darkText, imagesByUrl, isPortrait }) {
  const cardBg = darkText ? 'rgba(255, 255, 255, 0.7)' : 'rgba(20, 33, 61, 0.56)';
  const cardBorder = darkText ? 'rgba(20, 33, 61, 0.14)' : 'rgba(255, 255, 255, 0.18)';
  const textColor = darkText ? 'rgba(20, 33, 61, 1)' : '#F7F9FC';
  const noteBg = darkText ? 'rgba(20, 33, 61, 0.08)' : 'rgba(255, 255, 255, 0.12)';
  const pad = isPortrait ? 30 : 26;

  ctx.save();
  drawRoundedRectPath(ctx, x, y, width, height, 28);
  ctx.fillStyle = cardBg;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = cardBorder;
  ctx.stroke();
  ctx.clip();

  ctx.textBaseline = 'top';
  ctx.fillStyle = textColor;
  ctx.font = `700 ${isPortrait ? 36 : 28}px ${DISPLAY_FONT}`;
  const titleLines = wrapTextLines(ctx, cat.name || 'Focus', width - pad * 2, 1);
  ctx.fillText(titleLines[0] || 'Focus', x + pad, y + pad);

  const innerX = x + pad;
  const innerWidth = width - pad * 2;
  const contentTop = y + pad + (isPortrait ? 52 : 42);
  const contentBottom = y + height - pad;

  const items = Array.isArray(cat.items) ? cat.items : [];
  if (items.length === 0) {
    ctx.font = `500 ${isPortrait ? 24 : 20}px ${SANS_FONT}`;
    ctx.fillStyle = darkText ? 'rgba(20, 33, 61, 0.58)' : 'rgba(247, 249, 252, 0.65)';
    ctx.fillText('Quiet space for your next intention.', innerX, contentTop + 8);
    ctx.restore();
    return;
  }

  let cursorX = innerX;
  let cursorY = contentTop;
  let rowHeight = 0;
  const gap = isPortrait ? 16 : 14;
  const imgSize = isPortrait ? 164 : 144;

  for (const item of items) {
    if (cursorY >= contentBottom - 20) break;

    if (item.type === 'image') {
      if (cursorX + imgSize > innerX + innerWidth && cursorX > innerX) {
        cursorX = innerX;
        cursorY += rowHeight + gap;
        rowHeight = 0;
      }
      if (cursorY + imgSize > contentBottom) break;

      const img = imagesByUrl.get(item.content);
      if (img) {
        drawCoverImage(ctx, img, cursorX, cursorY, imgSize, imgSize, 18);
      } else {
        drawRoundedRectPath(ctx, cursorX, cursorY, imgSize, imgSize, 18);
        ctx.fillStyle = noteBg;
        ctx.fill();
        ctx.strokeStyle = cardBorder;
        ctx.stroke();
      }
      cursorX += imgSize + gap;
      rowHeight = Math.max(rowHeight, imgSize);
      continue;
    }

    if (item.type === 'sticker') {
      const fontSize = isPortrait ? 26 : 22;
      ctx.font = `700 ${fontSize}px ${SANS_FONT}`;
      const padX = 20;
      const pillH = isPortrait ? 56 : 48;
      const maxPillW = innerWidth;
      const label = wrapTextLines(ctx, item.content, maxPillW - padX * 2, 1)[0] || '';
      const pillW = Math.min(maxPillW, Math.ceil(ctx.measureText(label).width) + padX * 2);

      if (cursorX + pillW > innerX + innerWidth && cursorX > innerX) {
        cursorX = innerX;
        cursorY += rowHeight + gap;
        rowHeight = 0;
      }
      if (cursorY + pillH > contentBottom) break;

      drawRoundedRectPath(ctx, cursorX, cursorY, pillW, pillH, 16);
      ctx.fillStyle = '#F2A61D';
      ctx.fill();
      ctx.fillStyle = 'rgba(20, 33, 61, 1)';
      ctx.fillText(label, cursorX + padX, cursorY + (pillH - fontSize) / 2 - 1);

      cursorX += pillW + gap;
      rowHeight = Math.max(rowHeight, pillH);
      continue;
    }

    // Text note
    const fontSize = isPortrait ? 25 : 21;
    const lineHeight = isPortrait ? 33 : 28;
    const boxPadX = 18;
    const boxPadY = 12;
    ctx.font = `500 ${fontSize}px ${SANS_FONT}`;
    const lines = wrapTextLines(ctx, item.content, innerWidth - boxPadX * 2, 3);
    if (lines.length === 0) continue;

    const longestLine = Math.max(...lines.map((l) => ctx.measureText(l).width));
    const boxW = Math.min(innerWidth, Math.max(160, Math.ceil(longestLine) + boxPadX * 2));
    const boxH = lines.length * lineHeight + boxPadY * 2;

    if (cursorX + boxW > innerX + innerWidth && cursorX > innerX) {
      cursorX = innerX;
      cursorY += rowHeight + gap;
      rowHeight = 0;
    }
    if (cursorY + boxH > contentBottom) break;

    drawRoundedRectPath(ctx, cursorX, cursorY, boxW, boxH, 16);
    ctx.fillStyle = noteBg;
    ctx.fill();
    ctx.fillStyle = textColor;
    lines.forEach((line, idx) => {
      ctx.fillText(line, cursorX + boxPadX, cursorY + boxPadY + idx * lineHeight);
    });

    cursorX += boxW + gap;
    rowHeight = Math.max(rowHeight, boxH);
  }

  ctx.restore();
}

function formatDayProgressLabel(dayInfo) {
  if (dayInfo.dayIndex !== null) {
    return `Day ${dayInfo.dayIndex} of ${dayInfo.totalDays}`;
  }
  return `Day ${dayInfo.elapsedCount} of ${dayInfo.totalDays}`;
}

function draw365DotGrid(ctx, { x, y, width, height, cols, rows, darkText, dayInfo, isPortrait }) {
  const cardBg = darkText ? 'rgba(255, 255, 255, 0.7)' : 'rgba(20, 33, 61, 0.56)';
  const cardBorder = darkText ? 'rgba(20, 33, 61, 0.14)' : 'rgba(255, 255, 255, 0.18)';
  const filledColor = darkText ? 'rgba(20, 33, 61, 1)' : '#F7F9FC';
  const futureStroke = darkText ? 'rgba(20, 33, 61, 0.28)' : 'rgba(247, 249, 252, 0.32)';
  const labelColor = darkText ? 'rgba(20, 33, 61, 0.78)' : 'rgba(247, 249, 252, 0.84)';
  const padX = isPortrait ? 38 : 34;
  const padTop = isPortrait ? 30 : 24;
  const padBottom = isPortrait ? 30 : 24;
  const headerH = isPortrait ? 44 : 34;

  ctx.save();
  drawRoundedRectPath(ctx, x, y, width, height, 28);
  ctx.fillStyle = cardBg;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = cardBorder;
  ctx.stroke();

  // Top label inside dot grid card
  ctx.textBaseline = 'top';
  ctx.font = `700 ${isPortrait ? 26 : 22}px ${DISPLAY_FONT}`;
  ctx.fillStyle = labelColor;
  const dayLabel = formatDayProgressLabel(dayInfo);
  ctx.fillText(dayLabel, x + padX, y + padTop);

  const pct = Math.round(((dayInfo.dayIndex ?? dayInfo.elapsedCount) / dayInfo.totalDays) * 100);
  const pctText = `${pct}% of 2027`;
  ctx.font = `600 ${isPortrait ? 22 : 18}px ${SANS_FONT}`;
  const pctW = ctx.measureText(pctText).width;
  ctx.fillText(pctText, x + width - padX - pctW, y + padTop + 2);

  const innerX = x + padX;
  const innerY = y + padTop + headerH;
  const innerW = width - padX * 2;
  const innerH = height - padTop - padBottom - headerH;

  const step = Math.min(innerW / cols, innerH / rows);
  const gridW = step * cols;
  const gridH = step * rows;
  const originX = innerX + (innerW - gridW) / 2 + step / 2;
  const originY = innerY + (innerH - gridH) / 2 + step / 2;
  const radius = Math.max(4, Math.min(18, step * 0.29));

  for (let i = 0; i < dayInfo.totalDays; i += 1) {
    const dayNum = i + 1;
    const col = i % cols;
    const row = Math.floor(i / cols);
    const cx = originX + col * step;
    const cy = originY + row * step;

    if (dayInfo.dayIndex !== null && dayNum === dayInfo.dayIndex) {
      // Today: ringed & highlighted in marigold #F2A61D
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = '#F2A61D';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx, cy, radius + Math.max(3, radius * 0.36), 0, Math.PI * 2);
      ctx.lineWidth = Math.max(2.5, radius * 0.24);
      ctx.strokeStyle = '#F2A61D';
      ctx.stroke();
    } else if (dayNum <= dayInfo.elapsedCount) {
      // Elapsed days: filled solid
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = filledColor;
      ctx.fill();
    } else {
      // Future days: subtle outline
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(3, radius - 1), 0, Math.PI * 2);
      ctx.lineWidth = Math.max(1.5, radius * 0.16);
      ctx.strokeStyle = futureStroke;
      ctx.stroke();
    }
  }

  ctx.restore();
}

function collectVisionHighlights(categories, limit = 4) {
  const all = categories.flatMap((cat) =>
    (cat.items || []).map((item) => ({ ...item, categoryName: cat.name })),
  );
  const images = all.filter((item) => item.type === 'image');
  const stickers = all.filter((item) => item.type === 'sticker');
  const texts = all.filter((item) => item.type === 'text');
  return [...images, ...stickers, ...texts].slice(0, limit);
}

function drawVisionStrip(
  ctx,
  { x, y, width, height, categories, darkText, imagesByUrl, isPortrait, cols = 4 },
) {
  const cardBg = darkText ? 'rgba(255, 255, 255, 0.7)' : 'rgba(20, 33, 61, 0.56)';
  const cardBorder = darkText ? 'rgba(20, 33, 61, 0.14)' : 'rgba(255, 255, 255, 0.18)';
  const textColor = darkText ? 'rgba(20, 33, 61, 1)' : '#F7F9FC';
  const noteBg = darkText ? 'rgba(20, 33, 61, 0.08)' : 'rgba(255, 255, 255, 0.12)';
  const pad = isPortrait ? 26 : 24;

  ctx.save();
  drawRoundedRectPath(ctx, x, y, width, height, 28);
  ctx.fillStyle = cardBg;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = cardBorder;
  ctx.stroke();
  ctx.clip();

  const highlights = collectVisionHighlights(categories, 4);
  if (highlights.length === 0) {
    ctx.textBaseline = 'middle';
    ctx.fillStyle = darkText ? 'rgba(20, 33, 61, 0.65)' : 'rgba(247, 249, 252, 0.72)';
    ctx.font = `600 ${isPortrait ? 26 : 22}px ${SANS_FONT}`;
    ctx.fillText(
      'Add images, stickers, or notes on your Vision Board to fill this strip.',
      x + pad,
      y + height / 2,
    );
    ctx.restore();
    return;
  }

  const gap = isPortrait ? 18 : 16;
  const rows = Math.ceil(highlights.length / cols);
  const innerX = x + pad;
  const innerY = y + pad;
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;
  const tileW = Math.floor((innerW - gap * (cols - 1)) / cols);
  const tileH = Math.floor((innerH - gap * (rows - 1)) / rows);

  highlights.forEach((item, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const tx = innerX + col * (tileW + gap);
    const ty = innerY + row * (tileH + gap);

    if (item.type === 'image') {
      const img = imagesByUrl.get(item.content);
      if (img) {
        drawCoverImage(ctx, img, tx, ty, tileW, tileH, 18);
      } else {
        drawRoundedRectPath(ctx, tx, ty, tileW, tileH, 18);
        ctx.fillStyle = noteBg;
        ctx.fill();
        ctx.strokeStyle = cardBorder;
        ctx.stroke();
      }
      return;
    }

    if (item.type === 'sticker') {
      drawRoundedRectPath(ctx, tx, ty, tileW, tileH, 18);
      ctx.fillStyle = '#F2A61D';
      ctx.fill();
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(20, 33, 61, 1)';
      ctx.font = `700 ${isPortrait ? 26 : 22}px ${DISPLAY_FONT}`;
      const label = wrapTextLines(ctx, item.content, tileW - 24, 2);
      const lineH = isPortrait ? 30 : 26;
      const startY = ty + tileH / 2 - ((label.length - 1) * lineH) / 2;
      label.forEach((line, lIdx) => {
        const w = ctx.measureText(line).width;
        ctx.fillText(line, tx + (tileW - w) / 2, startY + lIdx * lineH);
      });
      return;
    }

    // Text note tile
    drawRoundedRectPath(ctx, tx, ty, tileW, tileH, 18);
    ctx.fillStyle = noteBg;
    ctx.fill();
    ctx.textBaseline = 'top';
    ctx.fillStyle = textColor;
    ctx.font = `600 ${isPortrait ? 22 : 19}px ${SANS_FONT}`;
    const lines = wrapTextLines(ctx, item.content, tileW - 28, 4);
    const lineH = isPortrait ? 28 : 24;
    lines.forEach((line, lIdx) => {
      ctx.fillText(line, tx + 14, ty + 16 + lIdx * lineH);
    });
  });

  ctx.restore();
}

export async function renderWallpaperToCanvas(
  canvas,
  { vision, orientation = 'portrait', mode = 'collage', now = new Date() },
) {
  const activeMode = normalizeMode(mode);
  const isPortrait = orientation === 'portrait';
  const { width, height } = isPortrait
    ? WALLPAPER_DIMENSIONS.portrait
    : WALLPAPER_DIMENSIONS.landscape;

  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable');
  }

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed with fallback system fonts if font loading fails.
    }
  }

  const band = getSkyBand(now, 'Asia/Kolkata');
  const season = getSeason(now, 'Asia/Kolkata');
  const dayInfo = dayOfYear2027(now, 'Asia/Kolkata');
  const palette = BAND_COLORS[band] || BAND_COLORS.night;
  const textColor = palette.darkText ? 'rgba(20, 33, 61, 1)' : '#F7F9FC';
  const mutedTextColor = palette.darkText ? 'rgba(20, 33, 61, 0.8)' : 'rgba(247, 249, 252, 0.85)';

  // Full-bleed seasonal sky gradient across entire canvas
  const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
  skyGrad.addColorStop(0, palette.stops[0]);
  skyGrad.addColorStop(1, palette.stops[1]);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, height);

  drawSeasonalSkyAccent(ctx, { width, height, season, darkText: palette.darkText });

  const categories = (vision?.categories || []).slice(0, 3);
  const needsImages = activeMode === 'collage' || activeMode === 'hybrid';
  const uniqueImageUrls = needsImages
    ? [
        ...new Set(
          categories
            .flatMap((cat) => cat.items || [])
            .filter((item) => item?.type === 'image' && item?.content)
            .map((item) => item.content),
        ),
      ]
    : [];

  const loadedImages = await Promise.all(
    uniqueImageUrls.map(async (url) => [url, await loadCorsImage(url)]),
  );
  const imagesByUrl = new Map(loadedImages);

  ctx.textBaseline = 'top';
  const dayFooterText = formatDayProgressLabel(dayInfo);

  if (isPortrait) {
    // Strictly inside middle 60% vertical safe zone: y = 574..2294
    const safeX = PORTRAIT_SAFE_ZONE.x;
    const safeW = PORTRAIT_SAFE_ZONE.width;
    const safeTop = PORTRAIT_SAFE_ZONE.top;
    const safeBottom = PORTRAIT_SAFE_ZONE.bottom;

    // Header (y: 574..780)
    const eyebrow =
      activeMode === 'dots'
        ? '2027 Life-OS · 365-Day Grid'
        : activeMode === 'hybrid'
          ? '2027 Life-OS · Vision + 365 Grid'
          : '2027 Life-OS Vision';

    ctx.fillStyle = mutedTextColor;
    ctx.font = `600 30px ${SANS_FONT}`;
    ctx.fillText(eyebrow, safeX, safeTop);

    ctx.fillStyle = textColor;
    ctx.font = `700 ${activeMode === 'collage' ? 60 : 54}px ${DISPLAY_FONT}`;
    const quoteLines = wrapTextLines(ctx, vision?.anchor_quote || 'Make 2027 yours.', safeW, 2);
    const quoteLineStep = activeMode === 'collage' ? 70 : 64;
    quoteLines.forEach((line, idx) => {
      ctx.fillText(line, safeX, safeTop + 44 + idx * quoteLineStep);
    });

    const headerBottom = safeTop + 44 + Math.max(1, quoteLines.length) * quoteLineStep + 26;
    const footerHeight = 42;
    const footerY = safeBottom - footerHeight;
    const bodyTop = headerBottom;
    const bodyTotalH = footerY - 26 - bodyTop;

    if (activeMode === 'collage') {
      if (categories.length > 0 && bodyTotalH > 120) {
        const cardGap = 24;
        const cardH = Math.floor(
          (bodyTotalH - cardGap * (categories.length - 1)) / categories.length,
        );
        categories.forEach((cat, idx) => {
          drawCategoryCard(ctx, {
            cat,
            x: safeX,
            y: bodyTop + idx * (cardH + cardGap),
            width: safeW,
            height: cardH,
            darkText: palette.darkText,
            imagesByUrl,
            isPortrait: true,
          });
        });
      }
    } else if (activeMode === 'dots') {
      draw365DotGrid(ctx, {
        x: safeX,
        y: bodyTop,
        width: safeW,
        height: bodyTotalH,
        cols: 15,
        rows: 25,
        darkText: palette.darkText,
        dayInfo,
        isPortrait: true,
      });
    } else {
      // Hybrid: top Vision strip + middle 365-dot grid, all inside safe zone
      const stripGap = 24;
      const stripH = Math.min(340, Math.floor(bodyTotalH * 0.27));
      const gridH = bodyTotalH - stripH - stripGap;

      drawVisionStrip(ctx, {
        x: safeX,
        y: bodyTop,
        width: safeW,
        height: stripH,
        categories,
        darkText: palette.darkText,
        imagesByUrl,
        isPortrait: true,
        cols: 4,
      });

      draw365DotGrid(ctx, {
        x: safeX,
        y: bodyTop + stripH + stripGap,
        width: safeW,
        height: gridH,
        cols: 15,
        rows: 25,
        darkText: palette.darkText,
        dayInfo,
        isPortrait: true,
      });
    }

    // Footer strictly above safeBottom (2294)
    ctx.fillStyle = mutedTextColor;
    ctx.font = `500 24px ${SANS_FONT}`;
    ctx.fillText(
      activeMode === 'collage' ? 'Drop the icks · Picture the year · Do today' : dayFooterText,
      safeX,
      footerY + 8,
    );
    ctx.font = `700 24px ${DISPLAY_FONT}`;
    const rightLabel = activeMode === 'collage' ? '2027' : 'Drop the icks · Do today';
    const rightWidth = ctx.measureText(rightLabel).width;
    ctx.fillText(rightLabel, safeX + safeW - rightWidth, footerY + 8);
  } else {
    // 1920x1080 landscape layout
    const padX = 80;
    const padY = 64;
    const contentW = width - padX * 2;

    const eyebrow =
      activeMode === 'dots'
        ? '2027 Life-OS · 365-Day Grid'
        : activeMode === 'hybrid'
          ? '2027 Life-OS · Vision + 365 Grid'
          : '2027 Life-OS Vision';

    ctx.fillStyle = mutedTextColor;
    ctx.font = `600 26px ${SANS_FONT}`;
    ctx.fillText(eyebrow, padX, padY);

    ctx.fillStyle = textColor;
    ctx.font = `700 52px ${DISPLAY_FONT}`;
    const quoteLines = wrapTextLines(ctx, vision?.anchor_quote || 'Make 2027 yours.', contentW, 2);
    quoteLines.forEach((line, idx) => {
      ctx.fillText(line, padX, padY + 36 + idx * 60);
    });

    const bodyTop = padY + 36 + Math.max(1, quoteLines.length) * 60 + 26;
    const footerY = height - padY - 30;
    const bodyH = footerY - 26 - bodyTop;

    if (activeMode === 'collage') {
      if (categories.length > 0 && bodyH > 120) {
        const colGap = 32;
        const colW = Math.floor((contentW - colGap * (categories.length - 1)) / categories.length);
        categories.forEach((cat, idx) => {
          drawCategoryCard(ctx, {
            cat,
            x: padX + idx * (colW + colGap),
            y: bodyTop,
            width: colW,
            height: bodyH,
            darkText: palette.darkText,
            imagesByUrl,
            isPortrait: false,
          });
        });
      }
    } else if (activeMode === 'dots') {
      draw365DotGrid(ctx, {
        x: padX,
        y: bodyTop,
        width: contentW,
        height: bodyH,
        cols: 25,
        rows: 15,
        darkText: palette.darkText,
        dayInfo,
        isPortrait: false,
      });
    } else {
      // Hybrid landscape: Vision 2x2 strip on left + 365-dot grid on right
      const colGap = 28;
      const visionW = Math.floor(contentW * 0.34);
      const gridW = contentW - visionW - colGap;

      drawVisionStrip(ctx, {
        x: padX,
        y: bodyTop,
        width: visionW,
        height: bodyH,
        categories,
        darkText: palette.darkText,
        imagesByUrl,
        isPortrait: false,
        cols: 2,
      });

      draw365DotGrid(ctx, {
        x: padX + visionW + colGap,
        y: bodyTop,
        width: gridW,
        height: bodyH,
        cols: 25,
        rows: 15,
        darkText: palette.darkText,
        dayInfo,
        isPortrait: false,
      });
    }

    ctx.fillStyle = mutedTextColor;
    ctx.font = `500 22px ${SANS_FONT}`;
    ctx.fillText(
      activeMode === 'collage' ? 'Drop the icks · Picture the year · Do today' : dayFooterText,
      padX,
      footerY,
    );
    ctx.font = `700 22px ${DISPLAY_FONT}`;
    const rightLabel = activeMode === 'collage' ? '2027' : 'Drop the icks · Do today';
    const rightWidth = ctx.measureText(rightLabel).width;
    ctx.fillText(rightLabel, padX + contentW - rightWidth, footerY);
  }
}

function triggerBlobDownload(blob, filename) {
  const dlUrl = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.download = filename;
    link.href = dlUrl;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(dlUrl), 1000);
  }
}

export async function exportWallpaperPng({ vision, orientation = 'portrait', mode = 'collage' }) {
  const activeMode = normalizeMode(mode);
  const canvas = document.createElement('canvas');
  let blob;

  try {
    await renderWallpaperToCanvas(canvas, { vision, orientation, mode: activeMode });
    blob = await new Promise((resolve, reject) => {
      canvas.toBlob((result) => {
        if (result) resolve(result);
        else reject(new Error('Could not encode PNG wallpaper'));
      }, 'image/png');
    });
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }

  const filename =
    orientation === 'portrait'
      ? `life-os-2027-${activeMode}-1320x2868.png`
      : `life-os-2027-${activeMode}-1920x1080.png`;

  const file =
    typeof File !== 'undefined' ? new File([blob], filename, { type: 'image/png' }) : null;

  if (
    file &&
    typeof navigator !== 'undefined' &&
    typeof navigator.canShare === 'function' &&
    typeof navigator.share === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({
        files: [file],
        title: '2027 Life-OS Wallpaper',
      });
      return { filename, method: 'share', cancelled: false };
    } catch (err) {
      if (err?.name === 'AbortError') {
        return { filename, method: 'share', cancelled: true };
      }
      // Fall through to <a download> on non-AbortError (e.g. NotAllowedError after async fetches).
    }
  }

  triggerBlobDownload(blob, filename);
  return { filename, method: 'download', cancelled: false };
}

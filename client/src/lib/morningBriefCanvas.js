import { MORNING_BRIEF_MAX_SELFIE_PX } from '@life-os/shared';

/**
 * Compresses an uploaded reference selfie locally in the browser to <= 512px JPEG
 * so localStorage/encrypted vaults never overflow.
 */
export function compressSelfieImage(file) {
  return new Promise((resolve, reject) => {
    if (!file?.type?.startsWith('image/')) {
      reject(new Error('Please choose an image file.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Could not decode the selected image.'));
      img.onload = () => {
        const scale = Math.min(1, MORNING_BRIEF_MAX_SELFIE_PX / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas compression unavailable in this browser.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        canvas.width = 0;
        canvas.height = 0;
        resolve({ dataUrl, name: file.name });
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Renders a free styled story card artwork on HTML5 Canvas 2D (₹0 cost)
 * optionally blending a user-selected compressed reference selfie thumbnail.
 */
export function drawMorningBriefArtwork(canvas, card, selfieDataUrl) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = 640;
  const h = 360;
  canvas.width = w;
  canvas.height = h;

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#0f1726');
  grad.addColorStop(0.55, '#19283f');
  grad.addColorStop(1, card.accentColor || '#e2a857');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.beginPath();
  ctx.arc(w - 110, 90, 95, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(12,17,24,0.34)';
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(140, h - 92);
  ctx.lineTo(290, h - 46);
  ctx.lineTo(445, h - 116);
  ctx.lineTo(w, h - 38);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.fillStyle = 'rgba(248,246,240,0.9)';
  ctx.font = '600 16px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(String(card.category || 'Daily Plan').toUpperCase(), 32, 48);

  ctx.fillStyle = '#f8f6f0';
  ctx.font = '700 30px "Plus Jakarta Sans", sans-serif';
  const words = String(card.headline || '').split(' ');
  let line = '';
  let y = 104;
  const maxW = selfieDataUrl ? w - 210 : w - 64;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, 32, y);
      line = word;
      y += 38;
      if (y > 220) break;
    } else {
      line = test;
    }
  }
  if (line && y <= 220) ctx.fillText(line, 32, y);

  ctx.fillStyle = 'rgba(248,246,240,0.78)';
  ctx.font = '500 14px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`Life-OS Morning Brief · ${card.date} · Free-tier Card`, 32, h - 26);
  ctx.restore();

  if (selfieDataUrl) {
    const img = new Image();
    img.onload = () => {
      ctx.save();
      const size = 128;
      const x = w - size - 30;
      const yPos = 36;
      ctx.beginPath();
      ctx.arc(x + size / 2, yPos + size / 2, size / 2, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      const ratio = Math.max(size / img.width, size / img.height);
      const dw = img.width * ratio;
      const dh = img.height * ratio;
      ctx.drawImage(img, x + (size - dw) / 2, yPos + (size - dh) / 2, dw, dh);
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = 'rgba(248,246,240,0.85)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(x + size / 2, yPos + size / 2, size / 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    };
    img.src = selfieDataUrl;
  }
}

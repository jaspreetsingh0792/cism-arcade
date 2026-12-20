// A 1200×630 score picture for sharing (mock results and the daily quiz). Phones get the native
// share sheet with the picture attached; elsewhere the text is copied and the picture downloaded.

const W = 1200;
const H = 630;
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** What goes on the card: plain values, so it can be tested without a canvas. */
export function cardLines({ exam, kind, right, total, grid = null, path }) {
  const pct = total ? Math.round((right / total) * 100) : 0;
  return {
    label: kind === 'daily' ? `${exam} daily quiz` : `${exam} practice mock`,
    big: kind === 'daily' ? `${right}/${total}` : `${pct}%`,
    sub: kind === 'daily' ? `${pct}% on today’s questions` : `on ${total} questions`,
    grid,
    footer: `Free practice questions · securitycertprep.com${path}`
  };
}

export function drawCard(canvas, lines) {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#16349a');
  bg.addColorStop(1, '#2f62e8');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  ctx.beginPath();
  ctx.arc(W - 120, 110, 260, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 40px ${FONT}`;
  ctx.fillText('SecurityCertPrep', 72, 104);
  ctx.font = `500 46px ${FONT}`;
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.fillText(lines.label, 72, 214);
  ctx.fillStyle = '#fff';
  ctx.font = `800 190px ${FONT}`;
  ctx.fillText(lines.big, 64, 400);
  const bigWidth = ctx.measureText(lines.big).width;
  ctx.font = `500 40px ${FONT}`;
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  if (lines.grid) {
    const size = 34;
    const gap = 10;
    const x0 = Math.max(72 + bigWidth + 48, 520);
    lines.grid.forEach((ok, i) => {
      ctx.fillStyle = ok ? '#5fd497' : '#ff7a7a';
      ctx.fillRect(x0 + i * (size + gap), 330, size, size);
    });
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.fillText(lines.sub, x0, 300);
  } else {
    ctx.fillText(lines.sub, 72 + bigWidth + 36, 400);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(72, 488, W - 144, 2);
  ctx.fillStyle = '#fff';
  ctx.font = `600 34px ${FONT}`;
  ctx.fillText(lines.footer, 72, 556);
  return canvas;
}

const blobOf = (canvas) => new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('no image'))), 'image/png'));

/** Share text plus the card. Returns 'shared', 'copied' or 'cancelled'. */
export async function shareWithCard(text, lines, filename = 'securitycertprep-score.png') {
  const blob = await blobOf(drawCard(document.createElement('canvas'), lines));
  const file = new File([blob], filename, { type: 'image/png' });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], text });
      return 'shared';
    }
  } catch (error) {
    if (error?.name === 'AbortError') return 'cancelled';
  }
  try { await navigator.clipboard.writeText(text); } catch { /* the picture still downloads */ }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  return 'copied';
}

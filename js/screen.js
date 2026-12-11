/** Schematic detector preview; geometrical defocus, not photometry or diffraction. */
export function paintScreen(canvas, state, projection) {
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#c4cec5'; ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#82968945'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(width / 2, 0); ctx.lineTo(width / 2, height);
  ctx.moveTo(0, height / 2); ctx.lineTo(width, height / 2); ctx.stroke();
  if (!state.showScreen) return;
  const px = height / 14;
  ctx.save();
  if (projection.available) {
    const blur = Math.min(25, projection.blur * px / 3);
    ctx.filter = `blur(${blur}px)`;
    ctx.globalAlpha = Math.max(0.22, 1 / (1 + projection.blur * 0.15));
    ctx.strokeStyle = '#273e29'; ctx.fillStyle = '#273e29';
    ctx.lineWidth = Math.max(2.5, width * .025);
    const x = width / 2, y0 = height / 2, tip = y0 - projection.centre * px;
    const head = Math.min(11, Math.abs(tip - y0) * .45);
    const direction = tip > y0 ? 1 : -1;
    ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, tip); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, tip + direction * 2); ctx.lineTo(x - head * .65, tip - direction * head); ctx.lineTo(x + head * .65, tip - direction * head); ctx.closePath(); ctx.fill();
  } else {
    ctx.filter = 'blur(14px)'; ctx.fillStyle = '#e5f3b988';
    ctx.beginPath(); ctx.ellipse(width / 2, height / 2, width / 4, height / 2, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

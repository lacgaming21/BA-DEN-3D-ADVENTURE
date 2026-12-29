import type { RestTrailerFrame } from '../world/restTrailerTimeline';

interface SparkParticle {
  x: number;
  y: number;
  vy: number;
  vx: number;
  size: number;
  alpha: number;
  phase: number;
}

export function createSparkPool(count = 24): SparkParticle[] {
  const out: SparkParticle[] = [];
  for (let i = 0; i < count; i += 1) {
    out.push({
      x: ((i * 19) % 100) / 100 - 0.5,
      y: ((i * 31) % 100) / 100,
      vy: 0.25 + (i % 5) * 0.08,
      vx: Math.sin(i * 1.7) * 0.08,
      size: 2 + (i % 3) * 1.2,
      alpha: 0.45 + (i % 4) * 0.14,
      phase: i * 0.9,
    });
  }
  return out;
}

export function stepSparkPool(pool: SparkParticle[], dt: number, paused: boolean): void {
  if (paused) return;
  const c = Math.max(0, Math.min(0.05, dt));
  for (let i = 0; i < pool.length; i += 1) {
    const s = pool[i];
    s.y += s.vy * c;
    s.x += s.vx * c;
    if (s.y > 1) {
      s.y = 0;
      s.x = ((i * 19 + s.phase * 13) % 100) / 100 - 0.5;
    }
  }
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function lerpHex(a: string, b: string, t: number): string {
  const ah = parseInt(a.slice(1), 16);
  const bh = parseInt(b.slice(1), 16);
  const r = Math.round(lerpNum((ah >> 16) & 255, (bh >> 16) & 255, t));
  const g = Math.round(lerpNum((ah >> 8) & 255, (bh >> 8) & 255, t));
  const bl = Math.round(lerpNum(ah & 255, bh & 255, t));
  return `rgb(${r},${g},${bl})`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawSmoothCloud(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  ctx.beginPath();
  ctx.moveTo(cx + 50 * s, cy);
  ctx.ellipse(cx, cy, 50 * s, 16 * s, 0, 0, Math.PI * 2);
  ctx.moveTo(cx - 25 * s + 30 * s, cy + 5 * s);
  ctx.ellipse(cx - 25 * s, cy + 5 * s, 30 * s, 12 * s, 0, 0, Math.PI * 2);
  ctx.moveTo(cx + 26 * s + 34 * s, cy + 6 * s);
  ctx.ellipse(cx + 26 * s, cy + 6 * s, 34 * s, 13 * s, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawNuiBaDenBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  horizonY: number,
  nightAlpha: number,
  dawnAlpha: number,
) {
  const peakX = w * 0.52;
  const peakH = Math.min(horizonY * 0.68, w * 0.2);
  const baseHalf = w * 0.34;
  const colorTop = nightAlpha > 0.5
    ? lerpHex('#192c2e', '#3c4c57', dawnAlpha)
    : lerpHex('#3d664f', '#547858', dawnAlpha);
  const colorBot = nightAlpha > 0.5
    ? lerpHex('#21362d', '#5c6b53', dawnAlpha)
    : lerpHex('#668c64', '#86a273', dawnAlpha);

  const grad = ctx.createLinearGradient(peakX, horizonY - peakH, peakX, horizonY);
  grad.addColorStop(0, colorTop);
  grad.addColorStop(1, colorBot);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(peakX - baseHalf, horizonY);
  ctx.quadraticCurveTo(peakX - baseHalf * 0.42, horizonY - peakH * 0.55, peakX - w * 0.02, horizonY - peakH);
  ctx.quadraticCurveTo(peakX + w * 0.02, horizonY - peakH * 1.04, peakX + w * 0.05, horizonY - peakH * 0.9);
  ctx.quadraticCurveTo(peakX + baseHalf * 0.42, horizonY - peakH * 0.48, peakX + baseHalf, horizonY);
  ctx.closePath();
  ctx.fill();
}

export function renderHammockTrailerCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  frame: RestTrailerFrame,
  sparks: readonly SparkParticle[],
  time: number,
): void {
  ctx.clearRect(0, 0, w, h);

  // Midday bright sky -> warm golden afternoon
  const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.66);
  skyGrad.addColorStop(0, lerpHex('#4f9bd1', '#3b73a5', frame.skyProgress));
  skyGrad.addColorStop(0.6, lerpHex('#a8d6e6', '#d6cfa3', frame.skyProgress));
  skyGrad.addColorStop(1, lerpHex('#eef4d6', '#f7c980', frame.skyProgress));
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  // Moving afternoon sun
  const sunX = w * lerpNum(0.32, 0.72, frame.skyProgress);
  const sunY = h * lerpNum(0.18, 0.34, frame.skyProgress);
  const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, w * 0.16);
  glow.addColorStop(0, 'rgba(255,248,205,0.95)');
  glow.addColorStop(0.35, 'rgba(255,220,130,0.38)');
  glow.addColorStop(1, 'rgba(255,220,130,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(sunX, sunY, w * 0.16, 0, Math.PI * 2);
  ctx.fill();

  // Soft clouds
  ctx.fillStyle = 'rgba(255, 252, 240, 0.6)';
  for (let c = 0; c < 3; c += 1) {
    const cx = ((w * (0.2 + c * 0.32) + time * (6 + c * 2)) % (w + 220)) - 110;
    const cy = h * (0.16 + (c % 2) * 0.08);
    drawSmoothCloud(ctx, cx, cy, Math.max(0.7, w / 1280));
  }

  const horizonY = h * 0.56;
  drawNuiBaDenBackdrop(ctx, w, horizonY, 0, frame.skyProgress * 0.6);

  // Hồ Thủy Dương shimmering lake
  const lakeGrad = ctx.createLinearGradient(0, horizonY, 0, h * 0.74);
  lakeGrad.addColorStop(0, lerpHex('#4e9eb0', '#3d7d8f', frame.skyProgress));
  lakeGrad.addColorStop(1, lerpHex('#2b6b78', '#255563', frame.skyProgress));
  ctx.fillStyle = lakeGrad;
  ctx.fillRect(0, horizonY, w, h * 0.18);

  // Gentle golden water ripples
  ctx.fillStyle = 'rgba(255, 240, 185, 0.25)';
  for (let r = 0; r < 10; r += 1) {
    const rx = ((w * (r * 0.11 + 0.05) + Math.sin(time * 1.1 + r) * 18) % w + w) % w;
    const ry = horizonY + 14 + (r % 5) * 18;
    ctx.fillRect(rx, ry, 44 + (r % 3) * 18, 2.5);
  }

  // Lakeside grass terrace
  const groundY = h * 0.72;
  ctx.fillStyle = '#3f683a';
  ctx.fillRect(0, groundY, w, h - groundY);
  ctx.fillStyle = '#57824a';
  ctx.fillRect(0, groundY, w, 12);

  // Bamboo Hut + Thatch Roof framing the hammock
  const scale = Math.max(0.68, Math.min(1.25, w / 1200));
  const cx = w * 0.5;
  ctx.save();
  ctx.translate(cx, groundY + 18 * scale);
  ctx.scale(scale, scale);

  // Bamboo posts
  ctx.fillStyle = '#6f5131';
  ctx.fillRect(-195, -205, 16, 205);
  ctx.fillRect(179, -205, 16, 205);
  ctx.fillStyle = '#8b6840';
  ctx.fillRect(-202, -210, 404, 14);

  // Thatch roof
  ctx.fillStyle = '#99743a';
  ctx.beginPath();
  ctx.moveTo(-245, -198);
  ctx.lineTo(0, -278);
  ctx.lineTo(245, -198);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#d4b26a';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Cafe Võng signboard
  drawRoundedRect(ctx, -110, -242, 220, 32, 6);
  ctx.fillStyle = '#19311e';
  ctx.fill();
  ctx.strokeStyle = '#eed796';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#f8e6b4';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CAFE VÕNG NGHỈ TRƯA', 0, -221);

  // Swaying Hammock slung between the two posts
  const swingY = Math.sin(frame.hammockSwingAngle * 4) * 14;
  ctx.strokeStyle = '#d4c39d';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-179, -112);
  ctx.quadraticCurveTo(0, -18 + swingY, 179, -112);
  ctx.stroke();

  // Woven hammock cloth
  ctx.fillStyle = '#d98456';
  ctx.beginPath();
  ctx.moveTo(-125, -92 + swingY * 0.35);
  ctx.quadraticCurveTo(0, -20 + swingY, 125, -92 + swingY * 0.35);
  ctx.quadraticCurveTo(0, -52 + swingY, -125, -92 + swingY * 0.35);
  ctx.closePath();
  ctx.fill();

  // Sleeping player resting peacefully inside the hammock
  ctx.save();
  ctx.translate(0, -64 + swingY * 0.72);
  ctx.rotate(frame.hammockSwingAngle * 0.2);
  // Head & nón lá tilted over face
  ctx.fillStyle = '#f1cca8';
  ctx.beginPath();
  ctx.arc(-48, -12, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#eed796';
  ctx.beginPath();
  ctx.moveTo(-76, -12);
  ctx.lineTo(-42, -38);
  ctx.lineTo(-14, -10);
  ctx.closePath();
  ctx.fill();
  // Torso resting
  drawRoundedRect(ctx, -34, -14, 72, 26, 10);
  ctx.fillStyle = '#4f8f5b';
  ctx.fill();
  // Legs tucked comfortably
  drawRoundedRect(ctx, 32, -8, 52, 18, 8);
  ctx.fillStyle = '#25352d';
  ctx.fill();
  ctx.restore();

  // Floating "Zzz" drift cues during deep nap
  if (frame.actIndex >= 1) {
    ctx.fillStyle = 'rgba(255, 245, 200, 0.85)';
    ctx.font = 'bold 20px sans-serif';
    for (let z = 0; z < 3; z += 1) {
      const zt = (time * 0.55 + z * 0.33) % 1;
      ctx.globalAlpha = (1 - zt) * 0.85;
      ctx.fillText('z', -36 + zt * 36 + Math.sin(time * 2 + z) * 6, -110 - zt * 72);
    }
    ctx.globalAlpha = 1;
  }

  // Iced tea cup on small bamboo table beside hammock
  ctx.fillStyle = '#6d4c2d';
  ctx.fillRect(102, -36, 46, 8);
  ctx.fillRect(122, -28, 6, 28);
  ctx.fillStyle = '#fde047';
  ctx.fillRect(118, -50, 14, 14);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(118, -50, 14, 14);

  ctx.restore();

  // Soft warm dust motes drifting in sunbeam
  ctx.fillStyle = '#ffedb0';
  for (let i = 0; i < sparks.length; i += 1) {
    const s = sparks[i];
    ctx.globalAlpha = s.alpha * 0.45;
    ctx.beginPath();
    ctx.arc(w * (0.5 + s.x), h * (0.68 - s.y * 0.55), s.size * 0.85, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  if (frame.fadeOutAlpha > 0.01) {
    ctx.fillStyle = `rgba(248, 232, 185, ${frame.fadeOutAlpha * 0.85})`;
    ctx.fillRect(0, 0, w, h);
  }
}

export function renderCampfireTrailerCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  frame: RestTrailerFrame,
  sparks: readonly SparkParticle[],
  time: number,
): void {
  ctx.clearRect(0, 0, w, h);

  // Sky: Sunset -> Starry Deep Night -> Golden Dawn
  const topColor = frame.dawnAlpha > 0.1
    ? lerpHex('#0e1a2b', '#4d6f94', frame.dawnAlpha)
    : lerpHex('#6b4d63', '#0a1426', frame.nightAlpha);
  const midColor = frame.dawnAlpha > 0.1
    ? lerpHex('#1e324a', '#c98e75', frame.dawnAlpha)
    : lerpHex('#d17c54', '#162840', frame.nightAlpha);
  const botColor = frame.dawnAlpha > 0.1
    ? lerpHex('#2b3b45', '#f7ca7c', frame.dawnAlpha)
    : lerpHex('#f0b56d', '#243440', frame.nightAlpha);

  const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.65);
  skyGrad.addColorStop(0, topColor);
  skyGrad.addColorStop(0.58, midColor);
  skyGrad.addColorStop(1, botColor);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  // Twinkling stars during night
  const starVis = Math.max(0, frame.nightAlpha - frame.dawnAlpha * 1.15);
  if (starVis > 0.05) {
    ctx.fillStyle = '#fff9de';
    for (let i = 0; i < 48; i += 1) {
      const sx = ((i * 97 + 13) % 100) / 100 * w;
      const sy = ((i * 43 + 7) % 52) / 100 * h;
      const twinkle = 0.55 + Math.sin(time * 2.4 + i) * 0.45;
      ctx.globalAlpha = starVis * twinkle;
      ctx.fillRect(sx, sy, i % 4 === 0 ? 2.8 : 1.7, i % 4 === 0 ? 2.8 : 1.7);
    }
    ctx.globalAlpha = 1;

    // Crescent Moon
    const mx = w * 0.78;
    const my = h * 0.2;
    ctx.globalAlpha = starVis * 0.92;
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.arc(mx, my, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = topColor;
    ctx.beginPath();
    ctx.arc(mx + 9, my - 5, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Dawn Sun peeking over Núi Bà Đen
  if (frame.dawnAlpha > 0.08) {
    const sx = w * 0.52;
    const sy = h * lerpNum(0.62, 0.34, frame.dawnAlpha);
    const sg = ctx.createRadialGradient(sx, sy, 8, sx, sy, w * 0.19);
    sg.addColorStop(0, `rgba(255,244,185,${frame.dawnAlpha * 0.95})`);
    sg.addColorStop(1, 'rgba(255,200,110,0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(sx, sy, w * 0.19, 0, Math.PI * 2);
    ctx.fill();
  }

  const horizonY = h * 0.58;
  drawNuiBaDenBackdrop(ctx, w, horizonY, frame.nightAlpha, frame.dawnAlpha);

  // Open Flat Meadow Clearing
  const groundGrad = ctx.createLinearGradient(0, horizonY, 0, h);
  groundGrad.addColorStop(0, frame.nightAlpha > 0.5 ? '#1c3322' : '#3d6338');
  groundGrad.addColorStop(1, frame.nightAlpha > 0.5 ? '#111f15' : '#264024');
  ctx.fillStyle = groundGrad;
  ctx.fillRect(0, horizonY, w, h - horizonY);

  const scale = Math.max(0.68, Math.min(1.22, w / 1200));
  const fireX = w * 0.5;
  const fireY = h * 0.69;

  // Warm radial firelight pool on the grass
  const lightRadius = (180 + frame.seats.length * 16) * scale * (0.9 + frame.campfireIntensity * 0.25);
  const fireGlow = ctx.createRadialGradient(fireX, fireY, 10, fireX, fireY, lightRadius);
  fireGlow.addColorStop(0, `rgba(255, 168, 68, ${0.46 * frame.campfireIntensity})`);
  fireGlow.addColorStop(0.5, `rgba(255, 112, 36, ${0.18 * frame.campfireIntensity})`);
  fireGlow.addColorStop(1, 'rgba(255, 100, 20, 0)');
  ctx.fillStyle = fireGlow;
  ctx.beginPath();
  ctx.arc(fireX, fireY, lightRadius, 0, Math.PI * 2);
  ctx.fill();

  // Two A-frame tents flanking the clearing (scale visibly with group size!)
  const drawTent = (tx: number, ty: number, color: string) => {
    ctx.save();
    ctx.translate(tx, ty);
    ctx.scale(scale, scale);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-66, 0);
    ctx.lineTo(0, -82);
    ctx.lineTo(66, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#1f2920';
    ctx.beginPath();
    ctx.moveTo(-22, 0);
    ctx.lineTo(0, -54);
    ctx.lineTo(22, 0);
    ctx.closePath();
    ctx.fill();
    // Warm tent glow peeking inside
    ctx.fillStyle = `rgba(255, 204, 102, ${0.45 + frame.nightAlpha * 0.4})`;
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.lineTo(0, -40);
    ctx.lineTo(14, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  drawTent(w * 0.24, fireY - 22 * scale, '#ccb389');
  if (frame.seats.length >= 2) {
    drawTent(w * 0.76, fireY - 22 * scale, '#457057');
  }

  // Dynamic Campfire Gathering Participants (1..8 players!)
  for (let i = 0; i < frame.seats.length; i += 1) {
    const seat = frame.seats[i];
    const px = fireX + seat.xOffsetNorm * w;
    const py = fireY - 8 * scale + seat.yOffsetNorm * h;
    const pScale = scale * (frame.seats.length >= 6 ? 0.9 : 1.05);

    ctx.save();
    ctx.translate(px, py);
    ctx.scale(pScale, pScale);

    // Log stool
    ctx.fillStyle = '#5c3f26';
    drawRoundedRect(ctx, -18, -6, 36, 12, 5);
    ctx.fill();

    // Torso
    ctx.fillStyle = seat.participant.color;
    drawRoundedRect(ctx, -10, -44, 20, 32, 6);
    ctx.fill();

    // Friendly waving arm during gathering
    ctx.strokeStyle = seat.participant.color;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(seat.xOffsetNorm > 0 ? -9 : 9, -36);
    ctx.lineTo(
      (seat.xOffsetNorm > 0 ? -18 : 18),
      -42 + seat.waveAmount * 10,
    );
    ctx.stroke();

    // Head
    ctx.fillStyle = '#f2cca8';
    ctx.beginPath();
    ctx.arc(0, -54, 9.5, 0, Math.PI * 2);
    ctx.fill();

    // Hair / Scout Hat
    ctx.fillStyle = seat.participant.isPlayer ? '#eed796' : '#2d241c';
    ctx.beginPath();
    ctx.arc(0, -57, 9.8, Math.PI, 0);
    ctx.fill();

    // Name tag pill
    ctx.fillStyle = 'rgba(12, 20, 14, 0.82)';
    drawRoundedRect(ctx, -38, -86, 76, 16, 4);
    ctx.fill();
    ctx.fillStyle = seat.participant.isPlayer ? '#f7e5b2' : '#d8e5d5';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(seat.participant.name.slice(0, 12), 0, -75);

    // Speech bubble when talking/singing around the campfire
    if (seat.speaking && seat.speechText) {
      const tw = Math.max(96, seat.speechText.length * 6.2 + 16);
      drawRoundedRect(ctx, -tw / 2, -118, tw, 24, 8);
      ctx.fillStyle = 'rgba(255, 248, 224, 0.94)';
      ctx.fill();
      ctx.fillStyle = '#1d2d1e';
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText(seat.speechText, 0, -102);
    }

    ctx.restore();
  }

  // Stone Ring + Crackling Campfire Centerpiece
  ctx.save();
  ctx.translate(fireX, fireY + 8 * scale);
  ctx.scale(scale, scale);

  // Stones
  ctx.fillStyle = '#6c726d';
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * 32, Math.sin(a) * 9, 9, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Firewood logs
  ctx.strokeStyle = '#5c3b20';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-24, 2);
  ctx.lineTo(24, -10);
  ctx.moveTo(24, 2);
  ctx.lineTo(-24, -10);
  ctx.stroke();

  // Animated flames
  const flick = 0.9 + Math.sin(time * 13) * 0.14;
  ctx.fillStyle = '#f97316';
  ctx.beginPath();
  ctx.moveTo(-22, -4);
  ctx.quadraticCurveTo(-8, -74 * flick, 0, -82 * flick);
  ctx.quadraticCurveTo(10, -70 * flick, 22, -4);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.moveTo(-12, -4);
  ctx.quadraticCurveTo(0, -52 * flick, 12, -4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Rising campfire embers
  ctx.fillStyle = '#fdba74';
  for (let i = 0; i < sparks.length; i += 1) {
    const s = sparks[i];
    ctx.globalAlpha = (1 - s.y) * s.alpha * frame.campfireIntensity;
    ctx.beginPath();
    ctx.arc(
      fireX + s.x * 160 * scale + Math.sin(time * 3 + s.phase) * 14,
      fireY - s.y * 230 * scale,
      s.size * scale,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  if (frame.fadeOutAlpha > 0.01) {
    ctx.fillStyle = `rgba(248, 234, 192, ${frame.fadeOutAlpha * 0.88})`;
    ctx.fillRect(0, 0, w, h);
  }
}

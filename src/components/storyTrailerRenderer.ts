import type { StoryTrailerFrame, TrailerPassengerFrameState } from '../world/storyTrailerTimeline';

interface LeafParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vrot: number;
  color: string;
}

export function createTrailerLeafPool(count = 26): LeafParticle[] {
  const palette = ['#e6c76c', '#9ec77c', '#d9a452', '#75a864'];
  const leaves: LeafParticle[] = [];
  for (let i = 0; i < count; i++) {
    leaves.push({
      x: ((i * 73) % 100) / 100,
      y: ((i * 37) % 100) / 100,
      vx: -0.015 - (i % 5) * 0.006,
      vy: 0.028 + (i % 4) * 0.009,
      size: 4 + (i % 4) * 1.4,
      rot: i * 0.7,
      vrot: (i % 2 === 0 ? 1 : -1) * (0.9 + (i % 3) * 0.4),
      color: palette[i % palette.length],
    });
  }
  return leaves;
}

export function stepTrailerLeaves(leaves: LeafParticle[], dt: number, paused: boolean) {
  if (paused) return;
  const clamped = Math.max(0, Math.min(0.05, dt));
  for (let i = 0; i < leaves.length; i++) {
    const lf = leaves[i];
    lf.x += lf.vx * clamped;
    lf.y += lf.vy * clamped;
    lf.rot += lf.vrot * clamped;
    if (lf.y > 1.08) {
      lf.y = -0.06;
      lf.x = ((lf.x + 1.37) % 1.08);
    }
    if (lf.x < -0.08) {
      lf.x = 1.06;
    }
  }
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

function lerpChannel(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * Math.max(0, Math.min(1, t)));
}

function lerpHex(a: string, b: string, t: number): string {
  const ah = parseInt(a.slice(1), 16);
  const bh = parseInt(b.slice(1), 16);
  const r = lerpChannel((ah >> 16) & 255, (bh >> 16) & 255, t);
  const g = lerpChannel((ah >> 8) & 255, (bh >> 8) & 255, t);
  const bl = lerpChannel(ah & 255, bh & 255, t);
  return `rgb(${r},${g},${bl})`;
}

function drawMountainSilhouette(
  ctx: CanvasRenderingContext2D,
  w: number,
  horizonY: number,
  scale: number,
  parallaxX: number,
  showCableCars: boolean,
  time: number,
) {
  // Distant hazy ridge
  ctx.fillStyle = 'rgba(72, 102, 86, 0.36)';
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  const ridgeShift = (parallaxX * 0.06) % w;
  for (let x = -w * 0.1; x <= w * 1.15; x += w * 0.08) {
    const nx = (x + ridgeShift) * 0.004;
    const h = 42 + Math.sin(nx) * 18 + Math.cos(nx * 2.1) * 12;
    ctx.lineTo(x, horizonY - h * scale * 0.72);
  }
  ctx.lineTo(w, horizonY);
  ctx.closePath();
  ctx.fill();

  // Iconic Núi Bà Đen 986m cone silhouette
  const peakX = w * 0.56 - (parallaxX * 0.04) % (w * 0.18);
  const peakH = Math.min(horizonY * 0.74, w * 0.21 * scale);
  const baseHalf = w * 0.29 * scale;

  const mtGrad = ctx.createLinearGradient(peakX, horizonY - peakH, peakX, horizonY);
  mtGrad.addColorStop(0, '#365845');
  mtGrad.addColorStop(0.55, '#466a50');
  mtGrad.addColorStop(1, '#688563');
  ctx.fillStyle = mtGrad;
  ctx.beginPath();
  ctx.moveTo(peakX - baseHalf, horizonY);
  ctx.quadraticCurveTo(peakX - baseHalf * 0.42, horizonY - peakH * 0.56, peakX - w * 0.025, horizonY - peakH);
  ctx.quadraticCurveTo(peakX + w * 0.015, horizonY - peakH * 1.05, peakX + w * 0.045, horizonY - peakH * 0.92);
  ctx.quadraticCurveTo(peakX + baseHalf * 0.42, horizonY - peakH * 0.48, peakX + baseHalf, horizonY);
  ctx.closePath();
  ctx.fill();

  // Sunlit rim highlight on peak
  ctx.fillStyle = 'rgba(247, 224, 158, 0.2)';
  ctx.beginPath();
  ctx.moveTo(peakX + w * 0.012, horizonY - peakH);
  ctx.quadraticCurveTo(peakX + baseHalf * 0.34, horizonY - peakH * 0.52, peakX + baseHalf * 0.72, horizonY - peakH * 0.18);
  ctx.lineTo(peakX + w * 0.08, horizonY - peakH * 0.32);
  ctx.closePath();
  ctx.fill();

  // Subtle Pagoda & summit spire silhouette
  const pagodaX = peakX + baseHalf * 0.24;
  const pagodaY = horizonY - peakH * 0.46;
  ctx.fillStyle = '#c88e50';
  ctx.fillRect(pagodaX - 6, pagodaY - 7, 12, 8);
  ctx.beginPath();
  ctx.moveTo(pagodaX - 10, pagodaY - 7);
  ctx.lineTo(pagodaX, pagodaY - 14);
  ctx.lineTo(pagodaX + 10, pagodaY - 7);
  ctx.closePath();
  ctx.fill();

  if (showCableCars) {
    const x1 = peakX - baseHalf * 0.52;
    const y1 = horizonY - 12;
    const x2 = peakX - w * 0.01;
    const y2 = horizonY - peakH * 0.94;
    ctx.strokeStyle = 'rgba(30, 44, 34, 0.52)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    for (let c = 0; c < 3; c++) {
      const ct = (time * 0.08 + c / 3) % 1;
      const cx = x1 + (x2 - x1) * ct;
      const cy = y1 + (y2 - y1) * ct;
      ctx.fillStyle = c % 2 === 0 ? '#e3b549' : '#d96b52';
      ctx.fillRect(cx - 4, cy + 2, 8, 5.5);
    }
  }
}

function drawTree(ctx: CanvasRenderingContext2D, x: number, groundY: number, scale: number, sway: number) {
  ctx.save();
  ctx.translate(x, groundY);
  ctx.fillStyle = '#5a4634';
  ctx.fillRect(-3.5 * scale, -28 * scale, 7 * scale, 28 * scale);

  ctx.translate(sway * 3 * scale, -34 * scale);
  ctx.fillStyle = '#2d5738';
  ctx.beginPath();
  ctx.arc(0, 0, 22 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3f7349';
  ctx.beginPath();
  ctx.arc(-9 * scale, 3 * scale, 15 * scale, 0, Math.PI * 2);
  ctx.arc(10 * scale, 4 * scale, 14 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(182, 219, 134, 0.25)';
  ctx.beginPath();
  ctx.arc(-5 * scale, -8 * scale, 11 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBusStopShelter(ctx: CanvasRenderingContext2D, x: number, groundY: number, scale: number) {
  ctx.save();
  ctx.translate(x, groundY);
  ctx.scale(scale, scale);

  // Back glass panel
  ctx.fillStyle = 'rgba(188, 222, 218, 0.28)';
  ctx.fillRect(-75, -72, 128, 46);
  ctx.strokeStyle = '#384c3d';
  ctx.lineWidth = 3;
  ctx.strokeRect(-75, -72, 128, 46);

  // Support poles
  ctx.fillStyle = '#2d3f32';
  ctx.fillRect(-78, -80, 7, 80);
  ctx.fillRect(50, -80, 7, 80);

  // Roof awning
  ctx.fillStyle = '#24462c';
  drawRoundedRect(ctx, -88, -94, 156, 16, 4);
  ctx.fill();
  ctx.fillStyle = '#eed796';
  ctx.fillRect(-82, -80, 144, 4);

  // Bench
  ctx.fillStyle = '#8b633c';
  ctx.fillRect(-62, -26, 98, 7);
  ctx.fillStyle = '#323e34';
  ctx.fillRect(-56, -19, 5, 19);
  ctx.fillRect(26, -19, 5, 19);

  // Route sign pole
  ctx.fillStyle = '#2c3d30';
  ctx.fillRect(72, -102, 5, 102);
  drawRoundedRect(ctx, 50, -132, 50, 32, 5);
  ctx.fillStyle = '#1e3e27';
  ctx.fill();
  ctx.strokeStyle = '#eed796';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#f7e5b2';
  ctx.font = 'bold 9px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('XE BUÝT', 75, -118);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 8px sans-serif';
  ctx.fillText('BÀ ĐEN', 75, -107);

  ctx.restore();
}

function drawTouristBus(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  groundY: number,
  scale: number,
  doorOpen: number,
  wheelAngle: number,
  bobOffset: number,
  boardedCount: number,
  showHeadlights: boolean,
) {
  ctx.save();
  ctx.translate(centerX, groundY + bobOffset);
  ctx.scale(scale, scale);

  const busW = 310;
  const busH = 112;
  const left = -busW / 2;
  const top = -busH - 18;

  // Ground shadow
  ctx.fillStyle = 'rgba(10, 18, 12, 0.34)';
  ctx.beginPath();
  ctx.ellipse(0, 3, busW * 0.49, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Lower body (forest green) & upper cream shell
  ctx.fillStyle = '#f4edd8';
  drawRoundedRect(ctx, left, top, busW, busH, 16);
  ctx.fill();

  ctx.fillStyle = '#1f5232';
  drawRoundedRect(ctx, left, top + 56, busW, busH - 56, 12);
  ctx.fill();
  ctx.fillRect(left, top + 56, busW, 18);

  // Gold Tay Ninh accent stripe
  ctx.fillStyle = '#e3b549';
  ctx.fillRect(left + 4, top + 62, busW - 8, 7);

  // Side windows + silhouettes of boarded passengers
  const winCount = 5;
  for (let i = 0; i < winCount; i++) {
    const wx = left + 18 + i * 44;
    const wy = top + 18;
    ctx.fillStyle = '#20383a';
    drawRoundedRect(ctx, wx, wy, 36, 36, 5);
    ctx.fill();

    // Window reflection diagonal
    ctx.fillStyle = 'rgba(255, 248, 224, 0.14)';
    ctx.beginPath();
    ctx.moveTo(wx + 4, wy + 34);
    ctx.lineTo(wx + 20, wy + 2);
    ctx.lineTo(wx + 28, wy + 2);
    ctx.lineTo(wx + 12, wy + 34);
    ctx.closePath();
    ctx.fill();

    // Passenger silhouette inside window if boarded
    if (i < boardedCount) {
      ctx.fillStyle = 'rgba(24, 34, 28, 0.78)';
      ctx.beginPath();
      ctx.arc(wx + 18, wy + 16, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(wx + 18, wy + 33, 10, Math.PI, 0);
      ctx.fill();
    }
  }

  // Front windshield
  ctx.fillStyle = '#264446';
  drawRoundedRect(ctx, left + busW - 40, top + 18, 36, 42, 7);
  ctx.fill();
  ctx.fillStyle = 'rgba(250, 232, 185, 0.22)';
  ctx.beginPath();
  ctx.moveTo(left + busW - 36, top + 56);
  ctx.lineTo(left + busW - 18, top + 20);
  ctx.lineTo(left + busW - 10, top + 20);
  ctx.lineTo(left + busW - 28, top + 56);
  ctx.closePath();
  ctx.fill();

  // Destination LED sign
  ctx.fillStyle = '#122015';
  drawRoundedRect(ctx, left + busW - 118, top + 5, 102, 11, 3);
  ctx.fill();
  ctx.fillStyle = '#f8df8a';
  ctx.font = 'bold 8px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('NÚI BÀ ĐEN EXPRESS', left + busW - 67, top + 13.5);

  // Bus Door (animated sliding open)
  const doorX = left + 236;
  const doorY = top + 30;
  const doorW = 30;
  const doorH = 78;
  // Warm interior behind door
  ctx.fillStyle = '#e6c57a';
  drawRoundedRect(ctx, doorX, doorY, doorW, doorH, 4);
  ctx.fill();
  // Door steps
  ctx.fillStyle = '#474337';
  ctx.fillRect(doorX + 2, doorY + doorH - 18, doorW - 4, 6);
  ctx.fillRect(doorX + 2, doorY + doorH - 9, doorW - 4, 6);

  // Folding panels
  const panelW = (doorW / 2) * (1 - doorOpen * 0.86);
  ctx.fillStyle = '#2c613e';
  ctx.fillRect(doorX, doorY, panelW, doorH);
  ctx.fillRect(doorX + doorW - panelW, doorY, panelW, doorH);
  ctx.strokeStyle = '#16301f';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(doorX, doorY, doorW, doorH);

  // Side livery label
  ctx.fillStyle = '#f8f2df';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('DU LỊCH TÂY NINH', left + 22, top + 88);

  // Tail light & Headlight
  ctx.fillStyle = '#d9534f';
  ctx.fillRect(left + 2, top + 82, 6, 14);

  ctx.fillStyle = '#fff5c2';
  ctx.beginPath();
  ctx.arc(left + busW - 3, top + 90, 6, 0, Math.PI * 2);
  ctx.fill();

  if (showHeadlights) {
    const beam = ctx.createLinearGradient(left + busW, top + 90, left + busW + 115, top + 90);
    beam.addColorStop(0, 'rgba(255, 244, 190, 0.34)');
    beam.addColorStop(1, 'rgba(255, 244, 190, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(left + busW, top + 84);
    ctx.lineTo(left + busW + 115, top + 66);
    ctx.lineTo(left + busW + 115, top + 118);
    ctx.lineTo(left + busW, top + 96);
    ctx.closePath();
    ctx.fill();
  }

  // Wheels
  const drawWheel = (wx: number) => {
    ctx.save();
    ctx.translate(wx, -18);
    ctx.fillStyle = '#1c201e';
    ctx.beginPath();
    ctx.arc(0, 0, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#cfd5cf';
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(wheelAngle);
    ctx.strokeStyle = '#333b35';
    ctx.lineWidth = 2;
    for (let s = 0; s < 4; s++) {
      const a = (s * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * -9, Math.sin(a) * -9);
      ctx.lineTo(Math.cos(a) * 9, Math.sin(a) * 9);
      ctx.stroke();
    }
    ctx.restore();
  };
  drawWheel(left + 72);
  drawWheel(left + busW - 62);

  ctx.restore();
}

function drawTicketBoothAndGate(
  ctx: CanvasRenderingContext2D,
  boothX: number,
  groundY: number,
  scale: number,
  barrierOpen: number,
  ticketStamped: boolean,
  ticketHandProgress: number,
  awaitingPlayerTicket: boolean,
) {
  ctx.save();
  ctx.translate(boothX, groundY);
  ctx.scale(scale, scale);

  // Welcome Archway behind gate
  const archX = 112;
  ctx.fillStyle = '#6f2e24';
  ctx.fillRect(archX - 58, -155, 14, 155);
  ctx.fillRect(archX + 44, -155, 14, 155);
  ctx.fillStyle = '#9c3e2e';
  drawRoundedRect(ctx, archX - 78, -172, 156, 26, 6);
  ctx.fill();
  ctx.fillStyle = '#eed796';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('KDL NÚI BÀ ĐEN', archX, -155);

  // Ticket Booth Building
  ctx.fillStyle = '#f2e8cf';
  drawRoundedRect(ctx, -46, -112, 92, 112, 6);
  ctx.fill();

  // Base wainscoting
  ctx.fillStyle = '#244f32';
  ctx.fillRect(-46, -42, 92, 42);
  ctx.fillStyle = '#eed796';
  ctx.fillRect(-46, -45, 92, 4);

  // Curved heritage roof
  ctx.fillStyle = '#8b3227';
  ctx.beginPath();
  ctx.moveTo(-64, -108);
  ctx.quadraticCurveTo(0, -142, 64, -108);
  ctx.lineTo(54, -100);
  ctx.lineTo(-54, -100);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#e6c574';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Window + Staff member inside
  ctx.fillStyle = '#263f3f';
  drawRoundedRect(ctx, -34, -90, 68, 38, 4);
  ctx.fill();

  // Staff silhouette
  ctx.fillStyle = '#1f6e49';
  ctx.beginPath();
  ctx.arc(4, -56, 15, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#f0cba6';
  ctx.beginPath();
  ctx.arc(4, -71, 8, 0, Math.PI * 2);
  ctx.fill();
  // Staff cap
  ctx.fillStyle = '#163f2a';
  ctx.beginPath();
  ctx.arc(4, -76, 8.5, Math.PI, 0);
  ctx.fill();

  // Window counter shelf
  ctx.fillStyle = '#c8ab79';
  ctx.fillRect(-40, -52, 80, 7);

  // Booth header sign
  ctx.fillStyle = '#122416';
  drawRoundedRect(ctx, -40, -107, 80, 14, 3);
  ctx.fill();
  ctx.fillStyle = ticketStamped ? '#86efac' : awaitingPlayerTicket ? '#f7e5b2' : '#d7e2d5';
  ctx.font = 'bold 8.5px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(ticketStamped ? 'VÉ HỢP LỆ ✓' : 'PHÒNG SOÁT VÉ', 0, -97.5);

  // Animated golden ticket sliding into booth window
  if (ticketHandProgress > 0 && ticketHandProgress < 1) {
    const tx = -42 + ticketHandProgress * 34;
    const ty = -62 - Math.sin(ticketHandProgress * Math.PI) * 8;
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(-0.2 + ticketHandProgress * 0.2);
    ctx.fillStyle = '#f3d47d';
    ctx.fillRect(-10, -6, 20, 12);
    ctx.strokeStyle = '#996c1f';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(-10, -6, 20, 12);
    ctx.restore();
  }

  // Green stamp pop feedback
  if (ticketStamped) {
    ctx.fillStyle = 'rgba(134, 239, 172, 0.28)';
    ctx.beginPath();
    ctx.arc(0, -66, 22, 0, Math.PI * 2);
    ctx.fill();
  }

  // Barrier Gate Pillar + Striped Arm
  const postX = 68;
  ctx.fillStyle = '#333f36';
  drawRoundedRect(ctx, postX - 8, -48, 16, 48, 4);
  ctx.fill();

  ctx.save();
  ctx.translate(postX, -38);
  const armAngle = -barrierOpen * (Math.PI * 0.44);
  ctx.rotate(armAngle);
  for (let s = 0; s < 6; s++) {
    ctx.fillStyle = s % 2 === 0 ? '#e35547' : '#f7f4eb';
    ctx.fillRect(s * 14, -4, 14, 8);
  }
  ctx.restore();

  ctx.restore();
}

function drawPassenger(
  ctx: CanvasRenderingContext2D,
  p: TrailerPassengerFrameState,
  w: number,
  groundY: number,
  scale: number,
) {
  if (p.opacity <= 0.02) return;
  const x = p.xNorm * w;
  const bob = p.walking ? Math.abs(Math.sin(p.walkPhase)) * 3.5 * scale : 0;
  const y = groundY - p.stepLift * 24 * scale - bob;
  const legSwing = p.walking ? Math.sin(p.walkPhase) * 7 * scale : 0;

  ctx.save();
  ctx.globalAlpha = p.opacity;
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Subtle shadow
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(0, p.stepLift * 24 + bob / scale, 10, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Backpack
  ctx.fillStyle = p.profile.isPlayer ? '#8b5e34' : '#534a41';
  drawRoundedRect(ctx, -12, -39, 9, 18, 3);
  ctx.fill();

  // Legs
  ctx.strokeStyle = p.profile.pantsColor;
  ctx.lineWidth = 4.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-2, -18);
  ctx.lineTo(-2 + legSwing * 0.6, -2);
  ctx.moveTo(2, -18);
  ctx.lineTo(2 - legSwing * 0.6, -2);
  ctx.stroke();

  // Torso
  ctx.fillStyle = p.profile.shirtColor;
  drawRoundedRect(ctx, -8, -42, 16, 26, 5);
  ctx.fill();

  // Holding ticket in right hand
  if (p.holdingTicket) {
    ctx.strokeStyle = p.profile.shirtColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(6, -34);
    ctx.lineTo(15, -36);
    ctx.stroke();

    ctx.fillStyle = '#f5da7d';
    ctx.fillRect(14, -41, 10, 7);
    ctx.strokeStyle = '#996c1f';
    ctx.lineWidth = 1;
    ctx.strokeRect(14, -41, 10, 7);
  }

  // Head
  ctx.fillStyle = '#f1cca8';
  ctx.beginPath();
  ctx.arc(0, -50, 8.2, 0, Math.PI * 2);
  ctx.fill();

  // Hat / Nón lá / Hair
  if (p.profile.hatColor) {
    if (p.profile.name === 'Chú Tư' || p.profile.name === 'Bé Lan') {
      // Conical Nón lá silhouette
      ctx.fillStyle = p.profile.hatColor;
      ctx.beginPath();
      ctx.moveTo(-13, -53);
      ctx.lineTo(0, -64);
      ctx.lineTo(13, -53);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = p.profile.hatColor;
      ctx.beginPath();
      ctx.arc(0, -53, 8.8, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(0, -54, 11, 2.8);
    }
  } else {
    ctx.fillStyle = '#2d241e';
    ctx.beginPath();
    ctx.arc(0, -52, 8.4, Math.PI, 0);
    ctx.fill();
  }

  // Highlight name tag strictly for the player character
  if (p.profile.isPlayer) {
    ctx.fillStyle = 'rgba(19, 33, 21, 0.85)';
    drawRoundedRect(ctx, -32, -82, 64, 15, 4);
    ctx.fill();
    ctx.strokeStyle = '#eed796';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#f7e5b2';
    ctx.font = 'bold 8.5px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(p.profile.name.slice(0, 12), 0, -72);
  }

  ctx.restore();
}

export function renderStoryTrailerCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  frame: StoryTrailerFrame,
  leaves: readonly LeafParticle[],
  time: number,
) {
  ctx.clearRect(0, 0, width, height);

  // Sky gradient shifts smoothly from cool dawn to golden arrival
  const skyGrad = ctx.createLinearGradient(0, 0, 0, height * 0.68);
  skyGrad.addColorStop(0, lerpHex('#4d7da3', '#3b6f9c', frame.skyWarmth));
  skyGrad.addColorStop(0.6, lerpHex('#97b8ba', '#c8c89c', frame.skyWarmth));
  skyGrad.addColorStop(1, lerpHex('#eed3a0', '#f6c77c', frame.skyWarmth));
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, height);

  // Sun disk with soft glow
  const sunX = width * (0.24 + frame.skyWarmth * 0.44);
  const sunY = height * (0.31 - frame.skyWarmth * 0.08);
  const sunGlow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, width * 0.14);
  sunGlow.addColorStop(0, 'rgba(255, 245, 200, 0.92)');
  sunGlow.addColorStop(0.35, 'rgba(255, 224, 150, 0.35)');
  sunGlow.addColorStop(1, 'rgba(255, 224, 150, 0)');
  ctx.fillStyle = sunGlow;
  ctx.beginPath();
  ctx.arc(sunX, sunY, width * 0.14, 0, Math.PI * 2);
  ctx.fill();

  // Drifting clouds
  ctx.fillStyle = 'rgba(255, 250, 236, 0.56)';
  for (let c = 0; c < 4; c++) {
    const cx = ((width * (c * 0.29 + 0.1) - frame.roadScroll * 0.05 - time * 8) % (width + 240) + (width + 240)) % (width + 240) - 120;
    const cy = height * (0.14 + (c % 2) * 0.09);
    ctx.beginPath();
    ctx.moveTo(cx + 52, cy);
    ctx.ellipse(cx, cy, 52, 17, 0, 0, Math.PI * 2);
    ctx.moveTo(cx - 26 + 32, cy + 5);
    ctx.ellipse(cx - 26, cy + 5, 32, 12, 0, 0, Math.PI * 2);
    ctx.moveTo(cx + 28 + 36, cy + 6);
    ctx.ellipse(cx + 28, cy + 6, 36, 13, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const horizonY = height * 0.63;
  const roadTopY = height * 0.69;
  const sidewalkY = height * 0.725;
  const scale = Math.max(0.7, Math.min(1.25, width / 1200));

  drawMountainSilhouette(
    ctx,
    width,
    horizonY,
    frame.mountainScale,
    frame.roadScroll,
    frame.act !== 'boarding',
    time,
  );

  // Rolling Tay Ninh green plains
  const fieldGrad = ctx.createLinearGradient(0, horizonY, 0, roadTopY);
  fieldGrad.addColorStop(0, '#5a804d');
  fieldGrad.addColorStop(1, '#41633b');
  ctx.fillStyle = fieldGrad;
  ctx.fillRect(0, horizonY, width, roadTopY - horizonY + 4);

  // Background parallax trees
  const treeSpacing = 175 * scale;
  const treeOffset = (frame.roadScroll * 0.42) % treeSpacing;
  for (let tx = -treeSpacing; tx <= width + treeSpacing; tx += treeSpacing) {
    const drawX = tx - treeOffset;
    const sway = Math.sin(time * 1.4 + drawX * 0.01);
    drawTree(ctx, drawX, roadTopY - 2, scale * 0.9, sway);
  }

  // Asphalt Highway & Curb
  ctx.fillStyle = '#333936';
  ctx.fillRect(0, roadTopY, width, height - roadTopY);
  ctx.fillStyle = '#6f746c';
  ctx.fillRect(0, roadTopY, width, 4);

  // Scrolling dashed road lane markings
  const dashStep = 104 * scale;
  const dashOffset = (frame.roadScroll * 1.15) % dashStep;
  ctx.fillStyle = 'rgba(244, 224, 152, 0.72)';
  for (let dx = -dashStep; dx <= width + dashStep; dx += dashStep) {
    ctx.fillRect(dx - dashOffset, roadTopY + (sidewalkY - roadTopY) * 0.7 + 16 * scale, 48 * scale, 5 * scale);
  }

  // Sidewalk strip
  ctx.fillStyle = '#8b8a7c';
  ctx.fillRect(0, sidewalkY - 4, width, 24 * scale);

  // Act-specific scenery
  const busGroundY = sidewalkY + 18 * scale;
  if (frame.act === 'boarding') {
    drawBusStopShelter(ctx, width * 0.25, sidewalkY + 10 * scale, scale * 1.05);
  }

  const busBob =
    frame.act === 'driving' ? Math.sin(time * 18) * 1.6 * scale : Math.sin(time * 2.5) * 0.4 * scale;

  const busScale = scale * 1.05;
  const busCenterX = width * frame.busXNorm;
  const busDoorWorldX = busCenterX + 96 * busScale;

  const onboardSilhouetteCount =
    frame.act === 'boarding'
      ? frame.boardedCount
      : frame.act === 'driving'
        ? frame.totalPassengers
        : frame.act === 'ticket_booth'
          ? frame.passengers.filter((p) => p.boarded).length
          : 0;

  drawTouristBus(
    ctx,
    busCenterX,
    busGroundY,
    busScale,
    frame.busDoorOpen,
    frame.busWheelAngle,
    busBob,
    onboardSilhouetteCount,
    frame.act === 'driving',
  );

  if (frame.act === 'ticket_booth' || frame.act === 'entering') {
    drawTicketBoothAndGate(
      ctx,
      width * 0.65,
      sidewalkY + 12 * scale,
      scale * 1.1,
      frame.barrierOpen,
      frame.ticketStamped,
      frame.ticketHandProgress,
      frame.awaitingPlayerTicket,
    );
  }

  // Travelers rendered cleanly in front of bus door / sidewalk
  for (let i = 0; i < frame.passengers.length; i++) {
    const p = frame.passengers[i];
    if (frame.act === 'boarding' && p.walking && p.xNorm > 0.34) {
      const tDoor = Math.max(0, Math.min(1, (p.xNorm - 0.34) / (0.56 - 0.34)));
      const alignedXNorm = (width * 0.34 + (busDoorWorldX - width * 0.34) * tDoor) / width;
      drawPassenger(ctx, { ...p, xNorm: alignedXNorm }, width, sidewalkY + 19 * scale, scale * 1.02);
    } else {
      drawPassenger(ctx, p, width, sidewalkY + 19 * scale, scale * 1.02);
    }
  }

  // Subtle drifting golden/emerald leaves in foreground
  for (let i = 0; i < leaves.length; i++) {
    const lf = leaves[i];
    ctx.save();
    ctx.translate(lf.x * width, lf.y * height);
    ctx.rotate(lf.rot);
    ctx.fillStyle = lf.color;
    ctx.globalAlpha = 0.78;
    ctx.beginPath();
    ctx.ellipse(0, 0, lf.size, lf.size * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Warm fade out into the 3D world during Act 4 ('entering')
  if (frame.enterFade > 0.01) {
    ctx.fillStyle = `rgba(246, 232, 188, ${frame.enterFade * 0.9})`;
    ctx.fillRect(0, 0, width, height);
  }
}

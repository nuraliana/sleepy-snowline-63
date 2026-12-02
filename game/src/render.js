// Canvas painting for Sleepy Snowline GP: a night mountain valley seen from above —
// dark snow, a frozen lake, snow pines, aurora ribbons overhead — with the lit
// circuit, headlight cones and a full race HUD on top. All drawing is plain 2D canvas.
import { BOOST, CAR, PLAYER_INDEX, TOTAL_LAPS, WORLD } from './config.js';
import { formatLap, formatRace } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

const KMH = 0.5;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let viewW = 1280;
  let viewH = 720;

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  // ---- scenery helpers (screen space) ----
  function drawSky(timeSec) {
    const g = ctx.createLinearGradient(0, 0, 0, viewH);
    g.addColorStop(0, '#070d1f');
    g.addColorStop(0.55, '#0b1830');
    g.addColorStop(1, '#0a1226');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, viewW, viewH);
    // Stars, fixed pseudo-random positions from a sine hash (no RNG at draw time).
    ctx.fillStyle = '#dfe9ff';
    for (let i = 0; i < 130; i += 1) {
      const sx = ((i * 7919) % 1280) / 1280 * viewW;
      const sy = ((i * 104729) % 720) / 720 * viewH * 0.6;
      const tw = 0.35 + 0.3 * Math.sin(timeSec * 0.9 + i * 2.7);
      ctx.globalAlpha = Math.max(0.08, tw);
      ctx.fillRect(sx, sy, 1.6, 1.6);
    }
    ctx.globalAlpha = 1;
  }

  function drawAurora(timeSec) {
    // Three slow ribbons across the top of the screen, additive and faint.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const ribbons = [
      { color: 'rgba(64, 255, 170, 0.10)', base: 0.10, amp: 46, speed: 0.11, phase: 0 },
      { color: 'rgba(120, 140, 255, 0.08)', base: 0.16, amp: 60, speed: 0.07, phase: 2.1 },
      { color: 'rgba(64, 220, 255, 0.07)', base: 0.06, amp: 38, speed: 0.16, phase: 4.4 },
    ];
    for (const r of ribbons) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      for (let x = 0; x <= viewW; x += 16) {
        const y = viewH * r.base + Math.sin(x / 260 + timeSec * r.speed + r.phase) * r.amp
          + Math.sin(x / 97 - timeSec * r.speed * 0.6 + r.phase * 2) * 14;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(viewW, 0);
      ctx.closePath();
      ctx.fillStyle = r.color;
      ctx.fill();
    }
    ctx.restore();
  }

  function drawVignette() {
    const g = ctx.createRadialGradient(viewW / 2, viewH / 2, Math.min(viewW, viewH) * 0.42, viewW / 2, viewH / 2, Math.max(viewW, viewH) * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(2,4,12,0.38)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, viewW, viewH);
  }

  // ---- world helpers (world space, under the camera transform) ----
  function drawGround(state) {
    const t = state.track;
    ctx.fillStyle = '#1d2c4e';
    ctx.fillRect(-80, -80, WORLD.width + 160, WORLD.height + 160);
    // Soft snow drifts.
    ctx.fillStyle = '#1b2c4c';
    for (const d of t.drifts) {
      ctx.beginPath();
      ctx.ellipse(d.x, d.y, d.r, d.r * 0.45, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    // Frozen lake: pale blue with a darker rim and crack lines.
    const lake = t.lake;
    ctx.fillStyle = '#0e2a4a';
    ctx.beginPath();
    ctx.ellipse(lake.x, lake.y, lake.rx + 26, lake.ry + 26, 0, 0, Math.PI * 2);
    ctx.fill();
    const lg = ctx.createRadialGradient(lake.x, lake.y, 20, lake.x, lake.y, lake.rx);
    lg.addColorStop(0, '#bfe6f5');
    lg.addColorStop(0.7, '#7fb8d8');
    lg.addColorStop(1, '#4d86b3');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.ellipse(lake.x, lake.y, lake.rx, lake.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(lake.x - 190, lake.y - 40);
    ctx.lineTo(lake.x - 30, lake.y + 30);
    ctx.lineTo(lake.x + 140, lake.y - 20);
    ctx.moveTo(lake.x - 60, lake.y - 110);
    ctx.lineTo(lake.x + 40, lake.y + 90);
    ctx.stroke();
  }

  function drawTrack(state) {
    const t = state.track;
    const pts = t.points;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // Ploughed snow edge.
    ctx.beginPath();
    pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
    ctx.closePath();
    ctx.strokeStyle = '#dfe9f5';
    ctx.lineWidth = (t.halfWidth + 12) * 2;
    ctx.stroke();
    // Asphalt.
    ctx.strokeStyle = '#353b48';
    ctx.lineWidth = t.halfWidth * 2;
    ctx.stroke();
    // Ice patches: pale, glossy sheets on the asphalt.
    ctx.strokeStyle = 'rgba(165, 214, 245, 0.85)';
    ctx.lineWidth = t.halfWidth * 2 - 6;
    for (const zone of [{ from: 0.16, to: 0.235 }, { from: 0.60, to: 0.645 }]) {
      ctx.beginPath();
      let started = false;
      for (const p of pts) {
        const f = p.s / t.length;
        if (f >= zone.from && f <= zone.to) {
          if (!started) { ctx.moveTo(p.x, p.y); started = true; }
          else ctx.lineTo(p.x, p.y);
        }
      }
      ctx.stroke();
      // Gloss streaks on the ice.
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(165, 214, 245, 0.85)';
      ctx.lineWidth = t.halfWidth * 2 - 6;
    }
    // Ice sparkle: bright crack stars scattered along each ice sheet so the
    // slippery zones read as ice at a glance, even in a small thumbnail.
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    for (const f of [0.175, 0.20, 0.22, 0.61, 0.625, 0.64]) {
      const p = pts[Math.round(f * (pts.length - 1))];
      const ox = (f * 7919) % 1 > 0.5 ? 18 : -18;
      const oy = (f * 104729) % 1 > 0.5 ? 12 : -14;
      const cx = p.x + ox;
      const cy = p.y + oy;
      ctx.beginPath();
      ctx.moveTo(cx - 9, cy);
      ctx.lineTo(cx + 9, cy);
      ctx.moveTo(cx, cy - 9);
      ctx.lineTo(cx, cy + 9);
      ctx.moveTo(cx - 6, cy - 6);
      ctx.lineTo(cx + 6, cy + 6);
      ctx.moveTo(cx - 6, cy + 6);
      ctx.lineTo(cx + 6, cy - 6);
      ctx.stroke();
    }
    // Edge lines.
    ctx.strokeStyle = 'rgba(230, 238, 250, 0.75)';
    ctx.lineWidth = 3;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      pts.forEach((p, i) => {
        const x = p.x + -p.ty * side * (t.halfWidth - 4);
        const y = p.y + p.tx * side * (t.halfWidth - 4);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.stroke();
    }
    // Centre dashes.
    ctx.strokeStyle = 'rgba(255, 210, 90, 0.55)';
    ctx.lineWidth = 3;
    ctx.setLineDash([26, 34]);
    ctx.beginPath();
    pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    // Start / finish: a wide checkered band across the track at sample 0, with
    // checkered posts at both edges so it reads even from the overview.
    const p0 = pts[0];
    const nx = -p0.ty;
    const ny = p0.tx;
    const sq = 11.5;
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 8; col += 1) {
        const off = -t.halfWidth + sq / 2 + col * sq;
        const along = (row - 1) * sq;
        ctx.fillStyle = (row + col) % 2 === 0 ? '#f4f6f8' : '#14161c';
        ctx.fillRect(p0.x + nx * off + p0.tx * along - sq / 2, p0.y + ny * off + p0.ty * along - sq / 2, sq, sq);
      }
    }
    for (const side of [-1, 1]) {
      const px = p0.x + nx * side * (t.halfWidth + 8);
      const py = p0.y + ny * side * (t.halfWidth + 8);
      ctx.fillStyle = '#f4f6f8';
      ctx.fillRect(px - 4, py - 26, 8, 52);
      ctx.fillStyle = '#14161c';
      ctx.fillRect(px - 4, py - 26, 8, 13);
      ctx.fillRect(px - 4, py, 8, 13);
    }
  }

  function drawPines(state) {
    for (const pine of state.track.pines) {
      const g = pine.shade > 0.5 ? '#0f2c22' : '#123626';
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(pine.x, pine.y - pine.r * 1.5);
      ctx.lineTo(pine.x - pine.r * 0.85, pine.y + pine.r * 0.7);
      ctx.lineTo(pine.x + pine.r * 0.85, pine.y + pine.r * 0.7);
      ctx.closePath();
      ctx.fill();
      // Snow cap.
      ctx.fillStyle = 'rgba(226, 236, 248, 0.9)';
      ctx.beginPath();
      ctx.moveTo(pine.x, pine.y - pine.r * 1.5);
      ctx.lineTo(pine.x - pine.r * 0.42, pine.y - pine.r * 0.45);
      ctx.lineTo(pine.x + pine.r * 0.42, pine.y - pine.r * 0.45);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawCar(car) {
    ctx.save();
    ctx.translate(car.x, car.y);
    // Headlight cone: a soft triangle of light ahead of the car.
    const beam = ctx.createLinearGradient(0, 0, 190, 0);
    beam.addColorStop(0, 'rgba(255, 240, 180, 0.34)');
    beam.addColorStop(1, 'rgba(255, 240, 180, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(CAR.length / 2, -7);
    ctx.lineTo(CAR.length / 2 + 190, -52);
    ctx.lineTo(CAR.length / 2 + 190, 52);
    ctx.lineTo(CAR.length / 2, 7);
    ctx.closePath();
    ctx.fill();
    ctx.rotate(car.angle);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    roundRect(ctx, -CAR.length / 2 + 2, -CAR.width / 2 + 3, CAR.length, CAR.width, 6);
    ctx.fill();
    // Body.
    ctx.fillStyle = car.color;
    roundRect(ctx, -CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 6);
    ctx.fill();
    // Nose stripe (player) / roof.
    ctx.fillStyle = car.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.25)';
    ctx.fillRect(-2, -CAR.width / 2 + 2, 5, CAR.width - 4);
    // Windshield + rear window.
    ctx.fillStyle = '#0d1626';
    roundRect(ctx, 2, -CAR.width / 2 + 3, 8, CAR.width - 6, 2);
    ctx.fill();
    roundRect(ctx, -CAR.length / 2 + 3, -CAR.width / 2 + 3, 5, CAR.width - 6, 2);
    ctx.fill();
    // Headlights.
    ctx.fillStyle = '#fff6c0';
    ctx.fillRect(CAR.length / 2 - 2, -CAR.width / 2 + 2, 3, 4);
    ctx.fillRect(CAR.length / 2 - 2, CAR.width / 2 - 6, 3, 4);
    // Tail lights.
    ctx.fillStyle = '#ff2e2e';
    ctx.fillRect(-CAR.length / 2 - 1, -CAR.width / 2 + 2, 3, 4);
    ctx.fillRect(-CAR.length / 2 - 1, CAR.width / 2 - 6, 3, 4);
    // Boost flame.
    if (car.boosting) {
      ctx.fillStyle = '#ff9a3e';
      ctx.beginPath();
      ctx.moveTo(-CAR.length / 2 - 2, -6);
      ctx.lineTo(-CAR.length / 2 - 20, 0);
      ctx.lineTo(-CAR.length / 2 - 2, 6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // ---- HUD (screen space) ----
  function panel(x, y, w, h) {
    ctx.fillStyle = 'rgba(6, 12, 26, 0.72)';
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(160, 190, 240, 0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function drawLapPanel(state, x, y, w) {
    const player = state.cars[PLAYER_INDEX];
    panel(x, y, w, 86);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.fillText(`LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, x + 14, y + 32);
    ctx.fillStyle = '#ffd23e';
    ctx.font = '800 26px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`P${player.position}/9`, x + w - 14, y + 32);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#b9c8e8';
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillText(`TIME ${formatRace(state.raceTime)}`, x + 14, y + 62);
    ctx.fillStyle = '#7dffb0';
    ctx.textAlign = 'right';
    ctx.fillText(state.playerBestLap ? `BEST ${formatLap(state.playerBestLap)}` : 'BEST —', x + w - 14, y + 62);
    ctx.textAlign = 'left';
  }

  function drawSpeedPanel(state, x, y, w) {
    const player = state.cars[PLAYER_INDEX];
    const kmh = Math.round(Math.abs(player.speed) * KMH);
    panel(x, y, w, 86);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 40px system-ui, sans-serif';
    ctx.fillText(`${kmh}`, x + w / 2, y + 42);
    ctx.fillStyle = '#b9c8e8';
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillText('km/h', x + w / 2, y + 66);
  }

  function drawBoostBar(state) {
    const player = state.cars[PLAYER_INDEX];
    panel(16, viewH - 66, 250, 50);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#b9c8e8';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText('BOOST  [SPACE]', 30, viewH - 44);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    roundRect(ctx, 30, viewH - 36, 222, 12, 6);
    ctx.fill();
    ctx.fillStyle = player.boosting ? '#ff9a3e' : '#3ec6ff';
    roundRect(ctx, 30, viewH - 36, 222 * (player.boost / BOOST.max), 12, 6);
    ctx.fill();
  }

  function drawHud(state, screen) {
    drawLapPanel(state, 16, 14, 300);
    drawSpeedPanel(state, viewW / 2 - 105, 14, 210);
    drawBoostBar(state);
    // Ice / snow warning.
    const player = state.cars[PLAYER_INDEX];
    if (player.onIce || player.offRoad) {
      ctx.textAlign = 'center';
      ctx.font = '800 20px system-ui, sans-serif';
      ctx.fillStyle = player.onIce ? '#a5d6f5' : '#e8e8e8';
      ctx.fillText(player.onIce ? 'ICE — EASY ON THE STEERING' : 'DEEP SNOW — SLOW', viewW / 2, viewH - 88);
    }
    // Transient banner (lap / finish).
    if (state.message && screen === SCREEN_PLAY) {
      ctx.textAlign = 'center';
      ctx.font = '800 34px system-ui, sans-serif';
      ctx.fillStyle = '#ffd23e';
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 5;
      ctx.strokeText(state.message, viewW / 2, 150);
      ctx.fillText(state.message, viewW / 2, 150);
    }
    drawMinimap(state);
  }

  // The cover frame: the same HUD, tucked into the overview's side margins so
  // the whole circuit stays visible — lap, speed and position at the top, boost
  // and the minimap at the bottom.
  function drawTitleHud(state) {
    drawLapPanel(state, 16, 130, 240);
    drawSpeedPanel(state, viewW - 256, 130, 240);
    drawBoostBar(state);
    drawMinimap(state);
  }

  function drawMinimap(state) {
    const t = state.track;
    const w = 216;
    const h = 146;
    const x0 = viewW - w - 16;
    const y0 = viewH - h - 16;
    panel(x0, y0, w, h);
    const sx = (w - 24) / WORLD.width;
    const sy = (h - 24) / WORLD.height;
    const s = Math.min(sx, sy);
    const ox = x0 + 12 + ((w - 24) - WORLD.width * s) / 2;
    const oy = y0 + 12 + ((h - 24) - WORLD.height * s) / 2;
    ctx.strokeStyle = '#8fa8d8';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    t.points.forEach((p, i) => {
      const x = ox + p.x * s;
      const y = oy + p.y * s;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.stroke();
    // Start line tick.
    const p0 = t.points[0];
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ox + p0.x * s - 3, oy + p0.y * s - 3, 6, 6);
    for (const car of state.cars) {
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.arc(ox + car.x * s, oy + car.y * s, car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (car.isPlayer) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }

  function bigText(text, y, size, color) {
    ctx.textAlign = 'center';
    ctx.font = `800 ${size}px system-ui, sans-serif`;
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(2,6,16,0.85)';
    ctx.strokeText(text, viewW / 2, y);
    ctx.fillStyle = color;
    ctx.fillText(text, viewW / 2, y);
  }

  function drawTitle(state, bestMs) {
    ctx.fillStyle = 'rgba(4, 8, 18, 0.45)';
    ctx.fillRect(0, 0, viewW, 110);
    ctx.fillRect(0, viewH - 92, viewW, 92);
    bigText('SLEEPY SNOWLINE GP', 62, 44, '#ffffff');
    ctx.textAlign = 'center';
    ctx.font = '600 19px system-ui, sans-serif';
    ctx.fillStyle = '#a5d6f5';
    ctx.fillText('A night mountain circuit  •  3 laps  •  9 racers  •  watch the ice', viewW / 2, 94);
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.fillStyle = '#ffd23e';
    ctx.fillText('Press SPACE or click to race', viewW / 2, viewH - 56);
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillStyle = '#b9c8e8';
    const bestLine = bestMs ? `Best lap ${formatLap(bestMs)}` : 'No best lap yet — set one tonight';
    ctx.fillText(`Arrows / WASD drive  •  SPACE boost  •  R restart  •  M mute  •  ${bestLine}`, viewW / 2, viewH - 28);
  }

  function drawCountdown(state, countText) {
    bigText(countText, viewH / 2 - 40, 110, countText === 'GO!' ? '#7dff6a' : '#ffd23e');
    ctx.textAlign = 'center';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillStyle = '#e8eefc';
    ctx.fillText('Hold UP to launch — mind the ice on turn one', viewW / 2, viewH / 2 + 30);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(4, 8, 18, 0.6)';
    ctx.fillRect(0, 0, viewW, viewH);
    bigText('PAUSED', viewH / 2 - 20, 64, '#ffffff');
    ctx.textAlign = 'center';
    ctx.font = '600 19px system-ui, sans-serif';
    ctx.fillStyle = '#b9c8e8';
    ctx.fillText('P to resume  •  R to restart from the grid', viewW / 2, viewH / 2 + 30);
  }

  function drawResults(state) {
    ctx.fillStyle = 'rgba(4, 8, 18, 0.78)';
    ctx.fillRect(0, 0, viewW, viewH);
    const player = state.cars[PLAYER_INDEX];
    bigText(player.position === 1 ? 'YOU WIN THE SNOWLINE!' : `FINISHED  P${player.position} / 9`, 92, 46, player.position === 1 ? '#ffd23e' : '#ffffff');
    const order = [...state.cars].sort((a, b) => a.position - b.position);
    const y0 = 140;
    const rowH = 40;
    const tableW = 560;
    const x0 = (viewW - tableW) / 2;
    ctx.textAlign = 'left';
    order.forEach((car, i) => {
      const y = y0 + i * rowH;
      if (car.isPlayer) {
        ctx.fillStyle = 'rgba(255, 210, 62, 0.16)';
        roundRect(ctx, x0 - 12, y - 28, tableW + 24, rowH, 8);
        ctx.fill();
      }
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.arc(x0 + 8, y - 10, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 20px system-ui, sans-serif';
      ctx.fillText(`P${car.position}   ${car.name}`, x0 + 28, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#b9c8e8';
      ctx.font = '600 18px system-ui, sans-serif';
      ctx.fillText(car.finished ? formatRace(car.finishTime) : `LAP ${Math.min(car.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, x0 + tableW, y);
      ctx.textAlign = 'left';
    });
    const fy = y0 + 9 * rowH + 26;
    ctx.textAlign = 'center';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillStyle = '#7dffb0';
    ctx.fillText(`Your best lap: ${formatLap(state.playerBestLap)}`, viewW / 2, fy);
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.fillStyle = '#b9c8e8';
    ctx.fillText('Press R to race again  •  SPACE for a new grid', viewW / 2, fy + 34);
  }

  // ---- the one public call ----
  return {
    draw(state, screen, opts) {
      const timeSec = opts.timeSec;
      const countText = opts.countText || '';
      const bestMs = opts.bestMs || null;
      drawSky(timeSec);
      ctx.save();
      // Camera: overview on the title screen, chase cam while racing.
      if (screen === SCREEN_TITLE) {
        const s = Math.min((viewW - 60) / WORLD.width, (viewH - 220) / WORLD.height);
        const ox = (viewW - WORLD.width * s) / 2;
        const oy = 120 + (viewH - 240 - WORLD.height * s) / 2;
        ctx.translate(ox, oy);
        ctx.scale(s, s);
      } else {
        const player = state.cars[PLAYER_INDEX];
        const zoom = Math.min(viewW / 1500, viewH / 1020);
        ctx.translate(viewW / 2, viewH / 2);
        ctx.scale(zoom, zoom);
        ctx.translate(-player.x, -player.y);
      }
      drawGround(state);
      drawTrack(state);
      drawPines(state);
      // Cars, slowest first so the leader paints last.
      const cars = [...state.cars].sort((a, b) => a.position - b.position).reverse();
      for (const car of cars) drawCar(car);
      ctx.restore();
      drawAurora(timeSec);
      if (screen === SCREEN_TITLE) {
        drawTitle(state, bestMs);
        drawTitleHud(state);
      } else if (screen === SCREEN_COUNTDOWN) {
        drawHud(state, screen);
        drawCountdown(state, countText);
      } else if (screen === SCREEN_PLAY) {
        drawHud(state, screen);
      } else if (screen === SCREEN_PAUSED) {
        drawHud(state, screen);
        drawPaused();
      } else if (screen === SCREEN_RESULTS) {
        drawResults(state);
      }
      drawVignette();
    },
  };
}

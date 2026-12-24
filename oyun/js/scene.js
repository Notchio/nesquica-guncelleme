// Nesquica — sahne çizici (tamamen kodla çizilir, internet gerekmez)
(function () {
  const PAL = {
    dawn:   { sky: ['#232b5c', '#6c4f8e', '#e8918d', '#fbd0a0'], sun: '#fff3d6', glow: 'rgba(255,205,170,0.55)', far: '#c48aa3', near: '#271d42', water: ['#8e7aa8', '#2b2650'], accent: '#ff8a65', stars: 0.25, sunY: 0.5 },
    day:    { sky: ['#2a78d4', '#4ea0ea', '#93cdf4', '#d8f0ff'], sun: '#fffdf0', glow: 'rgba(255,255,235,0.55)', far: '#93c2dd', near: '#1f4a66', water: ['#49a6d8', '#145680'], accent: '#ff9f1c', stars: 0, sunY: 0.16 },
    sunset: { sky: ['#24164a', '#712c6c', '#dc546c', '#ffaa5c'], sun: '#ffe390', glow: 'rgba(255,150,90,0.6)', far: '#a9567c', near: '#251231', water: ['#b0577a', '#36183c'], accent: '#ff6b6b', stars: 0.15, sunY: 0.52 },
    golden: { sky: ['#4f3784', '#b9677d', '#f0a35b', '#fde2a5'], sun: '#fff6cc', glow: 'rgba(255,200,120,0.6)', far: '#c68c6e', near: '#40242b', water: ['#d38f6c', '#57303f'], accent: '#ff8c42', stars: 0, sunY: 0.42 },
    dusk:   { sky: ['#0e1738', '#2f2d68', '#76508e', '#de8a99'], sun: '#ffd9c8', glow: 'rgba(240,150,165,0.45)', far: '#6c5c90', near: '#13102c', water: ['#55528c', '#121034'], accent: '#ff7aa2', stars: 0.55, sunY: 0.56 },
    night:  { sky: ['#040716', '#0b1332', '#18285a', '#2c4680'], sun: '#f6f2e2', glow: 'rgba(190,210,255,0.35)', far: '#2c3f6e', near: '#050919', water: ['#1f305f', '#040a1d'], accent: '#ffd166', stars: 1, moon: true, sunY: 0.2 },
  };

  function rngFrom(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hex(c) {
    if (c[0] === 'r') { const m = c.match(/[\d.]+/g); return [+m[0], +m[1], +m[2]]; }
    const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function mix(a, b, t) {
    const A = hex(a), B = hex(b);
    return 'rgb(' + A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',') + ')';
  }
  function mixA(a, b, t, al) {
    const A = hex(a), B = hex(b);
    return 'rgba(' + A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',') + ',' + al + ')';
  }

  // ---------- temel parçalar ----------
  function sky(ctx, W, H, p, hy) {
    const g = ctx.createLinearGradient(0, 0, 0, hy);
    g.addColorStop(0, p.sky[0]); g.addColorStop(0.38, p.sky[1]); g.addColorStop(0.72, p.sky[2]); g.addColorStop(1, p.sky[3]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  function stars(ctx, W, H, hy, p, rng) {
    if (!p.stars) return;
    const n = Math.round(160 * p.stars * (W * H) / (400 * 800));
    for (let i = 0; i < n; i++) {
      const x = rng() * W, y = rng() * hy * 0.85, r = rng() * 1.3 + 0.2;
      ctx.globalAlpha = (0.3 + rng() * 0.7) * (1 - y / hy) ;
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function sun(ctx, W, H, hy, p, rng) {
    const x = W * (0.2 + rng() * 0.6), y = hy * p.sunY + (p.sunY > 0.4 ? hy * 0.12 : 0);
    const r = Math.min(W, H) * (p.moon ? 0.055 : 0.085);
    const g = ctx.createRadialGradient(x, y, r * 0.3, x, y, r * 6);
    g.addColorStop(0, p.glow); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = p.sun;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    if (p.moon) {
      ctx.fillStyle = 'rgba(180,190,220,0.25)';
      [[-0.3, -0.2, 0.22], [0.25, 0.1, 0.16], [-0.05, 0.35, 0.12]].forEach(([dx, dy, rr]) => {
        ctx.beginPath(); ctx.arc(x + dx * r, y + dy * r, rr * r, 0, Math.PI * 2); ctx.fill();
      });
    }
    return { x, y, r };
  }
  function clouds(ctx, W, hy, p, rng, n) {
    const col = p.moon ? 'rgba(160,175,220,0.06)' : 'rgba(255,255,255,0.13)';
    for (let i = 0; i < n; i++) {
      const cx = rng() * W, cy = hy * (0.1 + rng() * 0.45), s = 22 + rng() * 40;
      ctx.fillStyle = col;
      for (let k = 0; k < 5; k++) {
        ctx.beginPath();
        ctx.ellipse(cx + (k - 2) * s * 0.55, cy + Math.sin(k * 1.7) * s * 0.12, s * (0.7 - Math.abs(k - 2) * 0.12), s * 0.28, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  function layerColor(p, t) { return mix(p.far, p.near, t); }

  function mountainPts(W, baseY, maxH, count, rng, sharp) {
    const pts = [];
    const step = (W + 200) / count;
    for (let i = 0; i <= count; i++) {
      const x = -100 + i * step + (rng() - 0.5) * step * 0.4;
      pts.push([x, baseY - maxH * (0.45 + rng() * 0.55)]);
      if (i < count) pts.push([x + step * 0.5 + (rng() - 0.5) * step * 0.2, baseY - maxH * (0.05 + rng() * 0.3)]);
    }
    // orta nokta kaydırma
    let cur = pts;
    for (let it = 0; it < 4; it++) {
      const nx = [];
      for (let i = 0; i < cur.length - 1; i++) {
        const [x1, y1] = cur[i], [x2, y2] = cur[i + 1];
        const d = Math.hypot(x2 - x1, y2 - y1);
        nx.push(cur[i]);
        nx.push([(x1 + x2) / 2, (y1 + y2) / 2 + (rng() - 0.5) * d * (sharp ? 0.28 : 0.18)]);
      }
      nx.push(cur[cur.length - 1]);
      cur = nx;
    }
    return cur;
  }
  function fillPts(ctx, pts, H, color) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(pts[0][0], H);
    for (const [x, y] of pts) ctx.lineTo(x, y);
    ctx.lineTo(pts[pts.length - 1][0], H); ctx.closePath(); ctx.fill();
  }
  function mountains(ctx, W, H, baseY, maxH, count, color, rng, snow) {
    const pts = mountainPts(W, baseY, maxH, count, rng, true);
    fillPts(ctx, pts, H, color);
    if (snow) {
      ctx.save();
      ctx.beginPath(); ctx.moveTo(pts[0][0], H);
      for (const [x, y] of pts) ctx.lineTo(x, y);
      ctx.lineTo(pts[pts.length - 1][0], H); ctx.closePath(); ctx.clip();
      ctx.fillStyle = snow;
      ctx.beginPath(); ctx.moveTo(-10, 0);
      const line = baseY - maxH * 0.62;
      for (let x = -10; x <= W + 10; x += 14) ctx.lineTo(x, line + (rng() - 0.3) * maxH * 0.12);
      ctx.lineTo(W + 10, 0); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    return pts;
  }
  function hills(ctx, W, H, baseY, amp, color, rng, freq = 1) {
    const ph = [rng() * 6, rng() * 6, rng() * 6];
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(0, H);
    for (let x = 0; x <= W + 8; x += 8) {
      const t = x / W;
      const y = baseY - amp * (0.55 * Math.sin(t * 6.28 * 0.8 * freq + ph[0]) + 0.3 * Math.sin(t * 6.28 * 1.9 * freq + ph[1]) + 0.15 * Math.sin(t * 6.28 * 4.3 * freq + ph[2]) + 0.5);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  }
  function hillY(W, baseY, amp, rng0) { return baseY; }
  function water(ctx, W, H, y, p, sunInfo, rng) {
    const g = ctx.createLinearGradient(0, y, 0, H);
    g.addColorStop(0, p.water[0]); g.addColorStop(1, p.water[1]);
    ctx.fillStyle = g; ctx.fillRect(0, y, W, H - y);
    // güneş yansıması
    if (sunInfo) {
      for (let i = 0; i < 26; i++) {
        const yy = y + 4 + i * i * 0.9;
        if (yy > H) break;
        const w = sunInfo.r * (1.4 - i * 0.02) * (0.6 + rng() * 0.8);
        ctx.fillStyle = mixA(p.sun, p.sun, 0, 0.5 - i * 0.017);
        ctx.fillRect(sunInfo.x - w / 2 + (rng() - 0.5) * 10, yy, w, 2 + i * 0.12);
      }
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 40; i++) {
      const yy = y + 6 + rng() * (H - y);
      const xx = rng() * W, l = 10 + rng() * 40;
      ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx + l, yy); ctx.stroke();
    }
  }
  function haze(ctx, W, y, h, p) {
    const g = ctx.createLinearGradient(0, y - h, 0, y + h * 0.3);
    g.addColorStop(0, mixA(p.sky[3], p.sky[3], 0, 0));
    g.addColorStop(1, mixA(p.sky[3], p.sky[3], 0, 0.35));
    ctx.fillStyle = g; ctx.fillRect(0, y - h, W, h * 1.3);
  }

  // ---------- nesneler ----------
  function dome(ctx, x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(x - r, y); ctx.quadraticCurveTo(x - r, y - r * 1.15, x, y - r * 1.25);
    ctx.quadraticCurveTo(x + r, y - r * 1.15, x + r, y); ctx.closePath(); ctx.fill();
    ctx.fillRect(x - r * 0.04, y - r * 1.6, r * 0.08, r * 0.4);
  }
  function minaret(ctx, x, y, h, w, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x - w / 2, y - h, w, h);
    ctx.fillRect(x - w * 0.85, y - h * 0.72, w * 1.7, w * 0.35);
    ctx.fillRect(x - w * 0.8, y - h * 0.45, w * 1.6, w * 0.3);
    ctx.beginPath(); ctx.moveTo(x - w * 0.6, y - h); ctx.lineTo(x, y - h - w * 3.2); ctx.lineTo(x + w * 0.6, y - h); ctx.fill();
  }
  function mosque(ctx, x, y, s, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x - s * 1.6, y - s * 0.55, s * 3.2, s * 0.55);
    dome(ctx, x, y - s * 0.55, s * 0.9, color);
    dome(ctx, x - s * 1.05, y - s * 0.55, s * 0.42, color);
    dome(ctx, x + s * 1.05, y - s * 0.55, s * 0.42, color);
    dome(ctx, x - s * 0.55, y - s * 0.9, s * 0.3, color);
    dome(ctx, x + s * 0.55, y - s * 0.9, s * 0.3, color);
    minaret(ctx, x - s * 2.1, y, s * 2.2, s * 0.16, color);
    minaret(ctx, x + s * 2.1, y, s * 2.2, s * 0.16, color);
  }
  function buildings(ctx, W, baseY, opts, rng) {
    const { minH, maxH, color, night, tall, lit } = opts;
    let x = -10;
    while (x < W + 10) {
      const w = 14 + rng() * (tall ? 34 : 46);
      let h = minH + rng() * (maxH - minH);
      if (tall && rng() < 0.18) h *= 1.6;
      ctx.fillStyle = color;
      ctx.fillRect(x, baseY - h, w, h + 2000);
      const r = rng();
      if (r < 0.15) { ctx.beginPath(); ctx.moveTo(x, baseY - h); ctx.lineTo(x + w / 2, baseY - h - w * 0.5); ctx.lineTo(x + w, baseY - h); ctx.fill(); }
      else if (r < 0.25 && tall) { ctx.fillRect(x + w / 2 - 1, baseY - h - h * 0.15, 2, h * 0.15); }
      else if (r < 0.32) { ctx.fillRect(x + w * 0.2, baseY - h - 6, w * 0.6, 6); }
      if (night || lit) {
        const cw = 3, ch = 4;
        for (let yy = baseY - h + 6; yy < baseY - 6; yy += 9) {
          for (let xx = x + 4; xx < x + w - 5; xx += 7) {
            if (rng() < (night ? 0.35 : 0.1)) {
              ctx.fillStyle = rng() < 0.8 ? 'rgba(255,214,140,0.85)' : 'rgba(180,220,255,0.8)';
              ctx.fillRect(xx, yy, cw, ch);
            }
          }
        }
      }
      x += w + rng() * 4;
    }
  }
  function houses(ctx, W, baseY, color, roof, rng, opts = {}) {
    let x = -10;
    while (x < W + 10) {
      const w = 20 + rng() * 26, h = 16 + rng() * 22;
      const yb = baseY + (rng() - 0.5) * 6;
      ctx.fillStyle = color;
      ctx.fillRect(x, yb - h, w, h + 2000);
      if (!opts.flat) {
        ctx.fillStyle = roof;
        ctx.beginPath(); ctx.moveTo(x - 3, yb - h); ctx.lineTo(x + w / 2, yb - h - w * 0.45); ctx.lineTo(x + w + 3, yb - h); ctx.fill();
      } else if (rng() < 0.3) {
        dome(ctx, x + w / 2, yb - h, w * 0.32, roof);
      }
      if (opts.windows) {
        ctx.fillStyle = opts.windows;
        for (let k = 0; k < 2; k++) ctx.fillRect(x + 5 + k * (w - 14), yb - h + 6, 4, 6);
      }
      x += w + rng() * 3;
    }
  }
  function pine(ctx, x, y, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x - h * 0.03, y - h * 0.15, h * 0.06, h * 0.2);
    for (let k = 0; k < 3; k++) {
      const yy = y - h * 0.12 - k * h * 0.26, w = h * (0.34 - k * 0.08);
      ctx.beginPath(); ctx.moveTo(x - w, yy); ctx.lineTo(x, yy - h * 0.42); ctx.lineTo(x + w, yy); ctx.closePath(); ctx.fill();
    }
  }
  function palm(ctx, x, y, h, color, rng) {
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = Math.max(2, h * 0.05); ctx.lineCap = 'round';
    const lean = (rng() - 0.5) * h * 0.5;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + lean * 0.2, y - h * 0.5, x + lean, y - h); ctx.stroke();
    const tx = x + lean, ty = y - h;
    for (let k = 0; k < 7; k++) {
      const a = -Math.PI / 2 + (k - 3) * 0.55 + (rng() - 0.5) * 0.2;
      const l = h * (0.38 + rng() * 0.12);
      const ex = tx + Math.cos(a) * l, ey = ty + Math.sin(a) * l * 0.6 + l * 0.25;
      ctx.beginPath(); ctx.moveTo(tx, ty);
      ctx.quadraticCurveTo(tx + Math.cos(a) * l * 0.5, ty + Math.sin(a) * l * 0.8 - l * 0.15, ex, ey);
      ctx.quadraticCurveTo(tx + Math.cos(a) * l * 0.5, ty + Math.sin(a) * l * 0.8 - l * 0.02, tx, ty);
      ctx.fill();
    }
  }
  function acacia(ctx, x, y, h, color, baobab) {
    ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineCap = 'round';
    if (baobab) {
      ctx.beginPath(); ctx.moveTo(x - h * 0.12, y); ctx.lineTo(x - h * 0.08, y - h * 0.8); ctx.lineTo(x + h * 0.08, y - h * 0.8); ctx.lineTo(x + h * 0.12, y); ctx.fill();
      ctx.lineWidth = h * 0.04;
      for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(x, y - h * 0.78); ctx.lineTo(x + k * h * 0.12, y - h * (0.95 + Math.abs(k) * -0.05)); ctx.stroke(); }
      ctx.beginPath(); ctx.ellipse(x, y - h * 0.95, h * 0.3, h * 0.08, 0, 0, Math.PI * 2); ctx.fill();
      return;
    }
    ctx.lineWidth = Math.max(2, h * 0.05);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h * 0.5); ctx.lineTo(x - h * 0.25, y - h * 0.8); ctx.moveTo(x, y - h * 0.5); ctx.lineTo(x + h * 0.28, y - h * 0.82); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x, y - h * 0.86, h * 0.55, h * 0.12, 0, 0, Math.PI * 2); ctx.fill();
  }
  function columns(ctx, x, y, n, sp, h, color, opts = {}) {
    ctx.fillStyle = color;
    const w = sp * 0.42;
    for (let i = 0; i < n; i++) {
      const cx = x + i * sp;
      const broken = opts.broken && (i % 3 === 2);
      const hh = broken ? h * 0.55 : h;
      ctx.fillRect(cx - w / 2, y - hh, w, hh);
      ctx.fillRect(cx - w * 0.75, y - hh - w * 0.25, w * 1.5, w * 0.25);
    }
    ctx.fillRect(x - w, y, (n - 1) * sp + w * 2, w * 0.5);
    if (opts.pediment) {
      const L = x - w * 0.9, R = x + (n - 1) * sp + w * 0.9;
      ctx.fillRect(L, y - h - w * 0.55, R - L, w * 0.35);
      ctx.beginPath(); ctx.moveTo(L, y - h - w * 0.55); ctx.lineTo((L + R) / 2, y - h - w * 0.55 - (R - L) * 0.16); ctx.lineTo(R, y - h - w * 0.55); ctx.fill();
    }
  }
  function arches(ctx, x, y, n, w, h, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.rect(x, y - h, n * w, h);
    for (let i = 0; i < n; i++) {
      const ax = x + i * w + w / 2, aw = w * 0.32;
      ctx.moveTo(ax + aw, y); ctx.lineTo(ax + aw, y - h * 0.45); ctx.arc(ax, y - h * 0.45, aw, 0, Math.PI, true); ctx.lineTo(ax - aw, y);
    }
    ctx.fill('evenodd');
  }
  function chimney(ctx, x, y, h, w, color, cap) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(x - w, y); ctx.quadraticCurveTo(x - w * 0.35, y - h * 0.7, x - w * 0.22, y - h); ctx.lineTo(x + w * 0.22, y - h); ctx.quadraticCurveTo(x + w * 0.35, y - h * 0.7, x + w, y); ctx.fill();
    ctx.fillStyle = cap;
    ctx.beginPath(); ctx.ellipse(x, y - h, w * 0.42, w * 0.2, 0, Math.PI, 0); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - w * 0.42, y - h); ctx.lineTo(x, y - h - w * 0.5); ctx.lineTo(x + w * 0.42, y - h); ctx.fill();
  }
  function balloon(ctx, x, y, r, c1, c2) {
    ctx.save();
    ctx.beginPath(); ctx.moveTo(x, y + r * 1.25);
    ctx.bezierCurveTo(x - r * 1.35, y + r * 0.2, x - r * 1.05, y - r * 1.1, x, y - r * 1.05);
    ctx.bezierCurveTo(x + r * 1.05, y - r * 1.1, x + r * 1.35, y + r * 0.2, x, y + r * 1.25);
    ctx.fillStyle = c1; ctx.fill(); ctx.clip();
    ctx.fillStyle = c2;
    for (let k = -2; k <= 2; k += 2) ctx.fillRect(x + k * r * 0.28 - r * 0.14, y - r * 1.2, r * 0.28, r * 2.6);
    ctx.restore();
    ctx.fillStyle = 'rgba(60,40,30,0.9)';
    ctx.fillRect(x - r * 0.18, y + r * 1.4, r * 0.36, r * 0.28);
    ctx.strokeStyle = 'rgba(60,40,30,0.7)'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(x - r * 0.3, y + r * 1.05); ctx.lineTo(x - r * 0.16, y + r * 1.4); ctx.moveTo(x + r * 0.3, y + r * 1.05); ctx.lineTo(x + r * 0.16, y + r * 1.4); ctx.stroke();
  }
  function pagoda(ctx, x, y, tiers, w, color) {
    ctx.fillStyle = color;
    let yy = y, ww = w;
    for (let i = 0; i < tiers; i++) {
      const h = w * 0.32;
      ctx.fillRect(x - ww * 0.32, yy - h, ww * 0.64, h);
      ctx.beginPath();
      ctx.moveTo(x - ww * 0.62, yy - h + 2); ctx.quadraticCurveTo(x - ww * 0.4, yy - h - h * 0.15, x - ww * 0.3, yy - h - h * 0.55);
      ctx.lineTo(x + ww * 0.3, yy - h - h * 0.55); ctx.quadraticCurveTo(x + ww * 0.4, yy - h - h * 0.15, x + ww * 0.62, yy - h + 2); ctx.fill();
      yy -= h * 1.5; ww *= 0.82;
    }
    ctx.fillRect(x - 1.5, yy - w * 0.4, 3, w * 0.45);
  }
  function stupa(ctx, x, y, s, color) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(x - s, y); ctx.quadraticCurveTo(x - s * 0.7, y - s * 0.9, x - s * 0.18, y - s * 1.4);
    ctx.lineTo(x, y - s * 2.6); ctx.lineTo(x + s * 0.18, y - s * 1.4); ctx.quadraticCurveTo(x + s * 0.7, y - s * 0.9, x + s, y); ctx.fill();
  }
  function tower(ctx, x, y, h, color) {
    ctx.fillStyle = color; ctx.strokeStyle = color;
    const b = h * 0.32;
    ctx.beginPath(); ctx.moveTo(x - b / 2, y);
    ctx.quadraticCurveTo(x - b * 0.2, y - h * 0.35, x - h * 0.03, y - h * 0.9);
    ctx.lineTo(x + h * 0.03, y - h * 0.9); ctx.quadraticCurveTo(x + b * 0.2, y - h * 0.35, x + b / 2, y);
    ctx.lineTo(x + b * 0.3, y); ctx.quadraticCurveTo(x, y - h * 0.18, x - b * 0.3, y); ctx.closePath(); ctx.fill();
    ctx.fillRect(x - b * 0.36, y - h * 0.3, b * 0.72, h * 0.025);
    ctx.fillRect(x - b * 0.2, y - h * 0.58, b * 0.4, h * 0.02);
    ctx.fillRect(x - 1, y - h, 2, h * 0.12);
  }
  function castle(ctx, x, y, s, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x - s * 1.4, y - s * 0.9, s * 2.8, s * 0.9 + 4);
    const tw = [[-1.4, 1.6, 0.42], [1.4, 1.5, 0.42], [-0.35, 2.1, 0.5], [0.55, 1.3, 0.36]];
    for (const [dx, hh, ww] of tw) {
      const tx = x + dx * s, th = hh * s, tW = ww * s;
      ctx.fillRect(tx - tW / 2, y - th, tW, th);
      ctx.beginPath(); ctx.moveTo(tx - tW * 0.62, y - th); ctx.lineTo(tx, y - th - tW * 1.1); ctx.lineTo(tx + tW * 0.62, y - th); ctx.fill();
    }
    for (let i = -1.3; i < 1.3; i += 0.3) ctx.fillRect(x + i * s, y - s * 1.0, s * 0.15, s * 0.12);
  }
  function pyramid(ctx, x, y, w, color, light, step) {
    if (step) {
      ctx.fillStyle = color;
      const n = 6;
      for (let i = 0; i < n; i++) {
        const ww = w * (1 - i / n) , hh = w * 0.09;
        ctx.fillRect(x - ww / 2, y - hh * (i + 1), ww, hh + 1);
      }
      ctx.fillRect(x - w * 0.08, y - w * 0.09 * n - w * 0.1, w * 0.16, w * 0.1);
      return;
    }
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(x - w / 2, y); ctx.lineTo(x, y - w * 0.62); ctx.lineTo(x + w / 2, y); ctx.fill();
    ctx.fillStyle = light;
    ctx.beginPath(); ctx.moveTo(x, y - w * 0.62); ctx.lineTo(x + w / 2, y); ctx.lineTo(x + w * 0.12, y); ctx.fill();
  }
  function mesa(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(x - w * 0.62, y); ctx.lineTo(x - w * 0.45, y - h * 0.55); ctx.lineTo(x - w * 0.4, y - h);
    ctx.lineTo(x + w * 0.4, y - h); ctx.lineTo(x + w * 0.45, y - h * 0.55); ctx.lineTo(x + w * 0.62, y); ctx.fill();
  }
  function dunes(ctx, W, H, baseY, amp, color, rng) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(0, H);
    const ph = rng() * 6, f = 0.6 + rng() * 0.8;
    for (let x = 0; x <= W + 6; x += 6) {
      const t = x / W;
      const s = Math.sin(t * 6.28 * f + ph);
      const y = baseY - amp * (0.5 + 0.5 * Math.sign(s) * Math.pow(Math.abs(s), 0.7));
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  }
  function aurora(ctx, W, hy, rng) {
    const cols = [['rgba(80,255,180,', 'rgba(60,200,255,'], ['rgba(170,120,255,', 'rgba(80,255,190,']];
    for (let b = 0; b < 3; b++) {
      const c = cols[b % 2];
      const y0 = hy * (0.18 + b * 0.12), amp = hy * 0.08, ph = rng() * 6;
      for (let x = 0; x < W; x += 3) {
        const y = y0 + Math.sin(x / W * 5 + ph) * amp + Math.sin(x / W * 13 + ph * 2) * amp * 0.3;
        const h = hy * (0.12 + 0.1 * Math.sin(x / W * 7 + ph * 3) + 0.08);
        const g = ctx.createLinearGradient(0, y - h, 0, y);
        g.addColorStop(0, c[0] + '0)'); g.addColorStop(0.7, c[1] + '0.16)'); g.addColorStop(1, c[0] + '0.32)');
        ctx.fillStyle = g; ctx.fillRect(x, y - h, 3, h);
      }
    }
  }
  function terraces(ctx, W, H, baseY, color, pool, rng, green) {
    for (let i = 0; i < 7; i++) {
      const y = baseY + i * (H - baseY) * 0.11;
      const t = i / 7;
      ctx.fillStyle = green ? mix('#7dbb6a', '#2f5b35', t) : mix('#f4f6f7', '#c9d6dd', t);
      ctx.beginPath(); ctx.moveTo(0, H);
      const ph = rng() * 6;
      for (let x = 0; x <= W + 10; x += 10) {
        const yy = y + Math.sin(x / W * 9 + ph) * 6 + Math.sin(x / W * 23 + ph) * 3;
        ctx.lineTo(x, yy);
      }
      ctx.lineTo(W, H); ctx.fill();
      ctx.fillStyle = green ? 'rgba(150,210,230,0.35)' : pool;
      for (let k = 0; k < 4; k++) {
        const px = rng() * W, pw = 40 + rng() * 80;
        ctx.beginPath(); ctx.ellipse(px, y + 10, pw / 2, 5, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  function waterfall(ctx, x, w, y1, y2, rng) {
    const g = ctx.createLinearGradient(0, y1, 0, y2);
    g.addColorStop(0, 'rgba(230,245,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0.95)');
    ctx.fillStyle = g; ctx.fillRect(x, y1, w, y2 - y1);
    ctx.strokeStyle = 'rgba(160,200,230,0.5)'; ctx.lineWidth = 1;
    for (let i = 0; i < w / 4; i++) { const xx = x + rng() * w; ctx.beginPath(); ctx.moveTo(xx, y1); ctx.lineTo(xx, y2); ctx.stroke(); }
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    for (let i = 0; i < 18; i++) { ctx.beginPath(); ctx.arc(x + rng() * w, y2 - rng() * 12, 6 + rng() * 14, 0, Math.PI * 2); ctx.fill(); }
  }
  function bridge(ctx, W, y, color) {
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 3;
    const t1 = W * 0.28, t2 = W * 0.72, top = y - W * 0.32;
    ctx.fillRect(-10, y - 8, W + 20, 6);
    for (const t of [t1, t2]) { ctx.fillRect(t - 4, top, 8, W * 0.32); ctx.fillRect(t - 7, top + 8, 14, 4); ctx.fillRect(t - 7, top + W * 0.12, 14, 4); }
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-10, y - 30); ctx.quadraticCurveTo((-10 + t1) / 2, y - 8, t1, top);
    ctx.quadraticCurveTo(W / 2, y + 10, t2, top); ctx.quadraticCurveTo((t2 + W) / 2, y - 8, W + 10, y - 30); ctx.stroke();
    ctx.lineWidth = 0.8;
    for (let x = 0; x < W; x += 8) { ctx.beginPath(); ctx.moveTo(x, y - 8); ctx.lineTo(x, y - 8 - 30 * Math.abs(Math.sin((x / W) * Math.PI * 2))); ctx.stroke(); }
  }

  // ---------- sahneler ----------
  function horizonBand(ctx, W, hy, p) { haze(ctx, W, hy, hy * 0.25, p); }

  const SCENES = {
    mosque(c) {
      const { ctx, W, H, hy, p, rng, o } = c;
      hills(ctx, W, H, hy - H * 0.02, H * 0.05, layerColor(p, 0.15), rng);
      const base = hy + H * 0.02;
      const col = layerColor(p, 0.55);
      mosque(ctx, W * 0.32, base, W * 0.09, layerColor(p, 0.4));
      mosque(ctx, W * 0.74, base + 4, W * 0.12, col);
      buildings(ctx, W, base + 10, { minH: 6, maxH: 24, color: col, night: p.moon }, rng);
      if (o.water) { water(ctx, W, H, base + 12, p, c.sunInfo, rng); }
      else hills(ctx, W, H, base + H * 0.06, H * 0.03, layerColor(p, 0.85), rng);
    },
    chimney(c) {
      const { ctx, W, H, hy, p, rng } = c;
      mountains(ctx, W, H, hy, H * 0.1, 4, layerColor(p, 0.12), rng);
      for (let i = 0; i < 9; i++) {
        const bx = rng() * W, by = hy * (0.2 + rng() * 0.6), r = 6 + rng() * 14;
        const cs = [['#ff6b6b', '#ffd166'], ['#4ecdc4', '#f7fff7'], ['#ffd166', '#ef476f'], ['#a78bfa', '#fde68a'], ['#fb923c', '#fef3c7']][i % 5];
        ctx.globalAlpha = 0.65 + r / 40; balloon(ctx, bx, by, r, cs[0], cs[1]); ctx.globalAlpha = 1;
      }
      const rows = [[hy + H * 0.02, 0.35, 0.07], [hy + H * 0.08, 0.6, 0.1], [hy + H * 0.16, 0.85, 0.14]];
      for (const [y, t, s] of rows) {
        const col = layerColor(p, t), cap = layerColor(p, Math.min(1, t + 0.12));
        hills(ctx, W, H, y + 6, H * 0.02, col, rng);
        let x = -20;
        while (x < W + 20) { const h = H * s * (0.6 + rng() * 0.7); chimney(ctx, x, y + 8, h, h * 0.28, col, cap); x += h * (0.35 + rng() * 0.5); }
      }
    },
    terrace(c) {
      const { ctx, W, H, hy, p, rng, o } = c;
      mountains(ctx, W, H, hy, H * 0.08, 3, layerColor(p, 0.2), rng);
      terraces(ctx, W, H, hy, null, 'rgba(120,205,235,0.75)', rng, o.green);
    },
    ruins(c) {
      const { ctx, W, H, hy, p, rng, o } = c;
      hills(ctx, W, H, hy, H * 0.05, layerColor(p, 0.2), rng);
      const base = hy + H * 0.05;
      hills(ctx, W, H, base + 4, H * 0.025, layerColor(p, 0.5), rng);
      if (o.arches) arches(ctx, W * 0.1, base, 6, W * 0.13, H * 0.13, layerColor(p, 0.55));
      else if (o.pillars) { ctx.fillStyle = layerColor(p, 0.6); for (let i = 0; i < 7; i++) { const x = W * (0.1 + i * 0.13), h = H * (0.08 + rng() * 0.05); ctx.fillRect(x, base - h, W * 0.035, h); ctx.fillRect(x - W * 0.025, base - h, W * 0.085, H * 0.018); } }
      else if (o.stupa) { for (let i = 0; i < 5; i++) stupa(ctx, W * (0.15 + i * 0.18), base, W * (i === 2 ? 0.09 : 0.06), layerColor(p, 0.5 + (i === 2 ? 0.05 : 0))); }
      else columns(ctx, W * 0.18, base, 7, W * 0.11, H * 0.14, layerColor(p, 0.55), { pediment: rng() < 0.6, broken: true });
      if (o.horse) { ctx.fillStyle = layerColor(p, 0.7); const x = W * 0.8, y = base; ctx.fillRect(x - 30, y - 60, 60, 26); ctx.fillRect(x - 26, y - 34, 6, 34); ctx.fillRect(x + 20, y - 34, 6, 34); ctx.fillRect(x + 22, y - 90, 14, 34); ctx.fillRect(x + 22, y - 92, 28, 12); }
      hills(ctx, W, H, base + H * 0.07, H * 0.03, layerColor(p, 0.85), rng);
    },
    mountain(c) {
      const { ctx, W, H, hy, p, rng, o } = c;
      const snow = p.moon ? 'rgba(210,220,245,0.9)' : 'rgba(255,255,255,0.92)';
      if (o.single) {
        const pts = [[-50, hy + 10], [W * 0.2, hy - H * 0.05], [W * 0.5, hy - H * 0.3], [W * 0.62, hy - H * 0.22], [W * 0.72, hy - H * 0.25], [W + 50, hy]];
        fillPts(ctx, pts, H, layerColor(p, 0.3));
        ctx.fillStyle = snow; ctx.beginPath(); ctx.moveTo(W * 0.42, hy - H * 0.23); ctx.lineTo(W * 0.5, hy - H * 0.3); ctx.lineTo(W * 0.6, hy - H * 0.225); ctx.lineTo(W * 0.55, hy - H * 0.2); ctx.lineTo(W * 0.5, hy - H * 0.215); ctx.lineTo(W * 0.46, hy - H * 0.2); ctx.fill();
      } else {
        mountains(ctx, W, H, hy, H * 0.3, 3, layerColor(p, 0.12), rng, o.green ? null : snow);
        mountains(ctx, W, H, hy + H * 0.04, H * 0.2, 4, layerColor(p, 0.35), rng, o.green ? null : snow);
      }
      if (o.heads) { const col = layerColor(p, 0.6); ctx.fillStyle = col; const y = hy + H * 0.045; ctx.fillRect(W * 0.08, y - 6, W * 0.84, 10); for (let i = 0; i < 5; i++) { const x = W * (0.16 + i * 0.17), s = W * (0.045 + (i % 2) * 0.01); ctx.beginPath(); ctx.ellipse(x, y - s * 1.3, s * 0.85, s * 1.15, 0, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.moveTo(x - s * 0.7, y - s * 2.2); ctx.quadraticCurveTo(x, y - s * 3.4, x + s * 0.7, y - s * 2.2); ctx.fill(); ctx.fillRect(x - s * 0.9, y - s * 0.4, s * 1.8, s * 0.5); } }
      if (o.lake) {
        water(ctx, W, H, hy + H * 0.08, p, null, rng);
        for (let i = 0; i < 14; i++) pine(ctx, rng() * W, hy + H * 0.09, H * (0.04 + rng() * 0.05), layerColor(p, 0.7));
      } else {
        mountains(ctx, W, H, hy + H * 0.12, H * 0.12, 5, layerColor(p, o.green ? 0.6 : 0.6), rng);
        if (o.green) { ctx.fillStyle = layerColor(p, 0.75); for (let i = 0; i < 5; i++) ctx.fillRect(W * (0.3 + i * 0.06), hy + H * 0.1 - i * 4, W * 0.04, 8); }
      }
      hills(ctx, W, H, hy + H * 0.22, H * 0.04, layerColor(p, 0.9), rng);
    },
    sea(c) {
      const { ctx, W, H, hy, p, rng, o } = c;
      if (o.mountain || o.table) {
        if (o.table) mesa(ctx, W * 0.55, hy + 2, W * 0.8, H * 0.12, layerColor(p, 0.3));
        else mountains(ctx, W, H, hy + 2, H * 0.12, 3, layerColor(p, 0.25), rng, 'rgba(255,255,255,0.85)');
      } else hills(ctx, W, H, hy + 2, H * 0.03, layerColor(p, 0.2), rng);
      water(ctx, W, H, hy, p, c.sunInfo, rng);
      // yelkenli
      const bx = W * (0.25 + rng() * 0.5), by = hy + H * 0.04;
      ctx.fillStyle = layerColor(p, 0.6);
      ctx.beginPath(); ctx.moveTo(bx - 14, by); ctx.lineTo(bx + 14, by); ctx.lineTo(bx + 10, by + 5); ctx.lineTo(bx - 10, by + 5); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.moveTo(bx, by - 2); ctx.lineTo(bx, by - 26); ctx.lineTo(bx + 12, by - 2); ctx.fill();
      if (o.cliffs) { mountains(ctx, W * 0.45, H, hy + H * 0.2, H * 0.25, 2, layerColor(p, 0.7), rng); }
      if (o.palms) { for (let i = 0; i < 3; i++) palm(ctx, W * (0.75 + i * 0.09), H * 0.95, H * (0.18 + i * 0.03), layerColor(p, 0.92), rng); }
    },
    forest(c) {
      const { ctx, W, H, hy, p, rng, o } = c;
      mountains(ctx, W, H, hy, H * 0.16, 3, layerColor(p, 0.15), rng);
      if (o.lake) water(ctx, W, H, hy + H * 0.05, p, c.sunInfo, rng);
      const rows = o.lake ? [[hy + H * 0.05, 0.4, 0.05], [H * 0.86, 0.9, 0.16]] : [[hy + H * 0.02, 0.35, 0.05], [hy + H * 0.08, 0.55, 0.08], [hy + H * 0.16, 0.75, 0.11], [hy + H * 0.26, 0.92, 0.15]];
      for (const [y, t, s] of rows) {
        if (!o.lake || t < 0.5) { if (!o.lake) hills(ctx, W, H, y + 4, H * 0.015, layerColor(p, t), rng); }
        let x = -20;
        while (x < W + 20) {
          const h = H * s * (0.6 + rng() * 0.6);
          if (o.jungle) { palm(ctx, x, y + 8, h, layerColor(p, t), rng); x += h * 0.5; }
          else { pine(ctx, x, y + 8, h, layerColor(p, t)); x += h * (0.22 + rng() * 0.2); }
        }
        if (o.lake && t > 0.5) hills(ctx, W, H, y + 6, H * 0.01, layerColor(p, t), rng);
      }
    },
    town(c) {
      const { ctx, W, H, hy, p, rng, o } = c;
      hills(ctx, W, H, hy, H * 0.06, layerColor(p, 0.18), rng);
      const white = o.white;
      if (o.water) water(ctx, W, H, hy + H * 0.02, p, c.sunInfo, rng);
      const rows = o.water ? [[H * 0.72, 0.55], [H * 0.84, 0.8]] : [[hy + H * 0.06, 0.4], [hy + H * 0.13, 0.6], [hy + H * 0.21, 0.82]];
      for (const [y, t] of rows) {
        if (o.water) hills(ctx, W, H, y + 10, H * 0.03, layerColor(p, t + 0.08), rng);
        const col = white ? mix('#f4f1ea', layerColor(p, t), 0.25 + t * 0.2) : layerColor(p, t);
        const roof = white ? mix('#2e6fb3', layerColor(p, t), 0.3) : (o.stone ? layerColor(p, Math.max(0, t - 0.1)) : mix('#b4513a', layerColor(p, t), 0.55));
        houses(ctx, W, y, col, roof, rng, { flat: white || o.stone, windows: p.moon || p.stars > 0.4 ? 'rgba(255,210,130,0.85)' : null });
      }
      if (o.dome) dome(ctx, W * 0.55, hy + H * 0.06, W * 0.11, layerColor(p, 0.45));
    },
    castle(c) {
      const { ctx, W, H, hy, p, rng, o } = c;
      mountains(ctx, W, H, hy, H * 0.12, 3, layerColor(p, 0.15), rng);
      if (o.water) water(ctx, W, H, hy + H * 0.04, p, c.sunInfo, rng);
      if (o.cliff) {
        const pts = [[-20, H], [-20, hy - H * 0.05], [W * 0.3, hy - H * 0.08], [W * 0.45, hy + H * 0.02], [W * 0.5, H]];
        fillPts(ctx, pts, H, layerColor(p, 0.45));
        castle(ctx, W * 0.22, hy - H * 0.07, W * 0.07, layerColor(p, 0.55));
      } else {
        hills(ctx, W, H, hy + H * 0.08, H * 0.06, layerColor(p, 0.45), rng, 0.6);
        castle(ctx, W * 0.5, hy + H * 0.03, W * 0.1, layerColor(p, 0.55));
      }
      if (o.forest || !o.water) { let x = -10; while (x < W + 10) { const h = H * (0.06 + rng() * 0.05); pine(ctx, x, hy + H * 0.18, h, layerColor(p, 0.75)); x += h * 0.3; } }
      hills(ctx, W, H, hy + H * 0.24, H * 0.03, layerColor(p, 0.9), rng);
    },
    city(c) {
      const { ctx, W, H, hy, p, rng, o } = c;
      if (o.desert) dunes(ctx, W, H, hy, H * 0.03, layerColor(p, 0.15), rng);
      buildings(ctx, W, hy + H * 0.03, { minH: H * 0.06, maxH: H * (o.tall ? 0.22 : 0.14), color: layerColor(p, 0.3), night: p.moon, tall: o.tall }, rng);
      if (o.clock) { ctx.fillStyle = layerColor(p, 0.45); const x = W * 0.7, y = hy + H * 0.05; ctx.fillRect(x - 10, y - H * 0.24, 20, H * 0.24); ctx.beginPath(); ctx.moveTo(x - 12, y - H * 0.24); ctx.lineTo(x, y - H * 0.29); ctx.lineTo(x + 12, y - H * 0.24); ctx.fill(); ctx.fillStyle = 'rgba(255,230,170,0.9)'; ctx.beginPath(); ctx.arc(x, y - H * 0.2, 6, 0, 7); ctx.fill(); }
      buildings(ctx, W, hy + H * 0.1, { minH: H * 0.04, maxH: H * 0.12, color: layerColor(p, 0.6), night: p.moon, tall: o.tall }, rng);
      buildings(ctx, W, hy + H * 0.2, { minH: H * 0.03, maxH: H * 0.08, color: layerColor(p, 0.88), night: p.moon }, rng);
    },
    harbor(c) {
      const { ctx, W, H, hy, p, rng, o } = c;
      if (o.mountain) mountains(ctx, W, H, hy, H * 0.14, 3, layerColor(p, 0.18), rng, o.mountain && !p.moon ? 'rgba(255,255,255,0.8)' : null);
      if (o.old) houses(ctx, W, hy, layerColor(p, 0.35), layerColor(p, 0.3), rng, { flat: false, windows: p.moon ? 'rgba(255,210,130,0.85)' : null });
      else buildings(ctx, W, hy, { minH: H * 0.04, maxH: H * (o.tall ? 0.2 : 0.11), color: layerColor(p, 0.35), night: p.moon, tall: o.tall }, rng);
      if (o.needle) { ctx.fillStyle = layerColor(p, 0.4); const x = W * 0.35; ctx.fillRect(x - 3, hy - H * 0.3, 6, H * 0.3); ctx.beginPath(); ctx.ellipse(x, hy - H * 0.22, 12, 7, 0, 0, 7); ctx.fill(); }
      if (o.opera) { ctx.fillStyle = mix('#f5f0e6', layerColor(p, 0.4), 0.4); const x = W * 0.6, y = hy + 2; for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.moveTo(x + k * 18, y); ctx.quadraticCurveTo(x + k * 18 + 2, y - 30 + k * 4, x + k * 18 + 26, y - 34 + k * 5); ctx.lineTo(x + k * 18 + 18, y); ctx.fill(); } }
      water(ctx, W, H, hy, p, c.sunInfo, rng);
      if (o.bridge) bridge(ctx, W, hy + H * 0.1, layerColor(p, 0.65));
      // yansıyan ışıklar
      if (p.moon) { for (let i = 0; i < 60; i++) { ctx.fillStyle = 'rgba(255,210,140,' + (0.15 + rng() * 0.3) + ')'; ctx.fillRect(rng() * W, hy + 3 + rng() * H * 0.12, 1 + rng() * 6, 1.5); } }
    },
    tower(c) {
      const { ctx, W, H, hy, p, rng } = c;
      buildings(ctx, W, hy + H * 0.03, { minH: H * 0.03, maxH: H * 0.07, color: layerColor(p, 0.3), night: p.moon }, rng);
      tower(ctx, W * 0.62, hy + H * 0.06, H * 0.36, layerColor(p, 0.5));
      houses(ctx, W, hy + H * 0.12, layerColor(p, 0.7), layerColor(p, 0.6), rng, {});
      ctx.fillStyle = layerColor(p, 0.88);
      for (let i = 0; i < 12; i++) { const x = rng() * W; ctx.beginPath(); ctx.arc(x, hy + H * 0.2, 14 + rng() * 18, 0, 7); ctx.fill(); }
      hills(ctx, W, H, hy + H * 0.21, H * 0.02, layerColor(p, 0.9), rng);
    },
    pagoda(c) {
      const { ctx, W, H, hy, p, rng, o } = c;
      if (o.fuji) {
        const pts = [[-30, hy + 8], [W * 0.2, hy - H * 0.04], [W * 0.42, hy - H * 0.24], [W * 0.56, hy - H * 0.24], [W * 0.8, hy - H * 0.04], [W + 30, hy + 8]];
        fillPts(ctx, pts, H, layerColor(p, 0.22));
        ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.beginPath(); ctx.moveTo(W * 0.36, hy - H * 0.19); ctx.lineTo(W * 0.42, hy - H * 0.24); ctx.lineTo(W * 0.56, hy - H * 0.24); ctx.lineTo(W * 0.62, hy - H * 0.19); ctx.lineTo(W * 0.56, hy - H * 0.17); ctx.lineTo(W * 0.5, hy - H * 0.2); ctx.lineTo(W * 0.44, hy - H * 0.17); ctx.fill();
      } else mountains(ctx, W, H, hy, H * 0.12, 3, layerColor(p, 0.18), rng);
      hills(ctx, W, H, hy + H * 0.05, H * 0.04, layerColor(p, 0.4), rng);
      if (o.stupa) { stupa(ctx, W * 0.3, hy + H * 0.07, W * 0.08, layerColor(p, 0.55)); stupa(ctx, W * 0.68, hy + H * 0.08, W * 0.06, layerColor(p, 0.6)); }
      else { pagoda(ctx, W * 0.7, hy + H * 0.08, 5, W * 0.17, layerColor(p, 0.55)); pagoda(ctx, W * 0.25, hy + H * 0.07, 3, W * 0.1, layerColor(p, 0.48)); }
      // kiraz dalları
      ctx.fillStyle = 'rgba(255,170,200,0.55)';
      for (let i = 0; i < 26; i++) { ctx.beginPath(); ctx.arc(rng() * W * 0.3, H * 0.08 + rng() * H * 0.12, 6 + rng() * 10, 0, 7); ctx.fill(); }
      hills(ctx, W, H, hy + H * 0.16, H * 0.03, layerColor(p, 0.85), rng);
    },
    wall(c) {
      const { ctx, W, H, hy, p, rng } = c;
      mountains(ctx, W, H, hy, H * 0.14, 3, layerColor(p, 0.15), rng);
      const pts = mountainPts(W, hy + H * 0.12, H * 0.12, 3, rng, false);
      fillPts(ctx, pts, H, layerColor(p, 0.45));
      ctx.strokeStyle = layerColor(p, 0.7); ctx.lineWidth = 7; ctx.lineJoin = 'round';
      ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y - 4) : ctx.moveTo(x, y - 4)); ctx.stroke();
      ctx.fillStyle = layerColor(p, 0.7);
      for (let i = 0; i < pts.length; i += 6) { const [x, y] = pts[i]; ctx.fillRect(x - 3, y - 12, 6, 6); }
      for (let i = 4; i < pts.length; i += 22) { const [x, y] = pts[i]; ctx.fillRect(x - 9, y - 24, 18, 22); ctx.fillRect(x - 11, y - 27, 22, 4); }
      hills(ctx, W, H, hy + H * 0.24, H * 0.04, layerColor(p, 0.9), rng);
    },
    island(c) {
      const { ctx, W, H, hy, p, rng, o } = c;
      water(ctx, W, H, hy, p, c.sunInfo, rng);
      const ix = W * (0.3 + rng() * 0.4);
      ctx.fillStyle = layerColor(p, 0.35);
      if (o.volcano) { ctx.beginPath(); ctx.moveTo(ix - W * 0.35, hy + 2); ctx.lineTo(ix - W * 0.05, hy - H * 0.14); ctx.lineTo(ix + W * 0.04, hy - H * 0.15); ctx.lineTo(ix + W * 0.35, hy + 2); ctx.fill(); }
      else { ctx.beginPath(); ctx.ellipse(ix, hy + 2, W * 0.22, H * 0.035, 0, Math.PI, 0); ctx.fill(); }
      for (let i = 0; i < 4; i++) palm(ctx, ix - W * 0.12 + i * W * 0.07, hy - H * 0.01, H * (0.06 + rng() * 0.03), layerColor(p, 0.45), rng);
      // su üstü bungalov
      if (!o.volcano) { ctx.fillStyle = layerColor(p, 0.6); for (let i = 0; i < 4; i++) { const x = W * (0.6 + i * 0.09), y = hy + H * 0.07; ctx.fillRect(x - 2, y, 2, 14); ctx.fillRect(x + 14, y, 2, 14); ctx.fillRect(x - 4, y - 10, 22, 10); ctx.beginPath(); ctx.moveTo(x - 7, y - 10); ctx.lineTo(x + 7, y - 20); ctx.lineTo(x + 21, y - 10); ctx.fill(); } }
      // kum ve palmiye ön plan
      ctx.fillStyle = mix('#f5deb3', layerColor(p, 0.5), 0.45);
      ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, H * 0.86); ctx.quadraticCurveTo(W * 0.4, H * 0.8, W, H * 0.9); ctx.lineTo(W, H); ctx.fill();
      palm(ctx, W * 0.1, H * 0.88, H * 0.28, layerColor(p, 0.92), rng);
      palm(ctx, W * 0.9, H * 0.92, H * 0.22, layerColor(p, 0.92), rng);
    },
    karst(c) {
      const { ctx, W, H, hy, p, rng } = c;
      water(ctx, W, H, hy, p, c.sunInfo, rng);
      for (let layer = 0; layer < 3; layer++) {
        const t = 0.2 + layer * 0.25;
        const n = 4 + layer;
        for (let i = 0; i < n; i++) {
          const x = rng() * W, w = W * (0.06 + rng() * 0.07) * (1 + layer * 0.4), h = H * (0.08 + rng() * 0.1) * (1 + layer * 0.35);
          const y = hy + layer * H * 0.06;
          ctx.fillStyle = layerColor(p, t);
          ctx.beginPath(); ctx.moveTo(x - w, y); ctx.bezierCurveTo(x - w, y - h * 0.8, x - w * 0.5, y - h, x, y - h); ctx.bezierCurveTo(x + w * 0.6, y - h, x + w, y - h * 0.7, x + w, y); ctx.fill();
        }
      }
      ctx.fillStyle = layerColor(p, 0.8);
      const bx = W * 0.3, by = hy + H * 0.2;
      ctx.beginPath(); ctx.moveTo(bx - 24, by); ctx.lineTo(bx + 24, by); ctx.lineTo(bx + 18, by + 7); ctx.lineTo(bx - 18, by + 7); ctx.fill();
      ctx.fillStyle = 'rgba(200,80,60,0.85)'; ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo(bx + 18, by - 20, bx + 4, by - 38); ctx.lineTo(bx - 14, by - 4); ctx.fill();
    },
    dome(c) {
      const { ctx, W, H, hy, p, rng } = c;
      hills(ctx, W, H, hy, H * 0.02, layerColor(p, 0.12), rng);
      const col = mix('#fbf6ee', layerColor(p, 0.25), 0.35);
      const x = W / 2, y = hy + H * 0.04, s = W * 0.12;
      ctx.fillStyle = col;
      ctx.fillRect(x - s * 1.4, y - s * 0.95, s * 2.8, s * 0.95);
      ctx.beginPath(); ctx.moveTo(x - s * 0.85, y - s * 0.95); ctx.bezierCurveTo(x - s * 1.1, y - s * 1.9, x - s * 0.2, y - s * 2.1, x, y - s * 2.45); ctx.bezierCurveTo(x + s * 0.2, y - s * 2.1, x + s * 1.1, y - s * 1.9, x + s * 0.85, y - s * 0.95); ctx.fill();
      for (const dx of [-0.95, 0.95]) dome(ctx, x + dx * s, y - s * 0.95, s * 0.28, col);
      for (const dx of [-2.1, 2.1]) minaret(ctx, x + dx * s, y, s * 2.1, s * 0.16, col);
      ctx.fillStyle = layerColor(p, 0.4);
      for (const dx of [-0.6, 0, 0.6]) { ctx.beginPath(); ctx.moveTo(x + dx * s - s * 0.16, y); ctx.lineTo(x + dx * s - s * 0.16, y - s * 0.5); ctx.quadraticCurveTo(x + dx * s, y - s * 0.75, x + dx * s + s * 0.16, y - s * 0.5); ctx.lineTo(x + dx * s + s * 0.16, y); ctx.fill(); }
      // yansıma havuzu
      ctx.fillStyle = layerColor(p, 0.6); ctx.fillRect(0, y, W, H - y);
      const g = ctx.createLinearGradient(0, y, 0, H);
      g.addColorStop(0, p.water[0]); g.addColorStop(1, p.water[1]);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(x - s * 0.5, y + 8); ctx.lineTo(x + s * 0.5, y + 8); ctx.lineTo(x + W * 0.3, H); ctx.lineTo(x - W * 0.3, H); ctx.fill();
      for (let i = 0; i < 10; i++) { const t = i / 10; const yy = y + 8 + (H - y) * t; const off = s * 0.6 + W * 0.25 * t; pine(ctx, x - off - 10, yy + 10, 20 + 40 * t, layerColor(p, 0.75)); pine(ctx, x + off + 10, yy + 10, 20 + 40 * t, layerColor(p, 0.75)); }
    },
    desert(c) {
      const { ctx, W, H, hy, p, rng, o } = c;
      dunes(ctx, W, H, hy, H * 0.03, layerColor(p, 0.12), rng);
      if (o.rock) { ctx.fillStyle = mix('#c4552f', layerColor(p, 0.3), 0.45); ctx.beginPath(); ctx.moveTo(W * 0.15, hy + H * 0.03); ctx.bezierCurveTo(W * 0.2, hy - H * 0.1, W * 0.75, hy - H * 0.11, W * 0.86, hy + H * 0.03); ctx.fill(); }
      if (o.river) { water(ctx, W, H, hy + H * 0.06, p, c.sunInfo, rng); for (let i = 0; i < 6; i++) palm(ctx, rng() * W, hy + H * 0.065, H * (0.04 + rng() * 0.03), layerColor(p, 0.5), rng); ctx.fillStyle = 'rgba(255,255,255,0.8)'; const bx = W * 0.6, by = hy + H * 0.11; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, by - 30); ctx.lineTo(bx + 20, by); ctx.fill(); }
      else {
        dunes(ctx, W, H, hy + H * 0.06, H * 0.05, mix('#e8b26a', layerColor(p, 0.35), 0.55), rng);
        dunes(ctx, W, H, hy + H * 0.14, H * 0.06, mix('#d99a4e', layerColor(p, 0.6), 0.55), rng);
        // deve kervanı
        ctx.fillStyle = layerColor(p, 0.75);
        const cy = hy + H * 0.12;
        for (let i = 0; i < 4; i++) { const x = W * (0.35 + i * 0.07); ctx.beginPath(); ctx.ellipse(x, cy - 12, 9, 6, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(x - 1, cy - 17, 4, 0, 7); ctx.fill(); ctx.fillRect(x - 7, cy - 10, 2, 10); ctx.fillRect(x + 5, cy - 10, 2, 10); ctx.fillRect(x + 7, cy - 22, 3, 11); ctx.fillRect(x + 7, cy - 23, 6, 3); }
        dunes(ctx, W, H, hy + H * 0.25, H * 0.06, mix('#c98543', layerColor(p, 0.85), 0.5), rng);
      }
    },
    pyramid(c) {
      const { ctx, W, H, hy, p, rng, o } = c;
      if (o.step) {
        hills(ctx, W, H, hy, H * 0.05, layerColor(p, 0.2), rng);
        pyramid(ctx, W * 0.55, hy + H * 0.06, W * 0.5, layerColor(p, 0.45), null, true);
        let x = -10; while (x < W + 10) { const h = H * (0.08 + rng() * 0.06); palm(ctx, x, hy + H * 0.2, h, layerColor(p, 0.8), rng); x += h * 0.5; }
        return;
      }
      dunes(ctx, W, H, hy, H * 0.02, layerColor(p, 0.12), rng);
      const lt = mix('#f2c27b', layerColor(p, 0.2), 0.4);
      pyramid(ctx, W * 0.25, hy + H * 0.02, W * 0.22, layerColor(p, 0.3), lt);
      pyramid(ctx, W * 0.58, hy + H * 0.035, W * 0.42, layerColor(p, 0.38), lt);
      pyramid(ctx, W * 0.86, hy + H * 0.04, W * 0.16, layerColor(p, 0.42), lt);
      dunes(ctx, W, H, hy + H * 0.1, H * 0.04, mix('#e0a85c', layerColor(p, 0.55), 0.5), rng);
      dunes(ctx, W, H, hy + H * 0.22, H * 0.05, mix('#c98543', layerColor(p, 0.85), 0.5), rng);
    },
    savanna(c) {
      const { ctx, W, H, hy, p, rng, o } = c;
      if (o.mountain) {
        const pts = [[-30, hy + 6], [W * 0.25, hy - H * 0.06], [W * 0.45, hy - H * 0.13], [W * 0.62, hy - H * 0.13], [W * 0.85, hy - H * 0.05], [W + 30, hy + 6]];
        fillPts(ctx, pts, H, layerColor(p, 0.2));
        ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ctx.moveTo(W * 0.4, hy - H * 0.115); ctx.lineTo(W * 0.45, hy - H * 0.13); ctx.lineTo(W * 0.62, hy - H * 0.13); ctx.lineTo(W * 0.67, hy - H * 0.11); ctx.lineTo(W * 0.53, hy - H * 0.115); ctx.fill();
      } else hills(ctx, W, H, hy, H * 0.02, layerColor(p, 0.15), rng);
      hills(ctx, W, H, hy + H * 0.04, H * 0.015, layerColor(p, 0.4), rng);
      for (let i = 0; i < 5; i++) acacia(ctx, rng() * W, hy + H * 0.05, H * (0.06 + rng() * 0.04), layerColor(p, 0.5), o.baobab);
      // zürafalar
      if (!o.baobab) {
        ctx.fillStyle = layerColor(p, 0.7);
        for (let i = 0; i < 2; i++) { const x = W * (0.3 + i * 0.35), y = hy + H * 0.13; ctx.beginPath(); ctx.ellipse(x, y - 30, 16, 9, -0.1, 0, 7); ctx.fill(); ctx.fillRect(x - 12, y - 26, 3, 26); ctx.fillRect(x + 10, y - 26, 3, 26); ctx.beginPath(); ctx.moveTo(x + 8, y - 36); ctx.lineTo(x + 22, y - 78); ctx.lineTo(x + 28, y - 76); ctx.lineTo(x + 16, y - 32); ctx.fill(); ctx.beginPath(); ctx.ellipse(x + 28, y - 78, 7, 4, 0.3, 0, 7); ctx.fill(); }
      }
      hills(ctx, W, H, hy + H * 0.16, H * 0.02, layerColor(p, 0.75), rng);
      acacia(ctx, W * 0.82, H * 0.96, H * 0.3, layerColor(p, 0.95), o.baobab);
    },
    waterfall(c) {
      const { ctx, W, H, hy, p, rng } = c;
      mountains(ctx, W, H, hy - H * 0.04, H * 0.08, 3, layerColor(p, 0.15), rng);
      const top = hy - H * 0.02, bot = hy + H * 0.2;
      ctx.fillStyle = layerColor(p, 0.45); ctx.fillRect(0, top, W, H - top);
      waterfall(ctx, W * 0.18, W * 0.64, top, bot, rng);
      water(ctx, W, H, bot, p, null, rng);
      for (let i = 0; i < 16; i++) { const x = rng() * W; if (x > W * 0.15 && x < W * 0.85) continue; pine(ctx, x, top + 4, H * (0.05 + rng() * 0.04), layerColor(p, 0.7)); }
      // gökkuşağı
      ctx.lineWidth = 5;
      ['rgba(255,90,90,0.25)', 'rgba(255,200,80,0.25)', 'rgba(120,230,120,0.25)', 'rgba(90,160,255,0.25)', 'rgba(170,110,255,0.22)'].forEach((s, i) => { ctx.strokeStyle = s; ctx.beginPath(); ctx.arc(W * 0.5, bot + H * 0.05, W * 0.42 - i * 5, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); });
      for (let i = 0; i < 9; i++) pine(ctx, rng() * W, H * 0.98, H * (0.12 + rng() * 0.08), layerColor(p, 0.92));
    },
    aurora(c) {
      const { ctx, W, H, hy, p, rng, o } = c;
      aurora(ctx, W, hy, rng);
      const snow = '#c8d7f5';
      mountains(ctx, W, H, hy, H * 0.14, 3, mix('#8ea3cc', p.far, 0.5), rng, 'rgba(230,238,255,0.9)');
      if (o.ice) { ctx.fillStyle = mix('#dfe9ff', p.far, 0.3); for (let i = 0; i < 6; i++) { const x = rng() * W, w = 30 + rng() * 60; ctx.beginPath(); ctx.moveTo(x - w, hy + H * 0.08); ctx.lineTo(x - w * 0.6, hy + H * 0.02 - rng() * 30); ctx.lineTo(x + w * 0.4, hy + H * 0.03 - rng() * 20); ctx.lineTo(x + w, hy + H * 0.08); ctx.fill(); } water(ctx, W, H, hy + H * 0.08, p, null, rng); }
      hills(ctx, W, H, hy + H * 0.08, H * 0.03, mix(snow, p.near, 0.35), rng);
      if (o.forest || !o.ice) { let x = -10; while (x < W + 10) { const h = H * (0.05 + rng() * 0.06); pine(ctx, x, hy + H * 0.14, h, layerColor(p, 0.85)); x += h * 0.35; } }
      hills(ctx, W, H, hy + H * 0.2, H * 0.03, mix(snow, p.near, 0.15), rng);
      if (!o.ice) { ctx.fillStyle = layerColor(p, 0.9); const x = W * 0.72, y = hy + H * 0.2; ctx.fillRect(x - 16, y - 18, 32, 18); ctx.beginPath(); ctx.moveTo(x - 22, y - 18); ctx.lineTo(x, y - 36); ctx.lineTo(x + 22, y - 18); ctx.fill(); ctx.fillStyle = 'rgba(255,200,110,0.95)'; ctx.fillRect(x - 6, y - 12, 6, 6); }
    },
    snow(c) {
      const { ctx, W, H, hy, p, rng, o } = c;
      const snowc = p.moon ? '#c7d4f0' : '#ffffff';
      mountains(ctx, W, H, hy, H * 0.2, 3, mix('#a9bfdc', p.far, 0.4), rng, 'rgba(255,255,255,0.95)');
      hills(ctx, W, H, hy + H * 0.06, H * 0.04, mix(snowc, p.far, 0.3), rng);
      if (o.town) houses(ctx, W, hy + H * 0.1, layerColor(p, 0.6), mix('#ffffff', layerColor(p, 0.4), 0.3), rng, { windows: 'rgba(255,205,120,0.9)' });
      let x = -10;
      while (x < W + 10) { const h = H * (0.07 + rng() * 0.07); pine(ctx, x, hy + H * 0.18, h, layerColor(p, 0.75)); x += h * 0.4; }
      hills(ctx, W, H, hy + H * 0.2, H * 0.04, mix(snowc, p.near, 0.12), rng);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      for (let i = 0; i < 120; i++) { ctx.beginPath(); ctx.arc(rng() * W, rng() * H, rng() * 1.8 + 0.4, 0, 7); ctx.fill(); }
    },
    canyon(c) {
      const { ctx, W, H, hy, p, rng, o } = c;
      const rock = (t) => mix('#d06a3c', layerColor(p, t), 0.35 + t * 0.4);
      if (o.buttes) {
        hills(ctx, W, H, hy + 4, H * 0.01, rock(0.1), rng);
        mesa(ctx, W * 0.22, hy + 4, W * 0.14, H * 0.17, rock(0.3));
        mesa(ctx, W * 0.55, hy + 4, W * 0.26, H * 0.12, rock(0.35));
        mesa(ctx, W * 0.84, hy + 4, W * 0.1, H * 0.2, rock(0.3));
      } else {
        for (let i = 0; i < 3; i++) { const pts = mountainPts(W, hy + i * H * 0.07, H * (0.1 + i * 0.03), 3 + i, rng, false).map(([x, y]) => [x, Math.round(y / 10) * 10]); fillPts(ctx, pts, H, rock(0.15 + i * 0.25)); }
      }
      if (c.name === 'Petra') {
        const x = W * 0.5, y = hy + H * 0.12; ctx.fillStyle = rock(0.6);
        ctx.fillRect(x - 60, y - 110, 120, 110);
        ctx.fillStyle = rock(0.8); for (let i = 0; i < 6; i++) ctx.fillRect(x - 52 + i * 20, y - 60, 8, 60);
        ctx.fillRect(x - 60, y - 70, 120, 6); ctx.beginPath(); ctx.moveTo(x - 50, y - 70); ctx.lineTo(x, y - 90); ctx.lineTo(x + 50, y - 70); ctx.fill(); ctx.fillRect(x - 12, y - 110, 24, 20);
      }
      hills(ctx, W, H, hy + H * 0.25, H * 0.03, rock(0.9), rng);
    },
  };

  function drawScene(canvas, placeIdx, place, opts = {}) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = opts.w || canvas.clientWidth || window.innerWidth;
    const H = opts.h || canvas.clientHeight || window.innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const [name, , sceneName, palName, o = {}] = place;
    const p = PAL[palName] || PAL.day;
    const rng = rngFrom(placeIdx * 7919 + 13);
    const hy = H * (opts.horizon || 0.5);
    sky(ctx, W, H, p, hy);
    stars(ctx, W, H, hy, p, rng);
    const sunInfo = sceneName === 'aurora' ? null : sun(ctx, W, H, hy, p, rng);
    if (sceneName === 'aurora' && p.moon) sun(ctx, W, H, hy * 0.6, p, rng);
    clouds(ctx, W, hy, p, rng, sceneName === 'desert' ? 1 : 3);
    horizonBand(ctx, W, hy, p);
    const fn = SCENES[sceneName] || SCENES.mountain;
    try { fn({ ctx, W, H, hy, p, rng, o, sunInfo, name }); } catch (e) { console.warn('sahne', e); }
    // alt kısım hafif karartma (okunabilirlik)
    if (!opts.noShade) {
      const g = ctx.createLinearGradient(0, H * 0.45, 0, H);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.28)');
      ctx.fillStyle = g; ctx.fillRect(0, H * 0.45, W, H * 0.55);
    }
    return p;
  }

  window.NQScene = { draw: drawScene, palettes: PAL };
})();

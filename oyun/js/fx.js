// Nesquica — efektler (konfeti, parıltı, uçan altın)
(function () {
  const cv = document.getElementById('fx');
  const ctx = cv.getContext('2d');
  let parts = [], raf = 0, W = 0, H = 0, dpr = 1;
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize); resize();
  const COLORS = ['#ffd23f', '#ff4d6d', '#4cc9f0', '#7ef07a', '#b78cff', '#ff9f1c', '#ffffff'];
  function loop() {
    ctx.clearRect(0, 0, W, H);
    const now = performance.now();
    parts = parts.filter(p => now - p.t0 < p.life);
    for (const p of parts) {
      const k = (now - p.t0) / p.life;
      p.vy += p.g; p.vx *= p.drag; p.vy *= p.drag;
      p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      ctx.save();
      ctx.globalAlpha = Math.min(1, (1 - k) * 2);
      ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.fillStyle = p.c;
      if (p.kind === 'conf') { ctx.scale(1, Math.cos(p.rot * 2)); ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); }
      else if (p.kind === 'spark') {
        ctx.beginPath();
        for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; ctx.lineTo(Math.cos(a) * p.s, Math.sin(a) * p.s); ctx.lineTo(Math.cos(a + Math.PI / 4) * p.s * 0.3, Math.sin(a + Math.PI / 4) * p.s * 0.3); }
        ctx.fill();
      } else { ctx.beginPath(); ctx.arc(0, 0, p.s, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    }
    if (parts.length) raf = requestAnimationFrame(loop); else { raf = 0; ctx.clearRect(0, 0, W, H); }
  }
  function kick() { if (!raf) raf = requestAnimationFrame(loop); }

  const FX = {
    confetti(n = 140) {
      const t0 = performance.now();
      for (let i = 0; i < n; i++) {
        const fromLeft = i % 2 === 0;
        parts.push({
          kind: 'conf', x: fromLeft ? -10 : W + 10, y: H * (0.35 + Math.random() * 0.3),
          vx: (fromLeft ? 1 : -1) * (6 + Math.random() * 9), vy: -(8 + Math.random() * 10), g: 0.35, drag: 0.985,
          rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, s: 8 + Math.random() * 8,
          c: COLORS[i % COLORS.length], t0: t0 + Math.random() * 200, life: 2600 + Math.random() * 1200,
        });
      }
      kick();
    },
    sparkle(x, y, n = 14, color) {
      const t0 = performance.now();
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, v = 2 + Math.random() * 4;
        parts.push({ kind: i % 3 ? 'spark' : 'dot', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 0.05, drag: 0.94, rot: 0, vr: 0.1, s: 3 + Math.random() * 5, c: color || COLORS[i % 3], t0, life: 600 + Math.random() * 400 });
      }
      kick();
    },
    floatText(x, y, text, color) {
      const el = document.createElement('div');
      el.className = 'floattext'; el.textContent = text; el.style.left = x + 'px'; el.style.top = y + 'px';
      if (color) el.style.color = color;
      document.body.appendChild(el);
      setTimeout(() => el.remove(), 1000);
    },
    // uçan öğe: from/to = DOMRect veya {x,y}
    fly(html, from, to, opts = {}) {
      return new Promise(res => {
        const el = document.createElement('div');
        el.className = 'fly ' + (opts.cls || '');
        el.innerHTML = html;
        const s = opts.size || 40;
        el.style.width = s + 'px'; el.style.height = s + 'px'; el.style.fontSize = (opts.font || s * 0.62) + 'px';
        const fx = from.x !== undefined && from.width === undefined ? from.x : from.left + from.width / 2;
        const fy = from.y !== undefined && from.height === undefined ? from.y : from.top + from.height / 2;
        const tx = to.x !== undefined && to.width === undefined ? to.x : to.left + to.width / 2;
        const ty = to.y !== undefined && to.height === undefined ? to.y : to.top + to.height / 2;
        el.style.left = (fx - s / 2) + 'px'; el.style.top = (fy - s / 2) + 'px';
        document.body.appendChild(el);
        const dur = opts.dur || 420;
        const ts = opts.toSize ? opts.toSize / s : 1;
        const mx = (tx - fx) * 0.5 + (opts.arc || 0), my = (ty - fy) * 0.5 - Math.abs(opts.arc || 0);
        const anim = el.animate([
          { transform: 'translate(0,0) scale(1)' },
          { transform: `translate(${mx}px,${my}px) scale(${(1 + ts) / 2 * 1.08})`, offset: 0.55 },
          { transform: `translate(${tx - fx}px,${ty - fy}px) scale(${ts})` },
        ], { duration: dur, delay: opts.delay || 0, easing: 'cubic-bezier(.45,.05,.4,1)', fill: 'both' });
        anim.onfinish = () => { el.remove(); res(); };
      });
    },
  };
  window.NQFX = FX;
})();

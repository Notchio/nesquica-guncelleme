// Nesquica — oyun tahtası: bulmaca ızgarası + harf çarkı
(function () {
  const UPMAP = { i: 'İ', ı: 'I' };
  const UP = s => [...s].map(ch => UPMAP[ch] || ch.toLocaleUpperCase('tr-TR')).join('');
  const I = window.NQIcon;
  const FX = () => window.NQFX;
  const A = (n, a) => window.NQAudio.play(n, a);
  const wait = ms => new Promise(r => setTimeout(r, ms));

  class Board {
    constructor(container, level, opts) {
      this.c = container; this.level = level; this.o = opts;
      this.words = level.w.map(([w, r, c, d]) => ({ w, chars: [...w], r, c, d, keys: [], found: false }));
      this.cells = new Map();
      let gw = 0, gh = 0;
      this.words.forEach((wd, wi) => {
        wd.chars.forEach((ch, k) => {
          const r = wd.d ? wd.r + k : wd.r, c = wd.d ? wd.c : wd.c + k;
          const key = r + ',' + c;
          wd.keys.push(key);
          if (!this.cells.has(key)) this.cells.set(key, { r, c, ch, on: false, hinted: false, el: null, words: [] });
          this.cells.get(key).words.push(wi);
          gw = Math.max(gw, c + 1); gh = Math.max(gh, r + 1);
        });
      });
      this.gw = gw; this.gh = gh;
      this.letters = [...level.l];
      this.order = this.letters.map((_, i) => i);
      this.shuffleOrder(true);
      this.path = []; this.dragging = false; this.busy = false; this.targetMode = false; this.done = false;
      this.bonusFound = new Set();
      this.build();
      this.restore(opts.progress);
      this.layout();
      this._onResize = () => this.layout();
      window.addEventListener('resize', this._onResize);
      // kayıttan açılan bölüm zaten tamamsa bitir
      if ([...this.cells.values()].every(c => c.on)) setTimeout(() => this.checkDone(), 500);
    }

    // ---------- kurulum ----------
    build() {
      const c = this.c;
      c.innerHTML = '';
      this.gridZone = el('div', 'grid-zone'); this.grid = el('div', 'grid'); this.gridZone.appendChild(this.grid);
      this.prevZone = el('div', 'preview-zone'); this.prev = el('div', 'preview'); this.prevZone.appendChild(this.prev);
      this.wheelZone = el('div', 'wheel-zone');
      this.wheel = el('div', 'wheel');
      this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); this.svg.setAttribute('class', 'lines');
      this.line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
      this.line.setAttribute('fill', 'none'); this.line.setAttribute('stroke-linecap', 'round'); this.line.setAttribute('stroke-linejoin', 'round');
      this.line.style.stroke = 'var(--accent)'; this.line.setAttribute('opacity', '0.85');
      this.svg.appendChild(this.line); this.wheel.appendChild(this.svg);
      this.lEls = this.letters.map(ch => { const d = el('div', 'wl'); d.innerHTML = '<span>' + UP(ch) + '</span>'; this.wheel.appendChild(d); return d; });
      this.wheelZone.appendChild(this.wheel);
      const C = window.NQ_CONFIG;
      const coin = '<span class="cost">' + I.coin + '%n</span>';
      this.bShuffle = sideBtn(I.shuffle, '', 'Karıştır');
      this.bJar = sideBtn(I.jar, '', 'Bonus kelimeler');
      this.bJar.insertAdjacentHTML('beforeend', '<svg class="ring" viewBox="0 0 60 60"><circle cx="30" cy="30" r="27" fill="none" stroke="rgba(138,85,245,.25)" stroke-width="5"/><circle class="rp" cx="30" cy="30" r="27" fill="none" stroke="#8a55f5" stroke-width="5" stroke-linecap="round" stroke-dasharray="0 200" transform="rotate(-90 30 30)"/></svg><span class="count">0</span>');
      this.bHint = sideBtn(I.bulb, coin.replace('%n', C.COST_HINT), 'İpucu');
      this.bTarget = sideBtn(I.target, coin.replace('%n', C.COST_TARGET), 'Hedef');
      this.bRocket = sideBtn(I.rocket, coin.replace('%n', C.COST_ROCKET), 'Roket');
      [this.bShuffle, this.bJar, this.bHint, this.bTarget, this.bRocket].forEach(b => this.wheelZone.appendChild(b));
      if (this.o.mp) { // Kapışma: altın yok, maç başına ipucu hakkı var
        this.bTarget.style.display = 'none'; this.bRocket.style.display = 'none';
        this.setHintCount(this.o.hints || 0);
      }
      this.ctrl = el('div', 'ctrl');
      this.ctrl.append(this.prevZone, this.wheelZone);
      c.append(this.gridZone, this.ctrl);

      // ızgara hücreleri
      for (const [key, cell] of this.cells) {
        const d = el('div', 'cell'); d.innerHTML = '<span>' + UP(cell.ch) + '</span>';
        d.addEventListener('click', () => this.onCellTap(key));
        cell.el = d; this.grid.appendChild(d);
      }
      // olaylar
      this.wheel.addEventListener('pointerdown', e => this.down(e));
      this.wheel.addEventListener('lostpointercapture', e => this.up(e));
      this._move = e => this.move(e); this._up = e => this.up(e);
      window.addEventListener('pointermove', this._move);
      window.addEventListener('pointerup', this._up);
      window.addEventListener('pointercancel', this._up);
      // klavye: harfleri yaz, Enter ile gönder, Backspace ile sil, boşluk ile karıştır
      this._key = e => this.onKey(e);
      window.addEventListener('keydown', this._key);
      this.bShuffle.addEventListener('click', () => this.shuffle());
      this.bHint.addEventListener('click', () => this.useHint());
      this.bTarget.addEventListener('click', () => this.toggleTarget());
      this.bRocket.addEventListener('click', () => this.useRocket());
      this.bJar.addEventListener('click', () => this.o.onJar && this.o.onJar([...this.bonusFound]));
      this.updateJar();
    }
    restore(p) {
      if (!p) return;
      (p.found || []).forEach(i => { if (this.words[i]) { this.words[i].found = true; this.words[i].keys.forEach(k => this.setOn(k, false)); } });
      (p.rev || []).forEach(k => { if (this.cells.has(k)) { this.cells.get(k).hinted = true; this.setOn(k, false); } });
      (p.bonus || []).forEach(w => this.bonusFound.add(w));
      this.checkAutoFound(false);
    }
    progress() {
      return {
        found: this.words.map((w, i) => w.found ? i : -1).filter(i => i >= 0),
        rev: [...this.cells].filter(([, c]) => c.hinted).map(([k]) => k),
        bonus: [...this.bonusFound],
      };
    }
    save() { this.o.onChange && this.o.onChange(this.progress()); }

    layout() {
      const fullW = this.c.clientWidth || window.innerWidth;
      const zoneH = this.c.clientHeight || (window.innerHeight - 70);
      // Bilgisayar gibi geniş ve alçak alanlarda bulmaca solda, çark sağda
      const wide = fullW >= 760 && fullW > zoneH * 1.02;
      this.c.classList.toggle('wide', wide);
      const many = this.letters.length >= 7;
      let D;
      if (wide) {
        const ctrlW = Math.min(460, Math.max(360, fullW * 0.42));
        this.ctrl.style.width = ctrlW + 'px';
        D = Math.round(Math.max(200, Math.min(ctrlW - 140, zoneH - 56 - 60, 340)));
      } else {
        this.ctrl.style.width = '';
        D = Math.round(Math.max(180, Math.min(fullW * (many ? 0.66 : 0.62), zoneH * (many ? 0.4 : 0.37), 340)));
      }
      const zoneW = this.wheelZone.clientWidth || fullW;
      this.D = D;
      this.wheelZone.style.height = (D + 30) + 'px';
      this.wheel.style.width = D + 'px'; this.wheel.style.height = D + 'px';
      const n = this.letters.length;
      const ls = D * (n <= 3 ? 0.31 : n <= 4 ? 0.29 : n <= 5 ? 0.27 : n <= 6 ? 0.245 : n <= 7 ? 0.225 : 0.205);
      this.ls = ls;
      const R = D / 2 - ls * 0.6 - 6;
      this.pos = [];
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + i * Math.PI * 2 / n;
        this.pos.push([D / 2 + Math.cos(a) * R, D / 2 + Math.sin(a) * R]);
      }
      this.placeLetters();
      this.line.setAttribute('stroke-width', Math.max(8, ls * 0.2));
      // yan düğmeler
      const cx = zoneW / 2, half = D / 2, side = Math.min(64, (zoneW - D) / 2 - 6);
      const lx = cx - half - side / 2 - 2, rx = cx + half + side / 2 + 2;
      const top = 12, h = D;
      const place = (b, x, y) => { b.style.left = (x - 26) + 'px'; b.style.top = (y - 26) + 'px'; };
      place(this.bShuffle, lx + 6, top + h * 0.18);
      place(this.bJar, lx + 6, top + h * 0.82);
      place(this.bHint, rx - 6, top + h * (this.o.mp ? 0.18 : 0.12));
      place(this.bTarget, rx - 6, top + h * 0.5);
      place(this.bRocket, rx - 6, top + h * 0.88);
      // ızgara
      const gzW = this.gridZone.clientWidth || fullW - 20;
      const gzH = this.gridZone.clientHeight || 200;
      const s = Math.floor(Math.min((gzW - 4) / this.gw, (gzH - 8) / this.gh, 64));
      this.cs = s;
      const gap = Math.max(2, Math.round(s * 0.07));
      this.grid.style.width = (this.gw * s) + 'px'; this.grid.style.height = (this.gh * s) + 'px';
      for (const [, cell] of this.cells) {
        const st = cell.el.style;
        st.left = (cell.c * s + gap / 2) + 'px'; st.top = (cell.r * s + gap / 2) + 'px';
        st.width = (s - gap) + 'px'; st.height = (s - gap) + 'px';
        st.fontSize = Math.round(s * 0.6) + 'px';
      }
    }
    placeLetters() {
      const fs = Math.round(this.ls * 0.74);
      this.order.forEach((li, slot) => {
        const d = this.lEls[li], [x, y] = this.pos[slot];
        d.style.left = x + 'px'; d.style.top = y + 'px';
        d.style.width = this.ls + 'px'; d.style.height = this.ls + 'px'; d.style.fontSize = fs + 'px';
      });
    }
    shuffleOrder(initial) {
      const n = this.order.length;
      if (n < 2) return;
      const prev = this.order.join(',');
      for (let t = 0; t < 8; t++) {
        for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [this.order[i], this.order[j]] = [this.order[j], this.order[i]]; }
        if (this.order.join(',') !== prev) break;
      }
    }
    shuffle() {
      if (this.dragging) return;
      this.shuffleOrder(); this.placeLetters(); A('shuffle'); this.o.buzz && this.o.buzz(8);
    }
    letterCenter(li) { const slot = this.order.indexOf(li); return this.pos[slot]; }

    // ---------- sürükleme ----------
    local(e) { const r = this.wheel.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    hit(x, y, strict) {
      // sürüklerken dar alan: iki harf arasından geçerken aradaki harf yanlışlıkla seçilmesin
      const rad = this.ls * (strict ? (this.letters.length >= 7 ? 0.42 : 0.48) : 0.62);
      for (let li = 0; li < this.letters.length; li++) {
        const [lx, ly] = this.letterCenter(li);
        if (Math.hypot(x - lx, y - ly) < rad) return li;
      }
      return -1;
    }
    down(e) {
      if (this.dragging || this.busy || this.done) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return; // sağ/orta tık sürükleme başlatmasın
      window.NQAudio.unlock();
      if (this.targetMode) this.toggleTarget(false);
      const [x, y] = this.local(e);
      const li = this.hit(x, y);
      if (li < 0) return;
      e.preventDefault();
      this.dragging = true; this.pid = e.pointerId; this.path = [li]; this.pointer = [x, y];
      try { this.wheel.setPointerCapture(e.pointerId); } catch (err) { }
      this.o.onInteract && this.o.onInteract();
      this.refreshSel(); A('letter', 0); this.o.buzz && this.o.buzz(6);
    }
    move(e) {
      if (!this.dragging || e.pointerId !== this.pid) return;
      const [x, y] = this.local(e);
      this.pointer = [x, y];
      const li = this.hit(x, y, true);
      if (li >= 0) {
        const idx = this.path.indexOf(li);
        if (idx < 0) { this.path.push(li); A('letter', this.path.length - 1); this.o.buzz && this.o.buzz(6); this.refreshSel(); }
        else if (idx === this.path.length - 2) { this.path.pop(); this.refreshSel(); }
      }
      this.drawLine();
    }
    up(e) {
      if (!this.dragging || (e && e.pointerId !== this.pid)) return;
      this.dragging = false;
      const word = this.path.map(i => this.letters[i]).join('');
      const spans = [...this.prev.children].map(s => s.getBoundingClientRect());
      this.path = [];
      this.pointer = null;
      this.lEls.forEach(d => d.classList.remove('sel'));
      this.drawLine();
      if ([...word].length < 2) { this.prev.innerHTML = ''; return; }
      this.submit(word, spans);
    }
    onKey(e) {
      if (this.busy || this.done || this.dragging) return;
      if (this.o.canKey && !this.o.canKey()) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key;
      if (k === 'Enter') { e.preventDefault(); this.keySubmit(); return; }
      if (k === 'Backspace') { e.preventDefault(); if (this.path.length) { this.path.pop(); this.refreshSel(); if (!this.path.length) this.clearPreview(); } return; }
      if (k === 'Escape') { this.path = []; this.lEls.forEach(d => d.classList.remove('sel')); this.clearPreview(); this.drawLine(); return; }
      if (k === ' ') { e.preventDefault(); this.shuffle(); return; }
      if (!k || k.length !== 1 || e.repeat) return;
      const ch = k.toLocaleLowerCase('tr-TR');
      const li = this.letters.findIndex((l, i) => l === ch && !this.path.includes(i));
      if (li < 0) {
        if (this.letters.includes(ch) || /\p{L}/u.test(ch)) { this.prev.classList.remove('bad'); void this.prev.offsetWidth; this.prev.classList.add('bad'); setTimeout(() => this.prev.classList.remove('bad'), 400); }
        return;
      }
      if (this.targetMode) this.toggleTarget(false);
      window.NQAudio.unlock();
      this.path.push(li); this.refreshSel(); A('letter', this.path.length - 1);
      this.o.onInteract && this.o.onInteract();
    }
    keySubmit() {
      if (!this.path.length) return;
      const word = this.path.map(i => this.letters[i]).join('');
      const spans = [...this.prev.children].map(s => s.getBoundingClientRect());
      this.path = [];
      this.lEls.forEach(d => d.classList.remove('sel'));
      this.drawLine();
      if ([...word].length < 2) { this.prev.innerHTML = ''; return; }
      this.submit(word, spans);
    }
    // önizlemeyi yalnızca o an yeni bir kelime oluşturulmuyorsa temizle
    clearPreview() {
      if (this.path.length) return;
      this.prev.className = 'preview'; this.prev.innerHTML = '';
    }
    refreshSel() {
      clearTimeout(this._pt);
      this.lEls.forEach((d, i) => d.classList.toggle('sel', this.path.includes(i)));
      this.prev.className = 'preview';
      this.prev.innerHTML = this.path.map(i => '<span>' + UP(this.letters[i]) + '</span>').join('');
      this.drawLine();
    }
    drawLine() {
      const pts = this.path.map(li => this.letterCenter(li));
      if (this.dragging && this.pointer) pts.push(this.pointer);
      this.line.setAttribute('points', pts.map(p => p.join(',')).join(' '));
    }

    // ---------- kelime kontrolü ----------
    submit(word, spans) {
      const wi = this.words.findIndex(w => w.w === word);
      if (wi >= 0 && !this.words[wi].found) return this.foundWord(wi, spans);
      if (wi >= 0) {
        this.flashPreview('same'); A('already');
        this.words[wi].keys.forEach(k => { const c = this.cells.get(k).el; c.classList.remove('flash'); void c.offsetWidth; c.classList.add('flash'); });
        return;
      }
      const dict = window.NQContent.dict;
      if ([...word].length >= 3 && dict.has(word)) {
        if (this.bonusFound.has(word)) { this.flashPreview('same'); A('already'); this.o.toast && this.o.toast('Bu bonus kelimeyi zaten buldun'); return; }
        this.bonusFound.add(word);
        this.flashPreview('bonus'); A('bonus'); this.o.buzz && this.o.buzz(15);
        const from = this.prev.getBoundingClientRect();
        FX().fly('<span style="font-size:15px">+1</span>', from, this.bJar.getBoundingClientRect(), { size: 34, cls: '', dur: 520 }).then(() => {
          this.bJar.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.25)' }, { transform: 'scale(1)' }], { duration: 300 });
          this.o.onBonus && this.o.onBonus(word);
          this.updateJar();
        });
        this.save();
        return;
      }
      this.flashPreview('bad'); A('wrong'); this.o.buzz && this.o.buzz(30);
    }
    flashPreview(cls) {
      this.prev.className = 'preview ' + cls;
      clearTimeout(this._pt);
      this._pt = setTimeout(() => this.clearPreview(), cls === 'ok' ? 280 : 520);
    }
    async foundWord(wi, spans) {
      const wd = this.words[wi];
      wd.found = true;
      this.prev.className = 'preview ok';
      A('word'); this.o.buzz && this.o.buzz(20);
      this.o.onWord && this.o.onWord(wd.w);
      const fs = parseFloat(getComputedStyle(this.prev).fontSize) || 30;
      const jobs = wd.keys.map((k, i) => {
        const cell = this.cells.get(k);
        if (cell.on || cell.pend) return Promise.resolve();
        cell.pend = true;
        const from = spans[i] || this.prev.getBoundingClientRect();
        const to = cell.el.getBoundingClientRect();
        return FX().fly(UP(cell.ch), from, to, { size: fs * 1.15, toSize: to.width, font: fs, delay: i * 55, dur: 380 }).then(() => this.setOn(k, true));
      });
      clearTimeout(this._pt);
      this._pt = setTimeout(() => this.clearPreview(), 120);
      this.save();
      await Promise.all(jobs);
      wd.keys.forEach((k, i) => setTimeout(() => { const c = this.cells.get(k).el; c.classList.remove('flash'); void c.offsetWidth; c.classList.add('flash'); }, i * 40));
      this.checkAutoFound(true);
      this.checkDone();
    }
    setOn(key, anim) {
      const cell = this.cells.get(key);
      if (!cell) return;
      cell.on = true; cell.pend = false;
      cell.el.classList.add('on');
      if (cell.hinted) cell.el.classList.add('hinted');
      cell.el.classList.remove('target');
      if (anim) { cell.el.classList.remove('pop'); void cell.el.offsetWidth; cell.el.classList.add('pop'); }
    }
    checkAutoFound(save) {
      let changed = false;
      this.words.forEach(w => { if (!w.found && w.keys.every(k => this.cells.get(k).on)) { w.found = true; changed = true; } });
      if (changed && save) this.save();
    }
    checkDone() {
      if (this.done) return;
      if ([...this.cells.values()].every(c => c.on)) {
        this.done = true;
        this.words.forEach(w => w.found = true);
        this.busy = true;
        setTimeout(() => this.celebrate(), 350);
      }
    }
    async celebrate() {
      const cells = [...this.cells.values()].sort((a, b) => (a.r + a.c) - (b.r + b.c));
      cells.forEach((c, i) => setTimeout(() => { c.el.classList.remove('pop'); void c.el.offsetWidth; c.el.classList.add('pop'); }, i * 25));
      await wait(cells.length * 25 + 300);
      this.o.onComplete && this.o.onComplete();
    }

    // ---------- ipuçları ----------
    unrevealed() { return [...this.cells].filter(([, c]) => !c.on && !c.pend).map(([k]) => k); }
    async revealWithFx(key, fromBtn, delay = 0) {
      const cell = this.cells.get(key);
      cell.hinted = true; cell.pend = true;
      const to = cell.el.getBoundingClientRect();
      await FX().fly(I.star, fromBtn.getBoundingClientRect(), to, { size: 34, cls: 'coin', dur: 450, delay });
      this.setOn(key, true);
      FX().sparkle(to.left + to.width / 2, to.top + to.height / 2, 10, '#ffd23f');
    }
    useHint() {
      if (this.busy || this.done) return;
      const C = window.NQ_CONFIG;
      // en az harfi eksik olan kelimeyi seç
      let best = null;
      for (const w of this.words) {
        if (w.found) continue;
        const miss = w.keys.filter(k => { const c = this.cells.get(k); return !c.on && !c.pend; });
        if (!miss.length) continue;
        if (!best || miss.length < best.miss.length) best = { w, miss };
      }
      if (!best) return;
      if (!this.o.spend(C.COST_HINT, this.bHint)) return;
      A('hint');
      const key = best.miss[0];
      this.cells.get(key).hinted = true;
      this.save();
      this.revealWithFx(key, this.bHint).then(() => { this.checkAutoFound(true); this.save(); this.checkDone(); });
    }
    useRocket() {
      if (this.busy || this.done) return;
      const C = window.NQ_CONFIG;
      const left = this.unrevealed();
      if (!left.length) return;
      if (left.length <= 1) { this.o.toast && this.o.toast('Sadece 1 harf kaldı, ipucu kullan!'); return; }
      if (!this.o.spend(C.COST_ROCKET, this.bRocket)) return;
      A('hint');
      const pick = left.sort(() => Math.random() - 0.5).slice(0, Math.min(5, left.length - 1));
      pick.forEach(k => this.cells.get(k).hinted = true);
      this.save();
      Promise.all(pick.map((k, i) => this.revealWithFx(k, this.bRocket, i * 90))).then(() => { this.checkAutoFound(true); this.save(); this.checkDone(); });
    }
    toggleTarget(force) {
      if (this.busy || this.done) return;
      const on = force !== undefined ? force : !this.targetMode;
      if (on) {
        const C = window.NQ_CONFIG;
        if ((window.NQStore.data.coins || 0) < C.COST_TARGET) { this.o.spend(C.COST_TARGET, this.bTarget); return; }
        this.o.toast && this.o.toast('Açmak istediğin kutuya dokun');
      }
      this.targetMode = on;
      this.bTarget.classList.toggle('active', on);
      for (const [, c] of this.cells) c.el.classList.toggle('target', on && !c.on && !c.pend);
    }
    onCellTap(key) {
      if (!this.targetMode) return;
      const cell = this.cells.get(key);
      if (cell.on || cell.pend) return;
      const C = window.NQ_CONFIG;
      this.toggleTarget(false);
      if (!this.o.spend(C.COST_TARGET, this.bTarget)) return;
      A('hint');
      cell.hinted = true; this.save();
      this.revealWithFx(key, this.bTarget).then(() => { this.checkAutoFound(true); this.save(); this.checkDone(); });
    }
    updateJar() {
      const C = window.NQ_CONFIG;
      const prog = this.o.mp ? 0 : (window.NQStore.data.bonusProg || 0);
      const rp = this.bJar.querySelector('.rp');
      const circ = 2 * Math.PI * 27;
      const f = Math.min(1, prog / C.BONUS_PER_REWARD);
      rp.setAttribute('stroke-dasharray', (circ * f) + ' ' + circ);
      this.bJar.querySelector('.count').textContent = this.bonusFound.size;
      this.bJar.classList.toggle('full', prog >= C.BONUS_PER_REWARD);
    }

    setHintCount(n) {
      const c = this.bHint.querySelector('.cost');
      if (c) c.textContent = '×' + n;
      this.bHint.classList.toggle('empty', n <= 0);
    }

    // ---------- öğretici ----------
    tutorial() {
      const w = this.words.filter(w => !w.found).sort((a, b) => a.chars.length - b.chars.length)[0];
      if (!w) return;
      const used = new Set();
      const seq = w.chars.map(ch => { const li = this.letters.findIndex((l, i) => l === ch && !used.has(i)); used.add(li); return li; });
      const hand = el('div', 'hand'); hand.innerHTML = I.hand;
      const tip = el('div', 'tip'); tip.textContent = 'Harfleri parmağınla sırayla birleştir: ' + UP(w.w);
      tip.style.bottom = (this.D + 44) + 'px';
      this.wheelZone.appendChild(hand); this.wheelZone.appendChild(tip);
      let step = 0, alive = true;
      const wr = () => [this.wheel.offsetLeft, this.wheel.offsetTop];
      const tick = () => {
        if (!alive) return;
        const [ox, oy] = wr();
        const li = seq[step % (seq.length + 1)] ;
        if (step % (seq.length + 1) === seq.length) { hand.style.opacity = '0'; }
        else { const [x, y] = this.letterCenter(li); hand.style.opacity = '1'; hand.style.left = (ox + x - 14) + 'px'; hand.style.top = (oy + y - 8) + 'px'; }
        step++;
        this._tt = setTimeout(tick, 650);
      };
      tick();
      this.stopTutorial = () => { alive = false; clearTimeout(this._tt); hand.remove(); tip.remove(); this.stopTutorial = null; };
    }

    destroy() {
      window.removeEventListener('pointermove', this._move);
      window.removeEventListener('pointerup', this._up);
      window.removeEventListener('pointercancel', this._up);
      window.removeEventListener('keydown', this._key);
      window.removeEventListener('resize', this._onResize);
      if (this.stopTutorial) this.stopTutorial();
      clearTimeout(this._pt);
    }
  }

  function el(tag, cls) { const d = document.createElement(tag); if (cls) d.className = cls; return d; }
  function sideBtn(icon, extra, label) { const b = el('button', 'side'); b.setAttribute('aria-label', label); b.innerHTML = icon + extra; return b; }

  window.NQBoard = Board;
  window.NQUP = UP;
})();

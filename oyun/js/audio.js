// Nesquica — sesler ve müzik (kodla üretilir, dosya gerekmez)
(function () {
  let ctx = null, master = null, sfxGain = null, musicGain = null;
  let musicOn = true, sfxOn = true, musicTimer = null, musicStep = 0;
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
    sfxGain = ctx.createGain(); sfxGain.gain.value = 0.55; sfxGain.connect(master);
    musicGain = ctx.createGain(); musicGain.gain.value = 0.0; musicGain.connect(master);
    return ctx;
  }
  function unlock() {
    const c = ensure();
    if (c && c.state === 'suspended') c.resume();
    if (musicOn) startMusic();
  }
  function freq(semi, base = 523.25) { return base * Math.pow(2, semi / 12); }

  function tone(f, dur, opts = {}) {
    if (!sfxOn) return;
    const c = ensure(); if (!c) return;
    const t = c.currentTime + (opts.delay || 0);
    const o = c.createOscillator(), g = c.createGain();
    o.type = opts.type || 'sine';
    o.frequency.setValueAtTime(f, t);
    if (opts.slide) o.frequency.exponentialRampToValueAtTime(f * opts.slide, t + dur);
    const v = opts.vol || 0.3;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(opts.dest || sfxGain);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function bell(f, delay = 0, vol = 0.22, dur = 0.6) {
    tone(f, dur, { delay, vol, type: 'sine' });
    tone(f * 2.01, dur * 0.6, { delay, vol: vol * 0.35, type: 'sine' });
    tone(f * 3.02, dur * 0.3, { delay, vol: vol * 0.12, type: 'triangle' });
  }

  const S = {
    letter(i) { bell(freq(SCALE[Math.min(i, SCALE.length - 1)], 440), 0, 0.2, 0.35); },
    word() { [0, 4, 7, 12].forEach((s, i) => bell(freq(s), i * 0.07, 0.2, 0.5)); },
    bonus() { [12, 16, 19, 24].forEach((s, i) => bell(freq(s), i * 0.05, 0.13, 0.4)); },
    wrong() { tone(196, 0.18, { type: 'triangle', vol: 0.22, slide: 0.7 }); tone(165, 0.22, { type: 'triangle', vol: 0.18, delay: 0.08, slide: 0.7 }); },
    already() { tone(330, 0.12, { type: 'sine', vol: 0.18 }); tone(330, 0.12, { type: 'sine', vol: 0.18, delay: 0.14 }); },
    tap() { tone(880, 0.06, { type: 'sine', vol: 0.12 }); },
    coin() { bell(1567, 0, 0.12, 0.25); bell(2093, 0.06, 0.12, 0.3); },
    hint() { [7, 12, 19].forEach((s, i) => bell(freq(s), i * 0.06, 0.15, 0.4)); },
    shuffle() { for (let i = 0; i < 5; i++) tone(500 + i * 90, 0.06, { delay: i * 0.03, vol: 0.08, type: 'triangle' }); },
    win() { const m = [0, 4, 7, 12, 7, 12, 16, 19, 24]; m.forEach((s, i) => bell(freq(s), i * 0.09, 0.2, 0.7)); },
    grand() { const m = [0, 4, 7, 12, 16, 19, 24, 28, 31]; m.forEach((s, i) => bell(freq(s, 392), i * 0.08, 0.2, 0.9)); },
  };

  // --- yumuşak arka plan müziği ---
  const CHORDS = [[0, 4, 7, 11], [-3, 0, 4, 7], [-7, -3, 0, 4], [-5, -1, 2, 7]];
  function padChord(ch, t) {
    ch.forEach((s, i) => {
      const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
      o.type = 'triangle'; o2.type = 'sine';
      o.frequency.value = freq(s, 261.63) / 2; o2.frequency.value = freq(s, 261.63) / 2 * 1.004;
      f.type = 'lowpass'; f.frequency.value = 900;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.05, t + 1.2);
      g.gain.linearRampToValueAtTime(0.0001, t + 4.4);
      o.connect(f); o2.connect(f); f.connect(g); g.connect(musicGain);
      o.start(t); o2.start(t); o.stop(t + 4.6); o2.stop(t + 4.6);
    });
  }
  function musicTick() {
    if (!ctx || !musicOn) return;
    const t = ctx.currentTime + 0.05;
    const ch = CHORDS[musicStep % CHORDS.length];
    padChord(ch, t);
    // arpej
    for (let k = 0; k < 4; k++) {
      if (Math.random() < 0.55) {
        const s = ch[Math.floor(Math.random() * ch.length)] + 12 + (Math.random() < 0.3 ? 12 : 0);
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.value = freq(s, 261.63);
        const tt = t + k * 1 + Math.random() * 0.2;
        g.gain.setValueAtTime(0.0001, tt); g.gain.exponentialRampToValueAtTime(0.035, tt + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, tt + 1.6);
        o.connect(g); g.connect(musicGain); o.start(tt); o.stop(tt + 1.7);
      }
    }
    musicStep++;
  }
  function startMusic() {
    const c = ensure(); if (!c || musicTimer) return;
    musicGain.gain.cancelScheduledValues(c.currentTime);
    musicGain.gain.setTargetAtTime(0.6, c.currentTime, 1.5);
    musicTick();
    musicTimer = setInterval(musicTick, 4000);
  }
  function stopMusic() {
    if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
    if (ctx) musicGain.gain.setTargetAtTime(0, ctx.currentTime, 0.3);
  }

  window.NQAudio = {
    unlock,
    play(name, arg) { try { S[name] && S[name](arg); } catch (e) { } },
    setMusic(on) { musicOn = on; if (on) { if (ctx) startMusic(); } else stopMusic(); },
    setSfx(on) { sfxOn = on; },
    pause() { stopMusic(); if (ctx && ctx.state === 'running') ctx.suspend(); },
    resume() { if (ctx) ctx.resume(); if (musicOn && ctx) startMusic(); },
  };
})();

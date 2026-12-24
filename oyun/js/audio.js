// Nesquica — sesler ve müzik (kodla üretilir, dosya gerekmez)
(function () {
  let ctx = null, master = null, sfxGain = null, musicGain = null;
  let musicOn = true, sfxOn = true, musicTimer = null, bar = 0, nextBarTime = 0;
  let musicVol = 0.7, sfxVol = 0.8;
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
  const BEAT = 0.68;            // ~88 vuruş/dk
  const BAR = BEAT * 4;

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { ctx = new AC(); } catch (e) { return null; }
    // Telefon hoparlöründe net duyulsun diye hafif sıkıştırıcı
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20; comp.knee.value = 12; comp.ratio.value = 3; comp.attack.value = 0.005; comp.release.value = 0.2;
    master = ctx.createGain(); master.gain.value = 1.0;
    master.connect(comp); comp.connect(ctx.destination);
    sfxGain = ctx.createGain(); sfxGain.gain.value = sfxVol; sfxGain.connect(master);
    musicGain = ctx.createGain(); musicGain.gain.value = 0.0; musicGain.connect(master);
    return ctx;
  }
  // iPhone ve Android ses için bir dokunuş ister; dokunuşların hepsinde sesi açmayı dene
  function unlock() {
    const c = ensure();
    if (!c) return;
    if (c.state !== 'running') { try { c.resume(); } catch (e) { } }
    if (musicOn) startMusic();
  }
  ['touchend', 'pointerup', 'click', 'keydown'].forEach(ev => document.addEventListener(ev, unlock, { passive: true }));

  function freq(semi, base = 523.25) { return base * Math.pow(2, semi / 12); }

  function tone(f, dur, opts = {}) {
    if (!sfxOn && !opts.dest) return;
    const c = ensure(); if (!c) return;
    const t = (opts.at || c.currentTime) + (opts.delay || 0);
    const o = c.createOscillator(), g = c.createGain();
    o.type = opts.type || 'sine';
    o.frequency.setValueAtTime(f, t);
    if (opts.slide) o.frequency.exponentialRampToValueAtTime(f * opts.slide, t + dur);
    const v = opts.vol || 0.3;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + (opts.attack || 0.01));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(opts.dest || sfxGain);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function bell(f, delay = 0, vol = 0.22, dur = 0.6, dest, at) {
    tone(f, dur, { delay, vol, type: 'sine', dest, at });
    tone(f * 2.01, dur * 0.6, { delay, vol: vol * 0.35, type: 'sine', dest, at });
    tone(f * 3.02, dur * 0.3, { delay, vol: vol * 0.12, type: 'triangle', dest, at });
  }

  const S = {
    letter(i) { bell(freq(SCALE[Math.min(i, SCALE.length - 1)], 440), 0, 0.28, 0.35); },
    word() { [0, 4, 7, 12].forEach((s, i) => bell(freq(s), i * 0.07, 0.28, 0.5)); },
    bonus() { [12, 16, 19, 24].forEach((s, i) => bell(freq(s), i * 0.05, 0.2, 0.4)); },
    wrong() { tone(220, 0.18, { type: 'triangle', vol: 0.3, slide: 0.7 }); tone(185, 0.22, { type: 'triangle', vol: 0.26, delay: 0.08, slide: 0.7 }); },
    already() { tone(392, 0.12, { type: 'sine', vol: 0.25 }); tone(392, 0.12, { type: 'sine', vol: 0.25, delay: 0.14 }); },
    tap() { tone(880, 0.06, { type: 'sine', vol: 0.16 }); },
    coin() { bell(1567, 0, 0.16, 0.25); bell(2093, 0.06, 0.16, 0.3); },
    hint() { [7, 12, 19].forEach((s, i) => bell(freq(s), i * 0.06, 0.22, 0.4)); },
    shuffle() { for (let i = 0; i < 5; i++) tone(500 + i * 90, 0.06, { delay: i * 0.03, vol: 0.12, type: 'triangle' }); },
    win() { const m = [0, 4, 7, 12, 7, 12, 16, 19, 24]; m.forEach((s, i) => bell(freq(s), i * 0.09, 0.26, 0.7)); },
    grand() { const m = [0, 4, 7, 12, 16, 19, 24, 28, 31]; m.forEach((s, i) => bell(freq(s, 392), i * 0.08, 0.26, 0.9)); },
  };

  // ---------- arka plan müziği ----------
  // Akorlar orta seste (telefon hoparlörleri kalın sesleri çalamaz): C - Am - F - G
  const CHORDS = [[0, 4, 7, 11], [-3, 0, 4, 7], [-7, -3, 0, 4], [-5, -1, 2, 7]];
  const PENTA = [0, 2, 4, 7, 9, 12, 14, 16];
  let lastNote = 4;
  function pad(ch, t) {
    ch.forEach(s => {
      const f = freq(s, 261.63);
      const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
      o.type = 'triangle'; o2.type = 'sine';
      o.frequency.value = f; o2.frequency.value = f * 1.005;
      lp.type = 'lowpass'; lp.frequency.value = 2400;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.05, t + 0.9);
      g.gain.linearRampToValueAtTime(0.035, t + BAR * 0.7);
      g.gain.linearRampToValueAtTime(0.0001, t + BAR + 0.4);
      o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(musicGain);
      o.start(t); o2.start(t); o.stop(t + BAR + 0.5); o2.stop(t + BAR + 0.5);
    });
    // yumuşak bas (triangle'ın üst tınıları telefonda da duyulur)
    tone(freq(ch[0] - 12, 261.63), BAR * 0.95, { type: 'triangle', vol: 0.07, attack: 0.05, dest: musicGain, at: t });
  }
  function melody(ch, t) {
    for (let k = 0; k < 8; k++) {
      if (Math.random() > (k % 2 === 0 ? 0.6 : 0.3)) continue;
      // akora uyan, bir öncekine yakın nota
      lastNote = Math.max(0, Math.min(PENTA.length - 1, lastNote + Math.round((Math.random() - 0.5) * 3)));
      const s = PENTA[lastNote] + 12;
      bell(freq(s, 261.63), 0, 0.075, 0.9, musicGain, t + k * BEAT / 2);
    }
  }
  function scheduleBars() {
    if (!ctx || !musicOn) return;
    // önümüzdeki 1,5 ölçüyü planla
    while (nextBarTime < ctx.currentTime + BAR * 1.5) {
      const ch = CHORDS[bar % CHORDS.length];
      pad(ch, nextBarTime);
      if (bar % 8 > 0) melody(ch, nextBarTime);
      nextBarTime += BAR; bar++;
    }
  }
  function startMusic() {
    const c = ensure(); if (!c || musicTimer) return;
    musicGain.gain.cancelScheduledValues(c.currentTime);
    musicGain.gain.setTargetAtTime(1.05 * musicVol, c.currentTime, 0.8);
    nextBarTime = c.currentTime + 0.1;
    scheduleBars();
    musicTimer = setInterval(scheduleBars, 500);
  }
  function stopMusic() {
    if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
    if (ctx) musicGain.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
  }

  window.NQAudio = {
    unlock,
    play(name, arg) { try { S[name] && S[name](arg); } catch (e) { } },
    setMusic(on) { musicOn = on; if (on) { if (ctx) startMusic(); } else stopMusic(); },
    setSfx(on) { sfxOn = on; },
    // ses seviyeleri 0..1 (0 = kapalı)
    setMusicVolume(v) {
      musicVol = Math.max(0, Math.min(1, v));
      musicOn = musicVol > 0;
      if (!musicOn) { stopMusic(); return; }
      if (ctx) { if (!musicTimer) startMusic(); else musicGain.gain.setTargetAtTime(1.05 * musicVol, ctx.currentTime, 0.15); }
    },
    setSfxVolume(v) {
      sfxVol = Math.max(0, Math.min(1, v));
      sfxOn = sfxVol > 0;
      if (sfxGain) sfxGain.gain.setTargetAtTime(sfxVol, ctx.currentTime, 0.05);
    },
    pause() { stopMusic(); if (ctx && ctx.state === 'running') ctx.suspend(); },
    resume() { if (ctx) { try { ctx.resume(); } catch (e) { } } if (musicOn && ctx) startMusic(); },
    state() { return ctx ? ctx.state : 'none'; },
    levels() { return ctx ? { muzik: +musicGain.gain.value.toFixed(2), efekt: +sfxGain.gain.value.toFixed(2), calan: !!musicTimer } : null; },
  };
})();

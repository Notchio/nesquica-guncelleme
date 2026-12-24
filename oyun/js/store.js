// Nesquica — kayıt sistemi
// Kayıt aynı anda birkaç yere yazılır (telefonun uygulama hafızası + tarayıcı hafızası; ana kopya, yedek ve en iyi kopya).
// Açılışta hepsi okunur ve EN İLERİ olan seçilir. Bir kopya bozulsa, eski kalsa ya da silinse bile ilerleme kaybolmaz.
(function () {
  const KEY = 'nesq_save_v1';
  const BAK = 'nesq_save_v1_bak';
  const BEST = 'nesq_save_v1_best';
  const CKEY = 'nesq_content_v1';
  const C = window.NQ_CONFIG;

  function defaults() {
    return {
      level: 0, coins: C.START_COINS,
      lp: null,
      lps: {},                  // yarım kalan bölümler: anahtar -> {found:[], rev:[], bonus:[]}
      bonusProg: 0, bonusTotal: 0,
      gift: { last: '', streak: 0 },
      daily: { done: {}, streak: 0, lastDone: '' },
      ev: {},                   // etkinlik ilerlemesi: id -> {lvl, claimed}
      set: { music: true, sfx: true, vib: true },
      seenVer: '', seenNews: '', tut: false, bonusTip: false,
      stats: { words: 0, hints: 0, bonus: 0, started: Date.now() },
      savedAt: 0, saveSeq: 0, resetAt: 0,
    };
  }
  function prefs() { try { return window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Preferences; } catch (e) { return null; } }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  async function pGet(k) {
    const P = prefs(); if (!P) return null;
    try {
      const r = await Promise.race([P.get({ key: k }), new Promise(res => setTimeout(() => res(null), 2500))]);
      return r && r.value ? r.value : null;
    } catch (e) { return null; }
  }
  function pSet(k, v) { const P = prefs(); if (!P) return; try { const r = P.set({ key: k, value: v }); if (r && r.catch) r.catch(() => { }); } catch (e) { } }
  function writeBoth(k, v) { lsSet(k, v); pSet(k, v); }
  function merge(d, s) {
    for (const k in s) {
      if (s[k] && typeof s[k] === 'object' && !Array.isArray(s[k]) && d[k] && typeof d[k] === 'object' && !Array.isArray(d[k])) merge(d[k], s[k]);
      else d[k] = s[k];
    }
    return d;
  }
  function parse(raw) {
    if (!raw) return null;
    try { const o = JSON.parse(raw); return o && typeof o === 'object' && typeof o.level === 'number' ? o : null; } catch (e) { return null; }
  }
  // İlerleme sırası: bölüm > etkinlik bölümleri > bulunan kelime sayısı > kayıt zamanı
  function score(d) {
    const ev = Object.values(d.ev || {}).reduce((a, e) => a + ((e && e.lvl) || 0), 0);
    const words = (d.stats && d.stats.words) || 0;
    return [d.level || 0, ev, words, d.savedAt || 0];
  }
  function better(a, b) { const x = score(a), y = score(b); for (let i = 0; i < x.length; i++) { if (x[i] !== y[i]) return x[i] > y[i]; } return false; }

  let timer = null;
  const Store = {
    data: defaults(),
    content: null,
    ready: false,
    info: { source: 'yeni', copies: 0 },
    async init() {
      const found = [];
      const keys = [KEY, BAK, BEST];
      const fromP = await Promise.all(keys.concat([CKEY]).map(k => pGet(k))); // aynı anda oku
      keys.forEach((k, i) => {
        const l = parse(lsGet(k)); if (l) found.push({ d: l, src: 'yerel', k });
        const p = parse(fromP[i]); if (p) found.push({ d: p, src: 'uygulama', k });
      });
      // "İlerlemeyi sıfırla" ya da yedekten yükleme yapıldıysa ondan önceki kopyalar sayılmaz
      const resetAt = found.reduce((m, f) => Math.max(m, f.d.resetAt || 0), 0);
      const valid = found.filter(f => (f.d.resetAt || 0) >= resetAt);
      let pick = null;
      for (const f of valid) if (!pick || better(f.d, pick.d)) pick = f;
      this.data = pick ? merge(defaults(), pick.d) : defaults();
      const mainLevel = valid.filter(f => f.k === KEY).reduce((m, f) => Math.max(m, f.d.level || 0), -1);
      this.info = { source: pick ? pick.src : 'yeni', copies: found.length, recovered: !!pick && mainLevel >= 0 && pick.d.level > mainLevel };
      // eski sürümlerin aç/kapa ayarlarını ses seviyesine çevir
      const s = this.data.set;
      if (s.musicVol == null) s.musicVol = s.music === false ? 0 : 70;
      if (s.sfxVol == null) s.sfxVol = s.sfx === false ? 0 : 80;
      try { const raw = lsGet(CKEY) || fromP[3]; if (raw) this.content = JSON.parse(raw); } catch (e) { this.content = null; }
      this.ready = true;
      if (pick) this.save(true); // seçilen kaydı bütün kopyalara yay
    },
    save(now) {
      if (!this.ready) return; // kayıt okunmadan asla yazma: boş kayıt eskisinin üstüne yazılmasın
      clearTimeout(timer);
      const go = () => {
        const d = this.data;
        d.savedAt = Date.now(); d.saveSeq = (d.saveSeq || 0) + 1;
        const raw = JSON.stringify(d);
        writeBoth(KEY, raw);
        if (d.saveSeq % 10 === 1) writeBoth(BAK, raw);
        const best = parse(lsGet(BEST));
        if (!best || (best.resetAt || 0) < (d.resetAt || 0) || !better(best, d)) writeBoth(BEST, raw);
      };
      if (now) go(); else timer = setTimeout(go, 200);
    },
    saveContent(c) { this.content = c; writeBoth(CKEY, JSON.stringify(c)); },
    writeAll() {
      const d = this.data; d.savedAt = Date.now();
      const raw = JSON.stringify(d);
      writeBoth(KEY, raw); writeBoth(BAK, raw); writeBoth(BEST, raw);
    },
    reset() {
      const keep = this.data.set;
      this.data = defaults(); this.data.set = keep; this.data.resetAt = Date.now();
      this.writeAll();
    },
    // ---- yedek kodu: başka cihaza taşımak ya da yeniden kurulumdan sonra geri yüklemek için ----
    exportCode() {
      const d = this.data;
      const o = { level: d.level, coins: d.coins, bonusProg: d.bonusProg, bonusTotal: d.bonusTotal, gift: d.gift, ev: d.ev, seenVer: d.seenVer, seenNews: d.seenNews, tut: d.tut, bonusTip: d.bonusTip, stats: d.stats, daily: { streak: d.daily.streak, lastDone: d.daily.lastDone, done: {} } };
      Object.keys(d.daily.done || {}).sort().slice(-3).forEach(k => o.daily.done[k] = 1);
      const bytes = new TextEncoder().encode(JSON.stringify(o));
      let bin = ''; bytes.forEach(b => bin += String.fromCharCode(b));
      return 'NQ1-' + btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    },
    parseCode(code) {
      const m = String(code || '').replace(/\s+/g, '').match(/^NQ1-([A-Za-z0-9_-]+)$/);
      if (!m) return null;
      try {
        let b64 = m[1].replace(/-/g, '+').replace(/_/g, '/'); while (b64.length % 4) b64 += '=';
        const bin = atob(b64); const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const o = JSON.parse(new TextDecoder().decode(bytes));
        return o && typeof o.level === 'number' && o.level >= 0 ? o : null;
      } catch (e) { return null; }
    },
    applyCode(o) {
      const keep = this.data.set;
      this.data = merge(defaults(), o); this.data.set = keep; this.data.resetAt = Date.now();
      this.writeAll();
    },
  };
  window.NQStore = Store;
})();

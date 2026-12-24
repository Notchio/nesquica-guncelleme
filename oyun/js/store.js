// Nesquica — kayıt sistemi (telefonda kalıcı; internet gerekmez)
(function () {
  const KEY = 'nesq_save_v1';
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
    };
  }
  function prefs() { try { return window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Preferences; } catch (e) { return null; } }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }
  async function get(k) {
    const P = prefs();
    if (P) { try { const r = await P.get({ key: k }); if (r && r.value) return r.value; } catch (e) { } }
    return lsGet(k);
  }
  async function set(k, v) {
    lsSet(k, v);
    const P = prefs();
    if (P) { try { await P.set({ key: k, value: v }); } catch (e) { } }
  }
  function merge(d, s) {
    for (const k in s) {
      if (s[k] && typeof s[k] === 'object' && !Array.isArray(s[k]) && d[k] && typeof d[k] === 'object' && !Array.isArray(d[k])) merge(d[k], s[k]);
      else d[k] = s[k];
    }
    return d;
  }

  let timer = null;
  const Store = {
    data: defaults(),
    content: null,
    async init() {
      try { const raw = await get(KEY); if (raw) this.data = merge(defaults(), JSON.parse(raw)); } catch (e) { this.data = defaults(); }
      try { const raw = await get(CKEY); if (raw) this.content = JSON.parse(raw); } catch (e) { this.content = null; }
    },
    save(now) {
      clearTimeout(timer);
      const go = () => set(KEY, JSON.stringify(this.data));
      if (now) go(); else timer = setTimeout(go, 250);
    },
    saveContent(c) { this.content = c; set(CKEY, JSON.stringify(c)); },
    reset() { this.data = defaults(); this.save(true); },
  };
  window.NQStore = Store;
})();

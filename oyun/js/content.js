// Nesquica — içerik (paketle gelen + internetten indirilen yeni bölüm/etkinlikler)
(function () {
  const C = window.NQ_CONFIG;
  const PER = window.NQ_LEVELS_PER_PLACE;

  function validLevel(l) {
    return l && typeof l.l === 'string' && Array.isArray(l.w) && l.w.length > 0 &&
      l.w.every(x => Array.isArray(x) && typeof x[0] === 'string' && x.length === 4);
  }
  function validPlace(p) { return Array.isArray(p) && typeof p[0] === 'string' && typeof p[2] === 'string'; }

  const Content = {
    levels: [], places: [], events: [], dict: null, version: C.BUNDLED_CONTENT_VERSION, news: null, app: null,
    build() {
      const st = window.NQStore.content;
      this.levels = window.NQ_LEVELS.slice();
      this.places = window.NQ_PLACES.slice();
      const evMap = new Map((window.NQ_EVENTS || []).map(e => [e.id, e]));
      this.version = C.BUNDLED_CONTENT_VERSION;
      if (st && st.contentVersion > C.BUNDLED_CONTENT_VERSION) {
        this.version = st.contentVersion;
        for (const pk of st.packs || []) {
          (pk.places || []).filter(validPlace).forEach(p => this.places.push(p));
          (pk.levels || []).filter(validLevel).forEach(l => this.levels.push(l));
        }
        for (const e of st.events || []) if (e && e.id && Array.isArray(e.levels)) evMap.set(e.id, e);
        this.news = st.news || null;
        this.app = st.app || null;
      }
      this.events = [...evMap.values()];
      if (!this.dict) this.dict = new Set(window.NQ_DICT.split(' '));
      if (st && st.extraWords) st.extraWords.forEach(w => this.dict.add(w));
    },
    placeIndex(levelIdx) { return Math.floor(levelIdx / PER); },
    place(pi) {
      if (pi < this.places.length) return this.places[pi];
      const p = this.places[pi % this.places.length];
      return [p[0] + ' ' + (Math.floor(pi / this.places.length) + 1), p[1], p[2], p[3], p[4]];
    },
    placeCount() { return Math.ceil(this.levels.length / PER); },
    activeEvents(now = new Date()) {
      const t = now.getTime();
      return this.events.filter(e => {
        const s = new Date(e.start + 'T00:00:00').getTime();
        const en = new Date(e.end + 'T23:59:59').getTime();
        return t >= s && t <= en;
      });
    },

    // --- internetten güncelleme ---
    async check(manual) {
      const url = C.UPDATE_URL;
      if (!url) return { status: 'nourl' };
      if (navigator.onLine === false) return { status: 'offline' };
      const fetchJson = async (u) => {
        const ctl = new AbortController();
        const to = setTimeout(() => ctl.abort(), 9000);
        try {
          const r = await fetch(u + (u.includes('?') ? '&' : '?') + 't=' + Date.now(), { cache: 'no-store', signal: ctl.signal });
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return await r.json();
        } finally { clearTimeout(to); }
      };
      try {
        const man = await fetchJson(url);
        const result = { status: 'ok', newLevels: 0, newEvents: 0, app: man.app || null };
        const st = window.NQStore.content || { contentVersion: C.BUNDLED_CONTENT_VERSION, packs: [], events: [] };
        if (man.contentVersion > (st.contentVersion || 0)) {
          const base = url.slice(0, url.lastIndexOf('/') + 1);
          const abs = u => /^https?:/.test(u) ? u : base + u;
          const had = new Map((st.packs || []).map(p => [p.src, p]));
          const packs = [];
          let before = 0, after = 0;
          (st.packs || []).forEach(p => before += (p.levels || []).length);
          for (const src of man.packs || []) {
            if (had.has(src)) { packs.push(had.get(src)); continue; }
            const pk = await fetchJson(abs(src));
            packs.push({ src, places: (pk.places || []).filter(validPlace), levels: (pk.levels || []).filter(validLevel) });
          }
          packs.forEach(p => after += p.levels.length);
          let events = Array.isArray(man.events) ? man.events : [];
          if (man.eventsUrl) events = await fetchJson(abs(man.eventsUrl)); // inemezse güncelleme yarım kalmasın, sonra tekrar denenir
          if (!Array.isArray(events)) events = [];
          const oldEv = new Set((st.events || []).map(e => e.id));
          result.newEvents = events.filter(e => !oldEv.has(e.id)).length;
          result.newLevels = Math.max(0, after - before);
          window.NQStore.saveContent({ contentVersion: man.contentVersion, packs, events, news: man.news || null, app: man.app || null, extraWords: man.extraWords || [] });
          this.build();
          result.updated = true;
        } else if (man.app) {
          const c = window.NQStore.content;
          if (c) { c.app = man.app; window.NQStore.saveContent(c); }
          this.app = man.app;
        }
        if (man.news) this.news = man.news;
        return result;
      } catch (e) {
        return { status: 'error', error: String(e) };
      }
    },
  };
  window.NQContent = Content;
})();

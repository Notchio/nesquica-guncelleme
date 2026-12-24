// Nesquica — KAPIŞMA: arkadaşlarla aynı kelimelerde canlı yarış.
// Oda sahibinin tarayıcısı hakemdir: oyuncuları, puanları ve maçın gidişini o tutar.
// Mesajlar ücretsiz açık MQTT sunucuları üzerinden gider; oda kodunun son rakamı hangi sunucu olduğunu söyler.
(function () {
  const PROTO = 1;
  // Herkes bunların hepsine aynı anda bağlanır; biri bozulursa oyun diğerleriyle sürer.
  const SERVERS = window.__NQ_MP_SERVERS || [null, 'wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt', 'wss://mqtt.eclipseprojects.io:443/mqtt'];
  const PFX = window.__NQ_MP_PREFIX || 'nesquica-kapisma/v1/';
  const MAX = 12;
  const COLORS = ['#ff5d73', '#ff9f1c', '#f7c600', '#2fcf8a', '#21b8e8', '#5b7cfa', '#a66cff', '#ff6ec7'];
  const CODE_CH = 'BCDFGHJKLMNPRSTVYZ';
  const N_OPTS = [5, 10, 20, 30, 50];
  const DIFF = [['artan', 'Artan', 'kolaydan zora'], ['kolay', 'Kolay', '4-5 harf'], ['orta', 'Orta', '6 harf'], ['zor', 'Zor', '7-8 harf']];
  const PTS = { letter: 10, bonus: 15, level: 50, first: 30 };
  const HINTS = 3;
  const GRACE = window.__NQ_MP_GRACE || 60000;
  const REACT = ['👏', '😂', '🔥', '😱', '😎', '💪'];
  const WEB_URL = 'https://notchio.github.io/nesquica-guncelleme/oyun/';

  const $ = (s, r = document) => r.querySelector(s);
  const APP = () => window.NQApp;
  const I = () => window.NQIcon;
  const A = n => window.NQAudio.play(n);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const UP = s => window.NQUP(String(s));
  const now = () => Date.now();
  const rid = (n, a = 'abcdefghijkmnpqrstuvwxyz23456789') => { let s = ''; for (let i = 0; i < n; i++) s += a[Math.floor(Math.random() * a.length)]; return s; };
  const T = (code, k) => PFX + code + '/' + k;
  const ss = {
    get(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { } },
    del(k) { try { sessionStorage.removeItem(k); } catch (e) { } },
  };
  const fmt = ms => { ms = Math.max(0, ms); const s = Math.ceil(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const cleanName = n => String(n || '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14);
  const cleanColor = c => /^#[0-9a-f]{6}$/i.test(c || '') ? c : COLORS[0];
  const initial = n => UP([...String(n || '?')][0] || '?');

  // ---------- bölüm seçimi: herkese aynı, her maçta farklı ----------
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  let POOLS = null;
  function pools() {
    if (POOLS) return POOLS;
    const all = (window.NQ_LEVELS || []).concat(window.NQ_DAILY || []);
    const P = { kolay: [], orta: [], zor: [] };
    all.forEach(l => { const k = [...l.l].length; if (k <= 5 || (k === 6 && l.w.length <= 6)) P.kolay.push(l); else if (k === 6) P.orta.push(l); else P.zor.push(l); });
    return POOLS = P;
  }
  function pickLevels(seed, n, d) {
    const r = rng(seed), P = pools(), bags = {};
    const take = name => { const b = bags[name] || (bags[name] = P[name].slice()); return b.splice(Math.floor(r() * b.length), 1)[0]; };
    const lv = [];
    for (let i = 0; i < n; i++) {
      let name = d;
      if (d === 'artan') { const f = n <= 1 ? 0 : i / (n - 1); name = f < 0.34 ? 'kolay' : f < 0.7 ? 'orta' : 'zor'; }
      lv.push(take(name));
    }
    const np = (window.NQ_PLACES || []).length || 1;
    const pl = lv.map(() => Math.floor(r() * np));
    return { lv, pl };
  }
  function rank(list) {
    return list.slice().sort((a, b) => (b.pts - a.pts) || (b.lv - a.lv) || ((a.fin || 9e15) - (b.fin || 9e15)) || a.n.localeCompare(b.n, 'tr'));
  }
  const unpack = a => ({ id: a[0], n: a[1], c: a[2], pts: a[3], lv: a[4], w: a[5], b: a[6], on: a[7], fin: a[8], left: a[9], fst: a[10] || 0 });

  // ---------- oturum ----------
  let pid = ss.get('nq_mp_pid'); if (!pid) { pid = rid(10); ss.set('nq_mp_pid', pid); }
  let sess = null;          // { code, srv, host, name, color, seq, q, hints:{}, cur:{}, prog:{} }
  let conns = [], retryT = [];   // açık sunucu bağlantıları: { srv, m, lastS, forced }
  const seen = new Map();          // birden çok sunucudan gelen aynı mesajı bir kez işlemek için
  let msgN = 0, lastSq = null, lastHeal = 0;
  const BOOT = '.' + rid(6) + '.';  // her sayfa açılışında farklı: yenilenen sayfanın mesajları eskileriyle karışmasın
  let H = null;             // oda sahibiysek hakem durumu
  let st = null, stAt = 0, match = null;
  let joined = false, hostSeen = 0, view = '', board = null, gameMid = null, curLv = 0, cdFor = null;
  let lastIds = null, endWarned = null, flushT = 0, pingT = 0, tickT = 0, joinT = 0, prevPts = {};
  const saveSess = () => { if (sess) ss.set('nq_mp', sess); };
  const D = () => window.NQStore.data;

  function setUrl(code) {
    try {
      const u = new URL(location.href);
      if (code) u.searchParams.set('oda', code); else u.searchParams.delete('oda');
      history.replaceState(null, '', u.pathname + (u.search ? u.search : '') + u.hash);
    } catch (e) { }
  }
  function inviteUrl(code) {
    const native = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
    const base = native || !/^https?:$/.test(location.protocol) ? WEB_URL : location.origin + location.pathname;
    return base + '?oda=' + code;
  }
  function online() { return navigator.onLine !== false; }

  // ---------- bağlantı: aynı anda birden çok sunucu ----------
  function dup(id) {
    if (!id) return false;
    if (seen.has(id)) return true;
    seen.set(id, 1); if (seen.size > 800) seen.delete(seen.keys().next().value);
    return false;
  }
  const willFor = code => H ? { topic: T(code, 's'), payload: '', retain: true } : { topic: T(code, 'c'), payload: JSON.stringify({ t: 'drop', id: pid }), retain: false };
  async function openOne(code, srv) {
    const m = new window.NQMQ(SERVERS[srv], { keepalive: 20, timeout: 8000, will: willFor(code) });
    await m.connect();
    if (!sess || sess.code !== code) { m.close(); throw new Error('eski oda'); }
    const c = { srv, m, lastS: now(), forced: 0 };
    m.on('message', (t, p, r) => onMsg(t, p, r, c));
    m.on('up', () => { c.lastS = now(); if (H) { pubMatch(); pubState(); } else if (joined) { sendJoin(); flush(); } });
    m.subscribe([T(code, 's'), T(code, 'm'), T(code, 'h'), T(code, 'r')].concat(H ? [T(code, 'c')] : []));
    conns.push(c);
    return c;
  }
  // biri bağlanınca devam eder, diğerleri arkada bağlanmaya çalışır
  function connectAll(code) {
    const list = SERVERS.map((u, i) => u ? i : 0).filter(Boolean);
    return new Promise((res, rej) => {
      let left = list.length, ok = false;
      list.forEach(srv => openOne(code, srv).then(() => { left--; if (!ok) { ok = true; res(); } }, () => {
        left--; retryLater(code, srv, 1);
        if (!left && !ok) rej(new Error('net'));
      }));
    });
  }
  function retryLater(code, srv, n) {
    if (n > 8) return;
    retryT.push(setTimeout(() => {
      if (!sess || sess.code !== code || conns.some(c => c.srv === srv)) return;
      openOne(code, srv).then(c => c.m.emit('up'), () => retryLater(code, srv, n + 1));
    }, Math.min(60000, 12000 * n)));
  }
  function pub(k, obj, retain) {
    if (!sess || !conns.length) return;
    if (obj && k !== 's') { obj._m = pid + BOOT + (++msgN); dup(obj._m); }
    const txt = obj == null ? '' : JSON.stringify(obj);
    conns.forEach(c => c.m.publish(T(sess.code, k), txt, retain));
  }
  // oda sahibi her 3 sn'de durum yayınlar; bir bağlantıdan uzun süre hiç durum gelmiyorsa o bağlantı bozuktur: yenile
  function heal() {
    if (!joined || now() - lastHeal < 2000) return;
    lastHeal = now();
    conns.forEach(c => {
      if (c.m.ready && now() - c.lastS > 13000 && now() - c.forced > 30000) {
        c.forced = now(); c.lastS = now();
        try { c.m._kill(); c.m._down(); } catch (e) { }
      }
    });
  }

  function onMsg(topic, text, retained, c) {
    if (!sess || topic.indexOf(PFX + sess.code + '/') !== 0) return;
    const k = topic.slice(topic.lastIndexOf('/') + 1);
    if (k === 's') {
      if (c) c.lastS = now();
      if (!text) { if (!H) hostSeen = Math.min(hostSeen, now() - 6000); return; }
      const s = parse(text); if (!s || s.v !== PROTO) return;
      if (typeof s.sq === 'number' && lastSq != null) {
        if (s.sq <= lastSq) return; // aynı durumun başka sunucudan gelen kopyası ya da eskisi
        hostSeen = now();           // yeni sıra numarası: oda sahibi yayında
      } else if (!retained) hostSeen = now();
      if (typeof s.sq === 'number') lastSq = s.sq;
      st = s; stAt = now();
      onState();
      return;
    }
    const m = parse(text); if (!m || dup(m._m)) return;
    if (k === 'm') { match = m; onState(); }
    else if (k === 'h') onHostEvent(m);
    else if (k === 'r') showReaction(m);
    else if (k === 'c' && H) hostMsg(m);
  }
  function parse(t) { try { return JSON.parse(t); } catch (e) { return null; } }

  // =====================================================================
  // HAKEM (oda sahibi)
  // =====================================================================
  function newPlayer(id, n, c) { return { id, n, c, pts: 0, lv: 0, w: 0, b: 0, h: 0, fst: 0, on: 1, seen: now(), fin: 0, left: 0, seq: 0, found: {}, bon: {} }; }
  function hostInit(code, srv, name, color) {
    const ls = (D().mp || {}).set || {};
    H = { code, srv, sq: 0, hid: pid, set: { n: N_OPTS.includes(ls.n) ? ls.n : 10, d: DIFF.some(d => d[0] === ls.d) ? ls.d : 'artan' }, ph: 'lobby', mid: null, match: null, goAt: 0, startAt: 0, endAt: 0, players: [], banned: [], firsts: {}, lastPub: 0 };
    H.players.push(newPlayer(pid, name, color));
  }
  const hp = id => H.players.find(p => p.id === id);
  function uniqueName(n, id) {
    let base = n || 'Oyuncu', name = base, k = 2;
    const taken = x => H.players.some(p => p.id !== id && !p.left && p.n.toLocaleLowerCase('tr') === x.toLocaleLowerCase('tr'));
    while (taken(name)) name = base.slice(0, 11) + ' ' + (k++);
    return name;
  }
  function hostMsg(m) {
    if (!m || typeof m.id !== 'string') return;
    let p = hp(m.id);
    if (m.t === 'drop') { if (p && p.on && now() - p.seen > 6000) { p.on = 0; dirty(); } return; } // başka sunucudan hâlâ haber geliyorsa kopmamıştır
    if (m.t === 'join') {
      if (m.v !== PROTO) return hello(m.id, false, 'ver');
      if (H.banned.includes(m.id)) return hello(m.id, false, 'kick');
      if (!p && H.players.filter(x => !x.left).length >= MAX) return hello(m.id, false, 'full');
      const n = uniqueName(cleanName(m.n), m.id), c = cleanColor(m.c);
      if (!p) { p = newPlayer(m.id, n, c); H.players.push(p); }
      else { p.n = n; p.c = c; p.left = 0; }
      if (typeof m.s === 'number' && m.s >= 0 && m.s < p.seq) p.seq = m.s;
      p.on = 1; p.seen = now();
      hello(m.id, true); dirty(); return;
    }
    if (!p || p.left) return;
    p.seen = now();
    if (!p.on) { p.on = 1; dirty(); }
    if (m.t === 'ev' && Array.isArray(m.q)) hostEvents(p, m.q);
    else if (m.t === 'bye') {
      if (H.ph === 'lobby' || H.ph === 'end') H.players = H.players.filter(x => x.id !== p.id);
      else { p.left = 1; p.on = 0; }
      dirty();
    }
  }
  function hello(id, ok, why) { pub('h', { t: 'hello', to: id, ok, why }); }
  function hostEvents(p, list) {
    let changed = false;
    for (const e of list) {
      if (!Array.isArray(e)) continue;
      const [seq, ty, lv, w, mid] = e;
      if (typeof seq !== 'number' || seq <= p.seq) continue;
      if (seq !== p.seq + 1) break; // arada kayıp var: eksik gelince sırayla işlenir
      p.seq = seq; changed = true;
      if (!H.match || mid !== H.mid || H.ph !== 'play') continue;
      const L = H.match.lv[lv];
      if (!L) continue;
      if (ty === 'w' && typeof w === 'string' && L.w.some(x => x[0] === w)) {
        const f = p.found[lv] || (p.found[lv] = []);
        if (!f.includes(w)) { f.push(w); p.pts += [...w].length * PTS.letter; p.w++; }
      } else if (ty === 'b' && typeof w === 'string' && [...w].length >= 3 && !L.w.some(x => x[0] === w) && window.NQContent.dict && window.NQContent.dict.has(w)) {
        const f = p.bon[lv] || (p.bon[lv] = []);
        if (!f.includes(w) && f.length < 40) { f.push(w); p.pts += PTS.bonus; p.b++; }
      } else if (ty === 'd' && lv === p.lv) {
        p.lv++; p.pts += PTS.level;
        if (H.firsts[lv] == null) {
          H.firsts[lv] = p.id; p.pts += PTS.first; p.fst++;
          pub('h', { t: 'first', id: p.id, lv, n: p.n });
          if (p.id === H.hid && view === 'game') setTimeout(() => flashMsg('İlk sen bitirdin! +' + PTS.first, true), 0);
        }
        if (p.lv >= H.match.lv.length && !p.fin) { p.fin = Math.max(1, now() - H.startAt); if (!H.endAt) H.endAt = now() + GRACE; }
      } else if (ty === 'h') p.h++;
    }
    if (changed) dirty();
  }
  let dirtyT = 0;
  function dirty() { if (!dirtyT) dirtyT = setTimeout(() => { dirtyT = 0; pubState(); }, 120); }
  function stateObj() {
    const t = now();
    H.sq = (H.sq || 0) + 1;
    const s = {
      v: PROTO, sq: H.sq, hid: H.hid, ph: H.ph, set: H.set, mid: H.mid,
      p: H.players.map(p => [p.id, p.n, p.c, p.pts, p.lv, p.w, p.b, p.on ? 1 : 0, p.fin, p.left ? 1 : 0, p.fst]),
      a: Object.fromEntries(H.players.map(p => [p.id, p.seq])),
    };
    if (H.ph === 'count') s.cd = Math.max(0, H.goAt - t);
    if (H.ph === 'play') { s.el = t - H.startAt; if (H.endAt) s.end = Math.max(0, H.endAt - t); }
    return s;
  }
  function pubState() {
    if (!H) return;
    clearTimeout(dirtyT); dirtyT = 0;
    H.lastPub = now();
    const s = stateObj();
    pub('s', s, true);
    ss.set('nq_mp_host', H);
    lastSq = s.sq; st = s; stAt = now(); hostSeen = now(); // oda sahibinin kendi ekranı sunucuyu beklemesin
    if (joined) onState();
  }
  function pubMatch() { if (H && H.match) { match = H.match; pub('m', H.match, true); } }
  function hostTick() {
    if (!H) return;
    const t = now();
    H.players.forEach(p => { if (p.on && p.id !== H.hid && t - p.seen > 14000) { p.on = 0; dirty(); } });
    const me = hp(H.hid); if (me) { me.on = 1; me.seen = t; }
    if (H.ph === 'count' && t >= H.goAt) { H.ph = 'play'; H.startAt = H.goAt; dirty(); }
    if (H.ph === 'play') {
      const act = H.players.filter(p => !p.left && p.on);
      if ((H.endAt && t >= H.endAt) || (act.length && act.every(p => p.fin))) hostFinish();
    }
    if (t - H.lastPub > 3000) pubState();
  }
  function hostStart() {
    if (!H || (H.ph !== 'lobby' && H.ph !== 'end')) return;
    const seed = Math.floor(Math.random() * 2 ** 31);
    const { lv, pl } = pickLevels(seed, H.set.n, H.set.d);
    H.mid = rid(6);
    H.match = { v: PROTO, mid: H.mid, n: H.set.n, d: H.set.d, lv, pl };
    H.players = H.players.filter(p => !p.left);
    H.players.forEach(p => { p.pts = 0; p.lv = 0; p.w = 0; p.b = 0; p.h = 0; p.fst = 0; p.fin = 0; p.found = {}; p.bon = {}; });
    H.firsts = {}; H.endAt = 0; H.startAt = 0;
    H.ph = 'count'; H.goAt = now() + 4200;
    pubMatch(); pubState();
  }
  function hostFinish() { if (!H || H.ph === 'end' || H.ph === 'lobby') return; H.ph = 'end'; H.endAt = 0; pubState(); }
  function hostLobby() { if (!H) return; H.ph = 'lobby'; H.players = H.players.filter(p => !p.left); pubState(); }
  function hostKick(id) {
    if (!H || id === H.hid) return;
    if (!H.banned.includes(id)) H.banned.push(id);
    H.players = H.players.filter(p => p.id !== id);
    pub('h', { t: 'kick', id });
    pubState();
  }
  function hostSet(k, v) {
    if (!H || H.ph !== 'lobby') return;
    if (k === 'n' && N_OPTS.includes(v)) H.set.n = v;
    if (k === 'd' && DIFF.some(d => d[0] === v)) H.set.d = v;
    D().mp = Object.assign({}, D().mp, { set: Object.assign({}, H.set) }); window.NQStore.save();
    pubState();
  }

  // =====================================================================
  // OYUNCU (oda sahibi dahil herkes)
  // =====================================================================
  function sendJoin() { pub('c', { t: 'join', id: pid, n: sess.name, c: sess.color, v: PROTO, s: sess.seq || 0 }); }
  function send(ty, lv, w) {
    if (!sess) return;
    sess.seq = (sess.seq || 0) + 1;
    sess.q.push([sess.seq, ty, lv, w || '', gameMid]);
    saveSess(); flush();
  }
  function flush() {
    clearTimeout(flushT);
    if (!sess || !sess.q.length) return;
    if (H) { hostMsg({ t: 'ev', id: pid, q: sess.q.slice(0, 40) }); return; } // hakem kendi hamlesini doğrudan işler
    pub('c', { t: 'ev', id: pid, q: sess.q.slice(0, 40) });
    flushT = setTimeout(flush, 2500); // onay gelene kadar tekrar gönder
  }
  function startLoops() {
    clearInterval(pingT); clearInterval(tickT);
    pingT = setInterval(() => { if (joined && !H) pub('c', { t: 'ping', id: pid }); }, 4000);
    tickT = setInterval(tick, 500);
  }
  function stopLoops() { clearInterval(pingT); clearInterval(tickT); clearTimeout(flushT); clearTimeout(joinT); clearTimeout(dirtyT); dirtyT = 0; }

  function onHostEvent(e) {
    if (e.t === 'hello' && e.to === pid) {
      clearTimeout(joinT);
      if (!e.ok) { failJoin(e.why); return; }
      if (!joined) { joined = true; afterJoin(); }
    } else if (e.t === 'kick' && e.id === pid) {
      try { const b = JSON.parse(localStorage.getItem('nq_mp_ban') || '[]'); b.push(sess.code); localStorage.setItem('nq_mp_ban', JSON.stringify(b.slice(-20))); } catch (x) { }
      endSession();
      notice('Odadan çıkarıldın', 'Oda sahibi seni bu odadan çıkardı.');
    } else if (e.t === 'first' && e.id === pid && view === 'game') {
      flashMsg('İlk sen bitirdin! +' + PTS.first, true);
    } else if (e.t === 'closed' && !H) {
      endSession();
      notice('Oda kapandı', 'Oda sahibi odayı kapattı. Yeni bir oda kurabilir ya da başka odaya katılabilirsin.');
    }
  }
  function failJoin(why) {
    const msg = { kick: 'Oda sahibi seni bu odadan çıkarmış, tekrar giremezsin.', full: 'Oda dolu, en fazla ' + MAX + ' kişi girebiliyor.', ver: 'Arkadaşınla oyunun farklı sürümlerini kullanıyorsunuz. İkiniz de sayfayı yenileyin.', none: 'Böyle bir oda bulunamadı. Kodu kontrol et ya da arkadaşından yeni bağlantı iste.', host: 'Oda sahibine ulaşılamadı, oda kapanmış olabilir.', net: 'Sunucuya bağlanamadık. İnternetini kontrol edip tekrar dene.' }[why] || 'Odaya girilemedi.';
    endSession(true);
    entryScreen(null, msg);
  }
  function afterJoin() {
    sess.joinedAt = now(); hostSeen = now(); saveSess();
    setUrl(sess.code);
    flush();
    onState();
  }

  // gelen oda durumu: hangi ekranda olmamız gerektiğine karar verir
  function onState() {
    if (!joined || !st) return;
    const players = st.p.map(unpack);
    const me = players.find(p => p.id === pid);
    if (!me) {
      // listede yoksak: oda sahibi bizi henüz eklememiş ya da çıkarılmışız
      if (sess.joinedAt && now() - sess.joinedAt > 6000 && !H) { sendJoin(); sess.joinedAt = now(); }
      return;
    }
    const ack = (st.a || {})[pid] || 0;
    if (sess.q.length && sess.q[0][0] <= ack) { sess.q = sess.q.filter(e => e[0] > ack); saveSess(); if (!sess.q.length) clearTimeout(flushT); else if (H) flush(); }
    // katılan / ayrılan bildirimi
    const ids = players.filter(p => !p.left).map(p => p.id);
    if (lastIds && st.ph === 'lobby') {
      players.forEach(p => { if (!p.left && !lastIds.includes(p.id) && p.id !== pid) APP().toast(p.n + ' odaya katıldı'); });
      lastIds.forEach(id => { if (!ids.includes(id)) { const o = (window.__mpNames || {})[id]; if (o) APP().toast(o + ' odadan ayrıldı'); } });
    }
    lastIds = ids; window.__mpNames = Object.fromEntries(players.map(p => [p.id, p.n]));

    const ph = st.ph;
    if (ph === 'lobby') { if (view !== 'lobby') lobbyScreen(); else lobbyUpdate(); }
    else if (ph === 'count' || ph === 'play') {
      if (!match || match.mid !== st.mid) return; // bölümler gelince devam
      if (ph === 'count' && cdFor !== st.mid && view !== 'game') { cdFor = st.mid; countdown(st.cd || 0); }
      else if (ph === 'play' && view !== 'game' && view !== 'count') ensureGame();
      else if (view === 'game') gameUpdate();
    } else if (ph === 'end') { if (view !== 'results') resultsScreen(); else resultsUpdate(); }
  }

  function tick() {
    if (!sess) return;
    if (H) hostTick();
    // oda sahibinden haber yoksa
    const ban = $('#mp-ban');
    heal();
    if (!H && joined) {
      const gone = now() - hostSeen;
      if (ban) {
        if (gone > 10000) {
          const up = conns.some(c => c.m.ready);
          ban.textContent = !up ? 'İnternet koptu, yeniden bağlanıyor…' : gone > 90000 ? 'Oda sahibine ulaşılamıyor' : 'Bağlantı yenileniyor, puanların kaybolmaz…';
          ban.classList.add('on', 'warn');
        } else if (ban.classList.contains('warn')) ban.classList.remove('on', 'warn');
      }
    }
    if (view === 'game') updateClock();
  }

  // ---------- ekranlar ----------
  function bg(pi) {
    const CT = window.NQContent;
    const i = (pi == null ? 7 : pi) % CT.places.length;
    APP().bgFor(CT.place(i), i, 0.5);
  }
  function screen(html) {
    destroyBoard();
    APP().show('mp');
    const el = $('#scr-mp');
    el.innerHTML = '<div class="topshade"></div>' + html;
    return el;
  }
  function destroyBoard() { if (board) { board.destroy(); board = null; } }
  function topbar(title, sub, leftAct, right) {
    return `<div class="topbar"><button class="ibtn" data-mp="${leftAct}" aria-label="Geri">${I().back}</button><div class="title"><b>${title}</b>${sub ? '<span>' + sub + '</span>' : ''}</div>${right || '<div class="tb-right"><button class="ibtn sm" data-act="settings" aria-label="Ayarlar">' + I().gear + '</button></div>'}</div>`;
  }
  const paint = (el, html) => { if (el && el.__h !== html) { el.__h = html; el.innerHTML = html; } };
  const av = (n, c, cls = '') => `<span class="av ${cls}" style="--c:${cleanColor(c)}">${esc(initial(n))}</span>`;

  // 1) isim ve oda kur / katıl
  function entryScreen(code, err) {
    view = 'entry';
    bg(31);
    const mpd = D().mp || {};
    const color = cleanColor(mpd.color || COLORS[Math.floor(Math.random() * COLORS.length)]);
    const el = screen(topbar('KAPIŞMA', 'Arkadaşlarınla aynı kelimelerde yarış', 'home', '<div class="tb-right"></div>') + `
      <div class="mp-body">
        <div class="mp-hero">${I().duel}<div><b>Oda kur, bağlantıyı at, yarışın!</b><span>Herkese aynı bölümler gelir. Kelimeleri en hızlı bulan, en çok puanı toplayan kazanır.</span></div></div>
        ${err ? `<div class="mp-err">${esc(err)}</div>` : ''}
        <div class="mp-card">
          <label class="mp-lbl" for="mp-name">Adın</label>
          <input id="mp-name" class="mp-in" maxlength="14" autocomplete="nickname" enterkeyhint="go" placeholder="Örn. Quica" value="${esc(mpd.name || '')}">
          <div class="mp-colors">${COLORS.map(c => `<button class="mp-sw${c === color ? ' on' : ''}" data-color="${c}" style="--c:${c}" aria-label="Renk"></button>`).join('')}</div>
        </div>
        ${code ? `
          <div class="mp-card mp-invite"><span>Davet edildiğin oda</span><b>${esc(code)}</b></div>
          <button class="btn green" data-mp="join" data-code="${esc(code)}">ODAYA GİR</button>
          <button class="mp-link" data-mp="new">Kendi odamı kurmak istiyorum</button>` : `
          <button class="btn green" data-mp="create">ODA KUR</button>
          <div class="mp-or"><span>ya da kodla katıl</span></div>
          <div class="mp-joinrow"><input id="mp-code" class="mp-in code" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go" placeholder="KOD"><button class="btn small purple" data-mp="join">KATIL</button></div>`}
        <p class="mp-note">İnternet bağlantısı gerekir. Telefondan, bilgisayardan, iPhone'dan herkes aynı odada oynayabilir.</p>
      </div>`);
    el.dataset.color = color;
    const name = $('#mp-name', el), codeIn = $('#mp-code', el);
    if (codeIn) codeIn.addEventListener('input', () => { const v = normCode(codeIn.value); if (v !== codeIn.value) codeIn.value = v; });
    [name, codeIn].forEach(inp => inp && inp.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return; e.preventDefault();
      if (code) $('[data-mp=join]', el).click();
      else if (inp === codeIn || (codeIn && codeIn.value)) $('[data-mp=join]', el).click();
      else $('[data-mp=create]', el).click();
    }));
    if (!mpd.name) setTimeout(() => { try { name.focus({ preventScroll: true }); } catch (e) { } }, 350);
  }
  function normCode(v) {
    return String(v || '').toLocaleUpperCase('tr').replace(/İ/g, 'I').replace(/[ÇĞÖŞÜ]/g, c => ({ Ç: 'C', Ğ: 'G', Ö: 'O', Ş: 'S', Ü: 'U' }[c])).replace(/[^A-Z0-9]/g, '').slice(0, 5);
  }
  function readEntry() {
    const el = $('#scr-mp');
    const n = cleanName($('#mp-name', el).value);
    if (!n) { const i = $('#mp-name', el); i.classList.remove('shake'); void i.offsetWidth; i.classList.add('shake'); i.focus(); APP().toast('Önce adını yaz'); return null; }
    const color = cleanColor(el.dataset.color);
    D().mp = Object.assign({}, D().mp, { name: n, color }); window.NQStore.save(true);
    return { n, color };
  }
  function busy(text) {
    const el = $('#scr-mp .mp-body');
    if (el && el.querySelector('.mp-busy')) { el.querySelector('.mp-busy b').textContent = text; return; }
    if (el) el.insertAdjacentHTML('beforeend', `<div class="mp-busy"><div class="spin"></div><b>${esc(text)}</b></div>`);
    document.querySelectorAll('#scr-mp .btn').forEach(b => b.disabled = true);
  }

  async function createRoom() {
    const me = readEntry(); if (!me) return;
    if (!online()) { entryScreen(null, 'İnternet bağlantın yok gibi görünüyor. Bağlanınca tekrar dene.'); return; }
    busy('Oda kuruluyor…');
    let code = ''; for (let i = 0; i < 4; i++) code += CODE_CH[Math.floor(Math.random() * CODE_CH.length)];
    code += '2'; // son rakam eski sürümler için (onlar yalnız bu sunucuya bağlanır)
    sess = { code, srv: 2, host: true, name: me.n, color: me.color, seq: 0, q: [], hints: {}, cur: {}, prog: {} };
    hostInit(code, 2, me.n, me.color);
    lastSq = null;
    try { await connectAll(code); }
    catch (e) { endSession(true); entryScreen(null, 'Sunuculara şu an ulaşılamıyor. İnternetini kontrol edip birazdan tekrar dene.'); return; }
    joined = true; hostSeen = now(); saveSess(); setUrl(code);
    startLoops(); pubState();
  }
  async function joinRoom(code, resume) {
    let me = resume ? { n: resume.name, color: resume.color } : readEntry();
    if (!me) return;
    code = normCode(code);
    if (!/^[BCDFGHJKLMNPRSTVYZ]{4}[1-9]$/.test(code)) { if (!resume) { const i = $('#mp-code'); if (i) { i.classList.remove('shake'); void i.offsetWidth; i.classList.add('shake'); } APP().toast('Oda kodu 4 harf ve 1 rakamdan oluşur'); } else entryScreen(null, 'Oda kodu hatalı.'); return; }
    try { if (JSON.parse(localStorage.getItem('nq_mp_ban') || '[]').includes(code)) { entryScreen(null, 'Oda sahibi seni bu odadan çıkarmış, tekrar giremezsin.'); return; } } catch (e) { }
    if (!online()) { entryScreen(code, 'İnternet bağlantın yok gibi görünüyor. Bağlanınca tekrar dene.'); return; }
    if (view === 'entry') busy('Odaya bağlanıyor…');
    sess = resume || { code, srv: +code[4], host: false, name: me.n, color: me.color, seq: 0, q: [], hints: {}, cur: {}, prog: {} };
    st = null; lastSq = null;
    try { await connectAll(code); }
    catch (e) { failJoin('net'); return; }
    startLoops();
    // oda var mı? (oda sahibi durumu kalıcı yayınlar) — sonra katıl
    const t0 = now();
    const tryJoin = () => {
      if (joined || !sess) return;
      if (!st && now() - t0 > 6000) { failJoin('none'); return; }
      if (st && now() - t0 > 40000) { failJoin('host'); return; }
      if (st && now() - t0 > 7000) busy('Oda sahibi şu an oyunda değil gibi. O oyuna dönünce odaya gireceksin…');
      if (st) sendJoin();
      joinT = setTimeout(tryJoin, st ? 1800 : 500);
    };
    tryJoin();
  }
  async function resumeHost(snap, s) {
    sess = s; H = snap; H.lastPub = 0; lastSq = null;
    try { await connectAll(s.code); }
    catch (e) { endSession(true); entryScreen(null, 'Sunucuya bağlanamadık. İnternetini kontrol edip tekrar dene.'); return; }
    joined = true; hostSeen = now(); startLoops(); pubMatch(); pubState();
  }

  // 2) bekleme odası
  function lobbyScreen() {
    view = 'lobby';
    bg(31);
    const code = sess.code;
    screen(topbar('KAPIŞMA', 'Oda ' + esc(code), 'leave') + `
      <div class="mp-body">
        <div class="mp-card mp-code">
          <span class="lbl">Oda kodu</span>
          <div class="cd">${[...code].map(c => '<i>' + c + '</i>').join('')}</div>
          <div class="row"><button class="btn small" data-mp="copy">${I().link}Bağlantıyı kopyala</button>${navigator.share ? `<button class="btn small ghost" data-mp="share">${I().share}Paylaş</button>` : ''}</div>
        </div>
        <div class="mp-card"><div class="mp-h">Oyuncular <span id="mp-cnt"></span></div><div class="mp-players" id="mp-pl"></div></div>
        <div class="mp-card" id="mp-set"></div>
        <div class="mp-rules"><b>Puanlar</b> Kelime: harf × ${PTS.letter} · Bonus kelime: +${PTS.bonus} · Bölüm: +${PTS.level} · Bölümü ilk bitiren: +${PTS.first}<br>Herkesin ${HINTS} ipucu hakkı var. Biri bütün bölümleri bitirince diğerlerine ${Math.round(GRACE / 1000)} saniye kalır.</div>
      </div>
      <div class="mp-ban" id="mp-ban"></div>
      <div class="mp-foot" id="mp-foot"></div>
      <div class="mp-react">${REACT.map((e, i) => `<button data-react="${i}">${e}</button>`).join('')}</div>`);
    lobbyUpdate();
  }
  function playerRows(players, amHost) {
    return players.filter(p => !p.left).map(p => `
      <div class="mp-pr${p.on ? '' : ' off'}${p.id === pid ? ' me' : ''}">
        ${av(p.n, p.c)}<b>${esc(p.n)}</b>${p.id === st.hid ? '<span class="crown" title="Oda sahibi">' + I().crown + '</span>' : ''}${p.id === pid ? '<em>sen</em>' : ''}${p.on ? '' : '<small>bağlantı yok</small>'}
        ${amHost && p.id !== pid ? `<button class="mp-kick" data-kick="${esc(p.id)}" aria-label="Odadan at">${I().x}</button>` : ''}
      </div>`).join('');
  }
  function lobbyUpdate() {
    const el = $('#scr-mp'); if (!el || view !== 'lobby') return;
    const players = st.p.map(unpack), amHost = !!H;
    const act = players.filter(p => !p.left);
    $('#mp-cnt', el).textContent = act.length + '/' + MAX;
    paint($('#mp-pl', el), playerRows(players, amHost));
    const set = st.set;
    paint($('#mp-set', el), `
      <div class="mp-h">Bölüm sayısı ${amHost ? '' : '<span>oda sahibi seçiyor</span>'}</div>
      <div class="chips">${N_OPTS.map(n => `<button class="chip${n === set.n ? ' on' : ''}" data-set="n" data-v="${n}"${amHost ? '' : ' disabled'}>${n}</button>`).join('')}</div>
      <div class="mp-h" style="margin-top:12px">Zorluk</div>
      <div class="chips diff">${DIFF.map(([k, t, s]) => `<button class="chip${k === set.d ? ' on' : ''}" data-set="d" data-v="${k}"${amHost ? '' : ' disabled'}><b>${t}</b><small>${s}</small></button>`).join('')}</div>`);
    paint($('#mp-foot', el), amHost
      ? `<button class="btn green" data-mp="start">MAÇI BAŞLAT</button>${act.length < 2 ? '<div class="mp-hint">Arkadaşlarına bağlantıyı gönder. İstersen tek başına da başlatabilirsin.</div>' : ''}`
      : `<div class="mp-wait">Oda sahibinin maçı başlatması bekleniyor<i>.</i><i>.</i><i>.</i></div>`);
  }

  // 3) geri sayım
  function countdown(ms) {
    view = 'count';
    destroyBoard();
    const go = now() + ms;
    const ov = document.createElement('div'); ov.className = 'mp-cd';
    document.body.appendChild(ov);
    let last = -1;
    const step = () => {
      if (!ov.parentNode) return;
      const left = go - now();
      if (left <= 0) {
        ov.innerHTML = '<b class="go">BAŞLA!</b>'; A('word');
        setTimeout(() => ov.remove(), 650);
        view = '';
        if (st && (st.ph === 'play' || st.ph === 'count')) ensureGame();
        return;
      }
      const n = Math.min(3, Math.ceil(left / 1000));
      if (n !== last) { last = n; ov.innerHTML = '<b>' + n + '</b><span>Herkese aynı ' + match.lv.length + ' bölüm geliyor</span>'; A('tap'); APP().buzz && APP().buzz(10); }
      setTimeout(step, 80);
    };
    step();
  }

  // 4) maç
  function ensureGame() {
    if (!match || !st) return;
    const mid = match.mid;
    const me = st.p.map(unpack).find(p => p.id === pid);
    if (gameMid !== mid) {
      gameMid = mid;
      if (sess.hints[mid] == null) sess.hints[mid] = HINTS;
      Object.keys(sess.hints).forEach(k => { if (k !== mid) delete sess.hints[k]; });
      Object.keys(sess.cur).forEach(k => { if (k !== mid) delete sess.cur[k]; });
      Object.keys(sess.prog).forEach(k => { if (k.split(':')[0] !== mid) delete sess.prog[k]; });
      saveSess();
    }
    curLv = Math.max(sess.cur[mid] || 0, me ? me.lv : 0);
    endWarned = null; prevPts = {};
    if (curLv >= match.lv.length) finishedView(); else loadLevel(curLv);
  }
  function gameShell(title) {
    destroyBoard();
    APP().show('game');
    view = 'game';
    const el = $('#scr-game');
    el.innerHTML = `<div class="topshade"></div>
      <div class="topbar mp-top"><button class="ibtn" data-mp="leave" aria-label="Çık">${I().back}</button>
        <div class="title"><b>${title}</b><span class="mp-clock"></span></div>
        <div class="tb-right"><button class="ibtn sm" data-mp="react" aria-label="Tepki">${I().smile}</button><button class="ibtn sm" data-act="settings" aria-label="Ayarlar">${I().gear}</button></div></div>
      <div class="mp-sb" id="mp-sb"></div>
      <div class="mp-ban" id="mp-ban"></div>
      <div class="bwrap" style="flex:1;display:flex;flex-direction:column;min-height:0;position:relative"></div>`;
    sbRender(true);
    updateClock();
    return el;
  }
  function loadLevel(i) {
    const mid = match.mid;
    const pi = match.pl[i] % window.NQContent.places.length;
    APP().bgFor(window.NQContent.place(pi), pi, 0.47);
    const el = gameShell('BÖLÜM ' + (i + 1) + ' / ' + match.lv.length);
    const wrap = $('.bwrap', el);
    const key = mid + ':' + i;
    board = new window.NQBoard(wrap, match.lv[i], {
      mp: true, hints: sess.hints[mid],
      progress: sess.prog[key],
      toast: m => APP().toast(m), buzz: ms => APP().buzz(ms),
      canKey: () => !APP().hasModal() && !$('.mp-pop'),
      spend: () => {
        if ((sess.hints[mid] || 0) <= 0) { APP().toast('Bu maçta ipucu hakkın bitti'); A('wrong'); return false; }
        sess.hints[mid]--; saveSess(); board.setHintCount(sess.hints[mid]); send('h', i); A('hint');
        return true;
      },
      onChange: p => { sess.prog[key] = p; saveSess(); },
      onWord: w => {
        send('w', i, w); floatPts('+' + [...w].length * PTS.letter);
        if (board && board.stopTutorial) { board.stopTutorial(); D().tut = true; window.NQStore.save(); }
      },
      onBonus: w => { send('b', i, w); floatPts('+' + PTS.bonus, '#c9a4ff'); },
      onJar: list => APP().modal(`<h2>Bonus kelimeler</h2><p>${list.length ? 'Bu bölümde bulduğun fazladan kelimeler, her biri +' + PTS.bonus + ' puan:' : 'Henüz bonus kelime bulmadın. Bulmacada olmayan gerçek kelimeler de +' + PTS.bonus + ' puan kazandırır.'}</p>${list.length ? '<div class="mp-words">' + list.map(w => '<span>' + esc(UP(w)) + '</span>').join('') + '</div>' : ''}<div class="btns"><button class="btn small" data-close>Tamam</button></div>`),
      onComplete: () => levelDone(i),
    });
    // oyunu ilk kez davet bağlantısıyla açan arkadaşa nasıl oynandığını göster
    if (!D().tut) setTimeout(() => board && board.tutorial && board.tutorial(), 500);
    else if (!D().kbdTip && window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches) {
      D().kbdTip = true; window.NQStore.save();
      setTimeout(() => APP().toast('İpucu: Fareyle sürükleyebilir ya da harfleri klavyeyle yazıp Enter\'a basabilirsin'), 700);
    }
  }
  function floatPts(text, color) {
    const p = $('#scr-game .preview'); if (!p) return;
    const r = p.getBoundingClientRect();
    window.NQFX.floatText(r.left + r.width / 2, r.top - 6, text, color || '#ffd23f');
  }
  function levelDone(i) {
    if (!match || gameMid !== match.mid) return;
    send('d', i);
    curLv = i + 1; sess.cur[match.mid] = curLv; delete sess.prog[match.mid + ':' + i]; saveSess();
    flashMsg('Bölüm tamam! +' + PTS.level);
    A('coin');
    const mid = match.mid;
    setTimeout(() => {
      if (!match || match.mid !== mid || view !== 'game' || !st || st.ph !== 'play') return;
      if (curLv >= match.lv.length) { window.NQFX.confetti(60); A('win'); finishedView(); }
      else loadLevel(curLv);
    }, 1300);
  }
  function flashMsg(text, gold) {
    const host = $('#scr-game'); if (!host) return;
    const d = document.createElement('div'); d.className = 'mp-flash' + (gold ? ' gold' : ''); d.textContent = text;
    const prev = host.querySelectorAll('.mp-flash').length;
    d.style.top = (38 + prev * 9) + '%';
    host.appendChild(d); setTimeout(() => d.remove(), 1500);
  }
  function finishedView() {
    const el = gameShell('BİTİRDİN!');
    const wrap = $('.bwrap', el);
    wrap.innerHTML = `<div class="mp-done">${I().flag}<h2>Bütün bölümleri bitirdin!</h2><p id="mp-done-p"></p></div>`;
    finishedUpdate();
  }
  function finishedUpdate() {
    const p = $('#mp-done-p'); if (!p || !st) return;
    const list = rank(st.p.map(unpack).filter(x => !x.left));
    const r = list.findIndex(x => x.id === pid) + 1;
    const waiting = list.filter(x => !x.fin && x.on).length;
    p.innerHTML = `Şu an <b>${r}.</b> sıradasın.<br>${waiting ? waiting + ' kişi hâlâ oynuyor, sonuçlar herkes bitince ya da süre dolunca gelecek.' : 'Sonuçlar hesaplanıyor…'}`;
  }
  function gameUpdate() {
    sbRender();
    if (!$('.mp-done')) {
      // son saniyeler uyarısı
      if (st.end != null && endWarned !== st.mid) {
        endWarned = st.mid;
        const f = st.p.map(unpack).filter(p => p.fin && p.id !== pid).sort((a, b) => a.fin - b.fin)[0];
        flashMsg((f ? f.n + ' bitirdi! ' : '') + 'Son ' + Math.round(GRACE / 1000) + ' saniye!', true);
        A('already');
      }
    } else finishedUpdate();
  }
  function updateClock() {
    const c = $('#scr-game .mp-clock'); if (!c || !st) return;
    const gone = now() - stAt;
    if (st.ph === 'play' && st.end != null) { const left = st.end - gone; c.textContent = '⏱ ' + fmt(left); c.classList.add('hot'); }
    else if (st.ph === 'play' && st.el != null) { c.textContent = fmt(st.el + gone); c.classList.remove('hot'); }
    else c.textContent = '';
  }

  // canlı puan tablosu (sıralama değişince kayarak yer değiştirir)
  function sbRender(fresh) {
    const box = $('#mp-sb'); if (!box || !st) return;
    const n = match ? match.lv.length : st.set.n;
    const list = rank(st.p.map(unpack).filter(p => !p.left));
    const before = new Map();
    if (!fresh) box.querySelectorAll('.mp-chip').forEach(c => before.set(c.dataset.id, c.getBoundingClientRect().left));
    const have = new Map([...box.querySelectorAll('.mp-chip')].map(c => [c.dataset.id, c]));
    list.forEach((p, i) => {
      let c = have.get(p.id);
      if (!c) { c = document.createElement('div'); c.className = 'mp-chip'; c.dataset.id = p.id; }
      have.delete(p.id);
      c.classList.toggle('me', p.id === pid); c.classList.toggle('off', !p.on); c.classList.toggle('fin', !!p.fin);
      c.style.setProperty('--c', cleanColor(p.c));
      const pct = Math.min(100, (p.lv / n) * 100);
      paint(c, `<i class="rk">${i + 1}</i>${av(p.n, p.c)}<div class="tx"><b>${esc(p.n)}</b><span>${p.pts}</span></div>${p.fin ? '<span class="fl">' + I().flag + '</span>' : ''}<div class="pb"><i style="width:${pct}%"></i></div><small>${p.lv}/${n}</small>`);
      box.appendChild(c);
      const old = prevPts[p.id];
      if (old != null && p.pts > old) {
        c.classList.remove('up'); void c.offsetWidth; c.classList.add('up');
        const r = c.getBoundingClientRect();
        if (p.id !== pid) window.NQFX.floatText(r.left + r.width / 2, r.bottom - 6, '+' + (p.pts - old), '#ffd23f');
      }
      prevPts[p.id] = p.pts;
    });
    have.forEach(c => c.remove());
    if (!fresh) box.querySelectorAll('.mp-chip').forEach(c => {
      const was = before.get(c.dataset.id); if (was == null) return;
      const dx = was - c.getBoundingClientRect().left;
      if (Math.abs(dx) > 2 && c.animate) c.animate([{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.3,1.3,.5,1)' });
    });
  }

  // 5) sonuçlar
  function resultsScreen() {
    view = 'results';
    bg(match ? match.pl[0] : 31);
    screen(topbar('SONUÇLAR', 'Oda ' + esc(sess.code), 'leave') + `
      <div class="mp-body"><div class="podium" id="mp-pod"></div><div class="mp-card" id="mp-res"></div></div>
      <div class="mp-ban" id="mp-ban"></div>
      <div class="mp-foot" id="mp-foot"></div>
      <div class="mp-react">${REACT.map((e, i) => `<button data-react="${i}">${e}</button>`).join('')}</div>`);
    resultsUpdate(true);
  }
  function resultsUpdate(first) {
    const el = $('#scr-mp'); if (!el || view !== 'results') return;
    const list = rank(st.p.map(unpack));
    const n = match ? match.lv.length : st.set.n;
    const top = list.slice(0, 3);
    const order = [top[1], top[0], top[2]];
    paint($('#mp-pod', el), order.map((p, k) => p ? `<div class="pod p${[2, 1, 3][k]}${p.id === pid ? ' me' : ''}">${k === 1 ? '<span class="crown">' + I().crown + '</span>' : ''}${av(p.n, p.c, 'big')}<b>${esc(p.n)}</b><span>${p.pts} puan</span><div class="blk">${[2, 1, 3][k]}</div></div>` : '<div class="pod empty"></div>').join(''));
    paint($('#mp-res', el), `<div class="mp-h">Tablo <span>${n} bölüm</span></div>` + list.map((p, i) => `
      <div class="mp-rr${p.id === pid ? ' me' : ''}${p.left ? ' off' : ''}"><i>${i + 1}</i>${av(p.n, p.c)}<div class="nm"><b>${esc(p.n)}</b><small>${p.lv}/${n} bölüm · ${p.w} kelime${p.b ? ' · ' + p.b + ' bonus' : ''}${p.fst ? ' · ' + p.fst + ' kez ilk' : ''}${p.left ? ' · ayrıldı' : ''}</small></div><span class="pt">${p.pts}</span></div>`).join(''));
    paint($('#mp-foot', el), H
      ? `<button class="btn green" data-mp="again">TEKRAR OYNA</button><button class="btn small ghost" data-mp="lobby">Ayarları değiştir</button>`
      : `<div class="mp-wait">Oda sahibi yeni maçı başlatınca kendiliğinden başlar<i>.</i><i>.</i><i>.</i></div>`);
    if (first) {
      const r = list.findIndex(p => p.id === pid);
      if (r === 0 && list.length > 1) { setTimeout(() => { window.NQFX.confetti(140); A('grand'); }, 300); }
      else setTimeout(() => A('win'), 300);
    }
  }

  // ---------- tepkiler ----------
  let lastReact = 0;
  function sendReact(i) {
    if (now() - lastReact < 900) return;
    lastReact = now();
    const m = { id: pid, e: i, n: sess.name };
    pub('r', m); showReaction(m);
  }
  function showReaction(m) {
    const e = REACT[m.e]; if (!e || !st) return;
    const p = st.p.map(unpack).find(x => x.id === m.id); if (!p) return;
    let x = innerWidth / 2, y = innerHeight * 0.55;
    const chip = document.querySelector(`.mp-chip[data-id="${CSS.escape(m.id)}"]`);
    if (chip) { const r = chip.getBoundingClientRect(); x = r.left + r.width / 2; y = r.bottom + 10; }
    else { const r = $('.mp-react'); if (r) { const b = r.getBoundingClientRect(); y = b.top - 20; x = 40 + Math.random() * (innerWidth - 80); } }
    const d = document.createElement('div'); d.className = 'mp-bub';
    d.innerHTML = `<span>${e}</span><b>${esc(p.n)}</b>`;
    d.style.left = Math.max(40, Math.min(innerWidth - 40, x)) + 'px'; d.style.top = y + 'px';
    document.body.appendChild(d); setTimeout(() => d.remove(), 2200);
    if (m.id !== pid) A('tap');
  }
  function reactPop(btn) {
    const old = $('.mp-pop'); if (old) { old.remove(); return; }
    const r = btn.getBoundingClientRect();
    const d = document.createElement('div'); d.className = 'mp-pop';
    d.innerHTML = REACT.map((e, i) => `<button data-react="${i}">${e}</button>`).join('');
    d.style.top = (r.bottom + 6) + 'px'; d.style.right = Math.max(8, innerWidth - r.right) + 'px';
    document.body.appendChild(d);
    setTimeout(() => document.addEventListener('pointerdown', function off(e) { if (!e.target.closest('.mp-pop')) { d.remove(); document.removeEventListener('pointerdown', off); } }), 0);
  }

  // ---------- çıkış ----------
  function endSession(keepView) {
    stopLoops();
    const cs = conns; conns = []; cs.forEach(c => { try { c.m.close(); } catch (e) { } });
    retryT.forEach(clearTimeout); retryT = []; seen.clear(); lastSq = null;
    destroyBoard();
    const cd = $('.mp-cd'); if (cd) cd.remove();
    H = null; st = null; match = null; joined = false; sess = null; gameMid = null; cdFor = null; lastIds = null; view = keepView ? view : '';
    ss.del('nq_mp'); ss.del('nq_mp_host');
    setUrl(null);
  }
  function leave() {
    if (!sess) { APP().homeScreen(); return; }
    if (H) {
      pub('h', { t: 'closed' }); pub('s', null, true); pub('m', null, true);
      setTimeout(() => { endSession(); APP().homeScreen(); }, 250);
    } else {
      pub('c', { t: 'bye', id: pid });
      setTimeout(() => { endSession(); APP().homeScreen(); }, 200);
    }
  }
  function confirmLeave() {
    const inMatch = st && (st.ph === 'play' || st.ph === 'count');
    const text = H
      ? (inMatch ? 'Oda sahibi sensin. Çıkarsan maç herkes için biter ve oda kapanır.' : 'Oda sahibi sensin. Çıkarsan oda kapanır ve herkes çıkarılır.')
      : (inMatch ? 'Maçtan çıkarsan puanın tabloda kalır ama devam edemezsin. Aynı bağlantıyla geri dönebilirsin.' : 'Odadan çıkmak istediğine emin misin?');
    const fin = H && inMatch ? '<button class="btn green" data-finish>MAÇI BİTİR</button>' : '';
    const m = APP().modal(`<h2>${H ? (inMatch ? 'Ne yapalım?' : 'Odayı kapat?') : 'Odadan çık?'}</h2><p>${text}${fin ? '<br><br>Ya da maçı şimdi bitirip herkesi sonuçlara götürebilirsin.' : ''}</p><div class="btns">${fin}<button class="btn" data-ok>${H ? 'ODAYI KAPAT' : 'ÇIK'}</button><button class="btn small ghost" data-close>Vazgeç</button></div>`);
    $('[data-ok]', m.el).onclick = () => { m.close(); leave(); };
    if (fin) $('[data-finish]', m.el).onclick = () => { m.close(); hostFinish(); };
  }
  function notice(title, text) {
    APP().homeScreen();
    APP().modal(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="btns"><button class="btn small" data-close>Tamam</button></div>`);
  }

  // ---------- tıklamalar ----------
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-mp], [data-kick], [data-set], [data-react], [data-color]');
    if (!b || b.disabled) return;
    if (b.dataset.react != null) { sendReact(+b.dataset.react); const pop = $('.mp-pop'); if (pop && b.closest('.mp-pop')) pop.remove(); return; }
    window.NQAudio.unlock(); A('tap');
    if (b.dataset.color) { const el = $('#scr-mp'); el.dataset.color = b.dataset.color; el.querySelectorAll('.mp-sw').forEach(s => s.classList.toggle('on', s === b)); return; }
    if (b.dataset.set) { hostSet(b.dataset.set, b.dataset.set === 'n' ? +b.dataset.v : b.dataset.v); return; }
    if (b.dataset.kick) {
      const p = st && st.p.map(unpack).find(x => x.id === b.dataset.kick); if (!p) return;
      const m = APP().modal(`<h2>Odadan at?</h2><p><b>${esc(p.n)}</b> odadan çıkarılacak ve bu odaya tekrar giremeyecek.</p><div class="btns"><button class="btn" data-ok>AT</button><button class="btn small ghost" data-close>Vazgeç</button></div>`);
      $('[data-ok]', m.el).onclick = () => { m.close(); hostKick(p.id); APP().toast(p.n + ' odadan çıkarıldı'); };
      return;
    }
    const a = b.dataset.mp;
    if (a === 'home') APP().homeScreen();
    else if (a === 'new') entryScreen(null);
    else if (a === 'create') createRoom();
    else if (a === 'join') { const c = b.dataset.code || ($('#mp-code') || {}).value; joinRoom(c); }
    else if (a === 'leave') confirmLeave();
    else if (a === 'copy') copyLink();
    else if (a === 'share') { try { navigator.share({ title: 'Nesquica Kapışma', text: 'Nesquica\'da kapışalım! Oda kodu: ' + sess.code, url: inviteUrl(sess.code) }).catch(() => { }); } catch (x) { copyLink(); } }
    else if (a === 'start') hostStart();
    else if (a === 'again') hostStart();
    else if (a === 'lobby') hostLobby();
    else if (a === 'react') reactPop(b);
  });
  function copyLink() {
    const url = inviteUrl(sess.code);
    const done = () => APP().toast('Bağlantı kopyalandı, arkadaşlarına gönder!');
    const fallback = () => {
      const t = document.createElement('textarea'); t.value = url; t.style.cssText = 'position:fixed;opacity:0;left:0;top:0';
      document.body.appendChild(t); t.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch (x) { }
      t.remove();
      if (ok) done(); else APP().modal(`<h2>Bağlantı</h2><p>Bunu kopyalayıp arkadaşlarına gönder:</p><textarea class="code" rows="3" readonly>${esc(url)}</textarea><div class="btns"><button class="btn small" data-close>Tamam</button></div>`);
    };
    try { navigator.clipboard.writeText(url).then(done, fallback); } catch (x) { fallback(); }
  }

  // ---------- dışarıya açılanlar ----------
  window.NQMP = {
    open(code) { if (sess) { onState(); return; } entryScreen(code ? normCode(code) : null); },
    // sayfa açılırken: davet bağlantısı ya da yarım kalan oda varsa devralır
    boot() {
      let code = '';
      try { code = normCode(new URL(location.href).searchParams.get('oda') || ''); } catch (e) { }
      const s = ss.get('nq_mp');
      if (s && s.code && (!code || code === s.code)) {
        view = 'entry';
        screen(topbar('KAPIŞMA', 'Oda ' + esc(s.code), 'home', '<div class="tb-right"></div>') + '<div class="mp-body"></div>');
        busy('Odaya yeniden bağlanıyor…');
        const snap = ss.get('nq_mp_host');
        if (s.host && snap && snap.code === s.code) resumeHost(snap, s);
        else joinRoom(s.code, s);
        return true;
      }
      if (code) { entryScreen(code); return true; }
      return false;
    },
    back() {
      if ($('.mp-pop')) { $('.mp-pop').remove(); return true; }
      if (!sess) { if (view === 'entry') { APP().homeScreen(); return true; } return false; }
      if (APP().hasModal()) return false;
      confirmLeave(); return true;
    },
    // başka bir ekrana geçilirse (ör. ana menü) odayı düzgünce bırak
    left(name) { if (name === 'mp' || name === 'game') return; if (sess) leave(); view = ''; destroyBoard(); },
    active() { return !!sess; },
    _debug: () => ({ pid, sess, H, st, match, view, joined, curLv, conns: conns.map(c => ({ srv: c.srv, ready: c.m.ready, lastS: now() - c.lastS })) }),
    _pick: pickLevels,
  };
})();

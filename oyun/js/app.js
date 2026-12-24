// Nesquica — uygulama akışı ve ekranlar
(function () {
  const C = window.NQ_CONFIG, I = window.NQIcon, S = window.NQStore, CT = window.NQContent;
  const PER = window.NQ_LEVELS_PER_PLACE;
  const UP = s => window.NQUP(s);
  const A = (n, a) => window.NQAudio.play(n, a);
  const $ = (s, r = document) => r.querySelector(s);
  const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const CHEERS = ['Harika!', 'Mükemmel!', 'Süper!', 'Muhteşem!', 'Bravo!', 'Şahane!', 'Efsane!'];
  const Cap = window.Capacitor;
  const plug = n => (window.__NQ_TEST_PLUGINS && window.__NQ_TEST_PLUGINS[n]) || (Cap && Cap.Plugins && Cap.Plugins[n]) || null;
  const isNative = window.__NQ_TEST_NATIVE === true || !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isStandalone = window.navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  const canVibrate = isNative || (!isIOS && typeof navigator.vibrate === 'function');
  let pendingReload = false;

  let screen = 'home', board = null, modals = [], lastCheck = 0, updateShown = false;
  const D = () => S.data;

  // ---------- yardımcılar ----------
  function sessionStorageGet(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function sessionStorageSet(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { } }
  function dstr(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function today() { return dstr(new Date()); }
  function yesterday() { const d = new Date(); d.setDate(d.getDate() - 1); return dstr(d); }
  function dayIndex() { const d = new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000); }
  function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
  function buzz(ms) {
    if (!D().set.vib) return;
    const H = plug('Haptics');
    if (H) { try { H.impact({ style: ms > 18 ? 'MEDIUM' : 'LIGHT' }); } catch (e) { } }
    else if (navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) { } }
  }
  let toastT = 0;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2000);
  }
  // Altın hemen kaydedilir; ekrandaki sayı uçan altınlarla birlikte artar
  let coinPending = 0;
  const shownCoins = () => D().coins - coinPending;
  function coinsHtml() { return '<div class="coins">' + I.coin + '<span class="cn">' + shownCoins() + '</span></div>'; }
  function updateCoins(bump) {
    document.querySelectorAll('.cn').forEach(e => e.textContent = shownCoins());
    if (bump) document.querySelectorAll('.screen.on .coins').forEach(e => { e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); });
  }
  function visibleCoins() { return $('.screen.on .coins') || document.body; }
  async function addCoins(n, fromEl) {
    if (!n) return;
    D().coins += n; S.save(true);
    coinPending += n;
    const target = visibleCoins();
    let from = fromEl ? fromEl.getBoundingClientRect() : null;
    if (!from || (!from.width && !from.height)) from = { left: innerWidth / 2 - 20, top: innerHeight / 2 - 20, width: 40, height: 40 };
    const to = target.getBoundingClientRect();
    const k = Math.min(10, Math.max(3, Math.round(n / 10)));
    const per = Math.floor(n / k), rest = n - per * k;
    const jobs = [];
    for (let i = 0; i < k; i++) {
      const part = per + (i === k - 1 ? rest : 0);
      jobs.push(window.NQFX.fly(I.coin, from, { left: to.left, top: to.top, width: 36, height: to.height }, { size: 34, cls: 'coin', dur: 600, delay: i * 70, arc: (Math.random() - 0.5) * 120 })
        .catch(() => { }).then(() => { coinPending = Math.max(0, coinPending - part); updateCoins(true); A('coin'); }));
    }
    await Promise.all(jobs);
  }
  function spend(cost, btn) {
    if (D().coins >= cost) {
      D().coins -= cost; D().stats.hints++; updateCoins(true); S.save();
      if (btn) { const r = btn.getBoundingClientRect(); window.NQFX.floatText(r.left + r.width / 2, r.top - 10, '-' + cost, '#ffd23f'); }
      return true;
    }
    A('wrong');
    modal(`<h2>Altının yetmiyor</h2><div class="reward">${I.coin}<span>${D().coins}</span></div>
      <p>Bu yardım <b>${cost} altın</b>. Altın kazanmak için:</p>
      <p style="text-align:left;margin:0 6px">• Bölümleri ve durakları bitir<br>• Bonus kelimeler bul (10 bonus = ${C.BONUS_REWARD} altın)<br>• Günlük bulmacayı çöz (+${C.DAILY_PUZZLE_REWARD})<br>• Her gün hediyeni topla</p>
      <div class="btns"><button class="btn small" data-close>Tamam</button></div>`);
    return false;
  }
  function openUrl(url) {
    if (isNative) { window.location.href = url; } else { window.open(url, '_blank'); }
  }

  // ---------- arka plan ----------
  let bgKey = '';
  function setBg(place, pi, horizon = 0.5) {
    const cv = $('#bg');
    const key = pi + '|' + horizon + '|' + innerWidth + 'x' + innerHeight + '|' + place[0];
    if (key === bgKey) return window.NQScene.palettes[place[3]];
    bgKey = key;
    const p = window.NQScene.draw(cv, pi, place, { w: innerWidth, h: innerHeight, horizon });
    document.documentElement.style.setProperty('--accent', p.accent);
    return p;
  }
  window.addEventListener('resize', () => { bgKey = ''; refreshBg(); });
  function bgFor(place, pi, horizon) { refreshBg = () => setBg(place, pi, horizon); refreshBg(); }
  let refreshBg = () => { };

  // ---------- pencereler ----------
  function modal(html, opts = {}) {
    const root = $('#modal-root');
    const bg = document.createElement('div'); bg.className = 'modal-bg';
    const m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = (opts.closable !== false ? '<button class="x" data-close aria-label="Kapat">' + I.x + '</button>' : '') + html;
    bg.appendChild(m); root.appendChild(bg);
    const ctl = {
      el: m, closable: opts.closable !== false,
      close() { if (!bg.parentNode) return; bg.remove(); modals = modals.filter(x => x !== ctl); opts.onClose && opts.onClose(); },
    };
    m.addEventListener('click', e => { const c = e.target.closest('[data-close]'); if (c) { A('tap'); ctl.close(); } });
    if (ctl.closable) bg.addEventListener('click', e => { if (e.target === bg) ctl.close(); });
    modals.push(ctl);
    return ctl;
  }
  function closeAllModals() { modals.slice().forEach(m => m.close()); }

  // ---------- ekran değiştirme ----------
  function show(name) {
    if (board && name !== 'game') { board.destroy(); board = null; }
    document.body.classList.toggle('ingame', name === 'game');
    if (screen !== name) {
      const old = document.getElementById('scr-' + screen);
      if (old && (screen === 'map' || screen === 'pass')) { old.querySelectorAll('canvas').forEach(c => { c.width = 0; c.height = 0; }); old.innerHTML = ''; }
    }
    screen = name;
    if (window.NQMP) window.NQMP.left(name);
    document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.id === 'scr-' + name));
  }
  function topbar(left, title, sub, right) {
    return `<div class="topbar">${left}<div class="title"><b>${title}</b>${sub ? '<span>' + sub + '</span>' : ''}</div>${right}</div>`;
  }
  const backBtn = '<button class="ibtn" data-act="home" aria-label="Geri">' + I.back + '</button>';

  // yeni sürüm hazırsa sayfayı yenile; 'main' verilirse yenilendikten sonra doğrudan bölüme girer
  let reloading = false;
  function reloadForUpdate(after) {
    if (reloading) return; reloading = true;
    S.save(true); if (S.writeAll) S.writeAll();
    if (after) sessionStorageSet('nq_after_up', after);
    setTimeout(() => location.reload(), 150);
  }

  // ---------- ANA EKRAN ----------
  function homeScreen() {
    if (pendingReload && !modals.length) reloadForUpdate();
    show('home');
    const el = $('#scr-home');
    const lvl = D().level, total = CT.levels.length;
    const done = lvl >= total;
    const pi = CT.placeIndex(Math.min(lvl, total - 1));
    const place = CT.place(pi);
    refreshBg = () => setBg(place, pi, 0.56); refreshBg();
    const inPlace = done ? PER : lvl % PER;
    const ev = CT.activeEvents()[0];
    const evp = ev ? (D().ev[ev.id] || { lvl: 0 }) : null;
    const dailyDone = !!D().daily.done[today()];
    const logo = [...'NESQUICA'].map((ch, i) => `<div class="lt" style="--r:${(i % 2 ? 2 : -2) + (i % 3 - 1)}deg;animation-delay:${i * 0.12}s">${ch}</div>`).join('');
    el.innerHTML = `<div class="topshade"></div>
      <div class="topbar"><button class="ibtn" data-act="settings" aria-label="Ayarlar">${I.gear}</button>${coinsHtml()}</div>
      <div class="logo">${logo}</div>
      <div class="tagline">Kelime Yolculuğu</div>
      <div class="home-mid">
        ${ev && !(evp.claimed) ? `<button class="event-banner" data-act="event">${I.snow}<div><b>${esc(ev.title)}</b><span>${evp.lvl}/${ev.levels.length} bölüm · ${timeLeft(ev)}</span></div><span class="go">Gir</span></button>` : ''}
        <div class="place-card">
          <div class="reg">${esc(place[1])}</div>
          <div class="nm">${esc(place[0])}</div>
          <div class="bar"><i style="width:${(inPlace / PER) * 100}%"></i></div>
          <div class="meta"><span>${done ? 'Tüm bölümler bitti!' : 'Bölüm ' + (lvl + 1)}</span><span>${inPlace}/${PER}</span></div>
          <button class="btn pulse" data-act="play">${done ? 'YAKINDA YENİ BÖLÜMLER' : 'OYNA'}</button>
        </div>
        ${isIOS && !isStandalone && !isNative ? `<button class="install-pill" data-act="iosguide">${I.addhome} iPhone'una uygulama olarak ekle</button>` : ''}
        ${window.NQMP ? `<button class="mp-banner" data-act="mp">${I.duel}<div><b>Arkadaşlarla Kapış</b><span>Oda kur, bağlantıyı at, aynı kelimelerde yarışın</span></div><span class="go">Oyna</span></button>` : ''}
        <div class="home-row">
          <button class="hbtn" data-act="daily">${I.calendar.replace('>1<', '>' + new Date().getDate() + '<')}Günlük${dailyDone ? '' : '<span class="badge">1</span>'}</button>
          <button class="hbtn" data-act="map">${I.map}Harita</button>
          <button class="hbtn" data-act="pass">${I.passport}Pasaport</button>
          <button class="hbtn" data-act="event">${I.snow}Etkinlik${ev && !evp.claimed ? '<span class="badge">!</span>' : ''}</button>
        </div>
      </div>`;
    if (done) $('[data-act=play]', el).disabled = true;
  }
  function timeLeft(ev) {
    const end = new Date(ev.end + 'T23:59:59').getTime();
    const ms = end - Date.now();
    if (ms <= 0) return 'bitti';
    const d = Math.floor(ms / 86400000), h = Math.floor(ms % 86400000 / 3600000);
    return d > 0 ? d + ' gün ' + h + ' saat kaldı' : h + ' saat kaldı';
  }

  // ---------- OYUN ----------
  function levelFor(mode, params) {
    if (mode === 'main' || mode === 'replay') {
      const idx = params.idx, pi = CT.placeIndex(idx), place = CT.place(pi);
      return { level: CT.levels[idx], place, pi, title: UP(place[0]), sub: mode === 'replay' ? 'Tekrar · Bölüm ' + (idx % PER + 1) : 'Bölüm ' + (idx + 1), key: 'm' + idx };
    }
    if (mode === 'daily') {
      const di = dayIndex();
      const pi = di % CT.places.length;
      const d = new Date();
      return { level: window.NQ_DAILY[di % window.NQ_DAILY.length], place: CT.places[pi], pi, title: 'GÜNLÜK BULMACA', sub: d.getDate() + ' ' + MONTHS[d.getMonth()], key: 'd' + today() };
    }
    if (mode === 'event') {
      const ev = params.ev, li = params.lvl;
      return { level: ev.levels[li], place: ev.place || ['Etkinlik', 'Etkinlik', 'snow', 'night'], pi: 999, title: UP(ev.title), sub: 'Bölüm ' + (li + 1) + ' / ' + ev.levels.length, key: 'e' + ev.id + ':' + li };
    }
  }
  function startGame(mode, params = {}) {
    if (pendingReload && mode === 'main') { reloadForUpdate('main'); return; }
    if (mode === 'main') params.idx = D().level;
    const info = levelFor(mode, params);
    if (!info || !info.level) { homeScreen(); return; }
    closeAllModals();
    show('game');
    const el = $('#scr-game');
    refreshBg = () => setBg(info.place, info.pi, 0.47); refreshBg();
    el.innerHTML = '<div class="topshade"></div>' + topbar(backBtn, esc(info.title), esc(info.sub), '<div class="tb-right"><button class="ibtn sm" data-act="settings" aria-label="Ayarlar">' + I.gear + '</button>' + coinsHtml() + '</div>') + '<div class="bwrap" style="flex:1;display:flex;flex-direction:column;min-height:0;position:relative"></div>';
    const wrap = $('.bwrap', el);
    if (!D().lps) D().lps = {};
    const saved = D().lps[info.key] || (D().lp && D().lp.key === info.key ? D().lp : null);
    const firstLevel = mode === 'main' && params.idx === 0 && !D().tut;
    board = new window.NQBoard(wrap, info.level, {
      progress: saved,
      spend, toast, buzz,
      canKey: () => !modals.length && !forceEl,
      onChange: p => {
        if (mode === 'replay') return;
        const L = D().lps; delete L[info.key]; L[info.key] = p;
        const ks = Object.keys(L); while (ks.length > 6) delete L[ks.shift()];
        S.save();
      },
      onWord: () => { D().stats.words++; if (board && board.stopTutorial) { board.stopTutorial(); D().tut = true; S.save(); } },
      onBonus: () => {
        D().bonusProg++; D().bonusTotal++; D().stats.bonus++; S.save();
        if (!D().bonusTip) { D().bonusTip = true; S.save(); toast('Bonus kelime! ' + C.BONUS_PER_REWARD + ' bonus = ' + C.BONUS_REWARD + ' altın'); }
        else if (D().bonusProg === C.BONUS_PER_REWARD) toast('Bonus kavanozu doldu! Dokun ve altınını al');
      },
      onJar: list => jarModal(list),
      onComplete: () => levelComplete(mode, params, info),
    });
    if (firstLevel) setTimeout(() => board && board.tutorial(), 500);
    else if (!D().kbdTip && window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches) {
      D().kbdTip = true; S.save();
      setTimeout(() => toast('İpucu: Fareyle sürükleyebilir ya da harfleri klavyeyle yazıp Enter\'a basabilirsin'), 600);
    }
  }
  function jarModal(list) {
    const prog = D().bonusProg, full = prog >= C.BONUS_PER_REWARD;
    const m = modal(`<h3>Bonus Kelimeler</h3>
      <p style="margin:2px 0 6px">Bulmacada olmayan ama geçerli kelimeler bonus sayılır.</p>
      <div class="bar" style="margin:12px 10px 4px"><i style="width:${Math.min(100, prog / C.BONUS_PER_REWARD * 100)}%;background:linear-gradient(90deg,#b78cff,#8a55f5)"></i></div>
      <div style="font-weight:800">${Math.min(prog, C.BONUS_PER_REWARD)} / ${C.BONUS_PER_REWARD}</div>
      <div class="bonus-list">${list.length ? list.map(w => '<span>' + UP(w) + '</span>').join('') : '<span style="opacity:.7">Bu bölümde henüz yok</span>'}</div>
      <div class="btns">${full ? `<button class="btn green" data-collect>${C.BONUS_REWARD} ALTIN AL</button>` : '<button class="btn small" data-close>Tamam</button>'}</div>`);
    const b = $('[data-collect]', m.el);
    if (b) b.addEventListener('click', async () => {
      b.disabled = true; D().bonusProg -= C.BONUS_PER_REWARD; S.save();
      const r = b.getBoundingClientRect(); m.close();
      await addCoins(C.BONUS_REWARD, { getBoundingClientRect: () => r });
      board && board.updateJar();
    });
  }
  function stampCanvas(pi, place, size = 150) {
    const cv = document.createElement('canvas');
    window.NQScene.draw(cv, pi, place, { w: size, h: size, horizon: 0.62, noShade: true });
    cv.style.width = '100%'; cv.style.height = '100%';
    return cv;
  }
  function levelComplete(mode, params, info) {
    if (D().lps) delete D().lps[info.key];
    if (D().lp && D().lp.key === info.key) D().lp = null;
    const cheer = CHEERS[Math.floor(Math.random() * CHEERS.length)];
    window.NQFX.confetti(110); A('win'); buzz(30);
    if (mode === 'main') {
      const idx = params.idx;
      D().level = Math.max(D().level, idx + 1); S.save(true);
      const placeDone = (idx + 1) % PER === 0;
      const allDone = idx + 1 >= CT.levels.length;
      if (placeDone) {
        A('grand');
        const next = allDone ? null : CT.place(CT.placeIndex(idx + 1));
        const m = modal(`<h2>${esc(UP(info.place[0]))}<br>TAMAMLANDI!</h2>
          <div class="big-stamp"></div>
          <p>Pasaportuna yeni bir damga eklendi.${next ? '<br>Sıradaki durak: <b>' + esc(next[0]) + '</b>' : ''}</p>
          <div class="reward">${I.coin}<span>+${C.PLACE_REWARD + C.LEVEL_REWARD}</span></div>
          <div class="btns">${next ? '<button class="btn green" data-next>YOLA ÇIK</button>' : ''}<button class="btn small ghost" data-home>Ana menü</button></div>`, { closable: false });
        $('.big-stamp', m.el).appendChild(stampCanvas(info.pi, info.place));
        const rw = $('.reward', m.el);
        setTimeout(() => addCoins(C.PLACE_REWARD + C.LEVEL_REWARD, rw), 500);
        bindNext(m, allDone);
        return;
      }
      const inPlace = (idx + 1) % PER;
      const m = modal(`<div class="stars-row">${I.star}${I.star}${I.star}</div><h2>${cheer}</h2>
        <p>${esc(info.place[0])} · ${inPlace}/${PER}</p>
        <div class="bar" style="margin:0 20px"><i style="width:${(inPlace - 1) / PER * 100}%"></i></div>
        <div class="reward">${I.coin}<span>+${C.LEVEL_REWARD}</span></div>
        <div class="btns"><button class="btn green" data-next>DEVAM</button><button class="btn small ghost" data-home>Ana menü</button></div>`, { closable: false });
      setTimeout(() => { const b = $('.bar i', m.el); if (b) b.style.width = (inPlace / PER * 100) + '%'; }, 200);
      setTimeout(() => addCoins(C.LEVEL_REWARD, $('.reward', m.el)), 450);
      bindNext(m, allDone);
      return;
    }
    if (mode === 'replay') {
      const m = modal(`<div class="stars-row">${I.star}${I.star}${I.star}</div><h2>${cheer}</h2><p>Tekrar oynadığın bölümü bitirdin.</p>
        <div class="btns"><button class="btn green" data-map>HARİTAYA DÖN</button></div>`, { closable: false });
      $('[data-map]', m.el).onclick = () => { m.close(); mapScreen(); };
      return;
    }
    if (mode === 'daily') {
      const t = today();
      D().daily.done[t] = 1;
      D().daily.streak = D().daily.lastDone === yesterday() ? D().daily.streak + 1 : 1;
      D().daily.lastDone = t;
      // eski kayıtları temizle
      const keys = Object.keys(D().daily.done).sort(); while (keys.length > 60) delete D().daily.done[keys.shift()];
      S.save(true);
      const m = modal(`<div class="stars-row">${I.star}${I.star}${I.star}</div><h2>Günlük bulmaca tamam!</h2>
        <p>Seri: <b>${D().daily.streak} gün</b>. Yarın yeni bulmaca seni bekliyor.</p>
        <div class="reward">${I.coin}<span>+${C.DAILY_PUZZLE_REWARD}</span></div>
        <div class="btns"><button class="btn green" data-home>TAMAM</button></div>`, { closable: false });
      setTimeout(() => addCoins(C.DAILY_PUZZLE_REWARD, $('.reward', m.el)), 450);
      $('[data-home]', m.el).onclick = () => { m.close(); homeScreen(); };
      return;
    }
    if (mode === 'event') {
      const ev = params.ev;
      const st = D().ev[ev.id] || (D().ev[ev.id] = { lvl: 0, claimed: false });
      st.lvl = Math.max(st.lvl, params.lvl + 1); S.save(true);
      const last = st.lvl >= ev.levels.length;
      if (last && !st.claimed) {
        st.claimed = true; S.save(true); A('grand');
        const m = modal(`<div style="width:90px;margin:0 auto">${I.trophy}</div><h2>${esc(ev.title)} bitti!</h2>
          <p>Etkinliğin tüm bölümlerini tamamladın.</p>
          <div class="reward">${I.coin}<span>+${ev.reward}</span></div>
          <div class="btns"><button class="btn green" data-home>HARİKA</button></div>`, { closable: false });
        setTimeout(() => addCoins(ev.reward, $('.reward', m.el)), 500);
        $('[data-home]', m.el).onclick = () => { m.close(); homeScreen(); };
        return;
      }
      const m = modal(`<div class="stars-row">${I.star}${I.star}${I.star}</div><h2>${cheer}</h2><p>${esc(ev.title)} · ${st.lvl}/${ev.levels.length}</p>
        <div class="reward">${I.coin}<span>+10</span></div>
        <div class="btns"><button class="btn green" data-next>DEVAM</button><button class="btn small ghost" data-ev>Etkinlik sayfası</button></div>`, { closable: false });
      setTimeout(() => addCoins(10, $('.reward', m.el)), 450);
      $('[data-next]', m.el).onclick = () => { m.close(); startGame('event', { ev, lvl: st.lvl }); };
      $('[data-ev]', m.el).onclick = () => { m.close(); eventScreen(); };
    }
  }
  function bindNext(m, allDone) {
    const n = $('[data-next]', m.el), h = $('[data-home]', m.el);
    if (n) n.onclick = () => { m.close(); if (allDone) allDoneModal(); else startGame('main'); };
    if (h) h.onclick = () => { m.close(); homeScreen(); if (allDone) allDoneModal(); };
  }
  function allDoneModal() {
    homeScreen();
    modal(`<div style="width:90px;margin:0 auto">${I.trophy}</div><h2>Efsanesin!</h2><p>Nesquica'daki bütün bölümleri bitirdin. Yeni duraklar güncellemelerle gelecek, internete bağlandığında otomatik inecek.</p><div class="btns"><button class="btn small" data-close>Tamam</button></div>`);
  }

  // ---------- HARİTA ----------
  function mapScreen() {
    show('map');
    const el = $('#scr-map');
    const lvl = D().level, curP = CT.placeIndex(Math.min(lvl, CT.levels.length - 1));
    const total = CT.placeCount();
    refreshBg = () => setBg(CT.place(curP), curP, 0.5); refreshBg();
    let html = '<div class="topshade"></div>' + topbar(backBtn, 'HARİTA', (Math.min(lvl, CT.levels.length)) + ' / ' + CT.levels.length + ' bölüm', coinsHtml()) + '<div class="scroll">';
    let region = '';
    for (let pi = 0; pi < total; pi++) {
      const p = CT.place(pi);
      if (p[1] !== region) { region = p[1]; html += '<div class="region">' + esc(region) + '</div>'; }
      const doneP = lvl >= (pi + 1) * PER, cur = pi === curP && !doneP, locked = pi > curP;
      const n = doneP ? PER : cur ? lvl % PER : 0;
      html += `<button class="pcard ${locked ? 'locked' : ''} ${cur ? 'cur' : ''}" data-pi="${pi}"><canvas></canvas>
        <div class="inf"><b>${esc(p[0])}</b><span>${doneP ? 'Tamamlandı' : cur ? 'Bölüm ' + (pi * PER + n + 1) + ' · ' + n + '/' + PER : (pi * PER + 1) + '–' + ((pi + 1) * PER) + '. bölümler'}</span></div>
        <div class="st">${doneP ? I.check : cur ? I.play : I.lock}</div></button>`;
    }
    html += '</div>';
    el.innerHTML = html;
    const io = new IntersectionObserver(ents => {
      ents.forEach(en => {
        if (!en.isIntersecting) return;
        const b = en.target, pi = +b.dataset.pi, cv = b.querySelector('canvas');
        if (!cv.dataset.done) { cv.dataset.done = 1; window.NQScene.draw(cv, pi, CT.place(pi), { w: b.clientWidth, h: b.clientHeight, horizon: 0.72, noShade: true }); }
        io.unobserve(b);
      });
    }, { root: $('.scroll', el), rootMargin: '200px' });
    el.querySelectorAll('.pcard').forEach(b => io.observe(b));
    el.querySelectorAll('.pcard').forEach(b => b.addEventListener('click', () => {
      A('tap');
      const pi = +b.dataset.pi;
      const doneP = lvl >= (pi + 1) * PER;
      if (pi === curP && !doneP) return startGame('main');
      if (pi > curP) return toast('Bu durağa ulaşmak için önceki bölümleri bitir');
      replayPicker(pi);
    }));
    const cur = $('.pcard.cur', el) || $('.pcard[data-pi="' + curP + '"]', el);
    if (cur) setTimeout(() => cur.scrollIntoView({ block: 'center' }), 30);
  }
  function replayPicker(pi) {
    const p = CT.place(pi);
    let g = '';
    for (let i = 0; i < PER; i++) g += `<button data-i="${pi * PER + i}">${i + 1}</button>`;
    const m = modal(`<h3>${esc(p[0])}</h3><p style="margin:0">Tekrar oynamak istediğin bölümü seç</p><div class="lvl-grid">${g}</div>`);
    m.el.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { m.close(); startGame('replay', { idx: +b.dataset.i }); });
  }

  // ---------- PASAPORT ----------
  function passScreen() {
    show('pass');
    const el = $('#scr-pass');
    const lvl = D().level, total = CT.placeCount();
    const doneN = Math.min(total, Math.floor(lvl / PER));
    const curP = CT.placeIndex(Math.min(lvl, CT.levels.length - 1));
    refreshBg = () => setBg(CT.place(curP), curP, 0.5); refreshBg();
    let html = '<div class="topshade"></div>' + topbar(backBtn, 'PASAPORT', doneN + ' / ' + total + ' damga', coinsHtml()) + '<div class="scroll"><div class="stamps">';
    for (let pi = 0; pi < total; pi++) {
      const p = CT.place(pi), ok = pi < doneN;
      html += `<div class="stamp ${ok ? '' : 'no'}" data-pi="${pi}"><div class="sc" style="--r:${((pi * 37) % 15) - 7}deg">${ok ? '' : '?'}</div><div>${ok ? esc(p[0]) : '???'}</div></div>`;
    }
    html += '</div><div class="summary" style="margin-top:20px">Her durağı bitirdiğinde pasaportuna damga basılır.</div></div>';
    el.innerHTML = html;
    const io = new IntersectionObserver(ents => {
      ents.forEach(en => {
        if (!en.isIntersecting) return;
        const s = en.target, pi = +s.dataset.pi;
        s.querySelector('.sc').appendChild(stampCanvas(pi, CT.place(pi), 110));
        io.unobserve(s);
      });
    }, { root: $('.scroll', el), rootMargin: '200px' });
    el.querySelectorAll('.stamp:not(.no)').forEach(s => io.observe(s));
  }

  // ---------- ETKİNLİK ----------
  function eventScreen() {
    show('event');
    const el = $('#scr-event');
    const ev = CT.activeEvents()[0];
    if (!ev) {
      const pl = ['Etkinlikler', 'Etkinlik', 'aurora', 'night'];
      refreshBg = () => setBg(pl, 998, 0.55); refreshBg();
      el.innerHTML = '<div class="topshade"></div>' + topbar(backBtn, 'ETKİNLİKLER', '', coinsHtml()) +
        `<div class="ev-head" style="margin-top:20vh"><div style="width:80px;margin:0 auto">${I.snow}</div><h2 style="font-family:'Baloo 2';margin:10px 0 0">Şu an etkinlik yok</h2><p class="sub">Yeni etkinlikler güncellemeyle otomatik gelecek. İnternete bağlandığında uygulama kendisi indirir.</p></div>`;
      return;
    }
    const st = D().ev[ev.id] || { lvl: 0, claimed: false };
    const place = ev.place || ['Etkinlik', 'Etkinlik', 'snow', 'night'];
    refreshBg = () => setBg(place, 999, 0.55); refreshBg();
    let nodes = '';
    for (let i = 0; i < ev.levels.length; i++) {
      const cls = i < st.lvl ? 'done' : i === st.lvl ? 'cur' : '';
      nodes += `<div class="node ${cls}">${i < st.lvl ? I.check.replace('#2fc566', 'none') : i + 1}</div>`;
    }
    const finished = st.lvl >= ev.levels.length;
    el.innerHTML = '<div class="topshade"></div>' + topbar(backBtn, esc(UP(ev.title)), st.lvl + ' / ' + ev.levels.length, coinsHtml()) +
      `<div class="scroll"><div class="ev-head"><div class="sub">${esc(ev.subtitle || '')}</div><div class="timer">${I.clock.replace(/width="\d+"/, '')} ${timeLeft(ev)}</div></div>
      <div class="ev-reward">${I.trophy}<div style="text-align:left"><b style="font-family:'Baloo 2';font-size:19px">Büyük ödül</b><br><span style="font-weight:800;opacity:.9">Tüm bölümleri bitir, <b>${ev.reward} altın</b> kazan!</span></div></div>
      <div class="ev-path">${nodes}</div></div>
      <div class="ev-foot"><button class="btn ${finished ? 'purple' : 'green'} pulse" data-evplay style="width:min(90vw,360px)">${finished ? 'TAMAMLANDI' : 'BÖLÜM ' + (st.lvl + 1) + ' OYNA'}</button></div>`;
    const b = $('[data-evplay]', el);
    if (finished) b.disabled = true;
    b.onclick = () => startGame('event', { ev, lvl: st.lvl });
  }

  // ---------- GÜNLÜK ----------
  function dailyOpen() {
    if (D().daily.done[today()]) {
      const now = new Date(), mid = new Date(now); mid.setHours(24, 0, 0, 0);
      const ms = mid - now, h = Math.floor(ms / 3600000), m = Math.floor(ms % 3600000 / 60000);
      modal(`<div style="width:80px;margin:0 auto">${I.calendar.replace('>1<', '>' + now.getDate() + '<')}</div><h2>Bugünkü bulmaca bitti</h2>
        <p>Seri: <b>${D().daily.streak} gün</b><br>Yeni bulmacaya ${h} saat ${m} dakika kaldı.</p><div class="btns"><button class="btn small" data-close>Tamam</button></div>`);
      return;
    }
    startGame('daily');
  }
  function giftCheck() {
    const g = D().gift, t = today();
    if (g.last === t) return false;
    const streak = g.last === yesterday() ? g.streak + 1 : 1;
    const dayN = ((streak - 1) % 7);
    const amount = C.DAILY_GIFTS[dayN];
    let cells = '';
    C.DAILY_GIFTS.forEach((a, i) => {
      cells += `<div class="gift ${i < dayN ? 'done' : ''} ${i === dayN ? 'today' : ''} ${i === 6 ? 'big' : ''}">${i === 6 ? I.gift : I.coin}<b>${a}</b>${i + 1}. gün</div>`;
    });
    const m = modal(`<h2>Günlük hediye</h2><p style="margin:0">Her gün gel, hediyen büyüsün!</p><div class="gifts">${cells}</div>
      <div class="btns"><button class="btn green" data-take>${amount} ALTIN TOPLA</button></div>`, { closable: false });
    $('[data-take]', m.el).onclick = async (e) => {
      e.currentTarget.disabled = true;
      D().gift = { last: t, streak }; S.save(true);
      const r = $('.gift.today', m.el).getBoundingClientRect();
      m.close();
      await addCoins(amount, { getBoundingClientRect: () => r });
    };
    return true;
  }

  // ---------- AYARLAR ----------
  function applyAudio() {
    const s = D().set;
    s.music = s.musicVol > 0; s.sfx = s.sfxVol > 0;
    window.NQAudio.setMusicVolume(s.musicVol / 100);
    window.NQAudio.setSfxVolume(s.sfxVol / 100);
  }
  function settingsModal() {
    const s = D().set;
    const vol = (k, icon, label) => `<div class="vol-row"><button class="lbl" data-mute="${k}" aria-label="${label} aç/kapat">${icon}<span>${label}</span></button>
      <input type="range" min="0" max="100" step="5" value="${s[k]}" data-vol="${k}" aria-label="${label} seviyesi" style="--p:${s[k]}%"><span class="vv">${s[k] ? s[k] + '%' : 'Kapalı'}</span></div>`;
    const row = (k, icon, label) => `<div class="toggle-row"><div class="lbl">${icon}${label}</div><button class="sw ${s[k] ? 'on' : ''}" data-t="${k}" aria-label="${label}"></button></div>`;
    const t = new Date(D().savedAt || Date.now());
    const m = modal(`<h2>Ayarlar</h2>
      ${vol('musicVol', I.music, 'Müzik')}${vol('sfxVol', I.sound, 'Efektler')}${canVibrate ? row('vib', I.vib, 'Titreşim') : ''}
      <div class="btns">
        <button class="btn small purple" data-how>Nasıl oynanır?</button>
        <button class="btn small ghost" data-backup>${I.download.replace('<svg', '<svg width="22" height="22"')} Kayıt yedeği</button>
        <button class="btn small ghost" data-upd>${I.refresh.replace('<svg', '<svg width="22" height="22"')} Güncellemeleri denetle</button>
        <button class="btn small ghost" data-reset>${I.trash.replace('<svg', '<svg width="22" height="22"')} İlerlemeyi sıfırla</button>
      </div>
      <div class="ver">Kayıt güvende · Bölüm ${D().level + 1} · son kayıt ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}<br>Nesquica ${C.APP_VERSION} (${C.APP_VERSION_CODE}) · İçerik v${CT.version} · ${CT.levels.length} bölüm</div>`);
    m.el.classList.add('set-m');
    const last = { musicVol: s.musicVol || 70, sfxVol: s.sfxVol || 80 };
    let tapT = 0;
    const setVol = (k, v) => {
      s[k] = v; if (v > 0) last[k] = v;
      const inp = $(`[data-vol="${k}"]`, m.el); inp.value = v; inp.style.setProperty('--p', v + '%');
      inp.parentNode.querySelector('.vv').textContent = v ? v + '%' : 'Kapalı';
      applyAudio(); S.save();
      if (k === 'sfxVol' && v > 0 && Date.now() - tapT > 120) { tapT = Date.now(); A('letter', 2); }
    };
    m.el.querySelectorAll('[data-vol]').forEach(inp => {
      inp.addEventListener('input', () => { window.NQAudio.unlock(); setVol(inp.dataset.vol, +inp.value); });
    });
    m.el.querySelectorAll('[data-mute]').forEach(b => b.onclick = () => { const k = b.dataset.mute; setVol(k, s[k] > 0 ? 0 : last[k]); });
    m.el.querySelectorAll('[data-t]').forEach(b => b.onclick = () => {
      const k = b.dataset.t; s[k] = !s[k]; b.classList.toggle('on', s[k]); S.save();
      A('tap'); if (k === 'vib' && s.vib) buzz(20);
    });
    $('[data-how]', m.el).onclick = () => { m.close(); howModal(); };
    $('[data-backup]', m.el).onclick = () => { m.close(); backupModal(); };
    $('[data-upd]', m.el).onclick = async (e) => {
      const b = e.currentTarget; b.disabled = true;
      const r = await CT.check(true);
      b.disabled = false;
      if (r.status === 'ok' && r.app !== undefined) { D().lastApp = r.app; S.save(); }
      if (r.status === 'nourl') toast('Güncelleme adresi henüz ayarlanmadı');
      else if (r.status === 'offline') toast('İnternet yok. Bağlanınca kendiliğinden denetlenir');
      else if (r.status === 'error') toast('Güncelleme sunucusuna ulaşılamadı');
      else if (r.updated) { toast(r.newLevels ? r.newLevels + ' yeni bölüm yüklendi!' : 'Yeni içerik yüklendi!'); m.close(); homeScreen(); }
      else toast('Her şey güncel');
      appUpdateCheck(true);
    };
    $('[data-reset]', m.el).onclick = () => {
      m.close();
      const c = modal(`<h2>Emin misin?</h2><p>Tüm bölümler, altınlar ve damgalar silinir. Bu geri alınamaz.</p>
        <div class="btns"><button class="btn small" style="background:linear-gradient(#ff7b8a,#e84a5f);box-shadow:0 5px 0 #a8253a" data-yes>Evet, sıfırla</button><button class="btn small ghost" data-close>Vazgeç</button></div>`);
      $('[data-yes]', c.el).onclick = () => { S.reset(); c.close(); D().seenVer = C.APP_VERSION; S.save(true); updateCoins(); homeScreen(); toast('İlerleme sıfırlandı'); };
    };
  }
  // ---- Kayıt yedeği: kodu sakla, gerekirse başka cihazda ya da yeniden kurulumda geri yükle ----
  function backupModal() {
    S.save(true);
    const code = S.exportCode();
    const m = modal(`<h2>Kayıt yedeği</h2>
      <p style="margin:0 0 10px">Kaydın zaten otomatik olarak saklanıyor. Bu kod ek bir güvence: Kendine mesaj olarak gönderip sakla. Uygulamayı silip yeniden kurarsan ya da başka bir cihazda (bilgisayar, iPhone) oynarsan bu kodla kaldığın yerden devam edersin.</p>
      <textarea class="code" readonly rows="3">${code}</textarea>
      <div class="btns" style="margin-top:10px"><button class="btn green" data-copy>KODU KOPYALA</button></div>
      <h3 style="margin-top:22px">Koddan geri yükle</h3>
      <textarea class="code" rows="3" data-in placeholder="NQ1- ile başlayan kodu buraya yapıştır"></textarea>
      <div class="btns" style="margin-top:10px"><button class="btn small purple" data-load>GERİ YÜKLE</button></div>`);
    const ta = $('textarea[readonly]', m.el);
    $('[data-copy]', m.el).onclick = async () => {
      let ok = false;
      try { await navigator.clipboard.writeText(code); ok = true; } catch (e) { }
      if (!ok) { try { ta.focus(); ta.select(); ok = document.execCommand('copy'); } catch (e) { } }
      toast(ok ? 'Kod kopyalandı. Kendine mesaj olarak gönder.' : 'Kodu seçip kendin kopyala');
    };
    $('[data-load]', m.el).onclick = () => {
      const o = S.parseCode($('[data-in]', m.el).value);
      if (!o) { toast('Bu kod geçersiz. NQ1- ile başlayan kodun tamamını yapıştır'); return; }
      m.close();
      const c = modal(`<h2>Kayıt yüklensin mi?</h2><p>Koddaki kayıt: <b>Bölüm ${o.level + 1}</b>, <b>${o.coins} altın</b>.<br>Şu anki ilerlemen (Bölüm ${D().level + 1}) bununla değişecek.</p>
        <div class="btns"><button class="btn green" data-yes>EVET, YÜKLE</button><button class="btn small ghost" data-close>Vazgeç</button></div>`);
      $('[data-yes]', c.el).onclick = () => { S.applyCode(o); c.close(); updateCoins(); homeScreen(); toast('Kayıt yüklendi! Bölüm ' + (o.level + 1) + '\'den devam ediyorsun'); };
    };
  }
  function howModal() {
    modal(`<h2>Nasıl oynanır?</h2>
      <p style="text-align:left">• Alttaki çarkta harfleri parmağını kaldırmadan birleştir, kelime oluştur.<br>
      • Bulduğun kelime bulmacadaysa yerine yerleşir. Tüm kutular dolunca bölüm biter.<br>
      • Bulmacada olmayan geçerli kelimeler <b>bonus</b> sayılır. ${C.BONUS_PER_REWARD} bonus = ${C.BONUS_REWARD} altın.<br>
      • Takıldığında: <b>Ampul</b> bir harf açar (${C.COST_HINT}), <b>Hedef</b> seçtiğin kutuyu açar (${C.COST_TARGET}), <b>Roket</b> 5 harf açar (${C.COST_ROCKET}).<br>
      • Her 25 bölümde bir durak biter, pasaportuna damga basılır.<br>
      • Oyun internetsiz oynanır. İnternet olunca yeni bölüm ve etkinlikler kendiliğinden iner.</p>
      <div class="btns"><button class="btn small" data-close>Anladım</button></div>`);
  }

  // ---------- iPhone: ana ekrana ekleme rehberi ----------
  // Safari'nin sürümüne göre adımlar (iOS 27: ≡ menüsü, iOS 26: ··· menüsü, eskiler: Paylaş düğmesi)
  function iosSteps() {
    const v = +((navigator.userAgent.match(/Version\/(\d+)/) || [])[1] || 0);
    const ic = (svg) => `<span style="display:inline-block;width:22px;height:22px;vertical-align:-5px">${svg}</span>`;
    const end = ['<b>Ana Ekrana Ekle</b>\'ye bas', 'Sağ üstte <b>Ekle</b>\'ye bas, sonra ana ekrandaki <b>Nesquica</b> simgesinden aç'];
    if (v >= 27) return ['Alttaki adres çubuğunda, adresin <b>solundaki</b> ' + ic(I.menu3) + ' simgesine bas', 'Menünün üstündeki ' + ic(I.share) + ' <b>Paylaş</b>\'a bas', 'Sağdaki ' + ic(I.more) + ' <b>Daha Fazla</b> düğmesine bas', ...end];
    if (v === 26) return ['Alttaki adres çubuğunun yanındaki ' + ic(I.dots) + ' düğmesine bas', ic(I.share) + ' <b>Paylaş</b>\'a bas, listeyi aşağı kaydır', ...end];
    return ['Safari\'de alttaki ' + ic(I.share) + ' <b>Paylaş</b> düğmesine bas, listeyi aşağı kaydır', ...end];
  }
  function iosGuide(after) {
    modal(`<div style="width:84px;margin:0 auto 8px;border-radius:20px;overflow:hidden;box-shadow:0 8px 20px rgba(0,0,0,.35)"><img src="icons/icon-180.png" alt="" style="width:100%;display:block"></div>
      <h2>Nesquica'yı iPhone'una kur</h2>
      <p style="margin:0">Ana ekrana eklersen kendi simgesiyle tam ekran açılır, internetsiz oynanır ve ilerlemen güvende kalır.</p>
      <div class="ios-steps">${iosSteps().map((t, i) => `<div><b class="n">${i + 1}</b><span>${t}</span></div>`).join('')}
      </div>
      <div class="btns"><button class="btn small" data-close>Anladım</button></div>`, { onClose: after });
  }

  // ---------- web/iPhone: internetsiz çalışma ve kendiliğinden güncelleme ----------
  function setupOffline() {
    if (isNative || !('serviceWorker' in navigator) || (location.protocol !== 'https:' && location.hostname !== 'localhost')) return;
    try {
      const had = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!had) return; // ilk kurulumda yenileme yok
        pendingReload = true;
        if (screen !== 'game' && screen !== 'mp' && !modals.length) { toast('Yeni sürüm yüklendi'); setTimeout(() => location.reload(), 900); }
      });
      navigator.serviceWorker.register('sw.js').then(reg => {
        document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => { }); });
        setInterval(() => { if (!document.hidden) reg.update().catch(() => { }); }, 10 * 60 * 1000);
      }).catch(() => { });
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
    } catch (e) { }
  }

  // ---------- güncelleme ve duyurular ----------
  // ---------- Android: zorunlu güncelleme ----------
  // Yeni sürüm varsa ve internet açıksa oyun güncellenmeden oynanamaz. İnternet yoksa oyun açık kalır.
  let forceEl = null, forceApp = null, forceState = '', forceBusy = false;
  function apkAbs(u) { try { return /^https?:/i.test(u) ? u : new URL(u, C.UPDATE_URL).href; } catch (e) { return u; } }
  function needsForced(app) {
    return isNative && !!app && app.versionCode > C.APP_VERSION_CODE && !!app.apkUrl &&
      (C.FORCE_UPDATE || (app.minVersionCode || 0) > C.APP_VERSION_CODE);
  }
  function renderForce(state, pct) {
    forceState = state;
    if (!forceEl) { forceEl = document.createElement('div'); forceEl.className = 'force-up'; document.body.appendChild(forceEl); }
    const app = forceApp || {};
    const notes = (app.notes || []).map(n => '<li>' + esc(n) + '</li>').join('');
    const head = `<div class="fu-ico">${I.download.replace(/#fff/g, '#ffd23f')}</div>`;
    let body = '';
    if (state === 'start') body = `<h2>Yeni sürüm geldi!</h2><p>Nesquica <b>${esc(app.versionName || '')}</b> hazır. Birkaç saniyede iner, ilerlemen aynen kalır.</p>${notes ? '<ul class="notes">' + notes + '</ul>' : ''}<button class="btn green" data-fu="go">GÜNCELLE</button>`;
    else if (state === 'perm') body = `<h2>Bir kerelik izin</h2><p>Açılan ekranda <b>"Bu kaynaktan izin ver"</b> seçeneğini aç ve geri dön. Güncelleme kendiliğinden başlar.</p><button class="btn green" data-fu="perm">İZİN VER</button>`;
    else if (state === 'dl') body = `<h2>Güncelleniyor</h2><p>Yeni sürüm indiriliyor…</p><div class="bar" style="margin:12px 4px"><i style="width:${pct || 0}%"></i></div><div style="font-weight:800">%${pct || 0}</div>`;
    else if (state === 'install') body = `<h2>Son adım</h2><p>Açılan ekranda <b>Güncelle</b>'ye bas. Ekran kapandıysa aşağıdaki düğmeye bas.</p><button class="btn green" data-fu="go">KURULUMU AÇ</button>`;
    else if (state === 'error') body = `<h2>İndirilemedi</h2><p>İnternet bağlantını kontrol edip tekrar dene.</p><button class="btn green" data-fu="go">TEKRAR DENE</button>`;
    forceEl.innerHTML = `<div class="fu-card">${head}${body}</div>`;
    const go = forceEl.querySelector('[data-fu="go"]'); if (go) go.onclick = () => { A('tap'); runForced(); };
    const pm = forceEl.querySelector('[data-fu="perm"]'); if (pm) pm.onclick = () => { A('tap'); const G = plug('Guncelleyici'); if (G) G.openInstallSettings(); };
  }
  function showForced(app) {
    forceApp = app;
    if (forceEl && forceState && forceState !== 'error') return; // zaten açık
    renderForce('start');
  }
  function hideForced() { if (forceEl) { forceEl.remove(); forceEl = null; forceState = ''; } }
  async function runForced() {
    if (forceBusy || !forceApp) return;
    forceBusy = true;
    const G = plug('Guncelleyici');
    let lis = null;
    try {
      if (!G) { openUrl(apkAbs(forceApp.apkUrl)); return; }
      const perm = await G.canInstall();
      if (!perm.allowed) { renderForce('perm'); return; }
      S.save(true); S.writeAll();
      renderForce('dl', 0);
      try { lis = await G.addListener('progress', d => { if (forceState === 'dl') renderForce('dl', d.percent); }); } catch (e) { }
      await G.downloadAndInstall({ url: apkAbs(forceApp.apkUrl) });
      renderForce('install');
    } catch (e) {
      renderForce('error');
    } finally {
      forceBusy = false;
      if (lis && lis.remove) try { lis.remove(); } catch (e) { }
    }
  }
  // izin ekranından dönünce: izin verildiyse güncellemeyi kendiliğinden başlat
  async function forcedOnResume() {
    if (!forceEl) return;
    if (forceState === 'perm') {
      const G = plug('Guncelleyici');
      try { const perm = G ? await G.canInstall() : { allowed: false }; if (perm.allowed) runForced(); } catch (e) { }
    }
  }
  function forcedCheck() {
    const app = D().lastApp;
    if (needsForced(app) && navigator.onLine !== false) { showForced(app); return true; }
    if (forceEl && !needsForced(app)) hideForced();
    return false;
  }

  function appUpdateCheck(manual) {
    if (!isNative) return false;
    if (forcedCheck()) return true;
    const app = CT.app;
    if (!app || !(app.versionCode > C.APP_VERSION_CODE)) return false;
    if (updateShown && !manual) return false;
    updateShown = true;
    const force = app.minVersionCode && app.minVersionCode > C.APP_VERSION_CODE;
    const notes = (app.notes || []).map(n => '<li>' + esc(n) + '</li>').join('');
    const m = modal(`<div style="width:70px;margin:0 auto">${I.download.replace(/#fff/g, '#ffd23f')}</div><h2>Yeni sürüm hazır!</h2>
      <p>Nesquica <b>${esc(app.versionName || '')}</b> yayında.</p>${notes ? '<ul class="notes">' + notes + '</ul>' : ''}
      <div class="btns"><button class="btn green" data-go>GÜNCELLE</button>${force ? '' : '<button class="btn small ghost" data-close>Sonra</button>'}</div>`, { closable: !force });
    $('[data-go]', m.el).onclick = () => {
      if (app.apkUrl) { m.close(); installApk(app, force); return; }
      if (C.DISTRIBUTION === 'play') openUrl(isNative ? 'market://details?id=' + C.PACKAGE_ID : 'https://play.google.com/store/apps/details?id=' + C.PACKAGE_ID);
      else toast('Bu sürümün indirme adresi henüz eklenmemiş');
    };
    return true;
  }
  // APK'yı uygulamanın içinden indirip kurulum ekranını açar
  async function installApk(app, force) {
    let apk = app.apkUrl;
    try { if (!/^https?:/i.test(apk)) apk = new URL(apk, C.UPDATE_URL).href; } catch (e) { }
    app = Object.assign({}, app, { apkUrl: apk });
    const G = plug('Guncelleyici');
    if (!G) { openUrl(app.apkUrl); return; }
    try {
      const perm = await G.canInstall();
      if (!perm.allowed) {
        const m = modal(`<h2>Bir kerelik izin</h2><p>Nesquica'nın kendini güncelleyebilmesi için Android'de <b>"Bu kaynaktan izin ver"</b> seçeneğini açman gerekiyor. Açtıktan sonra geri gel ve yine <b>Güncelle</b>'ye bas.</p>
          <div class="btns"><button class="btn green" data-perm>İZİN VER</button>${force ? '' : '<button class="btn small ghost" data-close>Sonra</button>'}</div>`, { closable: !force, onClose: () => { updateShown = false; } });
        $('[data-perm]', m.el).onclick = () => { G.openInstallSettings(); m.close(); };
        return;
      }
    } catch (e) { }
    S.save(true); S.writeAll();
    const pm = modal(`<h2>Güncelleniyor</h2><p>Yeni sürüm indiriliyor…</p>
      <div class="bar" style="margin:10px 6px"><i style="width:0%"></i></div><div class="pct" style="font-weight:800">%0</div>`, { closable: false });
    let lis = null;
    try {
      lis = await G.addListener('progress', d => {
        const b = $('.bar i', pm.el); if (b) b.style.width = d.percent + '%';
        const t = $('.pct', pm.el); if (t) t.textContent = '%' + d.percent;
      });
    } catch (e) { }
    try {
      await G.downloadAndInstall({ url: app.apkUrl });
      pm.el.innerHTML = `<h2>Neredeyse bitti</h2><p>Açılan ekranda <b>Güncelle</b>'ye bas. İlerlemen, altınların ve damgaların korunur.</p><div class="btns"><button class="btn small" data-close>Tamam</button></div>`;
      pm.closable = true;
      pm.el.addEventListener('click', e => { if (e.target.closest('[data-close]')) pm.close(); });
    } catch (e) {
      pm.close();
      toast('İndirilemedi. İnternetini kontrol edip tekrar dene');
    } finally {
      if (lis && lis.remove) try { lis.remove(); } catch (e) { }
      updateShown = false;
    }
  }
  function newsCheck() {
    const n = CT.news;
    if (!n || !n.id || D().seenNews === n.id) return false;
    D().seenNews = n.id; S.save();
    modal(`<h2>${esc(n.title || 'Duyuru')}</h2><p>${esc(n.text || '')}</p><div class="btns"><button class="btn small" data-close>Tamam</button></div>`);
    return true;
  }
  function changelogCheck() {
    if (!D().seenVer) { D().seenVer = C.APP_VERSION; S.save(); return false; }
    if (D().seenVer === C.APP_VERSION) return false;
    D().seenVer = C.APP_VERSION; S.save();
    const e = window.NQ_CHANGELOG[0];
    modal(`<h2>Yenilikler</h2><p style="margin:0">Sürüm ${esc(e.v)}</p><ul class="notes">${e.notes.map(n => '<li>' + esc(n) + '</li>').join('')}</ul><div class="btns"><button class="btn small" data-close>Süper</button></div>`);
    return true;
  }
  async function bgUpdate() {
    forcedCheck();
    if (Date.now() - lastCheck < (forceEl ? 15 * 1000 : 20 * 60 * 1000)) return;
    lastCheck = Date.now();
    const r = await CT.check(false);
    if (r.status !== 'ok') return;
    if (r.app !== undefined) { D().lastApp = r.app; S.save(); }
    if (forcedCheck()) return;
    if (r.updated) {
      const parts = [];
      if (r.newLevels) parts.push(r.newLevels + ' yeni bölüm');
      if (r.newEvents) parts.push(r.newEvents + ' yeni etkinlik');
      toast((parts.length ? parts.join(' ve ') : 'Yeni içerik') + ' yüklendi!');
      if (screen === 'home' && !modals.length) homeScreen();
    }
    if (!modals.length && screen !== 'game') { appUpdateCheck(false) || newsCheck(); }
  }

  // ---------- olaylar ----------
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    window.NQAudio.unlock(); A('tap');
    const a = b.dataset.act;
    if (a === 'home' && screen === 'game' && board && board.done) return; // bölüm biterken çıkılmasın
    if (a === 'home') homeScreen();
    else if (a === 'play') startGame('main');
    else if (a === 'map') mapScreen();
    else if (a === 'pass') passScreen();
    else if (a === 'event') eventScreen();
    else if (a === 'daily') dailyOpen();
    else if (a === 'settings') settingsModal();
    else if (a === 'iosguide') iosGuide();
    else if (a === 'mp' && window.NQMP) window.NQMP.open();
  });
  document.addEventListener('pointerdown', () => window.NQAudio.unlock(), { once: true });
  document.addEventListener('contextmenu', e => { if (!e.target.closest('textarea, input')) e.preventDefault(); });
  document.addEventListener('touchstart', () => { }, { passive: true }); // iPhone'da basma efekti için
  // Fareyle tıklanan düğme odakta kalmasın (yoksa Enter/Boşluk o düğmeye de basar)
  document.addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });
  // Klavye: Esc pencereyi kapatır, Enter bölüm sonu penceresinde devam eder
  document.addEventListener('keydown', e => {
    if (forceEl) return;
    const top = modals[modals.length - 1];
    if (!top) return;
    if (e.key === 'Escape' && top.closable) { e.preventDefault(); top.close(); return; }
    if (e.key === 'Enter' && !e.repeat) {
      const b = top.el.querySelector('[data-next], [data-take], [data-collect], [data-home].green, [data-evplay]');
      if (b && !b.disabled) { e.preventDefault(); b.click(); }
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { window.NQAudio.pause(); S.save(true); }
    else { window.NQAudio.resume(); forcedOnResume(); bgUpdate(); }
  });
  function onBack() {
    if (forceEl) return;
    if (window.NQMP && window.NQMP.back()) return;
    const top = modals[modals.length - 1];
    if (top) { if (top.closable) top.close(); return; }
    if (screen === 'game' && board && board.done) return;
    if (screen !== 'home') { homeScreen(); return; }
    const App = plug('App'); if (App) App.exitApp();
  }
  window.addEventListener('online', () => bgUpdate());

  // ---------- başlat ----------
  async function init() {
    await S.init();
    CT.build();
    if (D().level > CT.levels.length) D().level = CT.levels.length;
    applyAudio();
    const App = plug('App');
    if (App) { try { App.addListener('backButton', onBack); App.addListener('pause', () => { window.NQAudio.pause(); S.save(true); }); App.addListener('resume', () => { window.NQAudio.resume(); forcedOnResume(); bgUpdate(); }); } catch (e) { } }
    try { await document.fonts.load('800 20px "Baloo 2"'); await document.fonts.load('800 20px "Baloo 2"', 'ĞŞİ'); } catch (e) { }
    let resumeGame = false;
    try { resumeGame = sessionStorage.getItem('nq_after_up') === 'main'; sessionStorage.removeItem('nq_after_up'); } catch (e) { }
    homeScreen();
    setupOffline();
    forcedCheck();
    if (resumeGame) { startGame('main'); setTimeout(() => toast('Yeni sürüm yüklendi'), 600); }
    let mpBoot = false;
    if (!resumeGame && window.NQMP) { try { mpBoot = window.NQMP.boot(); } catch (e) { console.error(e); } }
    if (S.info.recovered) setTimeout(() => toast('Kaydın geri getirildi: Bölüm ' + (D().level + 1) + '\'den devam ediyorsun'), 1200);
    setTimeout(() => $('#splash').classList.add('hide'), 250);
    setTimeout(() => { $('#splash').remove(); }, 900);
    if (!resumeGame && !mpBoot) setTimeout(() => {
      if (isIOS && !isStandalone && !isNative && !sessionStorageGet('nq_ios')) { sessionStorageSet('nq_ios', '1'); iosGuide(() => { if (!changelogCheck()) giftCheck(); }); return; }
      if (!changelogCheck()) giftCheck();
    }, 700);
    setTimeout(bgUpdate, 1500);
  }
  window.NQApp = { startGame, homeScreen, mapScreen, passScreen, eventScreen, toast, show, modal, buzz, bgFor, closeAllModals, hasModal: () => modals.length > 0 || !!forceEl };
  init();
})();

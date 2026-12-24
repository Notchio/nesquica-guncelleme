// Nesquica — küçük MQTT 3.1.1 istemcisi (WebSocket üzerinden, QoS 0).
// Ücretsiz açık sunuculara bağlanır; kopunca kendiliğinden yeniden bağlanır ve aboneliklerini yeniler.
(function () {
  const enc = new TextEncoder(), dec = new TextDecoder();
  const u16 = n => [(n >> 8) & 255, n & 255];
  function cat(parts) {
    let n = 0; parts.forEach(p => n += p.length);
    const o = new Uint8Array(n); let i = 0;
    parts.forEach(p => { o.set(p, i); i += p.length; });
    return o;
  }
  const s16 = s => { const b = enc.encode(s); return cat([u16(b.length), b]); };
  const bin16 = b => cat([u16(b.length), b]);
  function remLen(n) { const out = []; do { let d = n % 128; n = Math.floor(n / 128); if (n > 0) d |= 128; out.push(d); } while (n > 0); return out; }
  function packet(type, flags, body) { return cat([[(type << 4) | flags], remLen(body.length), body]); }
  const rid = n => { const a = 'abcdefghijkmnpqrstuvwxyz23456789'; let s = ''; for (let i = 0; i < n; i++) s += a[Math.floor(Math.random() * a.length)]; return s; };

  class MQ {
    // opts: { will: {topic, payload, retain}, keepalive (sn), timeout (ms) }
    constructor(url, opts = {}) {
      this.url = url; this.o = opts;
      this.clientId = 'nq' + rid(14);
      this.topics = new Set();
      this.h = {};
      this.ws = null; this.ready = false; this.closed = false;
      this.buf = new Uint8Array(0);
      this.pid = 1; this.backoff = 800; this.lastIn = 0;
      this.out = []; // bağlantı yokken gönderilenler (kısa süre tutulur)
      // uygulamaya dönünce / internet gelince: bağlantı ölü mü diye hemen yokla
      this._probe = () => {
        if (this.closed) return;
        if (!this.ready) { this._reconnectNow(); return; }
        const t = Date.now();
        this._send(new Uint8Array([0xc0, 0]));
        clearTimeout(this._pr);
        this._pr = setTimeout(() => { if (this.ready && this.lastIn < t) { this._kill(); this._down(); } }, 5000);
      };
      this._online = () => this._probe();
      this._vis = () => { if (!document.hidden) this._probe(); };
      if (typeof window !== 'undefined') {
        window.addEventListener('online', this._online);
        document.addEventListener('visibilitychange', this._vis);
      }
    }
    on(ev, fn) { (this.h[ev] = this.h[ev] || []).push(fn); return this; }
    emit(ev, ...a) { (this.h[ev] || []).forEach(f => { try { f(...a); } catch (e) { console.error(e); } }); }

    // ilk bağlantı: başarılıysa çözülür, olmazsa zaman aşımıyla reddedilir
    connect() {
      return new Promise((res, rej) => {
        let done = false;
        const to = setTimeout(() => { if (done) return; done = true; this._kill(); rej(new Error('zaman aşımı')); }, this.o.timeout || 6000);
        this._first = { res: () => { if (done) return; done = true; clearTimeout(to); res(this); }, rej: e => { if (done) return; done = true; clearTimeout(to); this._kill(); rej(e); } };
        this._open();
      });
    }
    _open() {
      clearTimeout(this._rt);
      let ws;
      try { ws = new WebSocket(this.url, ['mqtt']); } catch (e) { this._fail(e); return; }
      ws.binaryType = 'arraybuffer';
      this.ws = ws; this.buf = new Uint8Array(0);
      ws.onopen = () => { if (ws !== this.ws) return; this._send(this._connectPacket(), true); };
      ws.onmessage = e => { if (ws !== this.ws) return; this.lastIn = Date.now(); this._data(new Uint8Array(e.data)); };
      ws.onerror = () => { };
      ws.onclose = () => { if (ws !== this.ws) return; this._down(); };
    }
    _fail(e) {
      if (this._first) { const f = this._first; this._first = null; f.rej(e); return; }
      this._down();
    }
    _down() {
      const was = this.ready || this._wasReady;
      this._wasReady = false;
      this.ready = false; this.ws = null;
      clearInterval(this._pt);
      if (this._first) { const f = this._first; this._first = null; f.rej(new Error('bağlanamadı')); return; }
      if (this.closed) return;
      if (was) this.emit('down');
      clearTimeout(this._rt);
      this._rt = setTimeout(() => this._open(), this.backoff);
      this.backoff = Math.min(this.backoff * 1.7, 8000);
    }
    _reconnectNow() { if (this.ws) { try { this.ws.close(); } catch (e) { } return; } clearTimeout(this._rt); this.backoff = 800; this._open(); }
    _kill() { const ws = this.ws; this.ws = null; if (this.ready) this._wasReady = true; this.ready = false; clearInterval(this._pt); clearTimeout(this._rt); if (ws) try { ws.close(); } catch (e) { } }
    _connectPacket() {
      const ka = this.o.keepalive || 20;
      const w = this.o.will;
      let flags = 0x02; // temiz oturum
      if (w) { flags |= 0x04; if (w.retain) flags |= 0x20; }
      const parts = [s16('MQTT'), [4, flags], u16(ka), s16(this.clientId)];
      if (w) { parts.push(s16(w.topic)); parts.push(bin16(enc.encode(w.payload || ''))); }
      return packet(1, 0, cat(parts));
    }
    _send(p, force) {
      if (!this.ws || this.ws.readyState !== 1 || (!this.ready && !force)) return false;
      try { this.ws.send(p); return true; } catch (e) { return false; }
    }
    _data(chunk) {
      let b = this.buf.length ? cat([this.buf, chunk]) : chunk;
      while (b.length >= 2) {
        let mul = 1, len = 0, i = 1, byte;
        do { if (i >= b.length) { this.buf = b; return; } byte = b[i++]; len += (byte & 127) * mul; mul *= 128; } while (byte & 128 && i < 5);
        if (b.length < i + len) break;
        this._packet(b[0], b.subarray(i, i + len));
        b = b.subarray(i + len);
      }
      this.buf = b.length ? b.slice() : new Uint8Array(0);
    }
    _packet(h, body) {
      const type = h >> 4;
      if (type === 2) { // CONNACK
        if (body[1] !== 0) { this._fail(new Error('sunucu reddetti: ' + body[1])); return; }
        this.ready = true; this.backoff = 800;
        const ka = (this.o.keepalive || 20) * 1000;
        clearInterval(this._pt);
        this._pt = setInterval(() => {
          if (Date.now() - this.lastIn > ka * 1.6) { this._kill(); this._down(); return; }
          this._send(new Uint8Array([0xc0, 0]));
        }, ka * 0.5);
        if (this.topics.size) this._sub([...this.topics]);
        const q = this.out; this.out = [];
        q.forEach(m => { if (Date.now() - m.at < 15000) this._send(m.p); });
        if (this._first) { const f = this._first; this._first = null; f.res(); }
        else this.emit('up');
      } else if (type === 3) { // PUBLISH
        const qos = (h >> 1) & 3, retain = h & 1;
        const tl = (body[0] << 8) | body[1];
        const topic = dec.decode(body.subarray(2, 2 + tl));
        let p = 2 + tl;
        if (qos > 0) { const id = body.subarray(p, p + 2); p += 2; this._send(packet(4, 0, id)); }
        let text = '';
        try { text = dec.decode(body.subarray(p)); } catch (e) { return; }
        this.emit('message', topic, text, !!retain);
      }
      // SUBACK (9), PINGRESP (13): bir şey yapmaya gerek yok
    }
    _sub(list) {
      const id = this.pid = (this.pid % 65000) + 1;
      const parts = [u16(id)];
      list.forEach(t => { parts.push(s16(t)); parts.push([0]); });
      this._send(packet(8, 2, cat(parts)));
    }
    subscribe(list) {
      list = [].concat(list);
      list.forEach(t => this.topics.add(t));
      if (this.ready) this._sub(list);
    }
    publish(topic, payload, retain) {
      const p = packet(3, retain ? 1 : 0, cat([s16(topic), enc.encode(payload || '')]));
      if (!this._send(p)) { this.out.push({ p, at: Date.now() }); if (this.out.length > 60) this.out.shift(); return false; }
      return true;
    }
    close() {
      this.closed = true;
      if (typeof window !== 'undefined') { window.removeEventListener('online', this._online); document.removeEventListener('visibilitychange', this._vis); }
      if (this.ready) this._send(new Uint8Array([0xe0, 0])); // düzgün ayrılış: son vasiyet gönderilmez
      const ws = this.ws;
      setTimeout(() => { if (ws) try { ws.close(); } catch (e) { } }, 60);
      this.ws = null; this.ready = false; clearInterval(this._pt); clearTimeout(this._rt); clearTimeout(this._pr);
    }
  }
  window.NQMQ = MQ;
})();

(function () {
  "use strict";

  var STORE_MUTE = "rhythmpop.muted.v5";
  var LEAD_IN = 1.4;

  function readMuted() {
    try { return localStorage.getItem(STORE_MUTE) === "1"; } catch (e) { return false; }
  }
  function writeMuted(v) {
    try { localStorage.setItem(STORE_MUTE, v ? "1" : "0"); } catch (e) { /* ignore */ }
  }

  function RhythmAudio() {
    this.ctx = null;
    this.master = null;
    this.noiseCache = null;
    this.muted = readMuted();
    this.active = false;
    this.token = 0;
    this.startAt = 0;
    this.src = null;
    this.cacheUrl = "";
    this.cacheBuf = null;
  }

  RhythmAudio.prototype.ensure = function () {
    if (this.ctx) return this.ctx;
    var Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.82;
    var comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 18;
    comp.ratio.value = 5;
    comp.attack.value = 0.003;
    comp.release.value = 0.24;
    this.master.connect(comp);

    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.8;
    this.freq = new Uint8Array(this.analyser.frequencyBinCount);
    comp.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);
    return this.ctx;
  };

  RhythmAudio.prototype.spectrum = function () {
    if (!this.analyser || !this.ctx || this.ctx.state !== "running") return null;
    this.analyser.getByteFrequencyData(this.freq);
    return this.freq;
  };

  RhythmAudio.prototype.resume = function () {
    this.ensure();
    if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
  };

  RhythmAudio.prototype.suspend = function () {
    if (this.ctx && this.ctx.state === "running") this.ctx.suspend();
  };

  RhythmAudio.prototype.now = function () {
    return this.ctx ? this.ctx.currentTime : performance.now() / 1000;
  };

  RhythmAudio.prototype.setMuted = function (muted) {
    this.muted = !!muted;
    writeMuted(this.muted);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.82, this.ctx.currentTime, 0.02);
    }
    return this.muted;
  };

  /* ---------- 曲目播放（AudioContext 主时钟） ---------- */
  RhythmAudio.prototype.songTime = function () {
    if (!this.active || !this.ctx) return null;
    return this.ctx.currentTime - this.startAt;
  };

  RhythmAudio.prototype.stopSource = function () {
    if (!this.src) return;
    try { this.src.stop(); } catch (e) { /* ignore */ }
    try { this.src.disconnect(); } catch (e) { /* ignore */ }
    this.src = null;
  };

  RhythmAudio.prototype.stop = function () {
    this.token++;
    this.stopSource();
    this.active = false;
  };

  RhythmAudio.prototype.load = function (url, cb) {
    var self = this;
    if (this.cacheUrl === url && this.cacheBuf) {
      cb(this.cacheBuf);
      return;
    }
    if (this.pendUrl === url) {
      this.pendCbs.push(cb);
      return;
    }
    this.pendUrl = url;
    this.pendCbs = [cb];
    function settle(buf) {
      var cbs = self.pendCbs || [];
      self.pendCbs = null;
      self.pendUrl = "";
      for (var i = 0; i < cbs.length; i++) cbs[i](buf);
    }
    var abs;
    try { abs = new URL(url, location.href).href; } catch (e) { settle(null); return; }
    fetch(abs)
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.arrayBuffer();
      })
      .then(function (ab) {
        return new Promise(function (resolve) {
          self.ctx.decodeAudioData(ab, function (buf) { resolve(buf); }, function () { resolve(null); });
        });
      })
      .then(function (buf) {
        if (buf) {
          self.cacheUrl = url;
          self.cacheBuf = buf;
        }
        settle(buf);
      })
      .catch(function () { settle(null); });
  };

  RhythmAudio.prototype.preload = function (url) {
    if (!this.ensure()) return;
    this.resume();
    this.load(url, function () { /* 预热缓存 */ });
  };

  RhythmAudio.prototype.play = function (url, cb) {
    this.ensure();
    if (!this.ctx) { cb(false); return; }
    this.resume();
    var self = this;
    var token = ++this.token;
    this.stopSource();
    this.active = false;
    this.load(url, function (buf) {
      if (token !== self.token) return;
      if (!buf) { cb(false); return; }
      var src = self.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(self.master);
      self.startAt = self.ctx.currentTime + LEAD_IN;
      src.start(self.startAt);
      self.src = src;
      self.active = true;
      cb(true);
    });
  };

  /* ---------- 音效合成 ---------- */
  RhythmAudio.prototype.noiseBuffer = function () {
    if (this.noiseCache) return this.noiseCache;
    var ctx = this.ctx;
    var len = Math.floor(ctx.sampleRate * 1.2);
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseCache = buf;
    return buf;
  };

  RhythmAudio.prototype.tone = function (freq, start, dur, peak, opts) {
    if (!this.ctx) return;
    var ctx = this.ctx;
    opts = opts || {};
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    var attack = opts.attack == null ? 0.008 : opts.attack;
    osc.type = opts.type || "triangle";
    osc.frequency.setValueAtTime(Math.max(20, freq), start);
    if (opts.glideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.glideTo), start + dur * 0.86);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    var node = gain;
    if (opts.filter) {
      var f = ctx.createBiquadFilter();
      f.type = opts.filter;
      f.frequency.value = opts.cutoff || 1200;
      f.Q.value = opts.q || 1;
      gain.connect(f);
      node = f;
    }
    osc.connect(gain);
    node.connect(this.master);
    osc.start(start);
    osc.stop(start + dur + 0.04);
    osc.onended = function () {
      try { osc.disconnect(); gain.disconnect(); node.disconnect(); } catch (e) { /* ignore */ }
    };
  };

  RhythmAudio.prototype.noise = function (start, dur, peak, cutoff, type) {
    if (!this.ctx) return;
    var ctx = this.ctx;
    var src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer();
    var f = ctx.createBiquadFilter();
    f.type = type || "highpass";
    f.frequency.value = cutoff || 3000;
    var gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), start + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(f);
    f.connect(gain);
    gain.connect(this.master);
    src.start(start);
    src.stop(start + dur + 0.03);
    src.onended = function () {
      try { src.disconnect(); f.disconnect(); gain.disconnect(); } catch (e) { /* ignore */ }
    };
  };

  RhythmAudio.prototype.keyTone = function (freq, q) {
    if (!this.ensure()) return;
    var t = this.ctx.currentTime + 0.004;
    var bright = q >= 3;
    this.tone(freq, t, bright ? 0.34 : 0.2, q === 1 ? 0.1 : 0.16, { type: "triangle", attack: 0.004 });
    this.tone(freq * 2, t + 0.008, bright ? 0.26 : 0.15, bright ? 0.06 : 0.032, { type: "sine" });
    if (bright) this.tone(freq * 3, t + 0.02, 0.22, 0.038, { type: "sine" });
  };
  RhythmAudio.prototype.dullTone = function (freq) {
    if (!this.ensure()) return;
    var t = this.ctx.currentTime + 0.004;
    this.tone(freq * 0.5, t, 0.09, 0.045, { type: "sine" });
  };
  RhythmAudio.prototype.missTone = function () {
    if (!this.ensure()) return;
    var t = this.ctx.currentTime + 0.004;
    this.tone(150, t, 0.18, 0.075, { type: "sawtooth", attack: 0.003, filter: "lowpass", cutoff: 520 });
  };
  RhythmAudio.prototype.uiTone = function (up) {
    if (!this.ensure()) return;
    var t = this.ctx.currentTime + 0.004;
    this.tone(up ? 880 : 560, t, 0.06, 0.06, { type: "sine" });
  };

  window.RhythmAudio = RhythmAudio;
})();
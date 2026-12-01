(function () {
  "use strict";

  var STORE_MUTE = "rhythmpop.muted.v4";
  var LEAD_IN = 1.2;

  function readMuted() {
    try { return localStorage.getItem(STORE_MUTE) === "1"; } catch (e) { return false; }
  }
  function writeMuted(v) {
    try { localStorage.setItem(STORE_MUTE, v ? "1" : "0"); } catch (e) { /* ignore */ }
  }
  function midi(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  function RhythmAudio() {
    this.ctx = null;
    this.master = null;
    this.noiseCache = null;
    this.muted = readMuted();
    this.layers = 1;
    this.active = false;
    this.timer = 0;
    this.beat = 0.6;
    this.bars = 0;
    this.chords = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
    this.startAt = 0;
    this.nextBeat = 0;
  }

  RhythmAudio.prototype.ensure = function () {
    if (this.ctx) return this.ctx;
    var Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    var comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 20;
    comp.ratio.value = 6;
    comp.attack.value = 0.003;
    comp.release.value = 0.22;
    this.master.connect(comp);
    comp.connect(this.ctx.destination);
    return this.ctx;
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
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.8, this.ctx.currentTime, 0.02);
    }
    return this.muted;
  };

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

  /* ---------- 基础发声 ---------- */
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

  /* ---------- 鼓组 ---------- */
  RhythmAudio.prototype.kick = function (t, strong) {
    this.tone(150, t, 0.26, strong ? 0.72 : 0.58, { type: "sine", glideTo: 44, attack: 0.003 });
    this.tone(72, t, 0.1, 0.28, { type: "triangle", attack: 0.003 });
  };
  RhythmAudio.prototype.snare = function (t) {
    this.noise(t, 0.16, 0.2, 1500);
    this.tone(190, t, 0.1, 0.1, { type: "triangle" });
  };
  RhythmAudio.prototype.hat = function (t, open) {
    this.noise(t, open ? 0.14 : 0.045, open ? 0.075 : 0.055, 7600);
  };

  /* ---------- 分层 ---------- */
  RhythmAudio.prototype.bass = function (freq, t, dur) {
    this.tone(freq, t, dur, 0.17, {
      type: "sawtooth", attack: 0.012, filter: "lowpass", cutoff: 460, q: 6
    });
  };
  RhythmAudio.prototype.pad = function (freqs, t, dur) {
    for (var i = 0; i < freqs.length; i++) {
      this.tone(freqs[i], t, dur, 0.03, {
        type: "triangle", attack: 0.12, filter: "lowpass", cutoff: 2200, q: 0.7
      });
    }
  };
  RhythmAudio.prototype.lead = function (freq, t, dur) {
    this.tone(freq, t, dur, 0.055, { type: "square", attack: 0.006, filter: "lowpass", cutoff: 3200 });
    this.tone(freq * 2, t, dur * 0.7, 0.018, { type: "sine", attack: 0.004 });
  };

  /* ---------- 交互音效 ---------- */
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
    this.tone(150, t, 0.2, 0.1, { type: "sawtooth", attack: 0.003, filter: "lowpass", cutoff: 520 });
    this.tone(96, t + 0.02, 0.22, 0.08, { type: "sine", glideTo: 74 });
  };
  RhythmAudio.prototype.failTone = function () {
    if (!this.ensure()) return;
    var t = this.ctx.currentTime + 0.01;
    this.tone(330, t, 0.26, 0.11, { type: "triangle", glideTo: 250 });
    this.tone(247, t + 0.16, 0.3, 0.11, { type: "triangle", glideTo: 180 });
    this.tone(165, t + 0.34, 0.48, 0.12, { type: "triangle", glideTo: 110 });
  };
  RhythmAudio.prototype.uiTone = function (up) {
    if (!this.ensure()) return;
    var t = this.ctx.currentTime + 0.004;
    this.tone(up ? 880 : 560, t, 0.06, 0.06, { type: "sine" });
  };

  /* ---------- 主时钟与调度 ---------- */
  RhythmAudio.prototype.songTime = function () {
    if (!this.active || !this.ctx) return null;
    return this.ctx.currentTime - this.startAt;
  };

  RhythmAudio.prototype.duration = function () {
    return this.bars * 4 * this.beat;
  };

  RhythmAudio.prototype.setLayers = function (n) {
    n = Math.max(1, Math.min(4, n | 0));
    this.layers = n;
  };

  RhythmAudio.prototype.start = function (opts) {
    this.ensure();
    if (!this.ctx) return false;
    if (this.ctx.state === "suspended") this.ctx.resume();
    this.stop();
    opts = opts || {};
    this.beat = 60 / (opts.bpm || 100);
    this.bars = opts.bars || 16;
    if (opts.chords) this.chords = opts.chords;
    this.layers = 1;
    this.startAt = this.ctx.currentTime + LEAD_IN;
    this.nextBeat = 0;
    this.active = true;
    var self = this;
    this.timer = setInterval(function () { self.tick(); }, 25);
    this.tick();
    return true;
  };

  RhythmAudio.prototype.stop = function () {
    this.active = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = 0;
    }
    this.nextBeat = 0;
  };

  RhythmAudio.prototype.tick = function () {
    if (!this.active || !this.ctx) return;
    var horizon = this.ctx.currentTime + 0.25;
    var total = this.bars * 4;
    while (this.nextBeat < total && this.startAt + this.nextBeat * this.beat < horizon) {
      this.scheduleBeat(this.nextBeat, this.startAt + this.nextBeat * this.beat);
      this.nextBeat++;
    }
    if (this.nextBeat >= total && this.ctx.currentTime > this.startAt + total * this.beat + 4) {
      this.stop();
    }
  };

  RhythmAudio.prototype.scheduleBeat = function (b, at) {
    var bar = Math.floor(b / 4);
    var pos = b % 4;
    var chord = this.chords[bar % this.chords.length] || this.chords[0];
    var layers = this.layers;
    this.kick(at, pos === 0);
    if (pos === 1 || pos === 3) this.snare(at);
    this.hat(at + this.beat * 0.5, false);
    this.hat(at + this.beat * 0.75, false);
    if (layers >= 2) this.bass(midi(chord[0] - 12), at, this.beat * 0.55);
    if (layers >= 3 && pos === 0) {
      this.pad([midi(chord[0]), midi(chord[1]), midi(chord[2])], at, this.beat * 4 * 0.94);
    }
    if (layers >= 4) {
      this.lead(midi(chord[(bar + pos) % 3] + 12), at, 0.16);
      this.lead(midi(chord[(bar + pos + 1) % 3] + 12), at + this.beat * 0.5, 0.12);
    }
  };

  window.RhythmAudio = RhythmAudio;
})();

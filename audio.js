(function () {
  "use strict";

  var NOTES = [
    { symbol: "♪", color: "#ff5470" },
    { symbol: "♫", color: "#ffc23c" },
    { symbol: "♬", color: "#35e0a1" },
    { symbol: "♩", color: "#45c8ff" }
  ];

  var STORE_MUTE = "rhythmpop.muted.v3";

  function readMuted() {
    try {
      return localStorage.getItem(STORE_MUTE) === "1";
    } catch (err) {
      return false;
    }
  }

  function writeMuted(value) {
    try {
      localStorage.setItem(STORE_MUTE, value ? "1" : "0");
    } catch (err) {
      /* 隐私模式下忽略 */
    }
  }

  function RhythmAudio() {
    this.ctx = null;
    this.master = null;
    this.noiseCache = null;
    this.muted = readMuted();
    this.layers = 1;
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
    if (this.ctx) return this.ctx.currentTime;
    return performance.now() / 1000;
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
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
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
    if (opts.glideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.glideTo), start + dur * 0.86);
    }
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

    if (opts.filter) {
      var f = ctx.createBiquadFilter();
      f.type = opts.filter;
      f.frequency.value = opts.cutoff || 1200;
      f.Q.value = opts.q || 1;
      osc.connect(gain);
      gain.connect(f);
      f.connect(this.master);
      osc.onended = function () {
        osc.disconnect();
        gain.disconnect();
        f.disconnect();
      };
    } else {
      osc.connect(gain);
      gain.connect(this.master);
      osc.onended = function () {
        osc.disconnect();
        gain.disconnect();
      };
    }
    osc.start(start);
    osc.stop(start + dur + 0.04);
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
      src.disconnect();
      f.disconnect();
      gain.disconnect();
    };
  };

  /* ---------- 鼓组 ---------- */
  RhythmAudio.prototype.kick = function (t) {
    this.tone(150, t, 0.26, 0.62, { type: "sine", glideTo: 44, attack: 0.003 });
    this.tone(72, t, 0.1, 0.3, { type: "triangle", attack: 0.003 });
  };

  RhythmAudio.prototype.snare = function (t) {
    this.noise(t, 0.16, 0.22, 1500);
    this.tone(190, t, 0.1, 0.12, { type: "triangle" });
  };

  RhythmAudio.prototype.hat = function (t, open) {
    this.noise(t, open ? 0.14 : 0.045, open ? 0.08 : 0.06, 7600);
  };

  RhythmAudio.prototype.click = function (t, strong) {
    this.tone(strong ? 1560 : 1180, t, 0.05, strong ? 0.16 : 0.11, { type: "sine", attack: 0.002 });
  };

  /* ---------- 和声层 ---------- */
  RhythmAudio.prototype.bass = function (freq, t, dur) {
    this.tone(freq, t, dur, 0.16, {
      type: "sawtooth",
      attack: 0.012,
      filter: "lowpass",
      cutoff: 460,
      q: 6
    });
  };

  RhythmAudio.prototype.pad = function (freqs, t, dur) {
    for (var i = 0; i < freqs.length; i++) {
      this.tone(freqs[i], t, dur, 0.035, {
        type: "triangle",
        attack: 0.12,
        filter: "lowpass",
        cutoff: 2200,
        q: 0.7
      });
    }
  };

  RhythmAudio.prototype.lead = function (freq, t, dur) {
    this.tone(freq, t, dur, 0.07, { type: "square", attack: 0.006, filter: "lowpass", cutoff: 3200 });
    this.tone(freq * 2, t, dur * 0.7, 0.022, { type: "sine", attack: 0.004 });
  };

  /* ---------- 交互音效 ---------- */
  RhythmAudio.prototype.keyTone = function (freq, bright) {
    if (!this.ensure()) return;
    var t = this.ctx.currentTime + 0.004;
    this.tone(freq, t, bright ? 0.3 : 0.2, 0.18, { type: "triangle", attack: 0.004 });
    this.tone(freq * 2, t + 0.008, bright ? 0.24 : 0.14, bright ? 0.08 : 0.04, { type: "sine" });
    if (bright) {
      this.tone(freq * 3, t + 0.02, 0.22, 0.05, { type: "sine" });
      this.tone(freq * 4, t + 0.03, 0.16, 0.03, { type: "sine" });
    }
  };

  RhythmAudio.prototype.dullTone = function (freq) {
    if (!this.ensure()) return;
    var t = this.ctx.currentTime + 0.004;
    this.tone(freq * 0.5, t, 0.08, 0.05, { type: "sine" });
  };

  RhythmAudio.prototype.missTone = function () {
    if (!this.ensure()) return;
    var t = this.ctx.currentTime + 0.004;
    this.tone(150, t, 0.2, 0.11, { type: "sawtooth", attack: 0.003, filter: "lowpass", cutoff: 520 });
    this.tone(96, t + 0.02, 0.22, 0.09, { type: "sine", glideTo: 74 });
  };

  RhythmAudio.prototype.failTone = function () {
    if (!this.ensure()) return;
    var t = this.ctx.currentTime + 0.01;
    this.tone(330, t, 0.26, 0.12, { type: "triangle", glideTo: 250 });
    this.tone(247, t + 0.16, 0.3, 0.12, { type: "triangle", glideTo: 180 });
    this.tone(165, t + 0.34, 0.48, 0.13, { type: "triangle", glideTo: 110 });
  };

  RhythmAudio.prototype.uiTone = function (up) {
    if (!this.ensure()) return;
    var t = this.ctx.currentTime + 0.004;
    this.tone(up ? 880 : 560, t, 0.06, 0.07, { type: "sine" });
  };

  window.RhythmAudio = RhythmAudio;
  window.RHYTHM_NOTES = NOTES;
})();

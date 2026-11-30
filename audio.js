(function () {
  "use strict";

  var NOTES = [
    { name: "C", freq: 261.63, color: "#ff5470" },
    { name: "D", freq: 293.66, color: "#ffc23c" },
    { name: "E", freq: 329.63, color: "#35e0a1" },
    { name: "G", freq: 392.0, color: "#45c8ff" },
    { name: "A", freq: 440.0, color: "#b06bff" }
  ];

  var STORAGE_KEY = "rhythmpop.muted";

  function readMuted() {
    try {
      return localStorage.getItem(STORAGE_KEY) === "1";
    } catch (err) {
      return false;
    }
  }

  function writeMuted(value) {
    try {
      localStorage.setItem(STORAGE_KEY, value ? "1" : "0");
    } catch (err) {
      /* 隐私模式下忽略 */
    }
  }

  function RhythmAudio() {
    this.ctx = null;
    this.master = null;
    this.muted = readMuted();
  }

  RhythmAudio.prototype.ensure = function () {
    if (this.ctx) return this.ctx;
    var Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    var comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 18;
    comp.ratio.value = 5;
    this.master.connect(comp);
    comp.connect(this.ctx.destination);
    return this.ctx;
  };

  RhythmAudio.prototype.resume = function () {
    this.ensure();
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume();
    }
  };

  RhythmAudio.prototype.now = function () {
    if (this.ctx) return this.ctx.currentTime;
    return performance.now() / 1000;
  };

  RhythmAudio.prototype.setMuted = function (muted) {
    this.muted = !!muted;
    writeMuted(this.muted);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.9, this.ctx.currentTime, 0.015);
    }
    return this.muted;
  };

  RhythmAudio.prototype.tone = function (freq, start, dur, peak, type, detune) {
    var ctx = this.ctx;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type || "triangle";
    osc.frequency.setValueAtTime(freq, start);
    if (detune) osc.detune.setValueAtTime(detune, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(start);
    osc.stop(start + dur + 0.02);
    osc.onended = function () {
      osc.disconnect();
      gain.disconnect();
    };
  };

  RhythmAudio.prototype.playKey = function (index) {
    var note = NOTES[index];
    if (!note) return;
    if (!this.ensure()) return;
    this.resume();
    var t = this.ctx.currentTime + 0.005;
    this.tone(note.freq, t, 0.42, 0.22, "triangle");
    this.tone(note.freq * 2, t, 0.18, 0.05, "sine");
    this.tone(note.freq * 0.5, t, 0.24, 0.04, "sine");
  };

  RhythmAudio.prototype.tickAt = function (time, strong) {
    if (!this.ctx) return;
    var t = Math.max(time, this.ctx.currentTime + 0.002);
    this.tone(strong ? 1567.98 : 1174.66, t, 0.045, strong ? 0.07 : 0.045, "square");
  };

  RhythmAudio.prototype.playClear = function (combo) {
    if (!this.ensure()) return;
    var t = this.ctx.currentTime + 0.004;
    var lift = Math.min(combo || 0, 9) * 22;
    this.tone(784 + lift, t, 0.16, 0.07, "sine");
    this.tone(1174 + lift, t + 0.045, 0.18, 0.05, "sine");
    if ((combo || 0) >= 5) {
      this.tone(1568 + lift, t + 0.09, 0.22, 0.035, "sine");
    }
  };

  RhythmAudio.prototype.playMiss = function () {
    if (!this.ensure()) return;
    var t = this.ctx.currentTime + 0.004;
    this.tone(180, t, 0.18, 0.06, "sawtooth");
    this.tone(120, t + 0.02, 0.2, 0.04, "sine");
  };

  window.RhythmAudio = RhythmAudio;
  window.RHYTHM_NOTES = NOTES;
})();

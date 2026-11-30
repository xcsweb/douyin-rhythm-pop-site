(function () {
  "use strict";

  var NOTES = [
    { name: "C", symbol: "♪", freq: 261.63, color: "#ff5470" },
    { name: "D", symbol: "♫", freq: 293.66, color: "#ffc23c" },
    { name: "E", symbol: "♬", freq: 329.63, color: "#35e0a1" },
    { name: "G", symbol: "♩", freq: 392.0, color: "#45c8ff" },
    { name: "A", symbol: "♭", freq: 440.0, color: "#b06bff" }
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
    this.master.gain.value = this.muted ? 0 : 0.85;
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
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime, 0.015);
    }
    return this.muted;
  };

  RhythmAudio.prototype.tone = function (freq, start, dur, peak, type) {
    var ctx = this.ctx;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type || "triangle";
    osc.frequency.setValueAtTime(freq, start);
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

  /* 一排卡片触线：这一拍的音 */
  RhythmAudio.prototype.playBeat = function (index) {
    var note = NOTES[index];
    if (!note) return;
    if (!this.ensure()) return;
    var t = this.ctx.currentTime + 0.005;
    this.tone(note.freq, t, 0.3, 0.13, "triangle");
    this.tone(note.freq * 2, t, 0.14, 0.03, "sine");
  };

  /* 按对：同音更亮的回应 */
  RhythmAudio.prototype.playHit = function (index, perfect) {
    var note = NOTES[index];
    if (!note) return;
    if (!this.ensure()) return;
    var t = this.ctx.currentTime + 0.004;
    this.tone(note.freq, t, 0.24, 0.16, "triangle");
    this.tone(note.freq * 2, t + 0.01, 0.2, 0.06, "sine");
    if (perfect) {
      this.tone(note.freq * 3, t + 0.03, 0.18, 0.04, "sine");
    }
  };

  /* 按错颜色：轻提示，仅反馈 */
  RhythmAudio.prototype.playKey = function (index) {
    var note = NOTES[index];
    if (!note) return;
    if (!this.ensure()) return;
    var t = this.ctx.currentTime + 0.004;
    this.tone(note.freq * 2, t, 0.05, 0.035, "sine");
  };

  RhythmAudio.prototype.playMiss = function () {
    if (!this.ensure()) return;
    var t = this.ctx.currentTime + 0.004;
    this.tone(150, t, 0.2, 0.05, "sawtooth");
    this.tone(96, t + 0.02, 0.22, 0.045, "sine");
  };

  window.RhythmAudio = RhythmAudio;
  window.RHYTHM_NOTES = NOTES;
})();

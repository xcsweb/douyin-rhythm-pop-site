(function () {
  "use strict";

  var audio = new window.RhythmAudio();
  var R = window.Renderer;

  /* ===================== 常量 ===================== */
  var LANES = 4;
  var TRAVEL = 1.55;
  var WIN_PERFECT = 0.06;
  var WIN_GREAT = 0.12;
  var WIN_GOOD = 0.18;
  var MIN_GAP = 1.2;

  var STORE_BEST = "rhythmpop.best.v5.";
  var STORE_HAPTIC = "rhythmpop.haptic.v5";
  var STORE_SKIN = "rhythmpop.skin.v1";
  var STORE_MODE = "rhythmpop.mode.v1";
  var STORE_THEME = "rhythmpop.theme.v1";

  var TIER_SLOTS = {
    0: [0, 2],
    1: [0, 1, 2, 3],
    2: [0, 0.75, 1.5, 2, 2.75, 3.5],
    3: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5]
  };

  /* 模式 2「卡点点击」：卡片停留时长（秒） */
  var TAP_LIFE = { 0: 1.2, 1: 1.1, 2: 0.95, 3: 0.8 };
  var TAP_BASE = 90;
  var TAP_ACCENT = 120;
  var TAP_RADIUS = 54;

  var AM = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
  var DM = [[55, 59, 62], [51, 55, 58], [48, 52, 55], [53, 57, 60]];
  var BM = [[59, 62, 67], [55, 59, 62], [50, 54, 57], [57, 61, 64]];

  var LEVELS = [
    {
      id: "neon", title: "霓虹夜雨", sub: "NEON RAIN", bpm: 120, preset: "neon",
      diff: "简单", seed: 1217, chords: AM, audio: "audio/neon.ogg",
      sections: [[0, 4], [1, 16], [2, 12], [3, 8], [0, 4]]
    },
    {
      id: "deep", title: "深海底光", sub: "DEEP GLOW", bpm: 132, preset: "deep",
      diff: "普通", seed: 2024, chords: DM, audio: "audio/deep.ogg",
      sections: [[0, 4], [1, 16], [2, 12], [3, 8], [0, 4]]
    },
    {
      id: "magma", title: "赤色岩浆", sub: "MAGMA", bpm: 144, preset: "magma",
      diff: "困难", seed: 3307, chords: BM, audio: "audio/magma.ogg",
      sections: [[0, 4], [1, 16], [2, 12], [3, 8], [0, 4]]
    }
  ];

  /* 卡点模式独立曲目：流行电子，120 / 128 / 136 BPM */
  var TAP_LEVELS = [
    {
      id: "pulse", theme: "neon", title: "Neon Steps", sub: "霓虹步点 · FUTURE BASS",
      bpm: 120, preset: "neon", diff: "简单", seed: 5121,
      chords: [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]],
      audio: "audio/pulse.ogg",
      plan: [
        [0, 8, [1, 1, 1, 1, 1, 1, 2, 2]],
        [1, 8, [2, 2, 2, 2, 3, 3, 3, 2]],
        [2, 4, [3, 3, 4, 4]],
        [3, 8, [4, 5, 4, 5, 4, 4, 2, 2]],
        [0, 4, [1, 1, 1, 1]]
      ]
    },
    {
      id: "rush", theme: "neon", title: "City Pulse", sub: "都市脉冲 · DANCE POP",
      bpm: 128, preset: "deep", diff: "普通", seed: 6314,
      chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]],
      audio: "audio/rush.ogg",
      plan: [
        [0, 8, [1, 1, 1, 1, 1, 1, 2, 2]],
        [1, 8, [2, 2, 2, 2, 3, 3, 3, 3]],
        [2, 4, [3, 3, 4, 4]],
        [3, 12, [4, 4, 5, 4, 4, 5, 4, 4, 4, 4, 4, 4]],
        [1, 4, [1, 1, 2, 2]],
        [3, 4, [6, 6, 6, 6]]
      ]
    },
    {
      id: "blaze", theme: "neon", title: "Crimson Rush", sub: "赤色冲刺 · HYPERPOP",
      bpm: 136, preset: "magma", diff: "困难", seed: 7466,
      chords: [[52, 55, 59], [48, 52, 55], [55, 59, 62], [50, 54, 57]],
      audio: "audio/blaze.ogg",
      plan: [
        [0, 8, [1, 1, 1, 1, 1, 1, 2, 2]],
        [1, 12, [2, 2, 2, 3, 3, 3, 2, 2, 3, 3, 3, 2]],
        [2, 4, [4, 4, 4, 4]],
        [3, 8, [5, 5, 5, 5, 5, 5, 5, 5]],
        [1, 4, [2, 2, 2, 2]],
        [3, 12, [7, 5, 7, 5, 7, 5, 7, 5, 7, 5, 7, 5]]
      ]
    },
    {
      id: "tree", theme: "tree", title: "神树", sub: "TREE OF LIGHT · 仪式圣咏",
      bpm: 100, preset: "tree", diff: "仪式", seed: 8452,
      chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]],
      audio: "audio/tree.ogg",
      plan: [
        [0, 8, [1, 1, 1, 1, 2, 2, 2, 2]],
        [1, 8, [2, 2, 2, 2, 2, 2, 3, 3]],
        [2, 8, [3, 3, 3, 3, 4, 4, 5, 5]],
        [3, 12, [5, 5, 6, 6, 5, 5, 6, 6, 5, 5, 6, 6]],
        [0, 4, [1, 1, 1, 1]]
      ]
    }
  ];

  LEVELS.concat(TAP_LEVELS).forEach(function (lv) {
    if (lv.plan) lv.sections = lv.plan.map(function (p) { return [p[0], p[1]]; });
    var bars = 0;
    lv.sections.forEach(function (sec) { bars += sec[1]; });
    lv.bars = bars;
    lv.beat = 60 / lv.bpm;
    lv.duration = bars * 4 * lv.beat;
  });

  function levelsFor(mode) {
    if (mode !== "tap") return LEVELS;
    return TAP_LEVELS.filter(function (lv) { return lv.theme === state.tapTheme; });
  }

  var ACCENTS = {
    neon: ["#00E6FF", "#FF3AD2"],
    deep: ["#00E0D2", "#5A6BFF"],
    magma: ["#FF6A2A", "#FF2E63"],
    tree: ["#FFCE78", "#7FD8FF"]
  };

  /* ===================== 工具 ===================== */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function midi(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function readNum(key) {
    try { return Number(localStorage.getItem(key)) || 0; } catch (e) { return 0; }
  }
  function writeNum(key, v) {
    try { localStorage.setItem(key, String(v)); } catch (e) { /* ignore */ }
  }
  function readFlag(key, fb) {
    try {
      var v = localStorage.getItem(key);
      return v === null ? fb : v === "1";
    } catch (e) { return fb; }
  }
  function writeFlag(key, v) {
    try { localStorage.setItem(key, v ? "1" : "0"); } catch (e) { /* ignore */ }
  }
  function readSkin() {
    try { return localStorage.getItem(STORE_SKIN) === "shell" ? "shell" : "river"; } catch (e) { return "river"; }
  }
  function writeSkin(v) {
    try { localStorage.setItem(STORE_SKIN, v); } catch (e) { /* ignore */ }
  }
  function readMode() {
    try { return localStorage.getItem(STORE_MODE) === "tap" ? "tap" : "lanes"; } catch (e) { return "lanes"; }
  }
  function writeMode(v) {
    try { localStorage.setItem(STORE_MODE, v === "tap" ? "tap" : "lanes"); } catch (e) { /* ignore */ }
  }
  function readTheme() {
    try { return localStorage.getItem(STORE_THEME) === "tree" ? "tree" : "neon"; } catch (e) { return "neon"; }
  }
  function writeTheme(v) {
    try { localStorage.setItem(STORE_THEME, v === "tree" ? "tree" : "neon"); } catch (e) { /* ignore */ }
  }
  function bestKey(lv, mode) { return STORE_BEST + lv.id + (mode === "tap" ? ".tap" : ""); }
  function bestOf(lv, mode) { return readNum(bestKey(lv, mode)); }

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ===================== 谱面 ===================== */
  function pickLane(pos, last, rnd) {
    var bestGap = -1;
    var pool = [];
    for (var i = 0; i < LANES; i++) {
      var gap = pos - last[i];
      if (gap < MIN_GAP) continue;
      if (gap > bestGap) { bestGap = gap; pool = [i]; }
      else if (gap === bestGap) pool.push(i);
    }
    if (!pool.length) return -1;
    return pool[Math.floor(rnd() * pool.length)];
  }

  function buildChart(lv) {
    var notes = [];
    var last = [-999, -999, -999, -999];
    var bar = 0;
    var rnd = mulberry32(lv.seed);
    lv.sections.forEach(function (sec) {
      var slots = TIER_SLOTS[sec[0]];
      for (var b = 0; b < sec[1]; b++) {
        for (var s = 0; s < slots.length; s++) {
          var pos = bar * 4 + slots[s];
          var lane;
          if (notes.length < 3) lane = notes.length;
          else lane = pickLane(pos, last, rnd);
          if (lane < 0 || pos - last[lane] < MIN_GAP) continue;
          last[lane] = pos;
          notes.push({ t: pos * lv.beat, lane: lane, accent: pos % 4 === 0, resolved: false });
        }
        bar++;
      }
    });
    notes.sort(function (a, b) { return a.t - b.t; });
    return notes;
  }

  /* 模式 2 谱面：卡片不落下，按节拍在屏幕随机位置亮起 */
  function sampleCardPos(rnd, t, cards) {
    var best = { x: 195, y: 370 };
    var bestGap = -1;
    for (var attempt = 0; attempt < 24; attempt++) {
      var x = 66 + rnd() * 258;
      var y = 186 + rnd() * 368;
      var minD = 1e9;
      for (var i = 0; i < cards.length; i++) {
        var c = cards[i];
        if (Math.abs(c.t - t) > 1.7) continue;
        var dx = c.x - x, dy = c.y - y;
        var dd = Math.sqrt(dx * dx + dy * dy);
        if (dd < minD) minD = dd;
      }
      if (minD > 108) return { x: x, y: y };
      if (minD > bestGap) { bestGap = minD; best = { x: x, y: y }; }
    }
    return best;
  }

  function tapOffsets(n) {
    var out = [];
    for (var i = 0; i < n; i++) {
      var v = Math.round((i * 4 / n) * 4) / 4;
      if (out.length && v <= out[out.length - 1] + 0.001) v = out[out.length - 1] + 0.25;
      if (v > 3.75) v = 3.75;
      out.push(v);
    }
    return out;
  }

  function buildTapChart(lv) {
    var cards = [];
    var bar = 0;
    var rnd = mulberry32(lv.seed + 977);
    var finalIdx = lv.plan.length - 1;
    var serial = 0;
    lv.plan.forEach(function (sec, sIdx) {
      var tier = clamp(sec[0], 0, 3);
      var life = TAP_LIFE[tier];
      var finalSec = lv.id === "blaze" && sIdx === finalIdx;
      sec[2].forEach(function (cnt) {
        var offs = tapOffsets(cnt);
        for (var s = 0; s < offs.length; s++) {
          var pos = bar * 4 + offs[s];
          var t = pos * lv.beat;
          var hold = finalSec && serial % 6 === 5;
          var p = sampleCardPos(rnd, t, cards);
          cards.push({
            t: t, life: hold ? life * 1.6 : life, x: p.x, y: p.y,
            accent: Math.abs(pos % 8) < 0.001, resolved: false, missed: false, hold: hold
          });
          if (finalSec && serial % 4 === 3) {
            var p2 = sampleCardPos(rnd, t, cards);
            cards.push({
              t: t, life: life, x: p2.x, y: p2.y,
              accent: false, resolved: false, missed: false, hold: false, duo: true
            });
          }
          serial++;
        }
        bar++;
      });
    });
    cards.sort(function (a, b) { return a.t - b.t; });
    return cards;
  }

  /* ===================== DOM ===================== */
  var $ = function (id) { return document.getElementById(id); };
  var dom = {
    stage: $("stage"), wrap: $("stageWrap"), ui: $("ui"),
    hud: $("hud"), progressFill: $("progressFill"), score: $("score"),
    combo: $("combo"), pauseBtn: $("pauseBtn"),
    screenSplash: $("screenSplash"), splashStart: $("splashStart"), splashSettings: $("splashSettings"),
    screenSelect: $("screenSelect"), selectBack: $("selectBack"), songList: $("songList"),
    screenPrepare: $("screenPrepare"), prepBack: $("prepBack"), prepTag: $("prepTag"),
    prepTitle: $("prepTitle"), prepMeta: $("prepMeta"), prepBest: $("prepBest"),
    prepHint: $("prepHint"), prepStart: $("prepStart"),
    screenSettings: $("screenSettings"), setBack: $("setBack"), setMute: $("setMute"),
    setHaptic: $("setHaptic"), clearBest: $("clearBest"),
    pause: $("screenPause"), resumeBtn: $("resumeBtn"), restartBtn: $("restartBtn"), quitBtn: $("quitBtn"),
    pauseSkin: $("pauseSkin"),
    result: $("screenResult"), rating: $("rating"), resultBody: $("resultBody"),
    resScore: $("resScore"), resAcc: $("resAcc"), resRetry: $("resRetry"),
    loading: $("loading")
  };

  var state = {
    screen: "splash", settingsFrom: "splash", mode: readMode(), tapTheme: readTheme(),
    level: null, notes: [], noteIdx: 0,
    tapNotes: [], tapIdx: 0,
    songT: 0, playing: false, paused: false, ended: false, loading: false,
    score: 0, combo: 0, hits: 0, misses: 0,
    perfects: 0, greats: 0, goods: 0,
    duration: 0, startPerf: 0, raf: 0, lastNow: 0, runId: 0,
    skin: readSkin(),
    haptic: readFlag(STORE_HAPTIC, true)
  };

  /* ===================== 屏幕切换 ===================== */
  function setHud(on) { dom.hud.classList.toggle("hidden", !on); }
  function showOverlay(el) { el.classList.remove("hidden"); }
  function hideOverlay(el) { el.classList.add("hidden"); }

  function showScreen(name) {
    var map = {
      splash: dom.screenSplash, select: dom.screenSelect,
      prepare: dom.screenPrepare, settings: dom.screenSettings
    };
    Object.keys(map).forEach(function (k) {
      map[k].classList.toggle("hidden", k !== name);
    });
    hideOverlay(dom.pause);
    hideOverlay(dom.result);
    hideOverlay(dom.loading);
    setHud(false);
    state.screen = name;
    state.loading = false;
    R.reset();
    if (name === "splash" || name === "select") {
      R.preset("neon");
      applyAccent({ preset: "neon" });
    }
  }

  function gotoSelect() {
    audio.stop();
    state.runId++;
    state.loading = false;
    state.playing = false;
    state.paused = false;
    state.ended = false;
    dom.prepStart.textContent = "开始";
    showScreen("select");
    renderSongs();
  }

  function gotoSettings(from) {
    state.settingsFrom = from || state.screen;
    dom.setMute.checked = !audio.muted;
    dom.setHaptic.checked = state.haptic;
    showScreen("settings");
  }

  function backFromSettings() {
    audio.uiTone(false);
    if (state.settingsFrom === "select") gotoSelect();
    else showScreen("splash");
  }

  function applyAccent(lv) {
    var a = ACCENTS[lv.preset] || ACCENTS.neon;
    document.documentElement.style.setProperty("--accent", a[0]);
    document.documentElement.style.setProperty("--accent2", a[1]);
  }

  function skinLabel(key) { return key === "shell" ? "迎面光弹" : "河流"; }

  function applySkin(key, remember) {
    state.skin = key === "shell" ? "shell" : "river";
    R.skin(state.skin);
    if (remember) writeSkin(state.skin);
    var opts = document.querySelectorAll(".skin-opt");
    for (var i = 0; i < opts.length; i++) {
      opts[i].classList.toggle("on", opts[i].getAttribute("data-skin") === state.skin);
    }
    dom.pauseSkin.textContent = "视觉：" + skinLabel(state.skin);
  }

  function modeHint() {
    return state.mode === "tap"
      ? "卡片在节拍上随机亮起，亮着时点它；没点到不惩罚"
      : "音符落到判定线时，点该列水面";
  }

  function applyMode(mode, remember) {
    state.mode = mode === "tap" ? "tap" : "lanes";
    if (remember) writeMode(state.mode);
    var opts = document.querySelectorAll(".mode-opt");
    for (var i = 0; i < opts.length; i++) {
      opts[i].classList.toggle("on", opts[i].getAttribute("data-mode") === state.mode);
    }
    dom.prepHint.textContent = modeHint();
    if (state.level) dom.prepBest.textContent = String(bestOf(state.level, state.mode));
    var tapOnly = state.mode === "tap";
    var skinPick = document.querySelector(".skin-pick");
    if (skinPick) skinPick.style.display = tapOnly ? "none" : "";
    dom.pauseSkin.style.display = tapOnly ? "none" : "";
    var themePick = document.getElementById("themePick");
    if (themePick) themePick.classList.toggle("hidden", !tapOnly);
    var tOpts = document.querySelectorAll(".theme-opt");
    for (var j = 0; j < tOpts.length; j++) {
      tOpts[j].classList.toggle("on", tOpts[j].getAttribute("data-theme") === state.tapTheme);
    }
  }

  function sectionAt(lv, songT) {
    if (!lv) return -1;
    var bar = Math.floor(songT / (60 / lv.bpm) / 4);
    var acc = 0;
    for (var i = 0; i < lv.sections.length; i++) {
      acc += lv.sections[i][1];
      if (bar < acc) return i;
    }
    return lv.sections.length - 1;
  }

  function tierAt(lv, songT) {
    var i = sectionAt(lv, songT);
    if (!lv || i < 0) return -1;
    return clamp(lv.sections[i][0], 0, 3);
  }

  function gotoPrepare(lv) {
    audio.uiTone(true);
    audio.stop();
    state.level = lv;
    state.playing = false;
    state.paused = false;
    state.ended = false;
    applyAccent(lv);
    R.snap(lv.preset);
    dom.prepTag.textContent = lv.sub;
    dom.prepTitle.textContent = lv.title;
    dom.prepMeta.innerHTML =
      "<span>" + lv.bpm + " <i>BPM</i></span>" +
      "<span>" + lv.diff + "</span>" +
      "<span>" + Math.round(lv.duration) + " <i>秒</i></span>" +
      "<span>" + lv.bars + " <i>小节</i></span>";
    showScreen("prepare");
    applyMode(state.mode, false);
    dom.prepBest.textContent = String(bestOf(lv, state.mode));
    audio.preload(lv.audio);
  }

  /* ===================== 选曲列表 ===================== */
  function renderSongs() {
    dom.songList.innerHTML = "";
    levelsFor(state.mode).forEach(function (lv) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "song-card";
      btn.style.setProperty("--c", (ACCENTS[lv.preset] || ACCENTS.neon)[0]);
      btn.innerHTML =
        '<span class="song-swatch"></span>' +
        '<span class="song-info"><h3>' + lv.title + '</h3><em>' + lv.sub + '</em></span>' +
        '<span class="song-meta"><b>' + lv.bpm + ' BPM</b>' +
        '<span>' + lv.diff + " · " + Math.round(lv.duration) + 's</span>' +
        '<span class="best">最高 ' + bestOf(lv, state.mode) + '</span></span>';
      btn.addEventListener("click", function () { gotoPrepare(lv); });
      dom.songList.appendChild(btn);
    });
  }

  /* ===================== 局内流程 ===================== */
  function clockNow() {
    var t = audio.songTime();
    if (t === null) return performance.now() / 1000 - state.startPerf;
    return t;
  }

  function laneMidi(lane, songT) {
    var lv = state.level;
    if (!lv) return 60;
    var beat = 60 / lv.bpm;
    var bar = Math.max(0, Math.floor(songT / beat / 4));
    var ch = lv.chords[bar % lv.chords.length];
    return lane < 3 ? ch[lane] : ch[0] + 12;
  }

  function vibrate(ms) {
    if (!state.haptic) return;
    if (navigator.vibrate) {
      try { navigator.vibrate(ms); } catch (e) { /* ignore */ }
    }
  }

  function updateHud() {
    dom.score.textContent = String(state.score);
    dom.combo.textContent = String(state.combo);
    var w = state.duration ? clamp(state.songT / state.duration, 0, 1) : 0;
    dom.progressFill.style.width = (w * 100).toFixed(1) + "%";
  }

  var comboPopTimer = 0;
  function popCombo() {
    dom.combo.classList.add("pop");
    if (comboPopTimer) clearTimeout(comboPopTimer);
    comboPopTimer = setTimeout(function () { dom.combo.classList.remove("pop"); }, 120);
  }

  function resetRun(lv) {
    state.level = lv;
    if (state.mode === "tap") {
      state.notes = [];
      state.noteIdx = 0;
      state.tapNotes = buildTapChart(lv);
      state.tapIdx = 0;
    } else {
      state.notes = buildChart(lv);
      state.noteIdx = 0;
      state.tapNotes = [];
      state.tapIdx = 0;
    }
    state.songT = 0;
    state.score = 0;
    state.combo = 0;
    state.hits = 0;
    state.misses = 0;
    state.perfects = 0;
    state.greats = 0;
    state.goods = 0;
    state.duration = lv.duration;
    state.ended = false;
    state.paused = false;
    state.playing = false;
    state.loading = true;
    state.startPerf = performance.now() / 1000;
  }

  function startLevel(lv) {
    lv = lv || state.level;
    if (!lv) return;
    audio.stop();
    resetRun(lv);
    applyAccent(lv);
    R.snap(lv.preset);
    R.preset(lv.preset);
    R.reset();
    hideOverlay(dom.pause);
    hideOverlay(dom.result);
    dom.screenSplash.classList.add("hidden");
    dom.screenSelect.classList.add("hidden");
    dom.screenPrepare.classList.add("hidden");
    dom.screenSettings.classList.add("hidden");
    setHud(true);
    state.screen = "game";
    updateHud();
    dom.prepStart.textContent = "加载中…";
    showOverlay(dom.loading);
    state.lastNow = performance.now() / 1000;
    var runId = state.runId = (state.runId || 0) + 1;

    audio.play(lv.audio, function (ok) {
      dom.prepStart.textContent = "开始";
      if (runId !== state.runId || state.screen !== "game" || state.level !== lv) return;
      state.loading = false;
      state.playing = true;
      hideOverlay(dom.loading);
      if (!ok) state.startPerf = performance.now() / 1000;
      state.lastNow = performance.now() / 1000;
    });
  }

  function visibleNotes() {
    var out = [];
    if (!state.level || state.loading) return out;
    for (var i = state.noteIdx; i < state.notes.length; i++) {
      var n = state.notes[i];
      var d = n.t - state.songT;
      if (d > TRAVEL) break;
      if (n.resolved && !n.missed) continue;
      if (d < -0.35) continue;
      out.push({
        lane: n.lane,
        p: 1 - d / TRAVEL,
        accent: n.accent,
        fade: n.missed ? clamp(1 + d / 0.3, 0, 1) : 1
      });
    }
    return out;
  }

  function visibleCards() {
    var out = [];
    if (!state.level || state.loading || state.mode !== "tap") return out;
    for (var i = state.tapIdx; i < state.tapNotes.length; i++) {
      var c = state.tapNotes[i];
      var age = state.songT - c.t;
      if (age < -0.02) break;
      if (c.resolved && !c.missed) continue;
      out.push({
        x: c.x, y: c.y, age: age, life: c.life,
        accent: c.accent, missed: c.missed, hold: c.hold, duo: c.duo
      });
    }
    return out;
  }

  function missNote(n) {
    n.resolved = true;
    n.missed = true;
    state.misses++;
    state.combo = 0;
    audio.missTone();
    vibrate(20);
  }

  function judge(lane) {
    if (!state.playing || state.paused || state.ended) return;
    var now = state.songT;
    var best = -1;
    var bestD = 1e9;
    for (var i = state.noteIdx; i < state.notes.length; i++) {
      var n = state.notes[i];
      if (n.t > now + WIN_GOOD) break;
      if (n.resolved || n.lane !== lane) continue;
      var d = Math.abs(n.t - now);
      if (d <= WIN_GOOD && d < bestD) { bestD = d; best = i; }
    }
    R.press(lane);
    if (best < 0) {
      audio.dullTone(midi(laneMidi(lane, now)));
      return;
    }
    var note = state.notes[best];
    note.resolved = true;
    var q = bestD <= WIN_PERFECT ? 3 : bestD <= WIN_GREAT ? 2 : 1;
    var base = q === 3 ? 100 : q === 2 ? 70 : 40;
    var mult = 1 + Math.min(state.combo, 50) * 0.02;
    state.score += Math.round(base * mult);
    state.combo++;
    state.hits++;
    if (q === 3) state.perfects++;
    else if (q === 2) state.greats++;
    else state.goods++;
    audio.keyTone(midi(laneMidi(lane, now)), q);
    R.hit(lane, q);
    vibrate(q === 3 ? 8 : 5);
    popCombo();
    updateHud();
  }

  function stepTap(songT) {
    while (state.tapIdx < state.tapNotes.length &&
           state.tapNotes[state.tapIdx].t + state.tapNotes[state.tapIdx].life + 0.32 < songT) {
      state.tapIdx++;
    }
    for (var i = state.tapIdx; i < state.tapNotes.length; i++) {
      var c = state.tapNotes[i];
      if (c.t > songT) break;
      if (!c.resolved && songT > c.t + c.life) {
        c.resolved = true;
        c.missed = true;
        state.misses++;
      }
    }
    if (songT > state.duration + 0.6) finishRun();
  }

  function tapHit(clientX, clientY) {
    if (!state.playing || state.paused || state.ended) return;
    var d = R.toDesign(clientX, clientY);
    var best = -1;
    var bestD = TAP_RADIUS;
    for (var i = state.tapIdx; i < state.tapNotes.length; i++) {
      var c = state.tapNotes[i];
      if (c.t > state.songT + 0.02) break;
      if (c.resolved) continue;
      var age = state.songT - c.t;
      if (age < 0 || age > c.life) continue;
      var dx = d.x - c.x, dy = d.y - c.y;
      var dist = Math.sqrt(dx * dx + dy * dy);
      if (dist <= bestD) { bestD = dist; best = i; }
    }
    if (best < 0) return; // 点空不惩罚
    var card = state.tapNotes[best];
    card.resolved = true;
    var q = card.accent ? 3 : 2;
    var base = card.accent ? TAP_ACCENT : TAP_BASE;
    var mult = 1 + Math.min(state.combo, 50) * 0.02;
    state.score += Math.round(base * mult);
    state.combo++;
    state.hits++;
    if (q === 3) state.perfects++;
    else state.greats++;
    var lane = clamp(Math.floor(card.x / (390 / 4)), 0, 3);
    audio.keyTone(midi(laneMidi(lane, state.songT)), q);
    R.tapHit(card.x, card.y, q);
    vibrate(q === 3 ? 8 : 5);
    popCombo();
    updateHud();
  }

  function step(songT) {
    if (state.mode === "tap") { stepTap(songT); return; }
    while (state.noteIdx < state.notes.length && state.notes[state.noteIdx].t < songT - WIN_GOOD) {
      var n = state.notes[state.noteIdx];
      if (!n.resolved) missNote(n);
      state.noteIdx++;
    }
    if (songT > state.duration + 0.6) finishRun();
  }

  function finishRun() {
    if (state.ended) return;
    state.ended = true;
    state.playing = false;
    state.paused = false;
    audio.stop();
    var total = state.hits + state.misses;
    var acc = total ? (state.hits / total) * 100 : 0;
    var grade = acc >= 95 ? "S" : acc >= 85 ? "A" : acc >= 70 ? "B" : "C";
    var best = bestOf(state.level, state.mode);
    if (state.score > best) writeNum(bestKey(state.level, state.mode), state.score);
    setHud(false);
    dom.resScore.textContent = String(state.score);
    dom.resAcc.textContent = Math.round(acc) + "%";
    dom.rating.textContent = grade;
    dom.rating.className = "rating" + (grade === "S" ? "" : " grade-" + grade.toLowerCase());
    dom.resultBody.classList.remove("on");
    showOverlay(dom.result);
    state.screen = "result";
    setTimeout(function () {
      if (state.screen === "result") dom.resultBody.classList.add("on");
    }, 520);
  }

  /* ===================== 暂停与主循环 ===================== */
  function pauseGame() {
    if (!state.playing || state.paused || state.ended) return;
    state.paused = true;
    state.screen = "pause";
    audio.suspend();
    showOverlay(dom.pause);
  }

  function resumeGame() {
    if (!state.paused) return;
    state.paused = false;
    hideOverlay(dom.pause);
    audio.resume();
    state.lastNow = performance.now() / 1000;
    state.screen = "game";
  }

  function restartRun() {
    hideOverlay(dom.pause);
    startLevel(state.level);
  }

  function loop(ts) {
    state.raf = requestAnimationFrame(loop);
    var now = ts / 1000;
    var dt = state.lastNow ? now - state.lastNow : 0.016;
    if (!(dt > 0) || dt > 0.1) dt = 0.016;
    state.lastNow = now;

    if (state.playing && !state.paused && !state.ended) {
      state.songT = clockNow();
      step(state.songT);
    }

    var tapMode = state.mode === "tap";
    R.frame(dt, {
      songT: state.songT,
      playing: state.playing && !state.paused,
      paused: state.paused,
      bpm: state.level ? state.level.bpm : 120,
      mode: state.mode,
      theme: state.tapTheme,
      spectrum: audio.spectrum ? audio.spectrum() : null,
      notes: tapMode ? [] : visibleNotes(),
      cards: tapMode ? visibleCards() : [],
      section: state.level && !state.loading ? sectionAt(state.level, state.songT) : -1,
      tier: state.level && !state.loading ? tierAt(state.level, state.songT) : -1,
      showKeys: !tapMode && (state.screen === "game" || state.screen === "pause" ||
        state.screen === "result")
    });

    if (state.screen === "game") updateHud();
  }

  /* ===================== 输入 ===================== */
  function laneAt(clientX, clientY) {
    var d = R.toDesign(clientX, clientY);
    if (d.y < 640) return -1;
    return clamp(Math.floor(d.x / (390 / 4)), 0, 3);
  }

  function onPointer(e) {
    if (state.screen !== "game" || !state.playing || state.paused) return;
    if (state.mode === "tap") {
      e.preventDefault();
      tapHit(e.clientX, e.clientY);
      return;
    }
    var lane = laneAt(e.clientX, e.clientY);
    if (lane < 0) return;
    e.preventDefault();
    judge(lane);
  }

  var KEYMAP = {
    KeyD: 0, KeyF: 1, KeyJ: 2, KeyK: 3,
    Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3
  };

  /* ===================== 绑定与启动 ===================== */
  dom.stage.addEventListener("pointerdown", onPointer);

  document.addEventListener("keydown", function (e) {
    if (e.repeat) return;
    if (e.code === "KeyP" || e.code === "Escape") {
      if (state.screen === "game") { e.preventDefault(); pauseGame(); }
      else if (state.screen === "pause") { e.preventDefault(); resumeGame(); }
      return;
    }
    if (state.screen !== "game" || !state.playing || state.paused) return;
    if (state.mode === "tap") return;
    var lane = KEYMAP[e.code];
    if (lane === undefined) return;
    e.preventDefault();
    judge(lane);
  });

  dom.splashStart.addEventListener("click", function () {
    audio.uiTone(true);
    gotoSelect();
  });
  dom.splashSettings.addEventListener("click", function () {
    audio.uiTone(true);
    gotoSettings("splash");
  });
  dom.selectBack.addEventListener("click", function () {
    audio.uiTone(false);
    showScreen("splash");
  });
  dom.prepBack.addEventListener("click", function () {
    audio.uiTone(false);
    gotoSelect();
  });
  dom.prepStart.addEventListener("click", function () {
    audio.uiTone(true);
    startLevel(state.level);
  });

  Array.prototype.forEach.call(document.querySelectorAll(".skin-opt"), function (btn) {
    btn.addEventListener("click", function () {
      audio.uiTone(true);
      applySkin(btn.getAttribute("data-skin"), true);
      R.reset();
    });
  });

  Array.prototype.forEach.call(document.querySelectorAll(".mode-opt"), function (btn) {
    btn.addEventListener("click", function () {
      audio.uiTone(true);
      applyMode(btn.getAttribute("data-mode"), true);
      renderSongs();
    });
  });

  Array.prototype.forEach.call(document.querySelectorAll(".theme-opt"), function (btn) {
    btn.addEventListener("click", function () {
      audio.uiTone(true);
      state.tapTheme = btn.getAttribute("data-theme") === "tree" ? "tree" : "neon";
      writeTheme(state.tapTheme);
      R.snap(state.tapTheme === "tree" ? "tree" : "neon");
      applyMode(state.mode, false);
      renderSongs();
    });
  });
  dom.setBack.addEventListener("click", backFromSettings);

  dom.setMute.addEventListener("change", function () {
    audio.setMuted(!dom.setMute.checked);
    audio.uiTone(dom.setMute.checked);
  });
  dom.setHaptic.addEventListener("change", function () {
    state.haptic = dom.setHaptic.checked;
    writeFlag(STORE_HAPTIC, state.haptic);
    if (state.haptic) vibrate(10);
  });
  dom.clearBest.addEventListener("click", function () {
    LEVELS.concat(TAP_LEVELS).forEach(function (lv) {
      writeNum(bestKey(lv, "lanes"), 0);
      writeNum(bestKey(lv, "tap"), 0);
    });
    audio.uiTone(false);
    renderSongs();
    if (state.level) dom.prepBest.textContent = "0";
  });

  dom.pauseBtn.addEventListener("click", function (e) {
    e.stopPropagation();
    pauseGame();
  });
  dom.resumeBtn.addEventListener("click", resumeGame);
  dom.pauseSkin.addEventListener("click", function () {
    audio.uiTone(true);
    applySkin(state.skin === "shell" ? "river" : "shell", true);
  });
  dom.restartBtn.addEventListener("click", restartRun);
  dom.quitBtn.addEventListener("click", gotoSelect);
  dom.resRetry.addEventListener("click", function () { startLevel(state.level); });

  document.addEventListener("visibilitychange", function () {
    if (document.hidden && state.screen === "game" && state.playing && !state.paused) pauseGame();
    state.lastNow = performance.now() / 1000;
  });

  R.init(dom.stage, dom.wrap, dom.ui);
  applySkin(state.skin, false);
  applyMode(state.mode, false);
  renderSongs();
  showScreen("splash");
  requestAnimationFrame(loop);
})();

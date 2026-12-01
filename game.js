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
  var PIT_MAX = 5;
  var MIN_GAP = 1.2;

  var STORE_BEST = "rhythmpop.best.v4.";
  var STORE_HAPTIC = "rhythmpop.haptic.v4";

  var TIER_SLOTS = {
    0: [0, 2],
    1: [0, 1, 2, 3],
    2: [0, 0.75, 1.5, 2, 2.75, 3.5],
    3: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5]
  };

  var AM = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
  var DM = [[55, 59, 62], [51, 55, 58], [48, 52, 55], [53, 57, 60]];
  var BM = [[59, 62, 67], [55, 59, 62], [50, 54, 57], [57, 61, 64]];

  var LEVELS = [
    {
      id: "neon", title: "霓虹夜雨", sub: "NEON RAIN", bpm: 100, preset: "neon",
      diff: "简单", seed: 1217, chords: AM,
      sections: [[0, 4], [1, 8], [2, 8], [3, 4], [0, 4]]
    },
    {
      id: "deep", title: "深海底光", sub: "DEEP GLOW", bpm: 112, preset: "deep",
      diff: "普通", seed: 2024, chords: DM,
      sections: [[0, 4], [1, 8], [2, 10], [3, 4], [0, 4]]
    },
    {
      id: "magma", title: "赤色岩浆", sub: "MAGMA", bpm: 128, preset: "magma",
      diff: "困难", seed: 3307, chords: BM,
      sections: [[0, 4], [1, 6], [2, 10], [3, 8], [0, 4]]
    }
  ];

  LEVELS.forEach(function (lv) {
    var bars = 0;
    lv.sections.forEach(function (sec) { bars += sec[1]; });
    lv.bars = bars;
    lv.beat = 60 / lv.bpm;
    lv.duration = bars * 4 * lv.beat;
  });

  var ACCENTS = {
    neon: ["#4CD7F6", "#FF4FD8"],
    deep: ["#35E0D0", "#2E7BFF"],
    magma: ["#FF7A2F", "#FF3B3B"]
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
  function bestKey(lv) { return STORE_BEST + lv.id; }
  function bestOf(lv) { return readNum(bestKey(lv)); }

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

  /* ===================== DOM ===================== */
  var $ = function (id) { return document.getElementById(id); };
  var dom = {
    stage: $("stage"), wrap: $("stageWrap"), ui: $("ui"),
    hud: $("hud"), progressFill: $("progressFill"), score: $("score"),
    combo: $("combo"), layers: $("layers"), pauseBtn: $("pauseBtn"),
    screenSplash: $("screenSplash"), splashStart: $("splashStart"), splashSettings: $("splashSettings"),
    screenSelect: $("screenSelect"), selectBack: $("selectBack"), songList: $("songList"),
    screenPrepare: $("screenPrepare"), prepBack: $("prepBack"), prepTag: $("prepTag"),
    prepTitle: $("prepTitle"), prepMeta: $("prepMeta"), prepBest: $("prepBest"), prepStart: $("prepStart"),
    screenSettings: $("screenSettings"), setBack: $("setBack"), setMute: $("setMute"),
    setHaptic: $("setHaptic"), clearBest: $("clearBest"),
    pause: $("screenPause"), resumeBtn: $("resumeBtn"), restartBtn: $("restartBtn"), quitBtn: $("quitBtn"),
    fail: $("screenFail"), failHint: $("failHint"), failRetry: $("failRetry"), failQuit: $("failQuit"),
    result: $("screenResult"), rating: $("rating"), resultBody: $("resultBody"), resultSong: $("resultSong"),
    resScore: $("resScore"), resCombo: $("resCombo"), resAcc: $("resAcc"), resBest: $("resBest"),
    resNew: $("resNew"), resRetry: $("resRetry"), resChoose: $("resChoose")
  };

  var state = {
    screen: "splash", settingsFrom: "splash",
    level: null, notes: [], noteIdx: 0,
    songT: 0, playing: false, paused: false, ended: false,
    score: 0, combo: 0, maxCombo: 0, hits: 0, misses: 0,
    perfects: 0, greats: 0, goods: 0,
    pit: [0, 0, 0, 0], layers: 1,
    duration: 0, startPerf: 0, raf: 0, lastNow: 0,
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
    hideOverlay(dom.fail);
    hideOverlay(dom.result);
    setHud(false);
    state.screen = name;
    R.reset();
    if (name === "splash" || name === "select") {
      R.preset("neon");
      applyAccent({ preset: "neon" });
    }
  }

  function gotoSelect() {
    audio.stop();
    state.playing = false;
    state.paused = false;
    state.ended = false;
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
    dom.prepBest.textContent = String(bestOf(lv));
    showScreen("prepare");
  }

  /* ===================== 选曲列表 ===================== */
  function renderSongs() {
    dom.songList.innerHTML = "";
    LEVELS.forEach(function (lv) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "song-card";
      btn.style.setProperty("--c", (ACCENTS[lv.preset] || ACCENTS.neon)[0]);
      btn.innerHTML =
        '<span class="song-swatch"></span>' +
        '<span class="song-info"><h3>' + lv.title + '</h3><em>' + lv.sub + '</em></span>' +
        '<span class="song-meta"><b>' + lv.bpm + ' BPM</b>' +
        '<span>' + lv.diff + " · " + Math.round(lv.duration) + 's</span>' +
        '<span class="best">最高 ' + bestOf(lv) + '</span></span>';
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
    var need = [1, state.layers >= 2, state.layers >= 3, state.layers >= 4];
    for (var i = 0; i < 4; i++) {
      dom.layers.children[i].classList.toggle("on", need[i]);
    }
  }

  var comboPopTimer = 0;
  function popCombo() {
    dom.combo.classList.add("pop");
    if (comboPopTimer) clearTimeout(comboPopTimer);
    comboPopTimer = setTimeout(function () { dom.combo.classList.remove("pop"); }, 120);
  }

  function resetRun(lv) {
    state.level = lv;
    state.notes = buildChart(lv);
    state.noteIdx = 0;
    state.songT = 0;
    state.score = 0;
    state.combo = 0;
    state.maxCombo = 0;
    state.hits = 0;
    state.misses = 0;
    state.perfects = 0;
    state.greats = 0;
    state.goods = 0;
    state.pit = [0, 0, 0, 0];
    state.layers = 1;
    state.duration = lv.duration;
    state.ended = false;
    state.paused = false;
    state.playing = true;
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
    hideOverlay(dom.fail);
    hideOverlay(dom.result);
    dom.screenSplash.classList.add("hidden");
    dom.screenSelect.classList.add("hidden");
    dom.screenPrepare.classList.add("hidden");
    dom.screenSettings.classList.add("hidden");
    setHud(true);
    state.screen = "game";
    updateHud();
    audio.start({ bpm: lv.bpm, bars: lv.bars, chords: lv.chords });
    audio.setLayers(1);
    state.lastNow = performance.now() / 1000;
  }

  function visibleNotes() {
    var out = [];
    if (!state.level) return out;
    for (var i = state.noteIdx; i < state.notes.length; i++) {
      var n = state.notes[i];
      var d = n.t - state.songT;
      if (d > TRAVEL) break;
      if (n.resolved || d < -0.35) continue;
      out.push({ lane: n.lane, p: 1 - d / TRAVEL, accent: n.accent });
    }
    return out;
  }

  function missNote(n) {
    n.resolved = true;
    state.misses++;
    state.combo = 0;
    state.pit[n.lane] = Math.min(PIT_MAX, state.pit[n.lane] + 1);
    state.layers = 1;
    audio.setLayers(1);
    audio.missTone();
    R.miss(n.lane);
    vibrate(26);
    if (state.pit[n.lane] >= PIT_MAX) failRun(n.lane);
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
    if (state.combo > state.maxCombo) state.maxCombo = state.combo;
    state.hits++;
    if (q === 3) state.perfects++;
    else if (q === 2) state.greats++;
    else state.goods++;
    audio.keyTone(midi(laneMidi(lane, now)), q);
    R.hit(lane, q);
    vibrate(q === 3 ? 8 : 5);
    popCombo();
    var want = 1 + (state.combo >= 8 ? 1 : 0) + (state.combo >= 16 ? 1 : 0) + (state.combo >= 32 ? 1 : 0);
    if (want !== state.layers) {
      state.layers = want;
      audio.setLayers(want);
    }
    updateHud();
  }

  function step(songT) {
    while (state.noteIdx < state.notes.length && state.notes[state.noteIdx].t < songT - WIN_GOOD) {
      var n = state.notes[state.noteIdx];
      if (!n.resolved) missNote(n);
      state.noteIdx++;
      if (!state.playing) return;
    }
    if (songT > state.duration + 1.5) finishRun();
  }

  function failRun(lane) {
    if (state.ended) return;
    state.ended = true;
    state.playing = false;
    state.paused = false;
    audio.stop();
    audio.failTone();
    R.fail(lane);
    dom.failHint.textContent = "第 " + (lane + 1) + " 列堆满了";
    setHud(false);
    showOverlay(dom.fail);
    state.screen = "fail";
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
    var best = bestOf(state.level);
    var isNew = state.score > best;
    if (isNew) writeNum(bestKey(state.level), state.score);
    setHud(false);
    dom.resultSong.textContent = state.level.title + " · " + state.level.sub;
    dom.resScore.textContent = String(state.score);
    dom.resCombo.textContent = String(state.maxCombo);
    dom.resAcc.textContent = Math.round(acc) + "%";
    dom.resBest.textContent = "最高分 " + Math.max(best, state.score);
    dom.resNew.classList.toggle("hidden", !isNew);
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

    R.frame(dt, {
      songT: state.songT,
      playing: state.playing && !state.paused,
      paused: state.paused,
      bpm: state.level ? state.level.bpm : 100,
      notes: visibleNotes(),
      pits: state.pit,
      showKeys: state.screen === "game" || state.screen === "pause" ||
        state.screen === "fail" || state.screen === "result"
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
    LEVELS.forEach(function (lv) { writeNum(bestKey(lv), 0); });
    audio.uiTone(false);
    renderSongs();
    if (state.level) dom.prepBest.textContent = "0";
  });

  dom.pauseBtn.addEventListener("click", function (e) {
    e.stopPropagation();
    pauseGame();
  });
  dom.resumeBtn.addEventListener("click", resumeGame);
  dom.restartBtn.addEventListener("click", restartRun);
  dom.quitBtn.addEventListener("click", gotoSelect);
  dom.failRetry.addEventListener("click", function () { startLevel(state.level); });
  dom.failQuit.addEventListener("click", gotoSelect);
  dom.resRetry.addEventListener("click", function () { startLevel(state.level); });
  dom.resChoose.addEventListener("click", gotoSelect);

  document.addEventListener("visibilitychange", function () {
    if (document.hidden && state.screen === "game" && state.playing && !state.paused) pauseGame();
    state.lastNow = performance.now() / 1000;
  });

  R.init(dom.stage, dom.wrap, dom.ui);
  renderSongs();
  showScreen("splash");
  requestAnimationFrame(loop);
})();

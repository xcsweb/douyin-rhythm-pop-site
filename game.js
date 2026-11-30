(function () {
  "use strict";

  var NOTES = window.RHYTHM_NOTES;
  var audio = new window.RhythmAudio();

  /* ---------- 常量 ---------- */
  var LANES = 4;
  var PIT_MAX = 5;
  var STAY_BEATS = 2;
  var TRAVEL_BEATS = 3;
  var LEAD_IN_BEATS = 3;
  var MIN_GAP = 2;
  var PERFECT_WINDOW = 0.08;
  var SCORE_GOOD = 100;
  var SCORE_PERFECT = 150;

  var BEST_PREFIX = "rhythmpop.best.v3.";
  var HAPTIC_KEY = "rhythmpop.haptic.v3";

  var CHORDS = [
    { root: 57, minor: true },
    { root: 53, minor: false },
    { root: 48, minor: false },
    { root: 55, minor: false }
  ];

  var TIER_SLOTS = {
    0: [0, 2],
    1: [0, 1, 2, 3],
    2: [0, 0.75, 1.5, 2, 2.75, 3.5],
    3: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5]
  };

  var SONGS = [
    {
      id: "neon",
      title: "霓虹序曲",
      bpm: 100,
      seed: 1217,
      accent: "#45c8ff",
      difficulty: "简单",
      sections: [
        { tier: 0, bars: 4 },
        { tier: 1, bars: 10 },
        { tier: 2, bars: 10 },
        { tier: 3, bars: 6 },
        { tier: 0, bars: 4 }
      ]
    },
    {
      id: "midnight",
      title: "午夜加速",
      bpm: 112,
      seed: 2024,
      accent: "#b06bff",
      difficulty: "普通",
      sections: [
        { tier: 0, bars: 4 },
        { tier: 1, bars: 10 },
        { tier: 2, bars: 10 },
        { tier: 3, bars: 6 },
        { tier: 0, bars: 4 }
      ]
    },
    {
      id: "pulse",
      title: "心跳过载",
      bpm: 124,
      seed: 3307,
      accent: "#ff5470",
      difficulty: "困难",
      sections: [
        { tier: 0, bars: 4 },
        { tier: 1, bars: 8 },
        { tier: 2, bars: 8 },
        { tier: 3, bars: 8 },
        { tier: 0, bars: 4 }
      ]
    }
  ];

  SONGS.forEach(function (song) {
    var bars = 0;
    song.sections.forEach(function (sec) { bars += sec.bars; });
    song.bars = bars;
    song.duration = Math.round(bars * 4 * 60 / song.bpm);
  });

  /* ---------- DOM ---------- */
  var dom = {
    app: document.getElementById("app"),
    screenSplash: document.getElementById("screenSplash"),
    screenSelect: document.getElementById("screenSelect"),
    screenPrepare: document.getElementById("screenPrepare"),
    screenGame: document.getElementById("screenGame"),
    screenSettings: document.getElementById("screenSettings"),
    pauseOverlay: document.getElementById("screenPause"),
    failOverlay: document.getElementById("screenFail"),
    resultOverlay: document.getElementById("screenResult"),
    songList: document.getElementById("songList"),
    prepTitle: document.getElementById("prepTitle"),
    prepMeta: document.getElementById("prepMeta"),
    prepBest: document.getElementById("prepBest"),
    prepStart: document.getElementById("prepStart"),
    score: document.getElementById("score"),
    combo: document.getElementById("combo"),
    layers: document.getElementById("layers"),
    progressBar: document.getElementById("progressBar"),
    lanes: document.getElementById("lanes"),
    hitLine: document.getElementById("hitLine"),
    pits: document.getElementById("pits"),
    keys: document.getElementById("keys"),
    fx: document.getElementById("fx"),
    pauseBtn: document.getElementById("pauseBtn"),
    resumeBtn: document.getElementById("resumeBtn"),
    restartBtn: document.getElementById("restartBtn"),
    quitBtn: document.getElementById("quitBtn"),
    failHint: document.getElementById("failHint"),
    failRetry: document.getElementById("failRetry"),
    failQuit: document.getElementById("failQuit"),
    rating: document.getElementById("rating"),
    resultSong: document.getElementById("resultSong"),
    resScore: document.getElementById("resScore"),
    resCombo: document.getElementById("resCombo"),
    resAcc: document.getElementById("resAcc"),
    resBest: document.getElementById("resBest"),
    resNewBest: document.getElementById("resNewBest"),
    resRetry: document.getElementById("resRetry"),
    resChoose: document.getElementById("resChoose"),
    setMute: document.getElementById("setMute"),
    setHaptic: document.getElementById("setHaptic"),
    clearBest: document.getElementById("clearBest"),
    settingsBack: document.getElementById("settingsBack"),
    splashStart: document.getElementById("splashStart"),
    splashSettings: document.getElementById("splashSettings")
  };

  var state = {
    screen: "splash",
    settingsFrom: "splash",
    song: null,
    notes: [],
    beat: 0.6,
    startAt: 0,
    endAt: 0,
    duration: 0,
    totalBeats: 0,
    nextMusicBeat: 0,
    nextNoteIdx: 0,
    playing: false,
    paused: false,
    ended: true,
    score: 0,
    combo: 0,
    maxCombo: 0,
    hits: 0,
    misses: 0,
    perfects: 0,
    pit: [0, 0, 0, 0],
    laneH: 0,
    leadInDone: false,
    guideLane: -1,
    haptic: readFlag(HAPTIC_KEY, true),
    laneEls: [],
    pitEls: [],
    keyEls: [],
    layerEls: []
  };

  /* ---------- 工具 ---------- */
  function readNumber(key) {
    try { return Number(localStorage.getItem(key)) || 0; } catch (err) { return 0; }
  }
  function writeNumber(key, value) {
    try { localStorage.setItem(key, String(value)); } catch (err) { /* ignore */ }
  }
  function readFlag(key, fallback) {
    try {
      var v = localStorage.getItem(key);
      return v === null ? fallback : v === "1";
    } catch (err) { return fallback; }
  }
  function writeFlag(key, value) {
    try { localStorage.setItem(key, value ? "1" : "0"); } catch (err) { /* ignore */ }
  }
  function bestKey(song) { return BEST_PREFIX + song.id; }
  function clamp(v, min, max) { return Math.min(max, Math.max(min, v)); }

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function chordOffsets(chord) { return chord.minor ? [0, 3, 7, 12] : [0, 4, 7, 12]; }
  function midiFreq(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function laneFreq(chord, lane, shift) {
    var offs = chordOffsets(chord);
    return midiFreq(chord.root + offs[lane] + (shift || 0) * 12);
  }

  /* ---------- 屏幕 ---------- */
  function showScreen(name) {
    var map = {
      splash: dom.screenSplash,
      select: dom.screenSelect,
      prepare: dom.screenPrepare,
      game: dom.screenGame,
      settings: dom.screenSettings
    };
    Object.keys(map).forEach(function (key) {
      map[key].classList.toggle("hidden", key !== name);
    });
    state.screen = name;
  }

  function showOverlay(el) { el.classList.remove("hidden"); }
  function hideOverlay(el) { el.classList.add("hidden"); }

  function gotoSelect() {
    showScreen("select");
    renderSongList();
  }

  function gotoSettings(from) {
    state.settingsFrom = from || state.screen;
    showScreen("settings");
  }

  function backFromSettings() {
    if (state.settingsFrom === "select") gotoSelect();
    else showScreen("splash");
  }

  /* ---------- 棋盘 ---------- */
  function buildBoard() {
    dom.lanes.innerHTML = "";
    dom.pits.innerHTML = "";
    dom.keys.innerHTML = "";
    state.laneEls = [];
    state.pitEls = [];
    state.keyEls = [];

    NOTES.forEach(function (note, index) {
      var col = document.createElement("div");
      col.className = "lane-col";
      col.dataset.lane = String(index);
      dom.lanes.appendChild(col);
      state.laneEls.push(col);

      var pit = document.createElement("div");
      pit.className = "pit";
      pit.dataset.lane = String(index);
      var cells = [];
      for (var k = 0; k < PIT_MAX; k++) {
        var cell = document.createElement("i");
        pit.appendChild(cell);
        cells.push(cell);
      }
      dom.pits.appendChild(pit);
      state.pitEls.push({ el: pit, cells: cells });

      var key = document.createElement("button");
      key.type = "button";
      key.className = "key";
      key.dataset.lane = String(index);
      key.style.setProperty("--c", note.color);
      key.setAttribute("aria-label", "第 " + (index + 1) + " 列音键");

      var arrow = document.createElement("span");
      arrow.className = "key-arrow";
      arrow.textContent = "▼";
      var sym = document.createElement("span");
      sym.className = "key-sym";
      sym.textContent = note.symbol;
      var dot = document.createElement("span");
      dot.className = "key-dot";

      key.appendChild(arrow);
      key.appendChild(sym);
      key.appendChild(dot);
      dom.keys.appendChild(key);
      state.keyEls.push(key);
    });

    state.layerEls = [];
    var lights = dom.layers.querySelectorAll("i");
    for (var i = 0; i < lights.length; i++) state.layerEls.push(lights[i]);
  }

  function measure() {
    state.laneH = dom.lanes.clientHeight || 260;
  }

  /* ---------- 谱面 ---------- */
  function pickLane(pos, lastBeat, rnd) {
    var bestGap = -1;
    var pool = [];
    for (var i = 0; i < LANES; i++) {
      var gap = pos - lastBeat[i];
      if (gap < MIN_GAP) continue;
      if (gap > bestGap) {
        bestGap = gap;
        pool = [i];
      } else if (gap === bestGap) {
        pool.push(i);
      }
    }
    if (!pool.length) return -1;
    return pool[Math.floor(rnd() * pool.length)];
  }

  function buildChart(song) {
    var beat = 60 / song.bpm;
    var notes = [];
    var lastBeat = [-999, -999, -999, -999];
    var bar = 0;
    var rnd = mulberry32(song.seed);

    song.sections.forEach(function (sec) {
      var slots = TIER_SLOTS[sec.tier];
      for (var b = 0; b < sec.bars; b++) {
        for (var s = 0; s < slots.length; s++) {
          var pos = bar * 4 + slots[s];
          var lane;
          if (notes.length < 3) {
            lane = notes.length;
          } else {
            lane = pickLane(pos, lastBeat, rnd);
          }
          if (lane < 0) continue;
          if (pos - lastBeat[lane] < MIN_GAP) continue;
          lastBeat[lane] = pos;
          notes.push({
            beat: pos,
            lane: lane,
            bar: bar,
            chord: CHORDS[bar % CHORDS.length]
          });
        }
        bar++;
      }
    });

    return {
      notes: notes,
      totalBeats: bar * 4,
      bars: bar,
      beat: beat
    };
  }

  /* ---------- HUD ---------- */
  function renderHud() {
    dom.score.textContent = state.score;
    dom.combo.textContent = state.combo;
  }

  function updateLayers() {
    var target = state.combo >= 32 ? 4 : state.combo >= 16 ? 3 : state.combo >= 8 ? 2 : 1;
    audio.layers = target;
    for (var i = 0; i < state.layerEls.length; i++) {
      state.layerEls[i].classList.toggle("on", i < target);
    }
  }

  function updatePit(lane) {
    var pit = state.pitEls[lane];
    if (!pit) return;
    var count = state.pit[lane];
    for (var i = 0; i < pit.cells.length; i++) {
      pit.cells[i].classList.toggle("on", i < count);
    }
    pit.el.classList.toggle("is-danger", count >= PIT_MAX - 1);
  }

  function clearPits() {
    state.pit = [0, 0, 0, 0];
    state.pitEls.forEach(function (pit, lane) {
      updatePit(lane);
      pit.el.classList.remove("is-danger");
    });
  }

  function pulseLine(strong) {
    var el = dom.hitLine;
    el.classList.remove("is-beat", "is-hit");
    void el.offsetWidth;
    el.classList.add(strong ? "is-hit" : "is-beat");
  }

  function flashKey(lane, cls) {
    var el = state.keyEls[lane];
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  function setGuide(lane) {
    if (state.guideLane === lane) return;
    state.guideLane = lane;
    state.keyEls.forEach(function (el, index) {
      el.classList.toggle("is-guide", index === lane);
    });
  }

  function clearGuide() {
    state.guideLane = -1;
    state.keyEls.forEach(function (el) { el.classList.remove("is-guide"); });
  }

  function vibrate(pattern) {
    if (!state.haptic) return;
    if (navigator.vibrate) {
      try { navigator.vibrate(pattern); } catch (err) { /* ignore */ }
    }
  }

  /* ---------- 特效 ---------- */
  function dropEl(el, delay) {
    setTimeout(function () {
      if (el && el.parentNode) el.parentNode.removeChild(el);
    }, delay);
  }

  function flyNotes(note, rect, perfect) {
    var color = NOTES[note.lane].color;
    var symbol = NOTES[note.lane].symbol;
    var cx = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
    var cy = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
    for (var i = 0; i < 5; i++) {
      var el = document.createElement("span");
      el.className = "fx-note";
      el.textContent = symbol;
      el.style.left = cx + (Math.random() * 40 - 20) + "px";
      el.style.top = cy + "px";
      el.style.color = color;
      el.style.setProperty("--dx", Math.round((Math.random() * 2 - 1) * 34) + "px");
      el.style.animationDelay = i * 20 + "ms";
      el.addEventListener("animationend", function () { this.remove(); });
      dom.fx.appendChild(el);
    }
    if (perfect) {
      var tag = document.createElement("span");
      tag.className = "fx-perfect";
      tag.textContent = "PERFECT";
      tag.style.left = cx + "px";
      tag.style.top = cy - 6 + "px";
      tag.addEventListener("animationend", function () { this.remove(); });
      dom.fx.appendChild(tag);
    }
  }

  /* ---------- 音符生命周期 ---------- */
  function spawnNote(note) {
    var el = document.createElement("div");
    el.className = "note";
    el.style.setProperty("--c", NOTES[note.lane].color);
    var sym = document.createElement("span");
    sym.textContent = NOTES[note.lane].symbol;
    el.appendChild(sym);
    el.style.visibility = "hidden";
    state.laneEls[note.lane].appendChild(el);
    note.el = el;
    note.h = el.offsetHeight || 48;
  }

  function pendingIndex(note) {
    var count = 0;
    for (var i = 0; i < state.notes.length; i++) {
      var other = state.notes[i];
      if (other === note || other.resolved || other.lane !== note.lane) continue;
      if (other.hitAt < note.hitAt) count++;
    }
    return Math.min(count, 2);
  }

  function paintNote(note, now) {
    if (!note.el) return;
    var laneH = state.laneH;
    var spawnAt = note.hitAt - TRAVEL_BEATS * state.beat;
    if (now < spawnAt) {
      note.el.style.visibility = "hidden";
      return;
    }
    note.el.style.visibility = "visible";
    var y;
    if (now < note.hitAt) {
      var p = (now - spawnAt) / (note.hitAt - spawnAt);
      y = -note.h + p * laneH;
    } else {
      y = laneH - note.h;
      if (!note.pending) {
        note.pending = true;
        note.el.classList.add("is-pending");
        pulseLine(false);
      }
      y -= pendingIndex(note) * note.h * 0.92;
    }
    note.el.style.top = y.toFixed(1) + "px";
  }

  function updateNotes(now) {
    while (state.nextNoteIdx < state.notes.length) {
      var upcoming = state.notes[state.nextNoteIdx];
      var spawnAt = upcoming.hitAt - TRAVEL_BEATS * state.beat;
      if (spawnAt > now + 0.12) break;
      spawnNote(upcoming);
      state.nextNoteIdx++;
    }

    for (var i = 0; i < state.notes.length; i++) {
      var note = state.notes[i];
      if (note.resolved) continue;
      paintNote(note, now);
      if (now > note.hitAt + STAY_BEATS * state.beat) {
        missNote(note);
        if (!state.playing) break;
      }
    }
  }

  function findHittable(lane, now) {
    var best = null;
    var limit = STAY_BEATS * state.beat;
    for (var i = 0; i < state.notes.length; i++) {
      var note = state.notes[i];
      if (note.resolved || note.lane !== lane) continue;
      if (now < note.hitAt - PERFECT_WINDOW) continue;
      if (now > note.hitAt + limit) continue;
      if (!best || note.hitAt < best.hitAt) best = note;
    }
    return best;
  }

  function removeNoteEl(note, delay) {
    if (note.el) dropEl(note.el, delay);
  }

  function resolveHit(note, perfect) {
    note.resolved = true;
    state.hits++;
    if (perfect) state.perfects++;
    state.score += perfect ? SCORE_PERFECT : SCORE_GOOD;
    state.combo++;
    if (state.combo > state.maxCombo) state.maxCombo = state.combo;

    var rect = note.el ? note.el.getBoundingClientRect() : null;
    audio.keyTone(laneFreq(note.chord, note.lane, 0), perfect);
    if (note.el) {
      note.el.classList.add("is-hit");
      removeNoteEl(note, 280);
    }
    flyNotes(note, rect, perfect);
    pulseLine(true);
    flashKey(note.lane, "is-bright");
    updateLayers();
    renderHud();
    vibrate(perfect ? 12 : 6);
  }

  function missNote(note) {
    if (note.resolved) return;
    note.resolved = true;
    state.misses++;
    state.combo = 0;
    updateLayers();
    renderHud();

    audio.missTone();
    if (note.el) {
      note.el.classList.add("is-miss");
      removeNoteEl(note, 460);
    }
    state.pit[note.lane] = Math.min(PIT_MAX, state.pit[note.lane] + 1);
    updatePit(note.lane);
    vibrate(24);

    if (state.pit[note.lane] >= PIT_MAX) fail(note.lane);
  }

  /* ---------- 输入 ---------- */
  function tapLane(lane) {
    if (!state.playing || state.paused) return;
    var el = state.keyEls[lane];
    if (el) {
      el.classList.add("is-down");
      setTimeout(function () { el.classList.remove("is-down"); }, 90);
    }
    var now = audio.now();
    var note = findHittable(lane, now);
    if (!note) {
      var chord = CHORDS[Math.floor((now - state.startAt) / (state.beat * 4)) % CHORDS.length];
      audio.dullTone(laneFreq(chord, lane, 0));
      flashKey(lane, "is-dull");
      return;
    }
    resolveHit(note, Math.abs(now - note.hitAt) <= PERFECT_WINDOW);
  }

  function bindInput() {
    state.keyEls.forEach(function (btn, index) {
      btn.addEventListener("pointerdown", function (e) {
        e.preventDefault();
        audio.resume();
        tapLane(index);
      });
      btn.addEventListener("contextmenu", function (e) { e.preventDefault(); });
    });

    var keymap = { a: 0, s: 1, d: 2, f: 3, "1": 0, "2": 1, "3": 2, "4": 3 };
    window.addEventListener("keydown", function (e) {
      if (e.repeat) return;
      if (e.key === "Escape") {
        if (state.playing && !state.paused) pauseGame();
        return;
      }
      var lane = keymap[e.key.toLowerCase()];
      if (lane === undefined) return;
      e.preventDefault();
      audio.resume();
      tapLane(lane);
    });
  }

  /* ---------- 音乐调度 ---------- */
  function playBeat(b, t) {
    var beat = state.beat;
    var bar = Math.floor(b / 4);
    var inBar = b % 4;
    var chord = CHORDS[bar % CHORDS.length];
    var layers = audio.layers;

    if (inBar === 0 || inBar === 2) audio.kick(t);
    if (inBar === 1 || inBar === 3) audio.snare(t);
    audio.hat(t, false);
    audio.hat(t + beat * 0.5, false);

    if (layers >= 2 && (inBar === 0 || inBar === 2)) {
      audio.bass(laneFreq(chord, 0, -1), t, beat * 1.7);
    }
    if (layers >= 3 && inBar === 0) {
      audio.pad([
        laneFreq(chord, 0, 1),
        laneFreq(chord, 1, 1),
        laneFreq(chord, 2, 1)
      ], t, beat * 3.9);
    }
    if (layers >= 4) {
      var lane = ((b * 2) % 4 + 4) % 4;
      audio.lead(laneFreq(chord, lane, 2), t, beat * 0.42);
      audio.lead(laneFreq(chord, (lane + 1) % 4, 2), t + beat * 0.5, beat * 0.42);
    }
  }

  function scheduleMusic(now) {
    var horizon = now + 0.2;
    var beat = state.beat;
    while (state.nextMusicBeat < state.totalBeats) {
      var b = state.nextMusicBeat;
      var t = state.startAt + b * beat;
      if (t > horizon) break;
      if (b < 0) {
        audio.click(t, b === -1);
      } else {
        playBeat(b, t);
      }
      state.nextMusicBeat++;
    }
  }

  function updateGuide(now) {
    if (state.leadInDone) return;
    var beat = state.beat;
    var leadStart = state.startAt - LEAD_IN_BEATS * beat;
    var t = now - leadStart;
    if (t < 0) {
      clearGuide();
      return;
    }
    var step = Math.floor(t / beat);
    if (step >= LEAD_IN_BEATS) {
      clearGuide();
      state.leadInDone = true;
      return;
    }
    setGuide(step % LANES);
  }

  function updateProgress(now) {
    var p = state.duration > 0 ? (now - state.startAt) / state.duration : 0;
    dom.progressBar.style.width = clamp(p * 100, 0, 100).toFixed(2) + "%";
  }

  /* ---------- 主循环 ---------- */
  function loop() {
    requestAnimationFrame(loop);
    if (!state.playing || state.paused) return;
    var now = audio.now();
    scheduleMusic(now);
    updateNotes(now);
    updateProgress(now);
    updateGuide(now);
    if (!state.ended && now >= state.endAt) finish();
  }

  /* ---------- 流程 ---------- */
  function clearBoard() {
    for (var i = 0; i < state.notes.length; i++) {
      var el = state.notes[i].el;
      if (el && el.parentNode) el.parentNode.removeChild(el);
    }
    state.notes = [];
    state.nextNoteIdx = 0;
    var leftovers = dom.lanes.querySelectorAll(".note");
    for (var k = 0; k < leftovers.length; k++) leftovers[k].remove();
    state.keyEls.forEach(function (el) {
      el.classList.remove("is-guide", "is-down", "is-bright", "is-dull");
    });
    clearGuide();
    clearPits();
    dom.progressBar.style.width = "0%";
  }

  function startSong(song) {
    audio.ensure();
    audio.resume();

    state.song = song;
    state.playing = true;
    state.paused = false;
    state.ended = false;
    state.score = 0;
    state.combo = 0;
    state.maxCombo = 0;
    state.hits = 0;
    state.misses = 0;
    state.perfects = 0;
    state.leadInDone = false;
    state.guideLane = -1;
    audio.layers = 1;

    clearBoard();
    hideOverlay(dom.pauseOverlay);
    hideOverlay(dom.failOverlay);
    hideOverlay(dom.resultOverlay);
    showScreen("game");
    measure();

    var chart = buildChart(song);
    state.beat = chart.beat;
    state.totalBeats = chart.totalBeats;
    state.duration = chart.totalBeats * chart.beat;
    state.startAt = audio.now() + LEAD_IN_BEATS * chart.beat + 0.45;
    state.endAt = state.startAt + state.duration + STAY_BEATS * chart.beat + 0.3;
    state.nextMusicBeat = -LEAD_IN_BEATS;
    state.nextNoteIdx = 0;

    state.notes = chart.notes.map(function (n) {
      return {
        beat: n.beat,
        lane: n.lane,
        bar: n.bar,
        chord: n.chord,
        hitAt: state.startAt + n.beat * chart.beat,
        el: null,
        h: 0,
        resolved: false,
        pending: false
      };
    });

    renderHud();
    updateLayers();
    updateProgress(0);
  }

  function pauseGame() {
    if (!state.playing || state.paused) return;
    state.paused = true;
    audio.suspend();
    showOverlay(dom.pauseOverlay);
  }

  function resumeGame() {
    if (!state.playing || !state.paused) return;
    state.paused = false;
    hideOverlay(dom.pauseOverlay);
    audio.resume();
  }

  function stopGame() {
    state.playing = false;
    state.paused = false;
    state.ended = true;
    audio.layers = 1;
    clearBoard();
    hideOverlay(dom.pauseOverlay);
    hideOverlay(dom.failOverlay);
    hideOverlay(dom.resultOverlay);
    audio.resume();
    renderHud();
  }

  function fail(lane) {
    if (!state.playing) return;
    state.playing = false;
    state.paused = false;
    state.ended = true;
    audio.failTone();
    vibrate([0, 40, 70, 50]);
    dom.failHint.textContent = "第 " + (lane + 1) + " 列堆满了";
    dom.app.classList.remove("is-shake");
    void dom.app.offsetWidth;
    dom.app.classList.add("is-shake");
    setTimeout(function () {
      if (state.ended && state.song) showOverlay(dom.failOverlay);
    }, 280);
  }

  function finish() {
    if (state.ended) return;
    state.ended = true;
    state.playing = false;
    audio.layers = 1;
    updateLayers();
    audio.uiTone(true);
    showResult();
  }

  function showResult() {
    var total = state.hits + state.misses;
    var acc = total > 0 ? state.hits / total : 0;
    var rating = acc >= 0.95 ? "S" : acc >= 0.85 ? "A" : acc >= 0.7 ? "B" : "C";

    dom.rating.className = "rating rating--" + rating;
    dom.rating.textContent = rating;
    dom.resultSong.textContent = state.song.title;
    dom.resScore.textContent = state.score;
    dom.resCombo.textContent = state.maxCombo;
    dom.resAcc.textContent = Math.round(acc * 100) + "%";

    var key = bestKey(state.song);
    var best = readNumber(key);
    var isNew = state.score > best;
    if (isNew) {
      best = state.score;
      writeNumber(key, best);
    }
    dom.resBest.textContent = "最高分 " + best;
    dom.resNewBest.classList.toggle("hidden", !isNew);

    showOverlay(dom.resultOverlay);
  }

  /* ---------- 选曲 / 准备 / 设置 ---------- */
  function renderSongList() {
    dom.songList.innerHTML = "";
    SONGS.forEach(function (song) {
      var card = document.createElement("button");
      card.type = "button";
      card.className = "song-card";
      card.style.setProperty("--accent", song.accent);

      var head = document.createElement("div");
      head.className = "song-head";
      var title = document.createElement("span");
      title.className = "song-title";
      title.textContent = song.title;
      var pill = document.createElement("span");
      pill.className = "song-pill";
      pill.textContent = song.difficulty;
      head.appendChild(title);
      head.appendChild(pill);

      var meta = document.createElement("p");
      meta.className = "song-meta";
      meta.textContent = song.bpm + " BPM · " + song.duration + " 秒 · " + song.bars + " 小节";

      var best = document.createElement("p");
      best.className = "song-best";
      best.textContent = "最高分 ";
      var bestNum = document.createElement("b");
      bestNum.textContent = String(readNumber(bestKey(song)));
      best.appendChild(bestNum);

      card.appendChild(head);
      card.appendChild(meta);
      card.appendChild(best);
      card.addEventListener("click", function () {
        audio.ensure();
        audio.resume();
        audio.uiTone(true);
        selectSong(song);
      });
      dom.songList.appendChild(card);
    });
  }

  function selectSong(song) {
    state.song = song;
    dom.prepTitle.textContent = song.title;
    dom.prepMeta.textContent = song.bpm + " BPM · " + song.difficulty + " · " + song.duration + " 秒";
    dom.prepBest.textContent = "最高分 " + readNumber(bestKey(song));
    showScreen("prepare");
  }

  function updateSettingsUi() {
    dom.setMute.setAttribute("aria-pressed", audio.muted ? "false" : "true");
    dom.setHaptic.setAttribute("aria-pressed", state.haptic ? "true" : "false");
  }

  function bindUi() {
    dom.splashStart.addEventListener("click", function () {
      audio.ensure();
      audio.resume();
      audio.uiTone(true);
      gotoSelect();
    });

    dom.splashSettings.addEventListener("click", function () {
      audio.ensure();
      audio.resume();
      gotoSettings("splash");
    });

    document.querySelectorAll("[data-back]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        audio.uiTone(false);
        var to = btn.getAttribute("data-back");
        if (to === "settings") gotoSettings("select");
        else if (to === "select") gotoSelect();
        else showScreen("splash");
      });
    });

    dom.settingsBack.addEventListener("click", function () {
      audio.uiTone(false);
      backFromSettings();
    });

    dom.prepStart.addEventListener("click", function () {
      audio.ensure();
      audio.resume();
      audio.uiTone(true);
      startSong(state.song);
    });

    dom.pauseBtn.addEventListener("click", pauseGame);
    dom.resumeBtn.addEventListener("click", function () {
      audio.uiTone(false);
      resumeGame();
    });
    dom.restartBtn.addEventListener("click", function () {
      audio.uiTone(true);
      startSong(state.song);
    });
    dom.quitBtn.addEventListener("click", function () {
      audio.uiTone(false);
      stopGame();
      gotoSelect();
    });

    dom.failRetry.addEventListener("click", function () {
      audio.resume();
      audio.uiTone(true);
      startSong(state.song);
    });
    dom.failQuit.addEventListener("click", function () {
      audio.uiTone(false);
      stopGame();
      gotoSelect();
    });

    dom.resRetry.addEventListener("click", function () {
      audio.resume();
      audio.uiTone(true);
      startSong(state.song);
    });
    dom.resChoose.addEventListener("click", function () {
      audio.uiTone(false);
      stopGame();
      gotoSelect();
    });

    dom.setMute.addEventListener("click", function () {
      audio.ensure();
      audio.resume();
      var muted = audio.setMuted(!audio.muted);
      updateSettingsUi();
      if (!muted) audio.uiTone(true);
    });

    dom.setHaptic.addEventListener("click", function () {
      state.haptic = !state.haptic;
      writeFlag(HAPTIC_KEY, state.haptic);
      updateSettingsUi();
      vibrate(12);
    });

    dom.clearBest.addEventListener("click", function () {
      SONGS.forEach(function (song) {
        try { localStorage.removeItem(bestKey(song)); } catch (err) { /* ignore */ }
      });
      audio.uiTone(false);
      vibrate(20);
    });

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) {
        if (state.playing && !state.paused) pauseGame();
      }
    });

    window.addEventListener("resize", measure);
  }

  function init() {
    buildBoard();
    bindInput();
    bindUi();
    updateSettingsUi();
    renderSongList();
    renderHud();
    updateLayers();
    showScreen("splash");
    measure();
    requestAnimationFrame(loop);
  }

  init();
  window.__rhythmpop = state;
  window.__rhythmpopAudio = audio;
})();

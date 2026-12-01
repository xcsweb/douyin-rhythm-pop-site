(function () {
  "use strict";

  /* ===================== 设计空间 ===================== */
  var W = 390, H = 844, WATER = 664, KEY_H = 104;
  var LANES = [48.75, 146.25, 243.75, 341.25];

  var PRESETS = {
    neon: {
      key: "neon", name: "霓虹夜雨",
      bg: [5, 7, 14], bg2: [8, 12, 26], deep: [8, 18, 34], water: [10, 58, 74],
      c1: [76, 215, 246], c2: [255, 79, 216], c3: [184, 255, 61], c4: [155, 140, 255],
      warm: [255, 200, 87], glow: [120, 235, 255], style: "rain"
    },
    deep: {
      key: "deep", name: "深海底光",
      bg: [2, 8, 12], bg2: [4, 20, 26], deep: [4, 26, 34], water: [6, 52, 58],
      c1: [53, 224, 208], c2: [46, 123, 255], c3: [102, 255, 194], c4: [138, 124, 255],
      warm: [111, 255, 224], glow: [140, 255, 236], style: "plankton"
    },
    magma: {
      key: "magma", name: "赤色岩浆",
      bg: [12, 4, 4], bg2: [28, 8, 6], deep: [38, 10, 8], water: [72, 20, 10],
      c1: [255, 122, 47], c2: [255, 59, 59], c3: [255, 200, 87], c4: [255, 92, 122],
      warm: [255, 208, 138], glow: [255, 150, 80], style: "ember"
    }
  };

  function rgb(c) { return "rgb(" + (c[0] | 0) + "," + (c[1] | 0) + "," + (c[2] | 0) + ")"; }
  function rgba(c, a) { return "rgba(" + (c[0] | 0) + "," + (c[1] | 0) + "," + (c[2] | 0) + "," + a + ")"; }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function mixc(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function clonep(p) {
    var o = {};
    for (var k in p) o[k] = Array.isArray(p[k]) ? p[k].slice() : p[k];
    return o;
  }

  var palette = clonep(PRESETS.neon);
  var target = clonep(PRESETS.neon);

  /* ===================== 画布 ===================== */
  var canvas = null, ctx = null, wrap = null, uiEl = null;
  var cssW = 390, cssH = 844, dpr = 1, scale = 1, ox = 0, oy = 0;
  var isMobile = matchMedia("(max-width: 720px)").matches || navigator.maxTouchPoints > 1;
  var dprCap = isMobile ? 1.0 : 2;
  var quality = 1;
  var glowSprite = null;

  /* ===================== 运行时状态 ===================== */
  var particles = [], splashes = [], rings = [];
  var keyFlash = [0, 0, 0, 0], pitPulse = [0, 0, 0, 0];
  var flash = 0, camPulse = 0, shake = 0, waveLag = 0;
  var tAnim = 0, lowV = 0, spawnAcc = 0;
  var bpm = 100, songT = 0, playing = false, paused = false;
  var notes = [], pits = [0, 0, 0, 0], showKeys = false;

  function maxParticles() { return Math.round((isMobile ? 110 : 260) * quality); }

  function makeGlow() {
    glowSprite = document.createElement("canvas");
    glowSprite.width = glowSprite.height = 128;
    var g = glowSprite.getContext("2d");
    var rg = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    rg.addColorStop(0, "rgba(255,255,255,.95)");
    rg.addColorStop(0.35, "rgba(255,255,255,.42)");
    rg.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = rg;
    g.fillRect(0, 0, 128, 128);
  }

  function resize() {
    if (!canvas || !wrap) return;
    var r = wrap.getBoundingClientRect();
    cssW = Math.max(1, r.width);
    cssH = Math.max(1, r.height);
    dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    scale = Math.min(cssW / W, cssH / H);
    ox = (cssW - W * scale) / 2;
    oy = (cssH - H * scale) / 2;
    if (uiEl) uiEl.style.transform = "translate(" + ox + "px," + oy + "px) scale(" + scale + ")";
  }

  /* ===================== 粒子 ===================== */
  function laneColor(i) { return [palette.c1, palette.c2, palette.c3, palette.c4][i % 4]; }

  function spawnAmbient() {
    if (particles.length >= maxParticles()) return;
    var style = palette.style;
    var lane = (Math.random() * 4) | 0;
    var col = Math.random() < 0.55 ? laneColor(lane) : palette.glow;
    var p;
    if (style === "rain") {
      p = { x: Math.random() * W, y: -10 + Math.random() * WATER, vx: (Math.random() - 0.5) * 26, vy: 130 + Math.random() * 180, life: 1.1 + Math.random() * 1.6, size: 0.8 + Math.random() * 1.2, kind: "streak", layer: "ambient", col: col };
    } else if (style === "plankton") {
      p = { x: Math.random() * W, y: Math.random() * WATER, vx: (Math.random() - 0.5) * 9, vy: -5 - Math.random() * 15, life: 3 + Math.random() * 4, size: 0.9 + Math.random() * 1.8, kind: "dot", layer: "ambient", col: col };
    } else {
      p = { x: Math.random() * W, y: WATER * (0.18 + Math.random() * 0.82), vx: (Math.random() - 0.5) * 16, vy: -20 - Math.random() * 46, life: 1.4 + Math.random() * 2.2, size: 0.8 + Math.random() * 1.5, kind: "ember", layer: "ambient", col: col };
    }
    p.max = p.life;
    particles.push(p);
  }

  function addSplashParticles(x, lane, big) {
    var n = Math.round((big ? 18 : 10) * quality);
    var cap = maxParticles() + 48;
    for (var i = 0; i < n && particles.length < cap; i++) {
      var a = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
      var sp = (big ? 130 : 85) + Math.random() * (big ? 200 : 130);
      var p = {
        x: x + (Math.random() - 0.5) * 26, y: WATER - 2,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 0.35 + Math.random() * 0.55, size: 1 + Math.random() * 2.1,
        kind: "drop", layer: "fx",
        col: Math.random() < 0.55 ? laneColor(lane) : palette.warm
      };
      p.max = p.life;
      particles.push(p);
    }
  }

  function updateParticles(dt) {
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === "drop") { p.vy += 520 * dt; p.vx *= 0.992; }
      else if (p.kind === "ember") { p.vy += 12 * dt; p.x += Math.sin(p.y * 0.03 + p.life * 4) * 8 * dt; }
      else if (p.kind === "plankton") { p.x += Math.sin(p.y * 0.02 + p.life) * 6 * dt; }
      if (p.y < -60 || p.y > H + 60 || p.x < -50 || p.x > W + 50) particles.splice(i, 1);
    }
  }

  function drawParticles(layer) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      if (p.layer !== layer) continue;
      var a = clamp(p.life / p.max, 0, 1);
      var alpha = p.kind === "streak" ? a * 0.34 : (p.kind === "drop" ? a * 0.9 : a * 0.5);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = rgb(p.col);
      ctx.strokeStyle = rgb(p.col);
      if (p.kind === "streak") {
        ctx.lineWidth = p.size;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.028, p.y - p.vy * 0.028);
        ctx.stroke();
      } else if (p.kind === "ember") {
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = alpha * 0.35;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.02, p.y - p.vy * 0.03); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }

  /* ===================== 背景与水流 ===================== */
  function drawBackground(t, low) {
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, rgb(palette.bg));
    bg.addColorStop(0.48, rgb(palette.bg2));
    bg.addColorStop(0.78, rgb(palette.deep));
    bg.addColorStop(1, rgb(palette.bg));
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    var top = ctx.createRadialGradient(W * 0.5, 120, 0, W * 0.5, 120, 330);
    top.addColorStop(0, rgba(palette.c1, 0.10 + low * 0.10));
    top.addColorStop(0.55, rgba(palette.c4, 0.045));
    top.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = top;
    ctx.fillRect(0, 0, W, 520);

    var bottom = ctx.createRadialGradient(W * 0.5, WATER, 10, W * 0.5, WATER, 300);
    bottom.addColorStop(0, rgba(palette.water, 0.32 + low * 0.10));
    bottom.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = bottom;
    ctx.fillRect(0, 300, W, 440);
  }

  function drawRiver(t, low) {
    var top = 86, bottom = WATER;
    var base = ctx.createLinearGradient(0, top, 0, bottom);
    base.addColorStop(0, rgba(palette.deep, 0));
    base.addColorStop(0.25, rgba(palette.deep, 0.42));
    base.addColorStop(0.72, rgba(palette.water, 0.52));
    base.addColorStop(1, rgba(palette.water, 0.82));
    ctx.fillStyle = base;
    ctx.fillRect(0, top, W, bottom - top);

    for (var l = 0; l < 4; l++) {
      var cx = LANES[l];
      var col = laneColor(l);
      var band = ctx.createLinearGradient(cx - 38, 0, cx + 38, 0);
      band.addColorStop(0, rgba(col, 0));
      band.addColorStop(0.5, rgba(col, 0.075 + low * 0.018));
      band.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = band;
      ctx.fillRect(cx - 38, top, 76, bottom - top);

      for (var k = 0; k < 2; k++) {
        ctx.beginPath();
        for (var y = top; y <= bottom; y += 14) {
          var wob = Math.sin(y * (0.019 + k * 0.003) + t * (1.5 + k * 0.5) + l * 1.7 + k * 2.3) * (5 + k * 3);
          var x = cx + wob;
          if (y === top) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = rgba(col, 0.10 + k * 0.04);
        ctx.lineWidth = 1 + k * 0.4;
        if (k === 1) { ctx.setLineDash([16, 30]); ctx.lineDashOffset = -t * 38; }
        else ctx.setLineDash([]);
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (var i = 0; i < 5; i++) {
      var yy0 = 170 + i * 92 + Math.sin(t * 0.8 + i) * 8;
      ctx.beginPath();
      for (var xx = 0; xx <= W; xx += 10) {
        var yv = yy0 + Math.sin(xx * 0.032 + t * 1.1 + i * 1.3) * 3;
        if (xx === 0) ctx.moveTo(xx, yv); else ctx.lineTo(xx, yv);
      }
      ctx.strokeStyle = rgba(palette.glow, 0.035 + (i % 2) * 0.012);
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();

    var left = ctx.createLinearGradient(0, 0, 70, 0);
    left.addColorStop(0, "rgba(0,0,0,.42)");
    left.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = left; ctx.fillRect(0, top, 70, bottom - top);
    var right = ctx.createLinearGradient(W - 70, 0, W, 0);
    right.addColorStop(0, "rgba(0,0,0,0)");
    right.addColorStop(1, "rgba(0,0,0,.42)");
    ctx.fillStyle = right; ctx.fillRect(W - 70, top, 70, bottom - top);
  }

  /* ===================== 音符 ===================== */
  function drawNotes() {
    for (var i = 0; i < notes.length; i++) {
      var n = notes[i];
      var p = n.p;
      if (p < -0.08 || p > 1.3) continue;
      var col = laneColor(n.lane);
      var x = LANES[n.lane] + Math.sin(p * 7 + n.lane * 1.7) * 1.8;
      var yc = -16 + (WATER + 16) * p;
      var alpha = clamp(yc / 92, 0, 1);
      if (p > 1) alpha *= clamp(1 - (p - 1) / 0.3, 0, 1);
      if (alpha <= 0.01) continue;

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.5 * alpha;
      ctx.drawImage(glowSprite, x - 52, yc - 52, 104, 104);
      ctx.restore();

      ctx.save();
      ctx.translate(x, yc);
      ctx.rotate(Math.sin(p * 8 + n.lane) * 0.05);
      var body = ctx.createLinearGradient(0, -16, 0, 16);
      body.addColorStop(0, rgba([255, 255, 255], 0.94 * alpha));
      body.addColorStop(0.34, rgba(col, 0.98 * alpha));
      body.addColorStop(1, rgba(col, 0.8 * alpha));
      ctx.fillStyle = body;
      roundRect(-32, -16, 64, 32, 16);
      ctx.fill();
      ctx.strokeStyle = rgba([255, 255, 255], 0.5 * alpha);
      ctx.lineWidth = 1;
      roundRect(-32, -16, 64, 32, 16);
      ctx.stroke();
      ctx.fillStyle = rgba([255, 255, 255], 0.5 * alpha);
      roundRect(-22, -11, 44, 4, 2);
      ctx.fill();
      if (n.accent) {
        ctx.fillStyle = rgba([255, 255, 255], 0.75 * alpha);
        ctx.beginPath();
        ctx.arc(0, 6, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /* ===================== 键面与坑位 ===================== */
  var GLYPHS = ["♪", "♫", "♬", "♩"];

  function drawKeys() {
    for (var l = 0; l < 4; l++) {
      var cx = LANES[l];
      var col = laneColor(l);
      var x = cx - 44, top = WATER + 2, w = 88, h = KEY_H - 4;
      var f = keyFlash[l];
      var pp = pitPulse[l];

      var g = ctx.createLinearGradient(0, WATER, 0, WATER + KEY_H);
      g.addColorStop(0, rgba(col, 0.14 + 0.26 * f + 0.12 * pp));
      g.addColorStop(0.45, rgba(col, 0.05 + 0.1 * f));
      g.addColorStop(1, rgba(col, 0.015));
      ctx.fillStyle = g;
      roundRect(x, top, w, h, 16);
      ctx.fill();
      ctx.strokeStyle = rgba(col, 0.16 + 0.4 * f + 0.2 * pp);
      ctx.lineWidth = 1;
      roundRect(x, top, w, h, 16);
      ctx.stroke();

      ctx.fillStyle = rgba(col, 0.35 + 0.5 * f);
      roundRect(x + 12, WATER + 1, w - 24, 2, 1);
      ctx.fill();

      ctx.save();
      ctx.globalAlpha = 0.26 + f * 0.5;
      ctx.fillStyle = rgba(col, 1);
      ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(GLYPHS[l], cx, WATER + 17);
      ctx.restore();

      for (var k = 0; k < 5; k++) {
        var filled = (4 - k) < pits[l];
        var sy = WATER + 30 + k * 14;
        ctx.fillStyle = filled
          ? rgba(col, 0.5 + 0.2 * pp)
          : "rgba(255,255,255,.055)";
        roundRect(cx - 26, sy, 52, 9, 4.5);
        ctx.fill();
        if (filled) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha = 0.5;
          ctx.fillStyle = rgba(col, 1);
          roundRect(cx - 26, sy + 3, 52, 3, 1.5);
          ctx.fill();
          ctx.restore();
        }
      }

      if (f > 0.02) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = f * 0.55;
        ctx.strokeStyle = rgba([235, 255, 255], 0.9);
        ctx.lineWidth = 1.4;
        var rx = 26 + (1 - f) * 42;
        ctx.beginPath();
        ctx.ellipse(cx, WATER + 1, rx, rx * 0.2, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  function roundRect(x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawWaterline(t, low) {
    ctx.save();

    ctx.globalCompositeOperation = "lighter";
    var hg = ctx.createLinearGradient(0, 0, W, 0);
    hg.addColorStop(0, rgba(palette.c1, 0));
    hg.addColorStop(0.22, rgba(palette.c1, 0.55));
    hg.addColorStop(0.5, rgba(palette.c3, 0.95));
    hg.addColorStop(0.78, rgba(palette.c2, 0.6));
    hg.addColorStop(1, rgba(palette.c2, 0));
    ctx.fillStyle = hg;
    ctx.globalAlpha = 0.10 + low * 0.05;
    ctx.fillRect(4, WATER - 16, W - 8, 32);
    ctx.globalAlpha = 0.26 + low * 0.08;
    ctx.fillRect(8, WATER - 5, W - 16, 10);
    ctx.globalAlpha = 0.95;
    ctx.fillRect(10, WATER - 1.2, W - 20, 2.6);

    ctx.beginPath();
    for (var x = 0; x <= W; x += 4) {
      var y = WATER + Math.sin(x * 0.045 + t * 2.8) * 1.6;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = rgba([240, 255, 255], 0.75);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    var topGlow = ctx.createLinearGradient(0, WATER - 52, 0, WATER);
    topGlow.addColorStop(0, rgba(palette.glow, 0));
    topGlow.addColorStop(1, rgba(palette.glow, 0.07 + low * 0.04));
    ctx.fillStyle = topGlow;
    ctx.fillRect(0, WATER - 52, W, 52);
  }

  /* ===================== 水花与涟漪 ===================== */
  function addSplash(x, lane, big) {
    splashes.push({ x: x, lane: lane, big: big, t: 0, dur: big ? 1.0 : 0.75 });
    waveLag = Math.max(waveLag, big ? 0.085 : 0.055);
    camPulse = Math.max(camPulse, big ? 1.0 : 0.58);
    flash = Math.max(flash, big ? 0.22 : 0.09);
    addSplashParticles(x, lane, big);
  }

  function addMissRing(lane) {
    rings.push({ lane: lane, t: 0, dur: 0.7 });
    pitPulse[lane] = 1;
    shake = Math.max(shake, 0.18);
  }

  function updateSplashes(dt) {
    for (var i = splashes.length - 1; i >= 0; i--) {
      splashes[i].t += dt;
      if (splashes[i].t > splashes[i].dur) splashes.splice(i, 1);
    }
    for (var j = rings.length - 1; j >= 0; j--) {
      rings[j].t += dt;
      if (rings[j].t > rings[j].dur) rings.splice(j, 1);
    }
  }

  function drawSplashes() {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (var i = 0; i < splashes.length; i++) {
      var s = splashes[i];
      var p = clamp(s.t / s.dur, 0, 1);
      var a = (1 - p) * (1 - p);
      var col = laneColor(s.lane);
      var sc = s.big ? 1.2 : 0.82;
      ctx.strokeStyle = rgba([235, 255, 255], 0.7 * a);
      ctx.lineWidth = 1.4;
      for (var k = 0; k < 5; k++) {
        var ang = -Math.PI / 2 + (k - 2) * 0.36;
        var len = (18 + p * 46) * sc;
        ctx.beginPath();
        ctx.moveTo(s.x + Math.cos(ang) * 5, WATER - 1);
        ctx.quadraticCurveTo(
          s.x + Math.cos(ang) * len * 0.55, WATER - len * 0.9,
          s.x + Math.cos(ang) * len, WATER - len * 0.65
        );
        ctx.stroke();
      }
      for (var q = 0; q < 3; q++) {
        var rp = clamp(p - q * 0.12, 0, 1);
        if (rp <= 0) continue;
        var rx = (14 + rp * 92) * sc;
        var ry = rx * 0.24;
        ctx.strokeStyle = rgba(q === 0 ? [235, 255, 255] : col, (0.55 - q * 0.14) * (1 - rp));
        ctx.lineWidth = 1.4 - q * 0.3;
        ctx.beginPath();
        ctx.ellipse(s.x, WATER + 1, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      var g = ctx.createRadialGradient(s.x, WATER, 0, s.x, WATER, 38 * sc);
      g.addColorStop(0, rgba([255, 255, 255], 0.55 * a));
      g.addColorStop(0.4, rgba(col, 0.35 * a));
      g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(s.x, WATER, 40 * sc, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawRings() {
    ctx.save();
    for (var i = 0; i < rings.length; i++) {
      var r = rings[i];
      var p = clamp(r.t / r.dur, 0, 1);
      var a = (1 - p) * (1 - p);
      var col = laneColor(r.lane);
      ctx.strokeStyle = rgba(col, 0.55 * a);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(LANES[r.lane], WATER + 1, 18 + p * 62, (18 + p * 62) * 0.22, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = rgba([0, 0, 0], 0.18 * a);
      ctx.beginPath();
      ctx.ellipse(LANES[r.lane], WATER + 6, 20 + p * 20, (20 + p * 20) * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /* ===================== 主渲染 ===================== */
  var EMPTY = [];

  function frame(dt, opts) {
    if (!ctx) return;
    if (!(dt > 0)) dt = 0.016;
    if (dt > 0.05) dt = 0.05;
    tAnim += dt;

    if (opts) {
      songT = opts.songT || 0;
      playing = !!opts.playing;
      paused = !!opts.paused;
      bpm = opts.bpm || bpm;
      notes = opts.notes || EMPTY;
      pits = opts.pits || pits;
      showKeys = !!opts.showKeys;
    }

    var beat = 60 / bpm;
    var frac = ((songT / beat) % 1 + 1) % 1;
    var targetLow = playing && !paused ? Math.exp(-frac * frac * 34) : 0.16;
    lowV += (targetLow - lowV) * (playing ? 0.4 : 0.05);

    for (var k = 0; k < 4; k++) {
      keyFlash[k] *= Math.exp(-dt * 9);
      pitPulse[k] *= Math.exp(-dt * 3.2);
      if (keyFlash[k] < 0.005) keyFlash[k] = 0;
      if (pitPulse[k] < 0.005) pitPulse[k] = 0;
    }
    camPulse *= Math.exp(-dt * 7.5);
    flash *= Math.exp(-dt * 9);
    shake *= Math.exp(-dt * 6);
    waveLag *= Math.exp(-dt * 10);
    if (waveLag < 0.0008) waveLag = 0;

    var calmKeys = ["bg", "bg2", "deep", "water", "c1", "c2", "c3", "c4", "warm", "glow"];
    for (var i = 0; i < calmKeys.length; i++) {
      var kk = calmKeys[i];
      if (Array.isArray(palette[kk])) palette[kk] = mixc(palette[kk], target[kk], 0.07);
    }

    var rate = (palette.style === "rain" ? 30 : palette.style === "plankton" ? 14 : 22) * (0.55 + lowV * 0.8);
    spawnAcc += rate * dt * quality;
    var guard = 0;
    while (spawnAcc >= 1 && guard++ < 8) { spawnAmbient(); spawnAcc -= 1; }
    if (spawnAcc > 4) spawnAcc = 4;

    var sdt = dt * (waveLag > 0.025 ? 0.24 : 1);
    updateParticles(sdt);
    updateSplashes(sdt);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.fillStyle = rgb(palette.bg);
    ctx.fillRect(0, 0, cssW, cssH);

    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    var camScale = 1 + camPulse * 0.02 + lowV * 0.006;
    var sx = shake > 0.01 ? (Math.random() - 0.5) * shake * 9 : 0;
    var sy = shake > 0.01 ? (Math.random() - 0.5) * shake * 9 : 0;
    ctx.translate(W / 2 + sx, H / 2 + sy);
    ctx.scale(camScale, camScale);
    ctx.translate(-W / 2, -H / 2 - camPulse * 1.6);
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.clip();

    var tW = tAnim - waveLag;
    var renderLow = playing && !paused ? lowV : 0.3 + 0.12 * Math.sin(tAnim * 1.2);
    drawBackground(tW, renderLow);
    drawRiver(tW, renderLow);
    drawParticles("ambient");
    drawNotes();
    drawWaterline(tW, renderLow);
    if (showKeys) drawKeys();
    drawSplashes();
    drawRings();
    drawParticles("fx");

    var bf = ctx.createLinearGradient(0, 760, 0, H);
    bf.addColorStop(0, "rgba(0,0,0,0)");
    bf.addColorStop(1, "rgba(0,0,0,.55)");
    ctx.fillStyle = bf;
    ctx.fillRect(0, 760, W, H - 760);
    ctx.restore();

    if (flash > 0.004) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = rgba(palette.warm, flash * 0.12);
      ctx.fillRect(0, 0, cssW, cssH);
    }
  }

  /* ===================== 对外接口 ===================== */
  window.Renderer = {
    init: function (cv, wp, ui) {
      canvas = cv;
      ctx = cv.getContext("2d", { alpha: false });
      wrap = wp;
      uiEl = ui || null;
      makeGlow();
      resize();
      window.addEventListener("resize", resize, { passive: true });
    },
    resize: resize,
    toDesign: function (cx, cy) {
      var r = canvas.getBoundingClientRect();
      return { x: (cx - r.left - ox) / scale, y: (cy - r.top - oy) / scale };
    },
    preset: function (key) { if (PRESETS[key]) target = clonep(PRESETS[key]); },
    snap: function (key) {
      if (!PRESETS[key]) return;
      target = clonep(PRESETS[key]);
      palette = clonep(PRESETS[key]);
    },
    frame: frame,
    hit: function (lane, q) { addSplash(LANES[lane], lane, q >= 3); keyFlash[lane] = 1; },
    press: function (lane) { keyFlash[lane] = 1; },
    miss: function (lane) { addMissRing(lane); },
    fail: function (lane) { shake = 1; flash = 0.55; addSplash(LANES[lane], lane, true); },
    reset: function () {
      particles.length = 0;
      splashes.length = 0;
      rings.length = 0;
      keyFlash = [0, 0, 0, 0];
      pitPulse = [0, 0, 0, 0];
      flash = 0; camPulse = 0; shake = 0; waveLag = 0;
      notes = EMPTY;
      pits = [0, 0, 0, 0];
    },
    level: function () { return target.key; }
  };
})();

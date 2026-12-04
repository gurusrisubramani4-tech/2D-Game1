/* =========================================================
   CRYO HELIOSTAT
   VERSION 2.0.0
   COMPLETE UPDATED GAME ENGINE
   Vanilla JavaScript + HTML5 Canvas
========================================================= */

(() => {
  "use strict";

  const $ = (s, root = document) => root.querySelector(s);

  const CONFIG = {
    version: "2.0.0",
    loadingDuration: 950,
    particles: 64,
    step: 5,
    maxHealth: 3
  };

  const DOM = {
    canvas: $("#game-canvas"),
    loading: $("#loading-screen"),
    progress: $("#loading-progress"),
    percent: $("#loading-percent"),
    message: $("#loading-message"),
    title: $("#title-screen"),
    subscreen: $("#subscreen"),
    subscreenTitle: $("#subscreen-title"),
    subscreenContent: $("#subscreen-content")
  };

  if (!DOM.canvas || !DOM.subscreen || !DOM.title) return;

  const ctx = DOM.canvas.getContext("2d", { alpha: false });
  if (!ctx) return;

  const storeKey = "cryo-heliostat-progress-v2";

  const state = {
    screen: "loading",
    running: true,
    last: 0,
    width: 1,
    height: 1,
    dpr: 1,

    particles: [],

    settings: {
      sound: true,
      reducedMotion: false
    },

    progress: loadProgress(),

    level: 1,
    angle: 0,
    target: 0,
    track: 0,
    valve: false,

    emp: 0,
    empLocked: null,

    health: CONFIG.maxHealth,
    elapsed: 0,

    hazardOn: false,
    hazardTimer: 0,
    fractureHits: 0,

    beam: null,

    paused: false,
    won: false,
    lost: false,

    audio: null,
    pointer: null,

    gameCanvas: null,
    gameCtx: null
  };

  const LEVELS = {
    1: {
      name: "FIRST LIGHT",
      target: 0,
      time: 150,
      hazard: 0,
      trackCount: 1,
      intro: "Align the primary heliomirror with the collector."
    },

    2: {
      name: "FROST LINE",
      target: 0,
      time: 180,
      hazard: 9,
      trackCount: 2,
      intro: "Use the frost valve to select a safe mirror track. EMP pulses temporarily lock your last switch."
    }
  };

  /* =====================================================
     SAVE SYSTEM
  ===================================================== */

  function loadProgress() {
    try {
      const p = JSON.parse(
        localStorage.getItem(storeKey) || "{}"
      );

      return {
        level1Complete: p.level1Complete === true,
        level2Complete: p.level2Complete === true
      };

    } catch (_) {
      return {
        level1Complete: false,
        level2Complete: false
      };
    }
  }

  function saveProgress() {
    try {
      localStorage.setItem(
        storeKey,
        JSON.stringify(state.progress)
      );
    } catch (_) {}
  }

  /* =====================================================
     INITIALIZATION
  ===================================================== */

  function initialize() {
    resize();
    makeParticles();
    bind();
    loading();

    window.addEventListener(
      "resize",
      resize,
      { passive: true }
    );

    document.addEventListener(
      "visibilitychange",
      () => {
        if (
          document.hidden &&
          state.screen === "subscreen" &&
          isGameScreen()
        ) {
          pauseGame();
        }
      }
    );

    requestAnimationFrame(loop);
  }

  function resize() {
    const r = DOM.canvas.getBoundingClientRect();

    state.dpr = Math.min(
      window.devicePixelRatio || 1,
      2
    );

    state.width = Math.max(1, r.width);
    state.height = Math.max(1, r.height);

    DOM.canvas.width =
      Math.round(state.width * state.dpr);

    DOM.canvas.height =
      Math.round(state.height * state.dpr);

    ctx.setTransform(
      state.dpr,
      0,
      0,
      state.dpr,
      0,
      0
    );

    if (
      state.gameCanvas &&
      state.gameCanvas.isConnected
    ) {
      resizeGameCanvas();
    }
  }

  function makeParticles() {
    state.particles = Array.from(
      { length: CONFIG.particles },
      () => ({
        x: Math.random() * state.width,
        y: Math.random() * state.height,
        r: Math.random() * 1.5 + 0.3,
        v: Math.random() * 10 + 3,
        a: Math.random() * 0.35 + 0.08
      })
    );
  }

  /* =====================================================
     MAIN GAME LOOP
  ===================================================== */

  function loop(timestamp) {
    if (!state.running) return;

    const dt = state.last
      ? Math.min((timestamp - state.last) / 1000, 0.04)
      : 0;

    state.last = timestamp;

    if (!state.settings.reducedMotion) {
      state.particles.forEach(p => {
        p.y -= p.v * dt;

        if (p.y < -3) {
          p.y = state.height + 3;
          p.x = Math.random() * state.width;
        }
      });
    }

    drawBackdrop();

    if (
      isGameScreen() &&
      !state.paused &&
      !state.won &&
      !state.lost
    ) {
      updateGame(dt);
    }

    if (
      state.gameCanvas &&
      state.gameCanvas.isConnected
    ) {
      drawGame();
    }

    requestAnimationFrame(loop);
  }

  function drawBackdrop() {
    const g = ctx.createLinearGradient(
      0, 0,
      state.width,
      state.height
    );

    g.addColorStop(0, "#071522");
    g.addColorStop(0.55, "#0b2436");
    g.addColorStop(1, "#06111e");

    ctx.fillStyle = g;
    ctx.fillRect(
      0, 0,
      state.width,
      state.height
    );

    ctx.strokeStyle = "rgba(113,190,218,.045)";
    ctx.lineWidth = 1;

    for (let x = 0; x < state.width; x += 52) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, state.height);
      ctx.stroke();
    }

    for (let y = 0; y < state.height; y += 52) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(state.width, y);
      ctx.stroke();
    }

    state.particles.forEach(p => {
      ctx.fillStyle = `rgba(150,225,245,${p.a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  /* =====================================================
     LOADING SCREEN
  ===================================================== */

  function loading() {
    const msgs = [
      "INITIALIZING VAULT SYSTEMS",
      "CALIBRATING HELIOSTAT ARRAY",
      "SYNCHRONIZING CRYO CORE",
      "SYSTEMS READY"
    ];

    const start = performance.now();

    const tick = now => {
      const p = Math.min(
        (now - start) / CONFIG.loadingDuration,
        1
      );

      const n = Math.round(
        (1 - Math.pow(1 - p, 3)) * 100
      );

      if (DOM.progress) {
        DOM.progress.style.width = `${n}%`;
      }

      if (DOM.percent) {
        DOM.percent.textContent =
          `${String(n).padStart(2, "0")}%`;
      }

      if (DOM.message) {
        DOM.message.textContent =
          msgs[Math.min(3, Math.floor(p * 4))];
      }

      if (p < 1) {
        requestAnimationFrame(tick);
      } else {
        setTimeout(() => {
          DOM.loading.classList.add("is-done");
          showScreen("title");
        }, 180);
      }
    };

    requestAnimationFrame(tick);
  }

  /* =====================================================
     SCREEN MANAGEMENT
  ===================================================== */

  function showScreen(name) {
    state.screen = name;

    DOM.title.classList.toggle(
      "is-hidden",
      name !== "title"
    );

    DOM.subscreen.classList.toggle(
      "is-hidden",
      name !== "subscreen"
    );

    document.body.dataset.screen = name;
  }

  function setSubscreen(title, html, back = "RETURN TO MAIN MENU") {
    DOM.subscreenTitle.textContent = title;
    DOM.subscreenContent.innerHTML = html;

    const b = $(
      ".back-button span:last-child"
    );

    if (b) b.textContent = back;

    showScreen("subscreen");
  }

  function isGameScreen() {
    return DOM.subscreenTitle.textContent.startsWith(
      "SECTOR"
    );
  }

  /* =====================================================
     INSTRUCTIONS
  ===================================================== */

  function instructions() {
    setSubscreen(
      "HOW TO PLAY",

      `
      <p class="subscreen-copy">
        Route concentrated sunlight from the solar input,
        off the mirror, and into the moving collector.
      </p>

      <ol class="manual-list">
        <li>Rotate the mirror with the buttons, A/D, or arrow keys.</li>
        <li>In Sector 02, switch tracks with the frost valve.</li>
        <li>Keep clear of active floor fractures and watch the EMP countdown.</li>
        <li>Illuminate the collector before the vault timer expires.</li>
        <li>Press P or use PAUSE. Press R to restart the current sector.</li>
      </ol>

      <p class="subscreen-copy">
        <strong>FIELD TIP:</strong>
        The beam is calculated from the mirror's surface angle.
        The collector lights only when the reflected ray intersects it.
      </p>
      `
    );
  }

  /* =====================================================
     LEVEL SELECTION
  ===================================================== */

  function levels() {
    const unlocked = state.progress.level1Complete;

    setSubscreen(
      "LEVEL SELECTION",

      `
      <p class="subscreen-copy">
        SELECT A VAULT SECTOR.
        COMPLETE EACH ARRAY TO ACCESS THE NEXT DEPTH.
      </p>

      <div class="level-grid level-grid-two">

        <button class="level-tile available" data-level="1">

          <span>
            SECTOR 01 ·
            ${state.progress.level1Complete ? "CLEARED" : "AVAILABLE"}
          </span>

          <strong>FIRST LIGHT</strong>

          <small>INTRODUCTORY ARRAY</small>

          <b>▶ ENTER LEVEL</b>

        </button>

        <button
          class="level-tile ${unlocked ? "available" : "locked"}"
          data-level="2"
          ${unlocked ? "" : "disabled"}
        >

          <span>
            SECTOR 02 ·
            ${
              unlocked
                ? (state.progress.level2Complete ? "CLEARED" : "UNLOCKED")
                : "LOCKED"
            }
          </span>

          <strong>FROST LINE</strong>

          <small>
            ${
              unlocked
                ? "ADVANCED ARRAY"
                : "COMPLETE FIRST LIGHT TO UNLOCK"
            }
          </small>

          <b>${unlocked ? "▶ ENTER LEVEL" : "▣ LOCKED"}</b>

        </button>

      </div>
      `
    );
  }

  /* =====================================================
     SETTINGS
  ===================================================== */

  function settings() {
    setSubscreen(
      "SYSTEM SETTINGS",

      `
      <div class="setting-row">
        <span>INTERFACE SOUND</span>

        <button
          class="setting-toggle ${state.settings.sound ? "is-on" : ""}"
          data-setting="sound"
          aria-pressed="${state.settings.sound}"
        >
          ${state.settings.sound ? "ON" : "OFF"}
        </button>
      </div>

      <div class="setting-row">
        <span>AMBIENT PARTICLES</span>

        <button
          class="setting-toggle ${!state.settings.reducedMotion ? "is-on" : ""}"
          data-setting="motion"
          aria-pressed="${!state.settings.reducedMotion}"
        >
          ${state.settings.reducedMotion ? "OFF" : "ON"}
        </button>
      </div>

      <div class="setting-row">
        <span>DISPLAY MODE</span>

        <button
          class="setting-toggle"
          data-setting="fullscreen"
        >
          ${document.fullscreenElement ? "EXIT FULLSCREEN" : "FULLSCREEN"}
        </button>
      </div>

      <p class="subscreen-copy settings-note">
        PREFERENCES APPLY IMMEDIATELY.
        GAME VERSION ${CONFIG.version}.
      </p>
      `
    );
  }

  /* =====================================================
     START LEVEL
  ===================================================== */

  function startLevel(level) {
    if (
      level === 2 &&
      !state.progress.level1Complete
    ) {
      levels();
      return;
    }

    state.level = level;

    const cfg = LEVELS[level];

    state.angle = 35;
    state.target = cfg.target;

    state.track = 0;
    state.valve = false;

    state.emp = 0;
    state.empLocked = null;

    state.health = CONFIG.maxHealth;

    state.elapsed = 0;
    state.hazardTimer = 0;
    state.hazardOn = false;
    state.fractureHits = 0;

    state.paused = false;
    state.won = false;
    state.lost = false;

    renderGame();
    tone(440, 0.08);
  }

  /* =====================================================
     GAME SCREEN
  ===================================================== */

  function renderGame() {
    const cfg = LEVELS[state.level];

    const cleared =
      state.level === 1
        ? state.progress.level1Complete
        : state.progress.level2Complete;

    setSubscreen(
      `SECTOR 0${state.level} // ${cfg.name}`,

      `
      <div class="game-hud">

        <div class="game-hud-cell">
          <span>VAULT TEMP</span>
          <strong>−196.4°C</strong>
        </div>

        <div class="game-hud-cell">
          <span>BEAM STATUS</span>
          <strong id="beam-status" class="warning">MISALIGNED</strong>
        </div>

        <div class="game-hud-cell">
          <span>COLLECTOR</span>
          <strong id="collector-status">STANDBY</strong>
        </div>

      </div>

      <div class="puzzle-stage" id="puzzle-stage">

        <canvas
          id="physics-canvas"
          aria-label="Interactive heliostat physics puzzle"
          style="position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:pan-y"
        ></canvas>

        <div class="puzzle-floor-grid"></div>

        <span class="stage-label source-label">
          SOLAR INPUT
        </span>

        <span class="stage-label mirror-label">
          HELIOMIRROR
        </span>

        <span class="stage-label target-label">
          MOBILE COLLECTOR
        </span>

      </div>

      <div class="alignment-panel">

        <div>
          <span class="readout-key">MIRROR ANGLE</span>
          <strong id="angle-value">0°</strong>
        </div>

        <div class="alignment-target">
          <span class="readout-key">TARGET</span>
          <strong id="target-value">0°</strong>
        </div>

        <div>
          <span class="readout-key">HULL</span>
          <strong id="health-value">3 / 3</strong>
        </div>

      </div>

      <div class="alignment-panel">

        <div>
          <span class="readout-key">TIME</span>
          <strong id="time-value">${cfg.time}s</strong>
        </div>

        <div>
          <span class="readout-key">FROST VALVE</span>
          <strong id="valve-value">TRACK A</strong>
        </div>

        <div>
          <span class="readout-key">EMP</span>
          <strong id="emp-value">READY</strong>
        </div>

      </div>

      <p class="subscreen-copy game-instruction">
        ${cfg.intro}
        Use A/D or ←/→ to rotate.
        Press V to switch track in Sector 02.
        Avoid active fractures.
      </p>

      <div class="game-controls">

        <button class="menu-button primary" data-game="rotate-left">
          ↶ ROTATE −5°
        </button>

        <button class="menu-button primary" data-game="rotate-right">
          ↻ ROTATE +5°
        </button>

        <button
          class="menu-button"
          data-game="valve"
          ${state.level === 1 ? "disabled" : ""}
        >
          ⇄ FROST VALVE
        </button>

        <button class="menu-button" data-game="pause">
          Ⅱ PAUSE
        </button>

        <button class="menu-button" data-game="reset">
          ↺ RESTART
        </button>

      </div>

      <div id="level-feedback" class="level-feedback">
        ${cleared
          ? "PREVIOUS CLEAR RECORDED — COMPLETE THIS RUN TO REACTIVATE"
          : "ALIGN THE REFLECTED BEAM WITH THE COLLECTOR"
        }
      </div>
      `,

      "BACK TO LEVEL SELECT"
    );

    state.gameCanvas = $("#physics-canvas");
    state.gameCtx = state.gameCanvas.getContext("2d");

    resizeGameCanvas();
    updateHud();
  }

  /* =====================================================
     CANVAS RESIZE
  ===================================================== */

  function resizeGameCanvas() {
    if (
      !state.gameCanvas ||
      !state.gameCanvas.isConnected
    ) return;

    const r = state.gameCanvas.getBoundingClientRect();

    const d = Math.min(
      window.devicePixelRatio || 1,
      2
    );

    state.gameCanvas.width =
      Math.max(1, Math.round(r.width * d));

    state.gameCanvas.height =
      Math.max(1, Math.round(r.height * d));

    state.gameCtx.setTransform(d, 0, 0, d, 0, 0);
  }

  /* =====================================================
     PHYSICS GEOMETRY
  ===================================================== */

  function geometry() {
    const w = state.gameCanvas
      ? state.gameCanvas.clientWidth
      : 600;

    const h = state.gameCanvas
      ? state.gameCanvas.clientHeight
      : 190;

    const mirrorX =
      state.level === 2
        ? (state.track ? 0.58 : 0.43)
        : 0.48;

    return {
      w,
      h,

      sun: {
        x: w * 0.10,
        y: h * 0.35
      },

      mirror: {
        x: w * mirrorX,
        y: h * 0.54
      },

      collector: {
        x: w * 0.87,
        y: h * 0.36,
        r: 17
      },

      fracture: {
        x: w * 0.70,
        y: h * 0.79,
        r: 23
      }
    };
  }

  /* =====================================================
     LIGHT REFLECTION CALCULATION
  ===================================================== */

  function calculateBeam() {
    const g = geometry();

    const incoming = Math.atan2(
      g.mirror.y - g.sun.y,
      g.mirror.x - g.sun.x
    );

    const surface =
      state.angle * Math.PI / 180;

    const outAngle =
      2 * surface - incoming;

    const dx = Math.cos(outAngle);
    const dy = Math.sin(outAngle);

    let t =
      (g.collector.x - g.mirror.x) /
      (Math.abs(dx) < 0.0001 ? 0.0001 : dx);

    if (t < 0) t = 0;

    const hit = {
      x: g.mirror.x + dx * t,
      y: g.mirror.y + dy * t
    };

    const dist = Math.hypot(
      hit.x - g.collector.x,
      hit.y - g.collector.y
    );

    const inside =
      dx > 0 &&
      hit.y >= g.collector.y - g.collector.r &&
      hit.y <= g.collector.y + g.collector.r &&
      hit.x >= g.collector.x - g.collector.r;

    return {
      g,
      incoming,
      outAngle,
      end: hit,
      illuminated:
        inside && dist <= g.collector.r + 5
    };
  }

  /* =====================================================
     GAME UPDATE
  ===================================================== */

  function updateGame(dt) {
    state.elapsed += dt;

    const cfg = LEVELS[state.level];

    if (state.level === 2) {

      state.hazardTimer += dt;

      state.hazardOn =
        cfg.hazard > 0 &&
        (Math.floor(state.hazardTimer / cfg.hazard) % 2 === 1);

      state.emp = Math.max(
        0,
        state.emp - dt
      );

      if (state.emp <= 0) {
        state.empLocked = null;
      }

      if (
        state.hazardOn &&
        state.hazardTimer % cfg.hazard < dt &&
        state.track === 1
      ) {
        damage(
          "FROST FRACTURE — TRACK B IS UNSAFE"
        );
      }

      if (
        Math.floor(state.elapsed / 24) >
        Math.floor((state.elapsed - dt) / 24)
      ) {
        state.emp = 4;
        state.empLocked = "valve";

        setFeedback(
          "EMP PULSE — FROST VALVE LOCKED FOR 4 SECONDS"
        );
      }
    }

    if (state.elapsed >= cfg.time) {
      lose("VAULT TIMER EXPIRED — COLLECTOR LOST");
      return;
    }

    state.beam = calculateBeam();

    if (state.beam.illuminated) {
      win();
    }

    updateHud();
  }

  /* =====================================================
     CANVAS GAME RENDERING
  ===================================================== */

  function drawGame() {
    const c = state.gameCtx;

    const b = state.beam || calculateBeam();
    const g = b.g;

    if (!c || !g) return;

    c.clearRect(0, 0, g.w, g.h);

    // Solar source

    c.save();

    c.shadowBlur = 18;
    c.shadowColor = "#7dfaff";
    c.fillStyle = "#eaffff";

    c.beginPath();
    c.arc(
      g.sun.x,
      g.sun.y,
      8,
      0,
      Math.PI * 2
    );

    c.fill();
    c.restore();

    // Incoming light ray

    c.strokeStyle = "rgba(110,220,238,.48)";
    c.lineWidth = 2;

    c.beginPath();
    c.moveTo(g.sun.x, g.sun.y);
    c.lineTo(g.mirror.x, g.mirror.y);
    c.stroke();

    // Reflected light ray

    const beamEnd = rayEnd(
      g.mirror.x,
      g.mirror.y,
      b.outAngle,
      g.w,
      g.h
    );

    c.save();

    c.lineWidth = 3;

    c.strokeStyle = b.illuminated
      ? "#a6fff3"
      : "rgba(80,225,244,.75)";

    c.shadowBlur = 14;
    c.shadowColor = "#55e8f2";

    c.beginPath();
    c.moveTo(g.mirror.x, g.mirror.y);
    c.lineTo(beamEnd.x, beamEnd.y);
    c.stroke();

    c.restore();

    // Collector

    c.save();

    c.strokeStyle = b.illuminated
      ? "#8bffe1"
      : "#5ca5b9";

    c.lineWidth = 2;

    c.shadowBlur = b.illuminated ? 20 : 4;
    c.shadowColor = "#65f2c3";

    c.beginPath();

    c.arc(
      g.collector.x,
      g.collector.y,
      g.collector.r,
      0,
      Math.PI * 2
    );

    c.stroke();

    c.fillStyle = b.illuminated
      ? "#7dffe0"
      : "#254657";

    c.beginPath();

    c.arc(
      g.collector.x,
      g.collector.y,
      5,
      0,
      Math.PI * 2
    );

    c.fill();
    c.restore();

    // Mirror

    c.save();

    c.translate(
      g.mirror.x,
      g.mirror.y
    );

    c.rotate(
      state.angle * Math.PI / 180
    );

    c.fillStyle = "#d9ffff";

    c.shadowBlur = 13;
    c.shadowColor = "#55e8f2";

    c.fillRect(-29, -3, 58, 6);

    c.strokeStyle = "#4a9eae";
    c.strokeRect(-29, -3, 58, 6);

    c.restore();

    // Mirror track

    c.strokeStyle = "rgba(120,200,220,.25)";
    c.setLineDash([4, 5]);

    c.beginPath();
    c.moveTo(g.w * 0.34, g.h * 0.68);
    c.lineTo(g.w * 0.62, g.h * 0.68);
    c.stroke();

    c.setLineDash([]);

    // Frost valve indicator

    c.fillStyle = state.valve
      ? "#f4c879"
      : "#70ddeb";

    c.beginPath();

    c.arc(
      g.w * 0.5,
      g.h * 0.83,
      5,
      0,
      Math.PI * 2
    );

    c.fill();

    // Frost fracture

    if (state.level === 2) {

      c.save();

      c.strokeStyle = state.hazardOn
        ? "#ff8b78"
        : "rgba(130,200,220,.35)";

      c.lineWidth = state.hazardOn ? 2 : 1;

      c.beginPath();

      c.moveTo(
        g.fracture.x - 22,
        g.fracture.y
      );

      c.lineTo(
        g.fracture.x - 5,
        g.fracture.y - 7
      );

      c.lineTo(
        g.fracture.x + 2,
        g.fracture.y + 5
      );

      c.lineTo(
        g.fracture.x + 22,
        g.fracture.y - 4
      );

      c.stroke();
      c.restore();
    }

    // Game state overlay

    if (
      state.paused ||
      state.won ||
      state.lost
    ) {

      c.fillStyle = "rgba(2,10,18,.66)";

      c.fillRect(
        0, 0,
        g.w,
        g.h
      );

      c.fillStyle = "#dffcff";
      c.textAlign = "center";
      c.font = "700 17px sans-serif";

      c.fillText(
        state.paused
          ? "PAUSED"
          : state.won
            ? "COLLECTOR STABLE"
            : "SYSTEM FAILURE",

        g.w / 2,
        g.h / 2
      );
    }
  }

  /* =====================================================
     RAY BOUNDARY
  ===================================================== */

  function rayEnd(x, y, a, w, h) {
    const dx = Math.cos(a);
    const dy = Math.sin(a);

    const ts = [];

    if (dx > 0) ts.push((w - x) / dx);
    if (dx < 0) ts.push((0 - x) / dx);
    if (dy > 0) ts.push((h - y) / dy);
    if (dy < 0) ts.push((0 - y) / dy);

    const t = Math.max(
      0,
      Math.min(...ts.filter(v => v >= 0))
    );

    return {
      x: x + dx * t,
      y: y + dy * t
    };
  }

  /* =====================================================
     HUD
  ===================================================== */

  function updateHud() {
    const b = calculateBeam();

    const set = (id, val) => {
      const el = $(id);
      if (el) el.textContent = val;
    };

    set("#angle-value", `${state.angle}°`);

    set(
      "#health-value",
      `${state.health} / ${CONFIG.maxHealth}`
    );

    set(
      "#time-value",
      `${Math.max(
        0,
        Math.ceil(LEVELS[state.level].time - state.elapsed)
      )}s`
    );

    set(
      "#valve-value",
      state.track ? "TRACK B" : "TRACK A"
    );

    set(
      "#emp-value",
      state.emp > 0
        ? `LOCK ${state.emp.toFixed(1)}s`
        : "READY"
    );

    const bs = $("#beam-status");
    const cs = $("#collector-status");

    if (bs) {
      bs.textContent = b.illuminated
        ? "STABLE"
        : "MISALIGNED";

      bs.className = b.illuminated
        ? "stable"
        : "warning";
    }

    if (cs) {
      cs.textContent = b.illuminated
        ? "ACTIVE"
        : "STANDBY";
    }
  }

  /* =====================================================
     MIRROR ROTATION
  ===================================================== */

  function rotate(delta) {
    if (
      state.paused ||
      state.won ||
      state.lost
    ) return;

    state.angle =
      (state.angle + delta + 360) % 360;

    tone(480 + state.angle, 0.045);

    state.beam = calculateBeam();

    updateHud();

    if (state.beam.illuminated) {
      win();
    }
  }

  /* =====================================================
     FROST VALVE
  ===================================================== */

  function switchValve() {
    if (
      state.level !== 2 ||
      state.paused ||
      state.emp > 0 ||
      state.won ||
      state.lost
    ) return;

    state.track = 1 - state.track;
    state.valve = !!state.track;

    tone(360, 0.08);
    updateHud();
  }

  /* =====================================================
     DAMAGE AND COLLISION HAZARD
  ===================================================== */

  function damage(msg) {
    if (state.won || state.lost) return;

    state.health = Math.max(
      0,
      state.health - 1
    );

    setFeedback(msg);
    updateHud();

    if (!state.health) {
      lose("FROST FRACTURE — ARRAY DESTROYED");
    }
  }

  /* =====================================================
     FEEDBACK
  ===================================================== */

  function setFeedback(msg, success = false) {
    const el = $("#level-feedback");

    if (el) {
      el.textContent = msg;
      el.classList.toggle("success", success);
    }
  }

  /* =====================================================
     WIN CONDITION
  ===================================================== */

  function win() {
    if (state.won || state.lost) return;

    state.won = true;

    if (state.level === 1) {
      state.progress.level1Complete = true;
    } else {
      state.progress.level2Complete = true;
    }

    saveProgress();

    setFeedback(
      "SECTOR CLEARED — COLLECTOR ONLINE",
      true
    );

    addEndButton(
      state.level === 1
        ? "UNLOCK SECTOR 02 →"
        : "RETURN TO LEVEL SELECT",

      state.level === 1
        ? "next"
        : "levels"
    );

    updateHud();
    tone(880, 0.25);
  }

  /* =====================================================
     LOSE CONDITION
  ===================================================== */

  function lose(msg) {
    if (state.won || state.lost) return;

    state.lost = true;

    setFeedback(msg);

    addEndButton(
      "RETRY SECTOR",
      "reset"
    );

    tone(120, 0.35);
  }

  /* =====================================================
     END GAME BUTTON
  ===================================================== */

  function addEndButton(label, action) {
    if ($("[data-game='end-action']")) return;

    const b = document.createElement("button");

    b.className =
      "menu-button primary next-level-button";

    b.dataset.game = "end-action";
    b.dataset.actionValue = action;

    b.textContent = label;

    $(".game-controls").after(b);
  }

  /* =====================================================
     PAUSE / RESUME
  ===================================================== */

  function pauseGame() {
    if (state.won || state.lost) return;

    state.paused = !state.paused;

    const b = $("[data-game='pause']");

    if (b) {
      b.textContent = state.paused
        ? "▶ RESUME"
        : "Ⅱ PAUSE";
    }

    setFeedback(
      state.paused
        ? "SIMULATION PAUSED"
        : "SIMULATION RESUMED"
    );
  }

  /* =====================================================
     RESTART
  ===================================================== */

  function resetGame() {
    startLevel(state.level);
  }

  /* =====================================================
     SOUND
  ===================================================== */

  function tone(freq, duration) {
    if (!state.settings.sound) return;

    try {
      const A =
        window.AudioContext ||
        window.webkitAudioContext;

      if (!A) return;

      state.audio = state.audio || new A();

      if (state.audio.state === "suspended") {
        state.audio.resume();
      }

      const o = state.audio.createOscillator();
      const g = state.audio.createGain();

      o.frequency.value = freq;

      g.gain.setValueAtTime(
        0.035,
        state.audio.currentTime
      );

      g.gain.exponentialRampToValueAtTime(
        0.001,
        state.audio.currentTime + duration
      );

      o.connect(g);
      g.connect(state.audio.destination);

      o.start();
      o.stop(
        state.audio.currentTime + duration
      );

    } catch (_) {}
  }

  /* =====================================================
     FULLSCREEN
  ===================================================== */

  async function fullscreen() {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }

    } catch (_) {
      setSubscreen(
        "FULLSCREEN UNAVAILABLE",

        `
        <p class="subscreen-copy">
          Your browser or device did not allow fullscreen mode.
          Use F11 instead.
        </p>
        `
      );
    }
  }

  /* =====================================================
     INPUT AND BUTTON EVENTS
  ===================================================== */

  function bind() {

    document.addEventListener("click", e => {

      const el = e.target.closest(
        "[data-action], [data-level], [data-setting], [data-game]"
      );

      if (!el) return;

      // Main menu

      if (el.dataset.action) {
        const a = el.dataset.action;

        if (a === "play") {
          startLevel(
            state.progress.level1Complete ? 2 : 1
          );
        }

        else if (a === "levels") levels();
        else if (a === "instructions") instructions();
        else if (a === "settings") settings();

        else if (a === "back") {
          if (isGameScreen()) levels();
          else showScreen("title");
        }

        else if (a === "home") {
          showScreen("title");
        }

        return;
      }

      // Level selection

      if (el.dataset.level) {
        if (!el.disabled) {
          startLevel(Number(el.dataset.level));
        }

        return;
      }

      // Settings

      if (el.dataset.setting) {

        if (el.dataset.setting === "sound") {
          state.settings.sound =
            !state.settings.sound;
        }

        else if (el.dataset.setting === "motion") {
          state.settings.reducedMotion =
            !state.settings.reducedMotion;
        }

        else {
          fullscreen();
          return;
        }

        settings();
        return;
      }

      // Game controls

      const a = el.dataset.game;

      if (a === "rotate-left") {
        rotate(-CONFIG.step);
      }

      else if (a === "rotate-right") {
        rotate(CONFIG.step);
      }

      else if (a === "valve") {
        switchValve();
      }

      else if (a === "pause") {
        pauseGame();
      }

      else if (a === "reset") {
        resetGame();
      }

      else if (a === "next") {
        startLevel(2);
      }

      else if (a === "levels") {
        levels();
      }

      else if (a === "end-action") {

        if (el.dataset.actionValue === "next") {
          startLevel(2);
        }

        else if (el.dataset.actionValue === "reset") {
          resetGame();
        }

        else {
          levels();
        }
      }
    });

    /* KEYBOARD */

    window.addEventListener("keydown", e => {

      if (state.screen === "loading") return;

      if (
        e.key === "Escape" ||
        e.key === "Backspace"
      ) {

        if (state.screen === "subscreen") {
          e.preventDefault();

          if (isGameScreen()) {
            levels();
          } else {
            showScreen("title");
          }
        }

        return;
      }

      if (
        state.screen === "title" &&
        (e.key === "Enter" || e.key === " ")
      ) {
        e.preventDefault();

        startLevel(
          state.progress.level1Complete ? 2 : 1
        );

        return;
      }

      if (!isGameScreen()) return;

      if (
        ["ArrowLeft", "ArrowRight", " "].includes(e.key)
      ) {
        e.preventDefault();
      }

      if (
        e.key === "ArrowLeft" ||
        e.key.toLowerCase() === "a"
      ) {
        rotate(-CONFIG.step);
      }

      if (
        e.key === "ArrowRight" ||
        e.key.toLowerCase() === "d"
      ) {
        rotate(CONFIG.step);
      }

      if (e.key.toLowerCase() === "v") {
        switchValve();
      }

      if (
        e.key.toLowerCase() === "p" ||
        e.key === " "
      ) {
        pauseGame();
      }

      if (e.key.toLowerCase() === "r") {
        resetGame();
      }
    });

    /* FULLSCREEN RESIZE */

    document.addEventListener(
      "fullscreenchange",
      () => {
        if (state.gameCanvas) {
          resizeGameCanvas();
        }

        if (
          state.screen === "subscreen" &&
          DOM.subscreenTitle.textContent === "SYSTEM SETTINGS"
        ) {
          settings();
        }
      }
    );

    /* MOUSE / TOUCH INTERACTION */

    DOM.subscreenContent.addEventListener(
      "pointerdown",
      e => {
        if (
          !isGameScreen() ||
          !state.gameCanvas ||
          !state.gameCanvas.contains(e.target)
        ) return;

        state.pointer = {
          x: e.offsetX,
          y: e.offsetY
        };
      }
    );

    DOM.subscreenContent.addEventListener(
      "pointerup",
      e => {
        if (
          !state.pointer ||
          !isGameScreen()
        ) return;

        const g = geometry();

        const x = e.offsetX;
        const y = e.offsetY;

        if (
          Math.hypot(
            x - g.mirror.x,
            y - g.mirror.y
          ) < 55
        ) {
          rotate(
            e.clientX >
            (
              state.gameCanvas.getBoundingClientRect().left +
              g.mirror.x
            )
              ? CONFIG.step
              : -CONFIG.step
          );
        }

        state.pointer = null;
      }
    );
  }

  /* =====================================================
     START ENGINE
  ===================================================== */

  if (document.readyState === "loading") {

    document.addEventListener(
      "DOMContentLoaded",
      initialize,
      { once: true }
    );

  } else {
    initialize();
  }

})();
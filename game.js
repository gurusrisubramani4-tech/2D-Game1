
/* =========================================================
   CRYO HELIOSTAT
   VERSION 4.0.0
   COMPLETE UPDATED GAME ENGINE
   HTML5 Canvas + Vanilla JavaScript
========================================================= */

(() => {
  "use strict";

  /* =====================================================
     1. CONFIGURATION
  ===================================================== */

  const $ = (selector, root = document) =>
    root.querySelector(selector);

  const CONFIG = {
    version: "4.0.0",
    loadingDuration: 1400,
    particles: 85,
    step: 5,
    maxHealth: 3,
    empDuration: 4,
    empInterval: 24,
    storageKey: "cryo-heliostat-progress-v4"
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

  if (!DOM.canvas || !DOM.title || !DOM.subscreen ||
      !DOM.subscreenTitle || !DOM.subscreenContent) {
    console.error("CRYO HELIOSTAT: Required HTML elements missing.");
    return;
  }

  const ctx = DOM.canvas.getContext("2d");

  if (!ctx) {
    console.error("CRYO HELIOSTAT: Canvas unavailable.");
    return;
  }

  /* =====================================================
     2. LEVEL CONFIGURATION
  ===================================================== */

  const LEVELS = {
    1: {
      name: "FIRST LIGHT",
      time: 150,
      hazard: 0,
      intro: "Align the primary heliomirror and illuminate the collector.",
      trackCount: 1
    },

    2: {
      name: "FROST LINE",
      time: 180,
      hazard: 9,
      intro: "Switch mirror tracks, avoid frost fractures and survive EMP pulses.",
      trackCount: 2
    }
  };

  /* =====================================================
     3. GAME STATE
  ===================================================== */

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
    nextEmp: CONFIG.empInterval,

    health: CONFIG.maxHealth,
    elapsed: 0,

    hazardOn: false,
    hazardTimer: 0,
    fractureCooldown: 0,

    beam: null,

    paused: false,
    won: false,
    lost: false,

    audio: null,
    pointer: null,

    gameCanvas: null,
    gameCtx: null
  };

  /* =====================================================
     4. SAVE SYSTEM
  ===================================================== */

  function loadProgress() {
    try {
      const saved = JSON.parse(
        localStorage.getItem(CONFIG.storageKey) || "{}"
      );

      return {
        level1Complete: saved.level1Complete === true,
        level2Complete: saved.level2Complete === true
      };

    } catch (error) {
      return {
        level1Complete: false,
        level2Complete: false
      };
    }
  }

  function saveProgress() {
    try {
      localStorage.setItem(
        CONFIG.storageKey,
        JSON.stringify(state.progress)
      );
    } catch (error) {
      console.warn("CRYO HELIOSTAT: Progress could not be saved.");
    }
  }

  /* =====================================================
     5. INITIALIZATION
  ===================================================== */

  function initialize() {
    resize();
    makeParticles();
    bind();
    loading();

    window.addEventListener("resize", resize);

    document.addEventListener("visibilitychange", () => {
      if (
        document.hidden &&
        isGameScreen() &&
        !state.paused &&
        !state.won &&
        !state.lost
      ) {
        pauseGame();
      }
    });

    requestAnimationFrame(loop);
  }

  /* =====================================================
     6. CANVAS RESIZE
  ===================================================== */

  function resize() {
    const rect = DOM.canvas.getBoundingClientRect();

    state.dpr = Math.min(
      window.devicePixelRatio || 1,
      2
    );

    state.width = Math.max(1, rect.width);
    state.height = Math.max(1, rect.height);

    DOM.canvas.width = Math.round(state.width * state.dpr);
    DOM.canvas.height = Math.round(state.height * state.dpr);

    ctx.setTransform(
      state.dpr, 0, 0, state.dpr, 0, 0
    );

    makeParticles();

    if (state.gameCanvas && state.gameCanvas.isConnected) {
      resizeGameCanvas();
      state.target = getRequiredAngle();
      state.beam = calculateBeam();
      updateHud();
    }
  }

  function resizeGameCanvas() {
    if (!state.gameCanvas || !state.gameCanvas.isConnected) {
      return;
    }

    const rect = state.gameCanvas.getBoundingClientRect();

    const dpr = Math.min(
      window.devicePixelRatio || 1,
      2
    );

    state.gameCanvas.width = Math.max(
      1,
      Math.round(rect.width * dpr)
    );

    state.gameCanvas.height = Math.max(
      1,
      Math.round(rect.height * dpr)
    );

    state.gameCtx = state.gameCanvas.getContext("2d");

    if (state.gameCtx) {
      state.gameCtx.setTransform(
        dpr, 0, 0, dpr, 0, 0
      );
    }
  }

  /* =====================================================
     7. BACKGROUND PARTICLES
  ===================================================== */

  function makeParticles() {
    state.particles = Array.from(
      { length: CONFIG.particles },
      () => ({
        x: Math.random() * state.width,
        y: Math.random() * state.height,
        r: Math.random() * 1.5 + 0.3,
        v: Math.random() * 12 + 3,
        a: Math.random() * 0.35 + 0.08
      })
    );
  }

  function updateParticles(dt) {
    if (state.settings.reducedMotion) return;

    state.particles.forEach(p => {
      p.y -= p.v * dt;

      if (p.y < -3) {
        p.y = state.height + 3;
        p.x = Math.random() * state.width;
      }
    });
  }

  /* =====================================================
     8. MAIN GAME LOOP
  ===================================================== */

  function loop(timestamp) {
    if (!state.running) return;

    const dt = state.last
      ? Math.min((timestamp - state.last) / 1000, 0.04)
      : 0;

    state.last = timestamp;

    updateParticles(dt);
    drawBackdrop();

    if (
      isGameScreen() &&
      !state.paused &&
      !state.won &&
      !state.lost
    ) {
      updateGame(dt);
    }

    if (state.gameCanvas && state.gameCanvas.isConnected) {
      drawGame();
    }

    requestAnimationFrame(loop);
  }

  /* =====================================================
     9. BACKGROUND RENDERING
  ===================================================== */

  function drawBackdrop() {
    const gradient = ctx.createLinearGradient(
      0, 0,
      state.width,
      state.height
    );

    gradient.addColorStop(0, "#071522");
    gradient.addColorStop(0.55, "#0b2436");
    gradient.addColorStop(1, "#06111e");

    ctx.fillStyle = gradient;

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
     10. LOADING SCREEN
  ===================================================== */

  function loading() {
    const messages = [
      "INITIALIZING VAULT SYSTEMS",
      "CALIBRATING HELIOSTAT ARRAY",
      "SYNCHRONIZING CRYO CORE",
      "SYSTEMS READY"
    ];

    const start = performance.now();

    function tick(now) {
      const progress = Math.min(
        (now - start) / CONFIG.loadingDuration,
        1
      );

      const percent = Math.round(
        (1 - Math.pow(1 - progress, 3)) * 100
      );

      if (DOM.progress) {
        DOM.progress.style.width = `${percent}%`;
      }

      if (DOM.percent) {
        DOM.percent.textContent =
          `${String(percent).padStart(2, "0")}%`;
      }

      if (DOM.message) {
        DOM.message.textContent =
          messages[Math.min(3, Math.floor(progress * 4))];
      }

      if (progress < 1) {
        requestAnimationFrame(tick);
      } else {
        setTimeout(() => {
          DOM.loading?.classList.add("is-done");
          showScreen("title");
        }, 180);
      }
    }

    requestAnimationFrame(tick);
  }

  /* =====================================================
     11. SCREEN MANAGEMENT
  ===================================================== */

  function showScreen(name) {
    state.screen = name;
    state.pointer = null;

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
    state.gameCanvas = null;
    state.gameCtx = null;
    state.beam = null;
    state.pointer = null;

    DOM.subscreenTitle.textContent = title;
    DOM.subscreenContent.innerHTML = html;

    const button = $(".back-button span:last-child");

    if (button) {
      button.textContent = back;
    }

    showScreen("subscreen");
  }

  function isGameScreen() {
    return (
      state.screen === "subscreen" &&
      DOM.subscreenTitle.textContent.startsWith("SECTOR")
    );
  }

  /* =====================================================
     12. INSTRUCTIONS
  ===================================================== */

  function instructions() {
    setSubscreen(
      "HOW TO PLAY",

      `
      <p class="subscreen-copy">
        Route concentrated sunlight from the solar input,
        off the heliomirror, and into the mobile collector.
      </p>

      <ol class="manual-list">
        <li>Rotate the mirror using the controls or A/D keys.</li>
        <li>Use the frost valve to switch tracks in Sector 02.</li>
        <li>Avoid active frost fractures.</li>
        <li>EMP pulses temporarily disable the frost valve.</li>
        <li>Illuminate the collector before time runs out.</li>
        <li>Press P to pause and R to restart.</li>
      </ol>

      <p class="subscreen-copy">
        FIELD TIP: Watch the reflected light beam.
        The collector must receive the reflected ray.
      </p>
      `
    );
  }

  /* =====================================================
     13. LEVEL SELECTION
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

        <button
          class="level-tile available"
          data-level="1"
          type="button"
        >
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
          type="button"
          ${unlocked ? "" : "disabled"}
        >
          <span>
            SECTOR 02 ·
            ${
              unlocked
                ? state.progress.level2Complete
                  ? "CLEARED"
                  : "UNLOCKED"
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
     14. SETTINGS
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
          type="button"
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
          type="button"
        >
          ${state.settings.reducedMotion ? "OFF" : "ON"}
        </button>
      </div>

      <div class="setting-row">
        <span>DISPLAY MODE</span>

        <button
          class="setting-toggle"
          data-setting="fullscreen"
          type="button"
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
     15. START LEVEL
  ===================================================== */

  function startLevel(level) {
    if (!LEVELS[level]) return;

    if (level === 2 && !state.progress.level1Complete) {
      levels();
      return;
    }

    state.level = level;

    state.track = 0;
    state.valve = false;

    state.emp = 0;
    state.empLocked = null;
    state.nextEmp = CONFIG.empInterval;

    state.health = CONFIG.maxHealth;
    state.elapsed = 0;

    state.hazardTimer = 0;
    state.fractureCooldown = 0;
    state.hazardOn = false;

    state.paused = false;
    state.won = false;
    state.lost = false;

    state.pointer = null;

    renderGame();

    // Calculate correct mirror alignment.
    state.target = getRequiredAngle();

    // Start slightly misaligned so the player must solve the puzzle.
    state.angle = normalizeAngle(
      state.target + 30
    );

    state.angle = normalizeAngle(
      Math.round(state.angle / CONFIG.step) * CONFIG.step
    );

    state.beam = calculateBeam();

    updateHud();
    setFeedback("ALIGN THE MIRROR TO ACTIVATE THE COLLECTOR");

    tone(440, 0.08);
  }

  /* =====================================================
     16. GAME SCREEN
  ===================================================== */

  function renderGame() {
    const cfg = LEVELS[state.level];

    const cleared = state.level === 1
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
          style="
            position:absolute;
            inset:0;
            width:100%;
            height:100%;
            display:block;
            touch-action:pan-y;
          "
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
        Use A/D or arrow keys to rotate.
        Press V to switch tracks in Sector 02.
      </p>

      <div class="game-controls">

        <button type="button" class="menu-button primary" data-game="rotate-left">
          ↶ ROTATE −5°
        </button>

        <button type="button" class="menu-button primary" data-game="rotate-right">
          ↻ ROTATE +5°
        </button>

        <button
          type="button"
          class="menu-button"
          data-game="valve"
          ${state.level === 1 ? "disabled" : ""}
        >
          ⇄ FROST VALVE
        </button>

        <button type="button" class="menu-button" data-game="pause">
          Ⅱ PAUSE
        </button>

        <button type="button" class="menu-button" data-game="reset">
          ↺ RESTART
        </button>

      </div>

      <div id="level-feedback" class="level-feedback">
        ${
          cleared
            ? "PREVIOUS CLEAR RECORDED — COMPLETE THIS RUN"
            : "ALIGN THE REFLECTED BEAM WITH THE COLLECTOR"
        }
      </div>
      `,

      "BACK TO LEVEL SELECT"
    );

    state.gameCanvas = $("#physics-canvas");

    if (!state.gameCanvas) return;

    state.gameCtx = state.gameCanvas.getContext("2d");

    resizeGameCanvas();

    state.beam = calculateBeam();

    updateHud();
  }

  /* =====================================================
     17. PHYSICS GEOMETRY
  ===================================================== */

  function geometry() {
    const w = state.gameCanvas
      ? Math.max(1, state.gameCanvas.clientWidth)
      : 600;

    const h = state.gameCanvas
      ? Math.max(1, state.gameCanvas.clientHeight)
      : 190;

    const mirrorX = state.level === 2
      ? (state.track ? 0.59 : 0.43)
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
        r: 25
      },

      fracture: {
        x: w * 0.70,
        y: h * 0.79,
        r: 23
      }
    };
  }

  /* =====================================================
     18. ANGLE HELPERS
  ===================================================== */

  function normalizeAngle(angle) {
    return ((angle % 360) + 360) % 360;
  }

  function shortestAngleDifference(a, b) {
    return ((a - b + 540) % 360) - 180;
  }

  /* =====================================================
     19. LIGHT REFLECTION PHYSICS
  ===================================================== */

  function getRequiredAngle() {
    const g = geometry();

    const incoming = Math.atan2(
      g.mirror.y - g.sun.y,
      g.mirror.x - g.sun.x
    );

    const desired = Math.atan2(
      g.collector.y - g.mirror.y,
      g.collector.x - g.mirror.x
    );

    // Mirror surface bisects incoming and outgoing directions.
    const surface = (incoming + desired) / 2;

    return normalizeAngle(
      surface * 180 / Math.PI
    );
  }

  function calculateBeam() {
    const g = geometry();

    const incoming = Math.atan2(
      g.mirror.y - g.sun.y,
      g.mirror.x - g.sun.x
    );

    const surface = state.angle * Math.PI / 180;

    // Law of reflection.
    const outgoing = 2 * surface - incoming;

    const dx = Math.cos(outgoing);
    const dy = Math.sin(outgoing);

    const cx = g.collector.x - g.mirror.x;
    const cy = g.collector.y - g.mirror.y;

    const projection = cx * dx + cy * dy;

    const closestT = Math.max(0, projection);

    const closestX = g.mirror.x + dx * closestT;
    const closestY = g.mirror.y + dy * closestT;

    const distance = Math.hypot(
      closestX - g.collector.x,
      closestY - g.collector.y
    );

    const illuminated =
      projection > 0 &&
      distance <= g.collector.r;

    return {
      g,
      incoming,
      outgoing,
      illuminated,
      end: rayEnd(
        g.mirror.x,
        g.mirror.y,
        outgoing,
        g.w,
        g.h
      )
    };
  }

  /* =====================================================
     20. RAY BOUNDARY
  ===================================================== */

  function rayEnd(x, y, angle, w, h) {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);

    const intersections = [];

    if (dx > 0) intersections.push((w - x) / dx);
    if (dx < 0) intersections.push(-x / dx);

    if (dy > 0) intersections.push((h - y) / dy);
    if (dy < 0) intersections.push(-y / dy);

    const valid = intersections.filter(t => t >= 0);

    const distance = valid.length
      ? Math.min(...valid)
      : 0;

    return {
      x: x + dx * distance,
      y: y + dy * distance
    };
  }

  /* =====================================================
     21. GAME UPDATE
  ===================================================== */

  function updateGame(dt) {
    const cfg = LEVELS[state.level];

    state.elapsed += dt;

    if (state.level === 2) {
      updateHazards(dt);
    }

    if (state.lost) return;

    if (state.elapsed >= cfg.time) {
      lose("VAULT TIMER EXPIRED — COLLECTOR LOST");
      return;
    }

    state.beam = calculateBeam();

    if (state.beam.illuminated) {
      win();
      return;
    }

    updateHud();
  }

  /* =====================================================
     22. LEVEL 2 HAZARDS
  ===================================================== */

  function updateHazards(dt) {
    const cfg = LEVELS[2];

    state.hazardTimer += dt;

    state.fractureCooldown = Math.max(
      0,
      state.fractureCooldown - dt
    );

    state.emp = Math.max(
      0,
      state.emp - dt
    );

    if (state.emp <= 0) {
      state.empLocked = null;
    }

    const cycle = cfg.hazard * 2;
    const phase = state.hazardTimer % cycle;

    const wasActive = state.hazardOn;

    state.hazardOn = phase >= cfg.hazard;

    if (state.hazardOn && !wasActive) {
      setFeedback("WARNING — FROST FRACTURE ACTIVE");
    }

    if (!state.hazardOn && wasActive) {
      setFeedback("FROST FRACTURE STABILIZED");
    }

    // Track B is vulnerable during active fractures.
    if (
      state.hazardOn &&
      state.track === 1 &&
      state.fractureCooldown <= 0
    ) {
      damage("FROST FRACTURE — TRACK B IS UNSAFE");

      state.fractureCooldown = 3;
    }

    // EMP pulses occur at fixed intervals.
    if (state.elapsed >= state.nextEmp) {
      state.emp = CONFIG.empDuration;
      state.empLocked = "valve";

      state.nextEmp += CONFIG.empInterval;

      setFeedback(
        "EMP PULSE — FROST VALVE LOCKED FOR 4 SECONDS"
      );

      tone(160, 0.2);
    }
  }

  /* =====================================================
     23. GAME DRAWING
  ===================================================== */

  function drawGame() {
    const c = state.gameCtx;

    if (!c || !state.gameCanvas) return;

    const b = state.beam || calculateBeam();
    const g = b.g;

    c.clearRect(0, 0, g.w, g.h);

    // Background glow.
    const bg = c.createRadialGradient(
      g.mirror.x,
      g.mirror.y,
      5,
      g.mirror.x,
      g.mirror.y,
      g.w * 0.7
    );

    bg.addColorStop(0, "rgba(38,110,140,.18)");
    bg.addColorStop(1, "rgba(2,12,24,0)");

    c.fillStyle = bg;
    c.fillRect(0, 0, g.w, g.h);

    // Incoming sunlight.
    c.save();

    c.strokeStyle = "rgba(110,220,238,.5)";
    c.lineWidth = 2;

    c.beginPath();
    c.moveTo(g.sun.x, g.sun.y);
    c.lineTo(g.mirror.x, g.mirror.y);
    c.stroke();

    // Sun glow.
    c.shadowBlur = 22;
    c.shadowColor = "#7dfaff";
    c.fillStyle = "#eaffff";

    c.beginPath();
    c.arc(g.sun.x, g.sun.y, 8, 0, Math.PI * 2);
    c.fill();

    c.restore();

    // Reflected light.
    c.save();

    c.lineWidth = 3;

    c.strokeStyle = b.illuminated
      ? "#a6fff3"
      : "rgba(80,225,244,.8)";

    c.shadowBlur = 15;
    c.shadowColor = "#55e8f2";

    c.beginPath();
    c.moveTo(g.mirror.x, g.mirror.y);
    c.lineTo(b.end.x, b.end.y);
    c.stroke();

    c.restore();

    // Collector outer glow.
    c.save();

    c.strokeStyle = b.illuminated
      ? "#8bffe1"
      : "#5ca5b9";

    c.lineWidth = 2;

    c.shadowBlur = b.illuminated ? 25 : 5;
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

    // Collector core.
    c.fillStyle = b.illuminated
      ? "#7dffe0"
      : "#254657";

    c.beginPath();

    c.arc(
      g.collector.x,
      g.collector.y,
      6,
      0,
      Math.PI * 2
    );

    c.fill();

    c.restore();

    // Mirror.
    c.save();

    c.translate(
      g.mirror.x,
      g.mirror.y
    );

    c.rotate(
      state.angle * Math.PI / 180
    );

    c.shadowBlur = 16;
    c.shadowColor = "#55e8f2";

    const mirrorGradient = c.createLinearGradient(
      -30, 0, 30, 0
    );

    mirrorGradient.addColorStop(0, "#5ca9bb");
    mirrorGradient.addColorStop(0.5, "#f1ffff");
    mirrorGradient.addColorStop(1, "#6bd7e5");

    c.fillStyle = mirrorGradient;
    c.fillRect(-30, -4, 60, 8);

    c.strokeStyle = "#4a9eae";
    c.strokeRect(-30, -4, 60, 8);

    c.restore();

    // Mirror track.
    c.strokeStyle = "rgba(120,200,220,.3)";
    c.setLineDash([4, 5]);

    c.beginPath();
    c.moveTo(g.w * 0.32, g.h * 0.69);
    c.lineTo(g.w * 0.65, g.h * 0.69);
    c.stroke();

    c.setLineDash([]);

    // Frost valve indicator.
    c.fillStyle = state.track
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

    // Fracture.
    if (state.level === 2) {
      drawFracture(c, g.fracture);
    }

    // Pause and end overlays.
    if (state.paused || state.won || state.lost) {
      c.fillStyle = "rgba(2,10,18,.78)";
      c.fillRect(0, 0, g.w, g.h);

      c.fillStyle = "#dffcff";
      c.textAlign = "center";
      c.textBaseline = "middle";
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
     24. FROST FRACTURE DRAWING
  ===================================================== */

  function drawFracture(c, fracture) {
    c.save();

    c.strokeStyle = state.hazardOn
      ? "#ff8b78"
      : "rgba(130,200,220,.4)";

    c.lineWidth = state.hazardOn ? 2 : 1;

    c.beginPath();

    c.moveTo(fracture.x - 22, fracture.y);
    c.lineTo(fracture.x - 5, fracture.y - 7);
    c.lineTo(fracture.x + 2, fracture.y + 5);
    c.lineTo(fracture.x + 22, fracture.y - 4);

    c.stroke();

    c.restore();
  }

  /* =====================================================
     25. HUD UPDATE
  ===================================================== */

  function updateHud() {
    const b = calculateBeam();

    const set = (id, value) => {
      const element = $(id);

      if (element) {
        element.textContent = value;
      }
    };

    set("#angle-value", `${state.angle.toFixed(1)}°`);
    set("#target-value", `${state.target.toFixed(1)}°`);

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

    const beamStatus = $("#beam-status");
    const collectorStatus = $("#collector-status");

    if (beamStatus) {
      beamStatus.textContent = b.illuminated
        ? "STABLE"
        : "MISALIGNED";

      beamStatus.className = b.illuminated
        ? "stable"
        : "warning";
    }

    if (collectorStatus) {
      collectorStatus.textContent = b.illuminated
        ? "ACTIVE"
        : "STANDBY";
    }
  }

  /* =====================================================
     26. MIRROR ROTATION
  ===================================================== */

  function rotate(delta) {
    if (
      !isGameScreen() ||
      state.paused ||
      state.won ||
      state.lost
    ) return;

    state.angle = normalizeAngle(
      state.angle + delta
    );

    state.beam = calculateBeam();

    tone(480 + Math.abs(delta) * 10, 0.05);

    updateHud();

    if (state.beam.illuminated) {
      win();
    }
  }

  /* =====================================================
     27. FROST VALVE
  ===================================================== */

  function switchValve() {
    if (
      state.level !== 2 ||
      state.paused ||
      state.won ||
      state.lost
    ) return;

    if (state.emp > 0) {
      setFeedback(
        `EMP LOCK ACTIVE — ${state.emp.toFixed(1)}s REMAINING`
      );
      tone(120, 0.08);
      return;
    }

    state.track = 1 - state.track;
    state.valve = !!state.track;

    state.target = getRequiredAngle();
    state.beam = calculateBeam();

    tone(360, 0.08);

    updateHud();

    setFeedback(
      state.track
        ? "FROST VALVE: TRACK B SELECTED"
        : "FROST VALVE: TRACK A SELECTED"
    );

    if (state.beam.illuminated) {
      win();
    }
  }

  /* =====================================================
     28. DAMAGE SYSTEM
  ===================================================== */

  function damage(message) {
    if (state.won || state.lost) return;

    state.health = Math.max(
      0,
      state.health - 1
    );

    setFeedback(message);
    updateHud();

    tone(120, 0.2);

    if (state.health <= 0) {
      lose("FROST FRACTURE — ARRAY DESTROYED");
    }
  }

  /* =====================================================
     29. FEEDBACK
  ===================================================== */

  function setFeedback(message, success = false) {
    const element = $("#level-feedback");

    if (!element) return;

    element.textContent = message;

    element.classList.toggle(
      "success",
      success
    );
  }

  /* =====================================================
     30. WIN CONDITION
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
     31. LOSE CONDITION
  ===================================================== */

  function lose(message) {
    if (state.won || state.lost) return;

    state.lost = true;

    setFeedback(message);

    addEndButton(
      "RETRY SECTOR",
      "reset"
    );

    tone(120, 0.35);
  }

  /* =====================================================
     32. END BUTTON
  ===================================================== */

  function addEndButton(label, action) {
    if ($("[data-game='end-action']")) return;

    const button = document.createElement("button");

    button.type = "button";
    button.className =
      "menu-button primary next-level-button";

    button.dataset.game = "end-action";
    button.dataset.actionValue = action;

    button.textContent = label;

    const controls = $(".game-controls");

    if (controls) {
      controls.after(button);
    }
  }

  /* =====================================================
     33. PAUSE / RESUME
  ===================================================== */

  function pauseGame() {
    if (
      !isGameScreen() ||
      state.won ||
      state.lost
    ) return;

    state.paused = !state.paused;

    const button = $("[data-game='pause']");

    if (button) {
      button.textContent = state.paused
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
     34. RESTART
  ===================================================== */

  function resetGame() {
    if (!isGameScreen()) return;

    startLevel(state.level);
  }

  /* =====================================================
     35. SOUND SYSTEM
  ===================================================== */

  function tone(frequency, duration) {
    if (!state.settings.sound) return;

    try {
      const AudioContextClass =
        window.AudioContext ||
        window.webkitAudioContext;

      if (!AudioContextClass) return;

      state.audio = state.audio || new AudioContextClass();

      if (state.audio.state === "suspended") {
        state.audio.resume();
      }

      const oscillator = state.audio.createOscillator();
      const gain = state.audio.createGain();

      oscillator.type = "sine";
      oscillator.frequency.value = frequency;

      gain.gain.setValueAtTime(
        0.035,
        state.audio.currentTime
      );

      gain.gain.exponentialRampToValueAtTime(
        0.001,
        state.audio.currentTime + duration
      );

      oscillator.connect(gain);
      gain.connect(state.audio.destination);

      oscillator.start();

      oscillator.stop(
        state.audio.currentTime + duration
      );

    } catch (error) {
      console.warn("CRYO HELIOSTAT: Audio unavailable.");
    }
  }

  /* =====================================================
     36. FULLSCREEN
  ===================================================== */

  async function fullscreen() {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }

    } catch (error) {
      setSubscreen(
        "FULLSCREEN UNAVAILABLE",

        `
        <p class="subscreen-copy">
          Your browser did not allow fullscreen mode.
          Use F11 instead.
        </p>
        `
      );
    }
  }

  /* =====================================================
     37. MENU EVENT HANDLING
  ===================================================== */

  function bind() {
    document.addEventListener("click", event => {
      const element = event.target.closest(
        "[data-action], [data-level], [data-setting], [data-game]"
      );

      if (!element) return;

      // MAIN MENU
      if (element.dataset.action) {
        const action = element.dataset.action;

        if (action === "play") {
          startLevel(
            state.progress.level1Complete ? 2 : 1
          );
        }

        else if (action === "levels") {
          levels();
        }

        else if (action === "instructions") {
          instructions();
        }

        else if (action === "settings") {
          settings();
        }

        else if (action === "back") {
          if (isGameScreen()) {
            levels();
          } else {
            showScreen("title");
          }
        }

        else if (action === "home") {
          showScreen("title");
        }

        return;
      }

      // LEVEL SELECTION
      if (element.dataset.level) {
        if (!element.disabled) {
          startLevel(Number(element.dataset.level));
        }

        return;
      }

      // SETTINGS
      if (element.dataset.setting) {
        const setting = element.dataset.setting;

        if (setting === "sound") {
          state.settings.sound = !state.settings.sound;
        }

        else if (setting === "motion") {
          state.settings.reducedMotion =
            !state.settings.reducedMotion;
        }

        else if (setting === "fullscreen") {
          fullscreen();
          return;
        }

        settings();
        return;
      }

      // GAME CONTROLS
      const action = element.dataset.game;

      if (action === "rotate-left") {
        rotate(-CONFIG.step);
      }

      else if (action === "rotate-right") {
        rotate(CONFIG.step);
      }

      else if (action === "valve") {
        switchValve();
      }

      else if (action === "pause") {
        pauseGame();
      }

      else if (action === "reset") {
        resetGame();
      }

      else if (action === "end-action") {
        const value = element.dataset.actionValue;

        if (value === "next") {
          startLevel(2);
        }

        else if (value === "reset") {
          resetGame();
        }

        else {
          levels();
        }
      }
    });

    /* =================================================
       38. KEYBOARD CONTROLS
    ================================================= */

    window.addEventListener("keydown", event => {
      if (state.screen === "loading") return;

      if (
        event.key === "Escape" ||
        event.key === "Backspace"
      ) {
        if (state.screen === "subscreen") {
          event.preventDefault();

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
        (event.key === "Enter" || event.key === " ")
      ) {
        event.preventDefault();

        startLevel(
          state.progress.level1Complete ? 2 : 1
        );

        return;
      }

      if (!isGameScreen()) return;

      const key = event.key.toLowerCase();

      if (
        ["arrowleft", "arrowright", " "].includes(key)
      ) {
        event.preventDefault();
      }

      if (
        key === "arrowleft" ||
        key === "a"
      ) {
        rotate(-CONFIG.step);
      }

      else if (
        key === "arrowright" ||
        key === "d"
      ) {
        rotate(CONFIG.step);
      }

      else if (key === "v") {
        switchValve();
      }

      else if (key === "p" || key === " ") {
        pauseGame();
      }

      else if (key === "r") {
        resetGame();
      }
    });

    /* =================================================
       39. FULLSCREEN RESIZE
    ================================================= */

    document.addEventListener("fullscreenchange", () => {
      resize();

      if (
        state.screen === "subscreen" &&
        DOM.subscreenTitle.textContent === "SYSTEM SETTINGS"
      ) {
        settings();
      }
    });

    /* =================================================
       40. POINTER CONTROLS
    ================================================= */

    const stage = DOM.subscreenContent;

    stage.addEventListener("pointerdown", event => {
      if (
        !isGameScreen() ||
        !state.gameCanvas ||
        !state.gameCanvas.contains(event.target)
      ) {
        return;
      }

      const rect = state.gameCanvas.getBoundingClientRect();

      state.pointer = {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top
      };
    });

    stage.addEventListener("pointerup", event => {
      if (
        !state.pointer ||
        !isGameScreen() ||
        !state.gameCanvas
      ) {
        state.pointer = null;
        return;
      }

      const rect = state.gameCanvas.getBoundingClientRect();

      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;

      const dx = x - state.pointer.x;
      const dy = y - state.pointer.y;

      if (
        Math.abs(dx) > 12 &&
        Math.abs(dx) > Math.abs(dy)
      ) {
        rotate(
          dx > 0 ? CONFIG.step : -CONFIG.step
        );
      } else {
        const g = geometry();

        if (
          Math.hypot(
            x - g.mirror.x,
            y - g.mirror.y
          ) < 55
        ) {
          rotate(
            x > g.mirror.x
              ? CONFIG.step
              : -CONFIG.step
          );
        }
      }

      state.pointer = null;
    });

    stage.addEventListener("pointercancel", () => {
      state.pointer = null;
    });
  }

  /* =====================================================
     41. START GAME ENGINE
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

/* CRYO HELIOSTAT — Interactive Game */
(() => {
  "use strict";

  const CONFIG = {
    particleCount: 72,
    loadingDuration: 1550,
    rotationStep: 15,
    levels: {
      1: {
        name: "FIRST LIGHT",
        target: 90,
        description: "Align the first heliostat mirror to guide light into the collector."
      },
      2: {
        name: "FROST LINE",
        target: 135,
        description: "Find the correct mirror angle to activate the collector."
      }
    }
  };

  const DOM = {
    canvas: document.getElementById("game-canvas"),
    loading: document.getElementById("loading-screen"),
    progress: document.getElementById("loading-progress"),
    percent: document.getElementById("loading-percent"),
    message: document.getElementById("loading-message"),
    title: document.getElementById("title-screen"),
    subscreen: document.getElementById("subscreen"),
    subscreenTitle: document.getElementById("subscreen-title"),
    subscreenContent: document.getElementById("subscreen-content")
  };

  if (!DOM.canvas || !DOM.subscreenContent) {
    console.error("Required HTML elements are missing.");
    return;
  }

  const ctx = DOM.canvas.getContext("2d", { alpha: false });

  const state = {
    screen: "loading",
    running: true,
    lastTime: 0,
    width: 0,
    height: 0,
    dpr: 1,
    particles: [],
    currentLevel: 1,
    angle: 0,
    completed: { 1: false, 2: false },
    unlockedLevel: 1,
    settings: {
      sound: true,
      reducedMotion: false
    }
  };

  /* SAVE AND LOAD PROGRESS */

  function loadProgress() {
    try {
      const saved = JSON.parse(
        localStorage.getItem("cryoHeliostatProgress") || "{}"
      );

      state.completed[1] = Boolean(saved.completed1);
      state.completed[2] = Boolean(saved.completed2);
      state.unlockedLevel = state.completed[1] ? 2 : 1;
    } catch (error) {
      state.unlockedLevel = 1;
    }
  }

  function saveProgress() {
    try {
      localStorage.setItem(
        "cryoHeliostatProgress",
        JSON.stringify({
          completed1: state.completed[1],
          completed2: state.completed[2]
        })
      );
    } catch (error) {
      console.warn("Progress could not be saved.");
    }
  }

  /* INITIALIZATION */

  function initialize() {
    loadProgress();
    resizeCanvas();
    createParticles();
    bindInput();
    startLoadingSequence();

    window.addEventListener("resize", resizeCanvas);

    requestAnimationFrame(gameLoop);
  }

  function resizeCanvas() {
    const rect = DOM.canvas.getBoundingClientRect();

    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.width = Math.max(1, rect.width);
    state.height = Math.max(1, rect.height);

    DOM.canvas.width = state.width * state.dpr;
    DOM.canvas.height = state.height * state.dpr;

    ctx.setTransform(
      state.dpr,
      0,
      0,
      state.dpr,
      0,
      0
    );

    drawBackground();
  }

  /* BACKGROUND PARTICLES */

  function createParticles() {
    state.particles = Array.from(
      { length: CONFIG.particleCount },
      () => ({
        x: Math.random() * state.width,
        y: Math.random() * state.height,
        radius: Math.random() * 1.6 + 0.3,
        speed: Math.random() * 10 + 3,
        drift: (Math.random() - 0.5) * 7,
        alpha: Math.random() * 0.45 + 0.12
      })
    );
  }

  function gameLoop(timestamp) {
    if (!state.running) return;

    const delta = state.lastTime
      ? Math.min((timestamp - state.lastTime) / 1000, 0.05)
      : 0;

    state.lastTime = timestamp;

    update(delta);
    render();

    requestAnimationFrame(gameLoop);
  }

  function update(delta) {
    if (state.settings.reducedMotion) return;

    state.particles.forEach(particle => {
      particle.y -= particle.speed * delta;
      particle.x += particle.drift * delta;

      if (particle.y < -5) {
        particle.y = state.height + 5;
        particle.x = Math.random() * state.width;
      }

      if (particle.x < -5) {
        particle.x = state.width + 5;
      }

      if (particle.x > state.width + 5) {
        particle.x = -5;
      }
    });
  }

  function render() {
    drawBackground();
    drawParticles();
    drawGlow();
  }

  function drawBackground() {
    const gradient = ctx.createLinearGradient(
      0, 0, state.width, state.height
    );

    gradient.addColorStop(0, "#071522");
    gradient.addColorStop(0.55, "#0b2436");
    gradient.addColorStop(1, "#06111e");

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, state.width, state.height);

    ctx.save();

    ctx.strokeStyle = "rgba(113, 190, 218, 0.055)";
    ctx.lineWidth = 1;

    for (let x = 0; x <= state.width; x += 52) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, state.height);
      ctx.stroke();
    }

    for (let y = 0; y <= state.height; y += 52) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(state.width, y);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawParticles() {
    ctx.save();

    state.particles.forEach(particle => {
      ctx.beginPath();
      ctx.fillStyle = `rgba(150,225,245,${particle.alpha})`;

      ctx.arc(
        particle.x,
        particle.y,
        particle.radius,
        0,
        Math.PI * 2
      );

      ctx.fill();
    });

    ctx.restore();
  }

  function drawGlow() {
    const glow = ctx.createRadialGradient(
      state.width * 0.76,
      state.height * 0.48,
      0,
      state.width * 0.76,
      state.height * 0.48,
      Math.max(state.width, state.height) * 0.58
    );

    glow.addColorStop(0, "rgba(49,153,190,0.11)");
    glow.addColorStop(1, "rgba(4,14,24,0)");

    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, state.width, state.height);
  }

  /* LOADING SCREEN */

  function startLoadingSequence() {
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

      const eased = 1 - Math.pow(1 - progress, 3);
      const value = Math.round(eased * 100);

      DOM.progress.style.width = `${value}%`;
      DOM.percent.textContent =
        `${String(value).padStart(2, "0")}%`;

      DOM.message.textContent =
        messages[
          Math.min(
            messages.length - 1,
            Math.floor(progress * messages.length)
          )
        ];

      if (progress < 1) {
        requestAnimationFrame(tick);
      } else {
        setTimeout(() => {
          DOM.loading.classList.add("is-done");
          showScreen("title");
        }, 260);
      }
    }

    requestAnimationFrame(tick);
  }

  /* SCREEN MANAGEMENT */

  function showScreen(screen) {
    state.screen = screen;

    DOM.title.classList.toggle(
      "is-hidden",
      screen !== "title"
    );

    DOM.subscreen.classList.toggle(
      "is-hidden",
      screen !== "subscreen"
    );
  }

  function openSubscreen(title, content) {
    DOM.subscreenTitle.textContent = title;
    DOM.subscreenContent.innerHTML = content;

    showScreen("subscreen");
  }

  /* HOW TO PLAY */

  function openInstructions() {
    openSubscreen(
      "HOW TO PLAY",
      `
        <p class="subscreen-copy">
          Redirect the incoming light beam into the cryogenic collector
          by rotating the heliostat mirror.
        </p>

        <ol class="manual-list">
          <li>Choose an unlocked level.</li>
          <li>Rotate the mirror in 15-degree steps.</li>
          <li>Match the target angle to activate the collector.</li>
          <li>Complete Level 1 to unlock Level 2.</li>
          <li>Your progress is saved in this browser.</li>
        </ol>

        <p class="subscreen-copy">
          Keyboard controls: LEFT and RIGHT arrow keys to rotate.
          Press ESC to return to the main menu.
        </p>
      `
    );
  }

  /* LEVEL SELECTION */

  function openLevels() {
    const levelTwoUnlocked = state.unlockedLevel >= 2;

    openSubscreen(
      "LEVEL SELECTION",
      `
        <p class="subscreen-copy">
          Select a training sector. Complete each sector
          to unlock the next one.
        </p>

        <div class="level-grid level-grid-two">

          <button class="level-tile available" data-level="1">
            <span>SECTOR 01</span>
            <strong>FIRST LIGHT</strong>
            <small>Mirror alignment / 90° target</small>
            <b>
              ${state.completed[1] ? "✓ COMPLETED" : "● UNLOCKED"}
            </b>
          </button>

          <button
            class="level-tile ${levelTwoUnlocked ? "available" : "locked"}"
            data-level="2"
            ${levelTwoUnlocked ? "" : "disabled"}
          >
            <span>SECTOR 02</span>
            <strong>FROST LINE</strong>
            <small>Precision alignment / 135° target</small>
            <b>
              ${
                state.completed[2]
                  ? "✓ COMPLETED"
                  : levelTwoUnlocked
                    ? "● UNLOCKED"
                    : "LOCKED"
              }
            </b>
          </button>

        </div>
      `
    );
  }

  /* SETTINGS */

  function openSettings() {
    openSubscreen(
      "SYSTEM SETTINGS",
      `
        <div class="setting-row">
          <span>AMBIENT PARTICLES</span>

          <button data-setting="motion">
            ${state.settings.reducedMotion ? "REDUCED" : "ON"}
          </button>
        </div>

        <div class="setting-row">
          <span>INTERFACE SOUND</span>

          <button data-setting="sound">
            ${state.settings.sound ? "ON" : "OFF"}
          </button>
        </div>

        <div class="setting-row">
          <span>FULLSCREEN</span>

          <button data-setting="fullscreen">
            ${document.fullscreenElement ? "EXIT" : "ENTER"}
          </button>
        </div>

        <p class="subscreen-copy">
          BUILD 1.0.0 // CRYO HELIOSTAT
        </p>
      `
    );
  }

  /* START LEVEL */

  function startLevel(levelNumber) {
    const level = CONFIG.levels[levelNumber];

    if (!level || levelNumber > state.unlockedLevel) {
      return;
    }

    state.currentLevel = levelNumber;
    state.angle = 0;

    renderLevel();
  }

  /* GAME INTERFACE */

  function renderLevel(
    feedback = "Rotate the mirror until its angle matches the target."
  ) {
    const level = CONFIG.levels[state.currentLevel];
    const complete = state.completed[state.currentLevel];

    openSubscreen(
      `SECTOR 0${state.currentLevel} // ${level.name}`,
      `
        <div class="game-hud">

          <div class="game-hud-cell">
            <span>SECTOR</span>
            <strong>0${state.currentLevel} / 02</strong>
          </div>

          <div class="game-hud-cell">
            <span>ARRAY STATUS</span>
            <strong>${complete ? "STABLE" : "ALIGNING"}</strong>
          </div>

          <div class="game-hud-cell">
            <span>ROTATION STEP</span>
            <strong>15°</strong>
          </div>

        </div>

        <p class="subscreen-copy">
          ${level.description}
        </p>

        <div class="puzzle-stage ${complete ? "beam-active" : ""}">

          <div class="puzzle-floor-grid"></div>

          <div class="puzzle-sun">
            <i></i>
          </div>

          <div class="puzzle-beam"></div>

          <div
            class="puzzle-mirror"
            style="transform:rotate(${state.angle}deg)"
          >
            <i></i>
          </div>

          <div class="puzzle-collector">
            <i></i>
          </div>

          <span class="stage-label source-label">
            LIGHT SOURCE
          </span>

          <span class="stage-label mirror-label">
            HELIOSTAT
          </span>

          <span class="stage-label target-label">
            COLLECTOR
          </span>

        </div>

        <div class="alignment-panel">

          <div>
            <span class="readout-key">CURRENT ANGLE</span>
            <strong>${state.angle}°</strong>
          </div>

          <div>
            <span class="readout-key">TARGET ANGLE</span>
            <strong>${level.target}°</strong>
          </div>

        </div>

        <p class="subscreen-copy">
          Use the controls below or your keyboard arrow keys.
        </p>

        <div class="game-controls">

          <button
            class="menu-button"
            data-game-action="left"
            ${complete ? "disabled" : ""}
          >
            ↶ ROTATE LEFT
          </button>

          <button
            class="menu-button primary"
            data-game-action="right"
            ${complete ? "disabled" : ""}
          >
            ROTATE RIGHT ↷
          </button>

        </div>

        <div class="level-feedback ${complete ? "success" : ""}">
          ${
            complete
              ? "COLLECTOR ACTIVATED — SECTOR COMPLETE"
              : feedback
          }
        </div>

        ${
          complete && state.currentLevel === 1
            ? `
              <button
                class="menu-button primary"
                data-game-action="next"
              >
                UNLOCKED: PROCEED TO LEVEL 2 ↗
              </button>
            `
            : ""
        }

        ${
          complete && state.currentLevel === 2
            ? `
              <button
                class="menu-button primary"
                data-game-action="levels"
              >
                CAMPAIGN COMPLETE ↗
              </button>
            `
            : ""
        }

        <button
          class="menu-button back-button"
          data-game-action="levels"
        >
          ← LEVEL SELECTION
        </button>
      `
    );
  }

  /* MIRROR ROTATION */

  function rotateMirror(direction) {
    if (state.completed[state.currentLevel]) {
      return;
    }

    const level = CONFIG.levels[state.currentLevel];

    state.angle =
      (state.angle + direction * CONFIG.rotationStep + 180) % 180;

    playTone(440 + state.angle * 2);

    if (state.angle === level.target) {
      state.completed[state.currentLevel] = true;

      if (state.currentLevel === 1) {
        state.unlockedLevel = 2;
      }

      saveProgress();

      renderLevel(
        "Perfect alignment. The collector is now receiving light."
      );
    } else {
      const difference = Math.min(
        (level.target - state.angle + 180) % 180,
        (state.angle - level.target + 180) % 180
      );

      renderLevel(
        `${difference}° away from target. Keep adjusting the mirror.`
      );
    }
  }

  /* SOUND */

  function playTone(frequency) {
    if (!state.settings.sound) return;

    try {
      const AudioContextClass =
        window.AudioContext || window.webkitAudioContext;

      if (!AudioContextClass) return;

      const audio = new AudioContextClass();
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();

      oscillator.type = "sine";
      oscillator.frequency.value = frequency;

      gain.gain.setValueAtTime(0.045, audio.currentTime);

      gain.gain.exponentialRampToValueAtTime(
        0.001,
        audio.currentTime + 0.09
      );

      oscillator.connect(gain);
      gain.connect(audio.destination);

      oscillator.start();
      oscillator.stop(audio.currentTime + 0.09);

      oscillator.onended = () => audio.close();
    } catch (error) {
      console.warn("Audio unavailable.");
    }
  }

  /* FULLSCREEN */

  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch (error) {
      console.warn("Fullscreen unavailable.", error);
    }

    openSettings();
  }

  /* INPUT EVENTS */

  function bindInput() {
    document.querySelectorAll("[data-action]").forEach(button => {
      button.addEventListener("click", () => {
        handleAction(button.dataset.action);
      });
    });

    DOM.subscreenContent.addEventListener("click", event => {

      const levelButton = event.target.closest("[data-level]");

      if (levelButton && !levelButton.disabled) {
        startLevel(Number(levelButton.dataset.level));
        return;
      }

      const settingButton = event.target.closest("[data-setting]");

      if (settingButton) {
        const setting = settingButton.dataset.setting;

        if (setting === "motion") {
          state.settings.reducedMotion =
            !state.settings.reducedMotion;

          openSettings();
        }

        if (setting === "sound") {
          state.settings.sound = !state.settings.sound;
          openSettings();
          playTone(660);
        }

        if (setting === "fullscreen") {
          toggleFullscreen();
        }

        return;
      }

      const gameButton =
        event.target.closest("[data-game-action]");

      if (!gameButton || gameButton.disabled) return;

      const action = gameButton.dataset.gameAction;

      if (action === "left") {
        rotateMirror(-1);
      }

      if (action === "right") {
        rotateMirror(1);
      }

      if (action === "next") {
        startLevel(2);
      }

      if (action === "levels") {
        openLevels();
      }
    });

    window.addEventListener("keydown", handleKeyDown);
  }

  /* KEYBOARD CONTROLS */

  function handleKeyDown(event) {
    if (state.screen === "loading") return;

    if (
      event.key === "Escape" ||
      event.key === "Backspace"
    ) {
      if (state.screen === "subscreen") {
        showScreen("title");
      }
      return;
    }

    const gameVisible =
      state.screen === "subscreen" &&
      DOM.subscreenTitle.textContent.includes("SECTOR");

    if (gameVisible && event.key === "ArrowLeft") {
      event.preventDefault();
      rotateMirror(-1);
    }

    if (gameVisible && event.key === "ArrowRight") {
      event.preventDefault();
      rotateMirror(1);
    }

    if (event.key === "Enter" && state.screen === "title") {
      event.preventDefault();
      startLevel(1);
    }
  }

  /* MAIN MENU ACTIONS */

  function handleAction(action) {
    switch (action) {
      case "play":
        startLevel(1);
        break;

      case "levels":
        openLevels();
        break;

      case "instructions":
        openInstructions();
        break;

      case "settings":
        openSettings();
        break;

      case "back":
        showScreen("title");
        break;
    }
  }

  /* START APPLICATION */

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
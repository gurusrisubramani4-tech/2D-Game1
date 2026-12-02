/* CRYO HELIOSTAT — foundation build
   Vanilla JavaScript / HTML5 Canvas
   Future gameplay systems can be added to the Game and Input modules below.
*/
(() => {
  "use strict";

  const CONFIG = {
    canvas: { background: "#071725", particleCount: 72 },
    loadingDuration: 1550,
    keys: { confirm: ["Enter", " "], back: ["Escape", "Backspace"] }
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

  const ctx = DOM.canvas.getContext("2d", { alpha: false });
  const state = {
    screen: "loading",
    previousScreen: "title",
    running: false,
    lastTime: 0,
    elapsed: 0,
    width: 0,
    height: 0,
    dpr: 1,
    particles: [],
    pointer: { x: 0, y: 0, active: false },
    settings: { sound: true, reducedMotion: false }
  };

  /* ---------- INITIALIZATION ---------- */
  function initialize() {
    resizeCanvas();
    createAmbientParticles();
    bindInput();
    startLoadingSequence();
    window.addEventListener("resize", resizeCanvas, { passive: true });
    state.running = true;
    requestAnimationFrame(gameLoop);
  }

  function resizeCanvas() {
    const rect = DOM.canvas.getBoundingClientRect();
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.width = Math.max(1, rect.width);
    state.height = Math.max(1, rect.height);
    DOM.canvas.width = Math.round(state.width * state.dpr);
    DOM.canvas.height = Math.round(state.height * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    drawBackground();
  }

  function createAmbientParticles() {
    state.particles = Array.from({ length: CONFIG.canvas.particleCount }, () => ({
      x: Math.random() * state.width,
      y: Math.random() * state.height,
      radius: Math.random() * 1.6 + 0.3,
      speed: Math.random() * 10 + 3,
      drift: (Math.random() - 0.5) * 7,
      alpha: Math.random() * 0.45 + 0.12
    }));
  }

  /* ---------- GAME LOOP ---------- */
  function gameLoop(timestamp) {
    if (!state.running) return;
    const delta = state.lastTime ? Math.min((timestamp - state.lastTime) / 1000, 0.05) : 0;
    state.lastTime = timestamp;
    state.elapsed += delta;
    update(delta);
    render();
    requestAnimationFrame(gameLoop);
  }

  /* ---------- UPDATE ---------- */
  function update(delta) {
    if (state.settings.reducedMotion) return;
    state.particles.forEach((particle) => {
      particle.y -= particle.speed * delta;
      particle.x += particle.drift * delta;
      if (particle.y < -5) {
        particle.y = state.height + 5;
        particle.x = Math.random() * state.width;
      }
      if (particle.x < -5) particle.x = state.width + 5;
      if (particle.x > state.width + 5) particle.x = -5;
    });
  }

  /* ---------- RENDERING ---------- */
  function render() {
    drawBackground();
    drawParticles();
    drawAmbientGlow();
  }

  function drawBackground() {
    const gradient = ctx.createLinearGradient(0, 0, state.width, state.height);
    gradient.addColorStop(0, "#071522");
    gradient.addColorStop(0.55, "#0b2436");
    gradient.addColorStop(1, "#06111e");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, state.width, state.height);

    // Subtle technical grid; deliberately low contrast behind the UI.
    const grid = 52;
    ctx.save();
    ctx.strokeStyle = "rgba(113, 190, 218, 0.055)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= state.width; x += grid) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, state.height); ctx.stroke();
    }
    for (let y = 0; y <= state.height; y += grid) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(state.width, y); ctx.stroke();
    }
    ctx.restore();
  }

  function drawParticles() {
    ctx.save();
    state.particles.forEach((particle) => {
      ctx.beginPath();
      ctx.fillStyle = `rgba(150, 225, 245, ${particle.alpha})`;
      ctx.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  function drawAmbientGlow() {
    const glow = ctx.createRadialGradient(
      state.width * 0.76, state.height * 0.48, 0,
      state.width * 0.76, state.height * 0.48, Math.max(state.width, state.height) * 0.58
    );
    glow.addColorStop(0, "rgba(49, 153, 190, 0.11)");
    glow.addColorStop(1, "rgba(4, 14, 24, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, state.width, state.height);
  }

  /* ---------- LOADING + SCREENS ---------- */
  function startLoadingSequence() {
    const messages = ["INITIALIZING VAULT SYSTEMS", "CALIBRATING HELIOSTAT ARRAY", "SYNCHRONIZING CRYO CORE", "SYSTEMS READY"];
    const start = performance.now();
    function tick(now) {
      const progress = Math.min((now - start) / CONFIG.loadingDuration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const value = Math.round(eased * 100);
      DOM.progress.style.width = `${value}%`;
      DOM.percent.textContent = `${String(value).padStart(2, "0")}%`;
      DOM.message.textContent = messages[Math.min(messages.length - 1, Math.floor(progress * messages.length))];
      if (progress < 1) {
        requestAnimationFrame(tick);
      } else {
        window.setTimeout(() => {
          DOM.loading.classList.add("is-done");
          showScreen("title");
        }, 260);
      }
    }
    requestAnimationFrame(tick);
  }

  function showScreen(screenName) {
    state.screen = screenName;
    DOM.title.classList.toggle("is-hidden", screenName !== "title");
    DOM.subscreen.classList.toggle("is-hidden", screenName !== "subscreen");
  }

  function openSubscreen(type) {
    state.previousScreen = state.screen;
    const views = {
      instructions: {
        title: "FIELD MANUAL",
        content: `<p class="subscreen-copy">The heliostat array is designed to redirect concentrated light through a sequence of precision mirrors and into mobile collectors. Your objective in the full game will be to <strong>route light, manage timing, and protect the cryogenic infrastructure.</strong></p><ol class="manual-list"><li>Rotate mirror mounts to redirect the incoming light beam.</li><li>Keep each moving collector illuminated for the required interval.</li><li>Watch for electromagnetic pulses that can temporarily lock controls.</li><li>Avoid brittle frost fractures and preserve the vault structure.</li></ol><p class="subscreen-copy">Gameplay systems are intentionally not active in this foundation build.</p>`
      },
      levels: {
        title: "LEVEL SELECT",
        content: `<p class="subscreen-copy">Choose a training sector. Additional sectors will unlock as the campaign is developed.</p><div class="level-grid"><button class="level-tile" data-level="01"><span>SECTOR 01</span>FIRST LIGHT</button><button class="level-tile locked" disabled><span>SECTOR 02</span>FROST LINE</button><button class="level-tile locked" disabled><span>SECTOR 03</span>DEEP ARRAY</button></div>`
      },
      settings: {
        title: "SYSTEM SETTINGS",
        content: `<div class="setting-row"><span>AMBIENT PARTICLES</span><button data-setting="motion">${state.settings.reducedMotion ? "REDUCED" : "ON"}</button></div><div class="setting-row"><span>INTERFACE SOUND</span><button data-setting="sound">${state.settings.sound ? "ON" : "OFF"}</button></div><p class="subscreen-copy">Settings are local to this session in the foundation build.</p>`
      }
    };
    const view = views[type];
    if (!view) return;
    DOM.subscreenTitle.textContent = view.title;
    DOM.subscreenContent.innerHTML = view.content;
    showScreen("subscreen");
  }

  function startGamePlaceholder() {
    DOM.subscreenTitle.textContent = "ARRAY OFFLINE";
    DOM.subscreenContent.innerHTML = `<p class="subscreen-copy">The game foundation is ready. The interactive puzzle phase has not been implemented yet.</p><p class="subscreen-copy">Next phase: build the first playable vault room, mirror rotation, light-ray collision and collector activation.</p>`;
    showScreen("subscreen");
  }

  /* ---------- INPUT HANDLING ---------- */
  function bindInput() {
    document.querySelectorAll("[data-action]").forEach((button) => {
      button.addEventListener("click", () => handleAction(button.dataset.action));
    });

    DOM.subscreenContent.addEventListener("click", (event) => {
      const setting = event.target.closest("[data-setting]");
      if (!setting) return;
      const key = setting.dataset.setting;
      if (key === "motion") state.settings.reducedMotion = !state.settings.reducedMotion;
      if (key === "sound") state.settings.sound = !state.settings.sound;
      openSubscreen("settings");
    });

    window.addEventListener("keydown", handleKeyDown);
    DOM.canvas.addEventListener("mousemove", (event) => {
      const rect = DOM.canvas.getBoundingClientRect();
      state.pointer.x = event.clientX - rect.left;
      state.pointer.y = event.clientY - rect.top;
      state.pointer.active = true;
    });
    DOM.canvas.addEventListener("mouseleave", () => { state.pointer.active = false; });
    DOM.canvas.addEventListener("click", () => {
      // Canvas pointer input is reserved for future in-world interactions.
    });
  }

  function handleAction(action) {
    switch (action) {
      case "play": startGamePlaceholder(); break;
      case "levels": openSubscreen("levels"); break;
      case "instructions": openSubscreen("instructions"); break;
      case "settings": openSubscreen("settings"); break;
      case "back": showScreen("title"); break;
      default: break;
    }
  }

  function handleKeyDown(event) {
    if (state.screen === "loading") return;
    if (CONFIG.keys.back.includes(event.key)) {
      if (state.screen === "subscreen") showScreen("title");
      return;
    }
    if (CONFIG.keys.confirm.includes(event.key) && state.screen === "title") {
      event.preventDefault();
      startGamePlaceholder();
    }
  }

  // Boot only after the document is ready.
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize, { once: true });
  } else {
    initialize();
  }
})();


import { CONFIG } from "./config.js";
import { state } from "./state.js";

export function loadProgress() {
  try {
    const data = JSON.parse(
      localStorage.getItem(CONFIG.storageKey) || "{}"
    );

    state.progress = {
      level1: !!data.level1,
      level2: !!data.level2
    };

    state.sound = data.sound !== false;
    state.reducedMotion = !!data.reducedMotion;

  } catch (error) {
    console.warn("Progress loading failed:", error);
  }
}

export function saveProgress() {
  try {
    localStorage.setItem(
      CONFIG.storageKey,
      JSON.stringify({
        ...state.progress,
        sound: state.sound,
        reducedMotion: state.reducedMotion
      })
    );

  } catch (error) {
    console.warn("Progress saving failed:", error);
  }
}

export function unlockLevel(level) {
  if (level === 1) {
    state.progress.level1 = true;
  }

  if (level === 2) {
    state.progress.level1 = true;
    state.progress.level2 = true;
  }

  saveProgress();
}

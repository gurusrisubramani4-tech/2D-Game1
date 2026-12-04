import { state } from "./state.js";

const EMP_CONFIG = {
  cooldown: 18,
  lockDuration: 3
};

export function updateEMP(deltaTime) {
  if (state.paused || state.ended) {
    return;
  }

  if (state.empLocked) {
    state.empRemaining -= deltaTime;

    if (state.empRemaining <= 0) {
      state.empLocked = false;
      state.empRemaining = 0;
      state.message = "EMP lock released. Controls restored.";
    }

    return;
  }

  if (state.empCooldown > 0) {
    state.empCooldown -= deltaTime;
  }

  if (state.empCooldown <= 0) {
    activateEMP();
  }
}

export function activateEMP() {
  if (state.empLocked || state.ended) {
    return;
  }

  state.empLocked = true;
  state.empRemaining = EMP_CONFIG.lockDuration;
  state.empCooldown = EMP_CONFIG.cooldown;

  state.message = "EMP PULSE! Mirror controls temporarily locked.";
}

export function isEMPLocked() {
  return state.empLocked;
}

export function getEMPStatus() {
  return {
    locked: state.empLocked,
    remaining: Math.max(0, state.empRemaining),
    cooldown: Math.max(0, state.empCooldown)
  };
}

export function resetEMP() {
  state.empLocked = false;
  state.empRemaining = 0;
  state.empCooldown = EMP_CONFIG.cooldown;
}
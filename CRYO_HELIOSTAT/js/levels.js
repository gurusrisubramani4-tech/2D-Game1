/* =========================================
   CRYO HELIOSTAT
   LEVEL MANAGEMENT
========================================= */

import { CONFIG } from "./config.js";
import { resetState, state } from "./state.js";
import { loadProgress } from "./storage.js";

export function startLevel(levelNumber = 1) {

    const progress = loadProgress();

    const number = Math.max(
        1,
        Math.min(CONFIG.levels.length, levelNumber)
    );

    if (number > (progress.unlocked || 1)) {
        return false;
    }

    state.levelIndex = number - 1;

    resetState(CONFIG.levels[state.levelIndex]);

    return true;
}


export function currentLevel() {

    return CONFIG.levels[state.levelIndex];

}


export function nextLevel() {

    const next = state.levelIndex + 2;

    if (next <= CONFIG.levels.length) {

        return startLevel(next);

    }

    return false;

}
/* =========================================
   CRYO HELIOSTAT
   12 HOUR TIMER SYSTEM
========================================= */

import { CONFIG } from "./config.js";
import { state } from "./state.js";


export function updateTimer(dt) {

    if (!state.running || state.paused) {
        return;
    }

    state.elapsed += dt;


    const progress = Math.min(
        1,
        state.elapsed / CONFIG.dayDurationSeconds
    );


    state.hours =
        progress * CONFIG.targetHours;


    if (progress >= 1) {

        state.hours = CONFIG.targetHours;

        state.running = false;

        state.gameOver = true;

        state.message =
            "12-hour cycle completed!";

    }

}


export function getFormattedTime() {

    const hours = Math.floor(state.hours);

    const minutes = Math.floor(
        (state.hours - hours) * 60
    );

    return (
        String(hours).padStart(2, "0") +
        ":" +
        String(minutes).padStart(2, "0")
    );

}


export function getTimeProgress() {

    return Math.min(
        100,
        (state.hours / CONFIG.targetHours) * 100
    );

}


export function resetTimer() {

    state.elapsed = 0;

    state.hours = 0;

}
/* =========================================
   CRYO HELIOSTAT
   HUD SYSTEM
========================================= */

import { state } from "./state.js";
import { getFormattedTime, getTimeProgress } from "./timer.js";


export function updateHUD() {

    const timeElement =
        document.getElementById("gameTime");

    const scoreElement =
        document.getElementById("gameScore");

    const levelElement =
        document.getElementById("levelNumber");

    const messageElement =
        document.getElementById("gameMessage");

    const progressElement =
        document.getElementById("timeProgress");


    if (timeElement) {

        timeElement.textContent =
            getFormattedTime();

    }


    if (scoreElement) {

        scoreElement.textContent =
            state.score;

    }


    if (levelElement) {

        levelElement.textContent =
            state.levelIndex + 1;

    }


    if (messageElement) {

        messageElement.textContent =
            state.message;

    }


    if (progressElement) {

        progressElement.style.width =
            getTimeProgress() + "%";

    }


    const litCount =
        state.collectors.filter(
            collector => collector.lit
        ).length;


    const collectorElement =
        document.getElementById("collectorCount");

    if (collectorElement) {

        collectorElement.textContent =
            `${litCount}/${state.collectors.length}`;

    }

}
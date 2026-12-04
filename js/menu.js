/* =========================================
   CRYO HELIOSTAT
   MAIN MENU AND NAVIGATION
========================================= */

import { startLevel } from "./levels.js";
import { loadProgress } from "./storage.js";
import { state } from "./state.js";


// Show Main Menu
export function showMenu(onStart) {

    const menu = document.getElementById("gameMenu");

    if (!menu) {
        onStart(1);
        return;
    }

    const progress = loadProgress();

    menu.hidden = false;

    menu.innerHTML = `

        <section class="menu-card">

            <h1>CRYO HELIOSTAT</h1>

            <p>
                Keep the moving collectors illuminated
                through the 12-hour cycle.
            </p>

            <button id="startGame">
                START GAME
            </button>

            <p class="menu-hint">
                Unlocked Level: ${progress.unlocked || 1}
            </p>

        </section>

    `;


    document
        .getElementById("startGame")
        .addEventListener("click", () => {

            menu.hidden = true;

            startLevel(1);

            onStart(1);

        });

}


// Hide Menu
export function hideMenu() {

    const menu = document.getElementById("gameMenu");

    if (menu) {
        menu.hidden = true;
    }

}


// Show End Menu
export function showEndMenu(onRestart, onNext) {

    const menu = document.getElementById("gameMenu");

    if (!menu) return;

    menu.hidden = false;

    menu.innerHTML = `

        <section class="menu-card">

            <h2>
                ${state.won ? "LEVEL COMPLETE" : "CYCLE FAILED"}
            </h2>

            <p>
                ${state.message}
            </p>

            <button id="restartGame">
                RESTART
            </button>

            <button id="nextGame">
                NEXT LEVEL
            </button>

        </section>

    `;


    menu.querySelector("#restartGame").onclick = onRestart;

    menu.querySelector("#nextGame").onclick = onNext;

}
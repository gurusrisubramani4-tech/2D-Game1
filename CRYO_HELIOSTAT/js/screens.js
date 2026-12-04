/* =========================================
   CRYO HELIOSTAT
   GAME SCREENS
========================================= */

import { state } from "./state.js";
import { completeLevel } from "./storage.js";


export function pauseGame() {

    if (!state.running || state.gameOver) return;

    state.paused = true;

    showScreen(
        "PAUSED",
        "Game is paused.",
        "RESUME"
    );

}


export function resumeGame() {

    state.paused = false;

    hideScreen();

}


export function winGame() {

    if (state.gameOver) return;

    state.running = false;

    state.gameOver = true;

    state.won = true;

    state.message =
        "All collectors successfully illuminated!";

    completeLevel(
        state.levelIndex + 1,
        state.score
    );

    showScreen(
        "LEVEL COMPLETE",
        state.message,
        "CONTINUE"
    );

}


export function loseGame(message = "The heliostat cycle failed.") {

    state.running = false;

    state.gameOver = true;

    state.won = false;

    state.message = message;

    showScreen(
        "GAME OVER",
        message,
        "RETRY"
    );

}


export function showScreen(title, message, buttonText) {

    let screen = document.getElementById("gameScreen");

    if (!screen) {

        screen = document.createElement("div");

        screen.id = "gameScreen";

        document.body.appendChild(screen);

    }

    screen.innerHTML = `
        <div class="screen-card">
            <h2>${title}</h2>
            <p>${message}</p>
            <button id="screenAction">${buttonText}</button>
        </div>
    `;

    screen.hidden = false;

    const button =
        document.getElementById("screenAction");

    button.addEventListener("click", () => {

        if (state.won) {

            hideScreen();

        } else if (state.paused) {

            resumeGame();

        } else {

            window.location.reload();

        }

    });

}


export function hideScreen() {

    const screen =
        document.getElementById("gameScreen");

    if (screen) {

        screen.hidden = true;

    }

}
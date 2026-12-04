/* =========================================
   CRYO HELIOSTAT
   KEYBOARD CONTROLS
========================================= */

import { state } from "./state.js";
import {
    rotateSelected,
    moveSelected,
    selectMirror
} from "./mirror.js";

import { triggerEMP } from "./emp.js";


export function setupControls() {

    window.addEventListener("keydown", handleKeyDown);

    window.addEventListener("keyup", handleKeyUp);

}


function handleKeyDown(event) {

    const key = event.key.toLowerCase();

    if (
        ["arrowleft", "arrowright", "arrowup", "arrowdown", " "]
        .includes(key)
    ) {
        event.preventDefault();
    }

    if (state.paused || !state.running) return;

    if (state.keys.has(key)) return;

    state.keys.add(key);


    switch (key) {

        case "arrowleft":
        case "a":
            moveSelected(-12);
            break;

        case "arrowright":
        case "d":
            moveSelected(12);
            break;

        case "arrowup":
        case "w":
            rotateSelected(-1);
            break;

        case "arrowdown":
        case "s":
            rotateSelected(1);
            break;

        case "q":
            selectMirror(state.selectedMirror - 1);
            break;

        case "e":
            selectMirror(state.selectedMirror + 1);
            break;

        case " ":
            triggerEMP();
            break;

    }

}


function handleKeyUp(event) {

    state.keys.delete(event.key.toLowerCase());

}


export function removeControls() {

    window.removeEventListener(
        "keydown",
        handleKeyDown
    );

    window.removeEventListener(
        "keyup",
        handleKeyUp
    );

    state.keys.clear();

}
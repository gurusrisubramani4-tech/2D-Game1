/* =========================================
   CRYO HELIOSTAT
   FULLSCREEN SYSTEM
========================================= */

import { state } from "./state.js";


// Enter fullscreen
export async function enterFullscreen(element = document.documentElement) {

    try {

        if (document.fullscreenElement) {
            return true;
        }

        if (element.requestFullscreen) {

            await element.requestFullscreen();

        } else if (element.webkitRequestFullscreen) {

            element.webkitRequestFullscreen();

        } else {

            return false;

        }

        state.fullscreen = true;

        return true;

    } catch (error) {

        console.warn(
            "Fullscreen could not be enabled:",
            error
        );

        return false;

    }

}


// Exit fullscreen
export async function exitFullscreen() {

    try {

        if (!document.fullscreenElement) {
            state.fullscreen = false;
            return true;
        }

        if (document.exitFullscreen) {

            await document.exitFullscreen();

        } else if (document.webkitExitFullscreen) {

            document.webkitExitFullscreen();

        }

        state.fullscreen = false;

        return true;

    } catch (error) {

        console.warn(
            "Could not exit fullscreen:",
            error
        );

        return false;

    }

}


// Toggle fullscreen
export function toggleFullscreen(element) {

    if (document.fullscreenElement) {

        return exitFullscreen();

    }

    return enterFullscreen(element);

}


// Monitor fullscreen changes
document.addEventListener(
    "fullscreenchange",
    () => {

        state.fullscreen =
            Boolean(document.fullscreenElement);

    }
);
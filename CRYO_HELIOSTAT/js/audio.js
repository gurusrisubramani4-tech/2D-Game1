/* =========================================
   CRYO HELIOSTAT
   AUDIO SYSTEM
========================================= */

import { state } from "./state.js";

let audioContext = null;


function getAudioContext() {

    if (!state.soundEnabled) return null;

    const AudioContextClass =
        window.AudioContext ||
        window.webkitAudioContext;

    if (!AudioContextClass) return null;

    if (!audioContext) {
        audioContext = new AudioContextClass();
    }

    if (audioContext.state === "suspended") {
        audioContext.resume();
    }

    return audioContext;

}


export function playTone(
    frequency = 440,
    duration = 0.15,
    type = "sine"
) {

    const context = getAudioContext();

    if (!context) return;

    const oscillator =
        context.createOscillator();

    const gain =
        context.createGain();

    oscillator.type = type;

    oscillator.frequency.value = frequency;

    gain.gain.setValueAtTime(
        0.12,
        context.currentTime
    );

    gain.gain.exponentialRampToValueAtTime(
        0.001,
        context.currentTime + duration
    );

    oscillator.connect(gain);

    gain.connect(context.destination);

    oscillator.start();

    oscillator.stop(
        context.currentTime + duration
    );

}


export const audio = {

    rotate() {
        playTone(520, 0.08, "sine");
    },

    select() {
        playTone(700, 0.1, "triangle");
    },

    success() {
        playTone(880, 0.25, "sine");
    },

    warning() {
        playTone(180, 0.3, "sawtooth");
    },

    emp() {
        playTone(100, 0.5, "square");
    }

};


export function toggleSound() {

    state.soundEnabled = !state.soundEnabled;

    return state.soundEnabled;

}


export function setSound(enabled) {

    state.soundEnabled = Boolean(enabled);

}
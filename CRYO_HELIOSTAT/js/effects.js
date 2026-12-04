/* =========================================
   CRYO HELIOSTAT
   VISUAL EFFECTS AND PARTICLES
========================================= */

import { state } from "./state.js";

const particles = [];


// Create light particles
export function createParticles(x, y, count = 12) {

    for (let i = 0; i < count; i++) {

        const angle = Math.random() * Math.PI * 2;

        const speed = 30 + Math.random() * 80;

        particles.push({

            x,
            y,

            vx: Math.cos(angle) * speed,

            vy: Math.sin(angle) * speed,

            life: 1,

            size: 2 + Math.random() * 4

        });

    }

}


// Update particles
export function updateEffects(dt) {

    for (let i = particles.length - 1; i >= 0; i--) {

        const particle = particles[i];

        particle.x += particle.vx * dt;

        particle.y += particle.vy * dt;

        particle.life -= dt;

        if (particle.life <= 0) {

            particles.splice(i, 1);

        }

    }

}


// Draw particles
export function drawEffects(ctx) {

    if (!ctx) return;

    ctx.save();

    particles.forEach(particle => {

        ctx.globalAlpha = Math.max(0, particle.life);

        ctx.fillStyle = "#8be9ff";

        ctx.shadowColor = "#8be9ff";

        ctx.shadowBlur = 15;

        ctx.beginPath();

        ctx.arc(
            particle.x,
            particle.y,
            particle.size,
            0,
            Math.PI * 2
        );

        ctx.fill();

    });

    ctx.restore();

}


// Draw light glow
export function drawLightGlow(ctx) {

    if (!ctx) return;

    ctx.save();

    state.lightSegments.forEach(segment => {

        ctx.strokeStyle = "rgba(255, 229, 138, 0.25)";

        ctx.lineWidth = 14;

        ctx.shadowColor = "#ffe58a";

        ctx.shadowBlur = 18;

        ctx.beginPath();

        ctx.moveTo(segment.x1, segment.y1);

        ctx.lineTo(segment.x2, segment.y2);

        ctx.stroke();

    });

    ctx.restore();

}


// Reset effects
export function clearEffects() {

    particles.length = 0;

}
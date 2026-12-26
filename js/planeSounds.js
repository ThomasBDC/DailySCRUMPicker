// Bruitages synthétisés du Tour du monde : sélection des hublots, siège éjectable, chute, parachute.

import { loadPlaneSound, savePlaneSound } from './planeSettings.js';

export class PlaneSounds {
    constructor(isMuted) {
        this.isMuted = isMuted;
        this.enabled = loadPlaneSound();
        this.ctx = null;
        this.playing = new Set();   // sons en cours ou programmés, à couper à l'annulation
    }

    setEnabled(enabled) {
        this.enabled = enabled;
        savePlaneSound(enabled);
        if (!enabled) this.stopAll();
    }

    active() {
        return this.enabled && this.ctx && !this.isMuted();
    }

    unlock() {
        if (this.ctx) {
            if (this.ctx.state === 'suspended') this.ctx.resume();
            return;
        }
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        this.ctx = new Ctx();
        const length = this.ctx.sampleRate * 2;
        this.noise = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
        const data = this.noise.getChannelData(0);
        for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    }

    // Lance une source, avec un volume qui monte en `attack` et s'éteint à `duration`
    play(source, t, attack, duration, volume, filter = null) {
        const { ctx } = this;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(volume, t + attack);
        gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
        (filter ? source.connect(filter) : source).connect(gain).connect(ctx.destination);
        source.start(t);
        source.stop(t + duration + 0.02);
        this.playing.add(source);
        source.onended = () => this.playing.delete(source);
    }

    tone(type, from, to, duration, volume, start = 0) {
        const t = this.ctx.currentTime + start;
        const osc = this.ctx.createOscillator();
        osc.type = type;
        osc.frequency.setValueAtTime(from, t);
        osc.frequency.exponentialRampToValueAtTime(to, t + duration);
        this.play(osc, t, 0.01, duration, volume);
    }

    // Souffle filtré, dont le timbre glisse de `from` à `to`
    blow(from, to, attack, duration, volume, start = 0) {
        const t = this.ctx.currentTime + start;
        const source = this.ctx.createBufferSource();
        source.buffer = this.noise;
        source.loop = true;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(from, t);
        filter.frequency.exponentialRampToValueAtTime(to, t + duration);
        this.play(source, t, attack, duration, volume, filter);
    }

    // « Ding dong » de l'annonce, puis l'avion accélère pendant `seconds`
    takeOff(seconds) {
        if (!this.active()) return;
        this.tone('sine', 660, 658, 0.5, 0.1);
        this.tone('sine', 523, 521, 0.7, 0.1, 0.22);
        this.blow(130, 420, seconds * 0.6, seconds + 0.5, 0.2);
    }

    // La sélection passe d'un hublot à l'autre
    tick(last = false) {
        if (!this.active()) return;
        this.tone('triangle', last ? 1180 : 860, last ? 1170 : 850, last ? 0.3 : 0.06, last ? 0.12 : 0.06);
    }

    // Boing ! puis un sifflement qui descend jusqu'au parachute
    eject(fall) {
        if (!this.active()) return;
        this.blow(3200, 300, 0.005, 0.35, 0.5);
        this.tone('sawtooth', 120, 460, 0.16, 0.12);
        this.tone('sine', 480, 210, 0.3, 0.16, 0.15);
        this.tone('sine', 1500, 330, Math.max(0.2, fall), 0.055, 0.2);
    }

    chute() {
        if (!this.active()) return;
        this.blow(300, 1500, 0.09, 0.4, 0.4);
    }

    land() {
        if (!this.active()) return;
        this.tone('sine', 150, 48, 0.25, 0.35);
        this.blow(700, 160, 0.005, 0.22, 0.3);
        [[523, 0.12], [659, 0.24], [784, 0.36], [1047, 0.48]].forEach(([f, at]) => this.tone('triangle', f, f * 0.998, 0.32, 0.08, at));
    }

    // La caméra remonte vers l'avion
    climb(seconds) {
        if (!this.active()) return;
        this.blow(250, 1100, seconds * 0.5, seconds, 0.16);
    }

    stopAll() {
        this.playing.forEach((node) => {
            try {
                node.stop();
            } catch (_) {
                // Déjà arrêté
            }
        });
        this.playing.clear();
    }
}

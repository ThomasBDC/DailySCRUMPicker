// Bruitages synthétisés du Lancement de fusées : compte à rebours, réacteurs, moteur qui tousse.

import { loadRocketSound, saveRocketSound } from './rocketSettings.js';

const ROAR_GAP = 0.09;      // s, écart minimal entre deux décollages sonores

export class RocketSounds {
    constructor(isMuted) {
        this.isMuted = isMuted;
        this.enabled = loadRocketSound();
        this.ctx = null;
        this.playing = new Set();   // sons en cours ou programmés, à couper à l'annulation
        this.lastRoar = 0;
    }

    setEnabled(enabled) {
        this.enabled = enabled;
        saveRocketSound(enabled);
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

    track(node) {
        this.playing.add(node);
        node.onended = () => this.playing.delete(node);
    }

    tone(type, from, to, duration, volume, start = 0) {
        const { ctx } = this;
        const t = ctx.currentTime + start;
        const osc = ctx.createOscillator();
        osc.type = type;
        osc.frequency.setValueAtTime(from, t);
        osc.frequency.exponentialRampToValueAtTime(to, t + duration);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(volume, t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + duration + 0.02);
        this.track(osc);
    }

    // Souffle filtré : monte en `attack`, s'éteint à `duration`, le timbre glisse de `from` à `to`
    blow(from, to, attack, duration, volume, start = 0) {
        const { ctx } = this;
        const t = ctx.currentTime + start;
        const source = ctx.createBufferSource();
        source.buffer = this.noise;
        source.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(from, t);
        filter.frequency.exponentialRampToValueAtTime(to, t + duration);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(volume, t + attack);
        gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
        source.connect(filter).connect(gain).connect(ctx.destination);
        source.start(t, Math.random());
        source.stop(t + duration + 0.02);
        this.track(source);
    }

    // Bip du compte à rebours ; plus long et plus aigu pour le décollage
    beep(final = false) {
        if (!this.active()) return;
        this.tone('square', final ? 1320 : 780, final ? 1318 : 778, final ? 0.5 : 0.14, 0.05);
    }

    // Les réacteurs grondent au sol pendant `seconds`
    rumble(seconds) {
        if (!this.active() || seconds <= 0) return;
        this.blow(90, 240, seconds * 0.7, seconds + 0.6, 0.4);
    }

    // Une fusée décolle
    roar() {
        if (!this.active() || this.ctx.currentTime - this.lastRoar < ROAR_GAP) return;
        this.lastRoar = this.ctx.currentTime;
        this.blow(1500, 180, 0.12, 1.4, 0.32);
        this.tone('sine', 95, 38, 0.7, 0.22);
    }

    // Les fusées reviennent se poser
    land(seconds) {
        if (!this.active()) return;
        this.blow(260, 900, seconds * 0.7, seconds + 0.25, 0.2);
    }

    // Teuf ! Le moteur tousse
    cough(strength = 1) {
        if (!this.active()) return;
        this.blow(700, 160, 0.012, 0.22, 0.6 * strength);
        this.tone('sawtooth', 130, 52, 0.17, 0.14 * strength);
        this.blow(420, 130, 0.01, 0.13, 0.35 * strength, 0.16);
    }

    // Pan ! Dernier soubresaut, puis le moteur cale en sifflant
    stall() {
        if (!this.active()) return;
        this.blow(2600, 200, 0.004, 0.4, 0.7);
        this.tone('sine', 140, 40, 0.35, 0.4);
        this.tone('triangle', 900, 160, 0.9, 0.06, 0.2);
    }

    // « Wah, wah, wah, waaah »
    sad() {
        if (!this.active()) return;
        [[311, 0], [294, 0.26], [277, 0.52]].forEach(([f, at]) => this.tone('sawtooth', f, f * 0.96, 0.24, 0.05, at));
        this.tone('sawtooth', 262, 220, 0.8, 0.055, 0.78);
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

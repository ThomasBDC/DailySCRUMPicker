// Bruitages synthétisés du Bowling humain : roulement de la boule, quilles, machine, jingle.

import { loadBowlingSound, saveBowlingSound } from './bowlingSettings.js';

const CLACK_GAP = 0.018;      // s, écart minimal entre deux chocs de quilles

export class BowlingSounds {
    constructor(isMuted) {
        this.isMuted = isMuted;
        this.enabled = loadBowlingSound();
        this.ctx = null;
        this.roll = null;     // roulement en cours { source, gain, filter }
        this.lastClack = 0;
    }

    setEnabled(enabled) {
        this.enabled = enabled;
        saveBowlingSound(enabled);
        if (!enabled) this.stopAll();
    }

    active() {
        return this.enabled && this.ctx && !this.isMuted() && !document.hidden;
    }

    unlock() {
        if (this.ctx) {
            if (this.ctx.state === 'suspended') this.ctx.resume();
            return;
        }
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        this.ctx = new Ctx();
        this.noise = this.noiseBuffer(0.12, true);
        this.rumble = this.noiseBuffer(2, false);
    }

    noiseBuffer(seconds, decay) {
        const length = Math.floor(this.ctx.sampleRate * seconds);
        const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
            data[i] = (Math.random() * 2 - 1) * (decay ? Math.pow(1 - i / length, 3) : 1);
        }
        return buffer;
    }

    burst(type, frequency, volume, start = 0, rate = 1) {
        const ctx = this.ctx;
        const source = ctx.createBufferSource();
        source.buffer = this.noise;
        source.playbackRate.value = rate;
        const filter = ctx.createBiquadFilter();
        filter.type = type;
        filter.frequency.value = frequency;
        const gain = ctx.createGain();
        gain.gain.value = volume;
        source.connect(filter).connect(gain).connect(ctx.destination);
        source.start(ctx.currentTime + start);
    }

    tone(type, from, to, duration, volume, start = 0) {
        const ctx = this.ctx;
        const t = ctx.currentTime + start;
        const osc = ctx.createOscillator();
        osc.type = type;
        osc.frequency.setValueAtTime(from, t);
        osc.frequency.exponentialRampToValueAtTime(to, t + duration);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(volume, t + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + duration + 0.02);
    }

    // Roulement de la boule sur le bois : volume et timbre suivent sa vitesse (0 à 1)
    rolling(level) {
        if (!this.active() || level <= 0.01) {
            this.stopRolling();
            return;
        }
        const ctx = this.ctx;
        if (!this.roll) {
            const source = ctx.createBufferSource();
            source.buffer = this.rumble;
            source.loop = true;
            const filter = ctx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.value = 120;
            const gain = ctx.createGain();
            gain.gain.value = 0;
            source.connect(filter).connect(gain).connect(ctx.destination);
            source.start();
            this.roll = { source, filter, gain };
        }
        this.roll.gain.gain.setTargetAtTime(0.1 + 0.3 * level, ctx.currentTime, 0.06);
        this.roll.filter.frequency.setTargetAtTime(110 + 260 * level, ctx.currentTime, 0.06);
    }

    stopRolling() {
        if (!this.roll) return;
        const { source, gain } = this.roll;
        this.roll = null;
        gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
        source.stop(this.ctx.currentTime + 0.3);
    }

    // Une quille est touchée (ou touche le sol) : « clac » de bois, plus grave et fort si le choc l'est
    clack(strength) {
        if (!this.active()) return;
        const now = this.ctx.currentTime;
        if (now - this.lastClack < CLACK_GAP) return;
        this.lastClack = now;
        const pitch = 620 + Math.random() * 520;
        this.tone('triangle', pitch, pitch * 0.72, 0.09, 0.05 + 0.16 * strength);
        this.burst('bandpass', pitch * 2.4, 0.12 + 0.4 * strength, 0, 1.3);
    }

    // Choc sourd de la boule dans les quilles
    crash() {
        if (!this.active()) return;
        this.tone('sine', 130, 45, 0.3, 0.4);
        for (let i = 0; i < 7; i++) {
            const pitch = 700 + Math.random() * 700;
            this.tone('triangle', pitch, pitch * 0.7, 0.1, 0.09, i * 0.035 + Math.random() * 0.02);
            this.burst('bandpass', pitch * 2, 0.3, i * 0.035, 1.2);
        }
    }

    // La barre balaie la piste, puis la machine repose les quilles
    machine(seconds) {
        if (!this.active()) return;
        this.tone('sawtooth', 62, 78, seconds, 0.035);
        this.burst('lowpass', 500, 0.3, 0, 0.7);
    }

    // Les quilles se posent sur la piste
    set() {
        if (!this.active()) return;
        for (let i = 0; i < 4; i++) this.tone('triangle', 520 + i * 70, 380, 0.07, 0.07, i * 0.022);
        this.tone('sine', 120, 60, 0.12, 0.2);
    }

    // Petit jingle de victoire, façon juke-box
    win() {
        if (!this.active()) return;
        [392, 494, 587, 784, 587, 784].forEach((frequency, i) => {
            this.tone('triangle', frequency, frequency * 0.995, i === 5 ? 0.6 : 0.16, 0.13, i * 0.1);
        });
    }

    stopAll() {
        this.stopRolling();
    }
}

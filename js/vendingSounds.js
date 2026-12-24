// Bruitages synthétisés du Distributeur de boissons : pièce, tremblements, spirale, chute, pschitt.

import { loadVendingSound, saveVendingSound } from './vendingSettings.js';

export class VendingSounds {
    constructor(isMuted) {
        this.isMuted = isMuted;
        this.enabled = loadVendingSound();
        this.ctx = null;
        this.loops = new Set();   // sons longs en cours (tremblements, moteur), à couper à l'annulation
    }

    setEnabled(enabled) {
        this.enabled = enabled;
        saveVendingSound(enabled);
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
        this.click = this.noiseBuffer(0.12, 2);
        this.hiss = this.noiseBuffer(1.1, 1.6);
        this.rumble = this.noiseBuffer(2, 0);
    }

    // Bruit blanc qui s'éteint d'autant plus vite que `decay` est grand (0 : constant)
    noiseBuffer(seconds, decay) {
        const length = Math.floor(this.ctx.sampleRate * seconds);
        const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
        return buffer;
    }

    burst(buffer, type, frequency, volume, start = 0, rate = 1) {
        const ctx = this.ctx;
        const source = ctx.createBufferSource();
        source.buffer = buffer;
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
        gain.gain.linearRampToValueAtTime(volume, t + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + duration + 0.02);
    }

    track(node) {
        this.loops.add(node);
        node.onended = () => this.loops.delete(node);
    }

    // La pièce roule dans le monnayeur
    coin() {
        if (!this.active()) return;
        this.tone('square', 1320, 1310, 0.08, 0.035);
        this.tone('square', 1760, 1750, 0.3, 0.035, 0.08);
        [0.22, 0.3, 0.36].forEach(start => this.burst(this.click, 'highpass', 3800, 0.14, start, 2.2));
    }

    // Une touche s'allume
    beep() {
        if (!this.active()) return;
        this.tone('square', 880, 875, 0.05, 0.018);
    }

    // Tremblements de plus en plus forts pendant `seconds`
    tremble(seconds) {
        if (!this.active() || seconds <= 0) return;
        const ctx = this.ctx;
        const t = ctx.currentTime;
        const source = ctx.createBufferSource();
        source.buffer = this.rumble;
        source.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(110, t);
        filter.frequency.linearRampToValueAtTime(260, t + seconds);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.08, t);
        gain.gain.linearRampToValueAtTime(0.5, t + seconds);
        gain.gain.linearRampToValueAtTime(0, t + seconds + 0.15);
        source.connect(filter).connect(gain).connect(ctx.destination);
        source.start(t);
        source.stop(t + seconds + 0.2);
        this.track(source);
        // Les canettes s'entrechoquent
        for (let at = 0.15; at < seconds; at += 0.08 + Math.random() * 0.2) {
            const strength = 0.03 + 0.07 * (at / seconds);
            const clink = ctx.createOscillator();
            clink.type = 'triangle';
            clink.frequency.value = 1500 + Math.random() * 1500;
            const level = ctx.createGain();
            level.gain.setValueAtTime(0, t + at);
            level.gain.linearRampToValueAtTime(strength, t + at + 0.004);
            level.gain.exponentialRampToValueAtTime(0.001, t + at + 0.07);
            clink.connect(level).connect(ctx.destination);
            clink.start(t + at);
            clink.stop(t + at + 0.08);
            this.track(clink);
        }
    }

    // Moteur de la spirale
    motor(seconds) {
        if (!this.active()) return;
        const ctx = this.ctx;
        const t = ctx.currentTime;
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = 92;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 520;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(0.07, t + 0.05);
        gain.gain.setValueAtTime(0.07, t + seconds - 0.08);
        gain.gain.linearRampToValueAtTime(0, t + seconds);
        osc.connect(filter).connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + seconds + 0.02);
        this.track(osc);
    }

    // La canette se coince : choc sec, puis « bzz » de mécontentement
    jam() {
        if (!this.active()) return;
        this.burst(this.click, 'bandpass', 1500, 0.4, 0, 1.3);
        this.tone('sawtooth', 190, 180, 0.18, 0.06, 0.12);
        this.tone('sawtooth', 140, 130, 0.35, 0.06, 0.36);
    }

    // Coup dans la machine
    kick() {
        if (!this.active()) return;
        this.tone('sine', 120, 42, 0.24, 0.5);
        this.burst(this.click, 'lowpass', 800, 0.5, 0, 0.7);
        [0.05, 0.1, 0.17].forEach(start => this.tone('triangle', 1700 + Math.random() * 1200, 1400, 0.08, 0.05, start));
    }

    // La canette tombe dans le compartiment
    clunk() {
        if (!this.active()) return;
        this.tone('sine', 170, 55, 0.2, 0.4);
        this.burst(this.click, 'lowpass', 1100, 0.4, 0, 0.8);
        this.tone('triangle', 960, 700, 0.12, 0.09, 0.01);
        this.tone('triangle', 1120, 820, 0.08, 0.05, 0.13);
    }

    // Ouverture de la canette : clac… pschitt !
    open() {
        if (!this.active()) return;
        this.burst(this.click, 'bandpass', 2600, 0.5, 0, 2);
        this.burst(this.hiss, 'highpass', 4200, 0.28, 0.05);
    }

    // La canette vide est écrasée
    crush() {
        if (!this.active()) return;
        [0, 0.05, 0.09, 0.15].forEach((start, i) => this.burst(this.click, 'bandpass', 2400 - i * 350, 0.3, start, 1.2));
    }

    stopAll() {
        this.loops.forEach((node) => {
            try {
                node.stop();
            } catch (_) {
                // Déjà arrêté
            }
        });
        this.loops.clear();
    }
}

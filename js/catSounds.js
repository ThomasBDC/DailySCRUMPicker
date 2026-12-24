// Bruitages synthétisés du mode Le chat sur la table : miaulements, ronflement, griffes sur la
// porcelaine, glissement, chute et casse.

import { loadCatSound, saveCatSound } from './catSettings.js';

export class CatSounds {
    constructor(isMuted) {
        this.isMuted = isMuted;
        this.enabled = loadCatSound();
        this.ctx = null;
        this.loops = new Set();   // sons longs en cours, à couper à l'annulation
        this.purring = null;
    }

    setEnabled(enabled) {
        this.enabled = enabled;
        saveCatSound(enabled);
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
        this.splash = this.noiseBuffer(0.9, 2.4);
        this.steady = this.noiseBuffer(2, 0);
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
        return osc;
    }

    track(node) {
        this.loops.add(node);
        node.onended = () => this.loops.delete(node);
    }

    // Miaou : une note qui monte puis redescend, la bouche s'ouvre et se ferme (filtre).
    // `pitch` : hauteur ; `length` : durée (s)
    meow(pitch = 1, length = 0.5) {
        if (!this.active()) return;
        const ctx = this.ctx;
        const t = ctx.currentTime;
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(470 * pitch, t);
        osc.frequency.linearRampToValueAtTime(700 * pitch, t + length * 0.35);
        osc.frequency.linearRampToValueAtTime(410 * pitch, t + length);
        const mouth = ctx.createBiquadFilter();
        mouth.type = 'bandpass';
        mouth.Q.value = 2.2;
        mouth.frequency.setValueAtTime(650, t);
        mouth.frequency.linearRampToValueAtTime(1900, t + length * 0.4);
        mouth.frequency.linearRampToValueAtTime(700, t + length);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(0.16, t + length * 0.2);
        gain.gain.setValueAtTime(0.16, t + length * 0.55);
        gain.gain.linearRampToValueAtTime(0, t + length);
        osc.connect(mouth).connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + length + 0.02);
        this.track(osc);
    }

    // Ronronnement continu, jusqu'à stopPurr()
    purr() {
        if (!this.active() || this.purring) return;
        const ctx = this.ctx;
        const source = ctx.createBufferSource();
        source.buffer = this.steady;
        source.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 190;
        const flutter = ctx.createGain();
        flutter.gain.value = 0.4;
        const breath = ctx.createGain();
        breath.gain.value = 0.5;
        const wobble = (frequency, depth, param) => {
            const lfo = ctx.createOscillator();
            lfo.frequency.value = frequency;
            const amount = ctx.createGain();
            amount.gain.value = depth;
            lfo.connect(amount).connect(param);
            lfo.start();
            return lfo;
        };
        // Les battements du ronron, et la respiration
        const nodes = [source, wobble(24, 0.4, flutter.gain), wobble(0.4, 0.3, breath.gain)];
        source.connect(filter).connect(flutter).connect(breath).connect(ctx.destination);
        source.start();
        nodes.forEach(node => this.track(node));
        this.purring = nodes;
    }

    stopPurr() {
        this.purring?.forEach(node => this.halt(node));
        this.purring = null;
    }

    // Petit coup de patte sur la porcelaine
    tink(strength = 1) {
        if (!this.active()) return;
        this.tone('triangle', 2150 + Math.random() * 250, 2050, 0.1, 0.09 * strength);
        this.tone('sine', 3900, 3800, 0.16, 0.03 * strength);
        this.burst(this.click, 'highpass', 3200, 0.1 * strength, 0, 2);
    }

    // La tasse glisse sur le bois pendant `seconds`
    slide(seconds) {
        if (!this.active()) return;
        const ctx = this.ctx;
        const t = ctx.currentTime;
        const source = ctx.createBufferSource();
        source.buffer = this.steady;
        source.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.Q.value = 3;
        filter.frequency.setValueAtTime(900, t);
        filter.frequency.linearRampToValueAtTime(1500, t + seconds);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(0.2, t + seconds * 0.25);
        gain.gain.linearRampToValueAtTime(0, t + seconds);
        source.connect(filter).connect(gain).connect(ctx.destination);
        source.start(t);
        source.stop(t + seconds + 0.02);
        this.track(source);
    }

    // Sifflement de la chute
    fall(seconds) {
        if (!this.active()) return;
        this.track(this.tone('sine', 1700, 380, seconds, 0.09));
    }

    // Porcelaine en mille morceaux, café compris
    crash() {
        if (!this.active()) return;
        this.tone('sine', 150, 45, 0.25, 0.5);
        this.burst(this.click, 'highpass', 1800, 0.8, 0, 0.8);
        this.burst(this.splash, 'highpass', 4200, 0.35, 0.01);
        this.burst(this.splash, 'lowpass', 900, 0.35, 0.05, 1.3);
        for (let i = 0; i < 14; i++) {
            const note = 1900 + Math.random() * 3600;
            this.tone('triangle', note, note * 0.97, 0.08 + Math.random() * 0.2, 0.06, 0.02 + Math.random() * Math.random() * 0.75);
        }
    }

    halt(node) {
        try {
            node.stop();
        } catch (_) {
            // Déjà arrêté
        }
        this.loops.delete(node);
    }

    stopAll() {
        this.loops.forEach(node => this.halt(node));
        this.purring = null;
    }
}

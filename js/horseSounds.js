// Bruitages synthétisés de La course à élimination : galop, cloche, hennissements, photo.

import { loadHorseSound, saveHorseSound } from './horseSettings.js';

export class HorseSounds {
    constructor(isMuted) {
        this.isMuted = isMuted;
        this.enabled = loadHorseSound();
        this.ctx = null;
        this.playing = new Set();   // sons en cours ou programmés, à couper à l'annulation
    }

    setEnabled(enabled) {
        this.enabled = enabled;
        saveHorseSound(enabled);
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
        gain.gain.linearRampToValueAtTime(volume, t + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + duration + 0.02);
        this.track(osc);
    }

    // Bruit filtré autour de `frequency` : monte en `attack`, s'éteint à `duration`
    blow(frequency, q, attack, duration, volume, start = 0) {
        const { ctx } = this;
        const t = ctx.currentTime + start;
        const source = ctx.createBufferSource();
        source.buffer = this.noise;
        source.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = frequency;
        filter.Q.value = q;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(volume, t + attack);
        gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
        source.connect(filter).connect(gain).connect(ctx.destination);
        source.start(t, Math.random());
        source.stop(t + duration + 0.02);
        this.track(source);
    }

    // Cloche du départ
    bell() {
        if (!this.active()) return;
        [0, 0.17, 0.34].forEach((at) => {
            this.tone('sine', 1180, 1176, 0.5, 0.1, at);
            this.tone('sine', 2790, 2780, 0.25, 0.04, at);
        });
    }

    // Un temps du galop (« ta-ga-da ») ; `strength` de 0 à 1
    hoof(strength) {
        if (!this.active()) return;
        const pitch = 0.85 + Math.random() * 0.3;
        this.tone('sine', 170 * pitch, 60, 0.09, 0.22 * strength);
        this.blow(620 * pitch, 1.4, 0.003, 0.06, 0.34 * strength);
    }

    // Hiii-hi-hi-hi ! Une voix qui chevrote en descendant
    whinny() {
        if (!this.active()) return;
        const { ctx } = this;
        const t = ctx.currentTime;
        const duration = 1.1;
        const pitch = 0.85 + Math.random() * 0.35;
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(620 * pitch, t);
        osc.frequency.linearRampToValueAtTime(1150 * pitch, t + 0.16);
        osc.frequency.exponentialRampToValueAtTime(430 * pitch, t + duration);
        const vibrato = ctx.createOscillator();
        vibrato.frequency.value = 13;
        const depth = ctx.createGain();
        depth.gain.value = 95;
        vibrato.connect(depth).connect(osc.frequency);
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 1500;
        filter.Q.value = 0.8;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(0.13, t + 0.06);
        gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
        osc.connect(filter).connect(gain).connect(ctx.destination);
        [osc, vibrato].forEach((node) => {
            node.start(t);
            node.stop(t + duration + 0.02);
            this.track(node);
        });
    }

    // La chute du dernier : le cheval s'étale, sifflet descendant, et le cavalier atterrit à `land` s
    fall(land) {
        if (!this.active()) return;
        this.blow(420, 0.8, 0.01, 0.3, 0.45, 0.3);
        this.tone('sine', 120, 48, 0.25, 0.3, 0.3);
        this.tone('sine', 1300, 300, land - 0.15, 0.09, 0.12);
        this.tone('sine', 150, 50, 0.22, 0.4, land);
        this.blow(300, 0.9, 0.004, 0.18, 0.5, land);
    }

    // Clic-clac de la photo finish
    shutter() {
        if (!this.active()) return;
        this.blow(3200, 1, 0.002, 0.05, 0.5);
        this.blow(2300, 1, 0.002, 0.07, 0.4, 0.09);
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

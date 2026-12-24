// Sélecteur « La pince infernale » : une machine à pince remplie de figurines à l'effigie des
// participants (tête recadrée sur le visage de la photo, nom sur le socle). Au clic, on glisse
// une pièce : la pince hésite au-dessus du tas, descend sur l'élu, l'attrape et le dépose dans
// la zone des gagnants, où son nom s'affiche au fronton. Parfois (réglable), la pince lâche
// d'abord une autre figurine. Au clic suivant, elle recommence avec les figurines restantes.
// Rendu en HTML/CSS (styles/claw.css), les dimensions suivent l'unité --u (px).

import { announcePick, announceRoundReset } from './participants.js';
import { panelElement } from './configWindow.js';
import { cropFace, loadFaceDetector } from './faceCrop.js';
import { formatSeconds } from './ovniSettings.js';
import {
    loadClawDuration, saveClawDuration,
    loadClawTricks, saveClawTricks,
    loadClawSound, saveClawSound,
    CLAW_DURATION_MIN, CLAW_DURATION_MAX, CLAW_DURATION_STEP
} from './clawSettings.js';
import { MishapQuota, CLAW_TRICKS_MAX_KEY } from './mishaps.js';

// Couleur des têtes sans photo
const PALETTE = ['#ff6b6b', '#ff922b', '#fcc419', '#51cf66', '#22b8cf', '#4c6ef5', '#9775fa', '#f06595'];
// Vêtements et socles des figurines
const SHIRTS = ['#e8590c', '#1c7ed6', '#2f9e44', '#9c36b5', '#e03131', '#f59f00', '#0c8599', '#d6336c', '#5c7cfa', '#66a80f'];
const PANTS = ['#343a40', '#3b2f63', '#1d3557', '#4a3426', '#2b3a33'];
const BASES = ['#212529', '#2b2d42', '#3a0ca3', '#7209b7', '#0b525b'];
const SKIN_DEFAULT = '#e2b48c';
const TITLE = 'La pince infernale';

// Dimensions, en unités (--u)
const SLOT = 6.4;             // largeur d'une place dans le tas
const FIG_H = 10;             // hauteur d'une figurine (socle compris)
const PITCH = 5.2;            // un rang devant l'autre : décalage vers le bas
const SHELF = 11.2;           // écart entre deux étagères de la zone des gagnants
const HOLD = 12.6;            // distance entre le haut du câble et le bas de la figurine tenue
const CLEAR = 14.6;           // hauteur laissée libre sous le rail pour passer avec une figurine
const MAX_UNIT = 24;          // px
const MIN_UNIT = 3;           // px
const RAIL_Y = 14;            // px, rail de la pince sous le haut de la vitrine
const FLOOR_PAD = 10;         // px, fond du bac sous les figurines
const FRAME = 16;             // px, montants de la machine autour de la vitrine

// Durées
const FALL_TIME = 520;        // ms, une figurine qui tombe
const SLIDE_TIME = 600;       // ms, les figurines se tassent
const TRICK_CHANCE = 0.35;    // probabilité d'une fausse prise avant la bonne
const TRICK_MAX_SPEED = 3;    // pas de fausse prise s'il faut accélérer davantage pour tenir la durée réglée
const WANDER_SHARE = 0.3;     // part minimale de la durée passée à hésiter au-dessus du tas (sans fausse prise)
const WANDER_MIN = 450;       // ms, en dessous la pince ne fait pas de trajet de plus
// Étapes de la prise (ms, à vitesse normale : voir catchTime)
const STEP = {
    aim: 150,                 // arrêt après un trajet
    open: 300,                // les griffes s'ouvrent
    touch: 80,                // arrivée sur la figurine
    close: 400,               // les griffes se referment
    lifted: 60,               // fin de la remontée
    hover: 250,               // arrêt au-dessus de la zone des gagnants
    // Fausse prise
    slipLift: 700,            // elle remonte à peine
    slipHold: 150,
    slipLook: 350,            // la figurine est retombée
    slipRise: 650,            // la pince remonte à vide
    slipPause: 50,
    slipClose: 350
};
const EASE_FALL = 'cubic-bezier(.55, 0, 1, .45)';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const pick = (array) => array[Math.floor(Math.random() * array.length)];
const jitter = (amount) => (Math.random() * 2 - 1) * amount;

function hash(text) {
    let h = 0;
    for (const c of String(text)) h = (h * 31 + c.charCodeAt(0)) | 0;
    return Math.abs(h);
}

function hasPhoto(url) {
    return !!url && url !== 'null' && url !== window.location.href;
}

function initials(name) {
    return String(name).trim().split(/\s+/).slice(0, 2).map(word => word[0] || '').join('').toUpperCase() || '?';
}

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function participantKey(participant) {
    return participant.id || participant.name;
}

// ---------- Bruitages ----------

// Sons synthétisés : pièce, moteur, pince, chute, jingle
class ClawSounds {
    constructor(isMuted) {
        this.isMuted = isMuted;
        this.enabled = loadClawSound();
        this.ctx = null;
        this.motors = new Set();
    }

    setEnabled(enabled) {
        this.enabled = enabled;
        saveClawSound(enabled);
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
        const length = Math.floor(this.ctx.sampleRate * 0.12);
        this.noise = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
        const data = this.noise.getChannelData(0);
        for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 2);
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
        gain.gain.linearRampToValueAtTime(volume, t + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + duration + 0.02);
    }

    // La pièce tombe dans le monnayeur
    coin() {
        if (!this.active()) return;
        this.burst('highpass', 4200, 0.2, 0, 2.4);
        this.tone('square', 1180, 1170, 0.09, 0.04);
        this.tone('square', 1580, 1570, 0.35, 0.04, 0.09);
    }

    // Ronronnement du moteur pendant `seconds`
    motor(seconds) {
        if (!this.active() || seconds <= 0) return;
        const ctx = this.ctx;
        const t = ctx.currentTime;
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = 68;
        const wobble = ctx.createOscillator();
        wobble.frequency.value = 11;
        const depth = ctx.createGain();
        depth.gain.value = 5;
        wobble.connect(depth).connect(osc.frequency);
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 420;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(0.07, t + 0.05);
        gain.gain.setValueAtTime(0.07, t + Math.max(0.06, seconds - 0.06));
        gain.gain.linearRampToValueAtTime(0, t + seconds);
        osc.connect(filter).connect(gain).connect(ctx.destination);
        osc.start(t);
        wobble.start(t);
        osc.stop(t + seconds + 0.02);
        wobble.stop(t + seconds + 0.02);
        const nodes = [osc, wobble];
        nodes.forEach(node => this.motors.add(node));
        osc.onended = () => nodes.forEach(node => this.motors.delete(node));
    }

    // Les griffes se referment (ou s'ouvrent, plus doucement)
    clack(strength = 1) {
        if (!this.active()) return;
        this.burst('bandpass', 1900, 0.4 * strength, 0, 1.5);
        this.tone('square', 320, 130, 0.07, 0.05 * strength);
    }

    // La pince lâche sa prise : « wouin-wouin »
    slip() {
        if (!this.active()) return;
        this.tone('sawtooth', 520, 330, 0.28, 0.05);
        this.tone('sawtooth', 400, 150, 0.5, 0.05, 0.3);
    }

    // Une figurine retombe
    thud() {
        if (!this.active()) return;
        this.tone('sine', 150, 55, 0.18, 0.32);
        this.burst('lowpass', 650, 0.22, 0, 0.8);
    }

    // Petit jingle de victoire
    win() {
        if (!this.active()) return;
        [523, 659, 784, 1047].forEach((frequency, i) => {
            this.tone('square', frequency, frequency * 0.99, i === 3 ? 0.45 : 0.16, 0.045, i * 0.09);
        });
    }

    stopAll() {
        this.motors.forEach((node) => {
            try {
                node.stop();
            } catch (_) {
                // Déjà arrêté
            }
        });
        this.motors.clear();
    }
}

// ---------- Sélecteur ----------

export class ClawPicker {
    constructor(container, audioManager = null) {
        this.container = container;
        this.audio = audioManager;
        this.sounds = new ClawSounds(() => !!audioManager?.isMuted);
        this.duration = loadClawDuration();
        this.tricks = loadClawTricks();
        this.trickQuota = new MishapQuota(CLAW_TRICKS_MAX_KEY);   // fausses prises de la partie
        this.list = [];             // participants à passer
        this.toys = new Map();      // clé → figurine affichée
        this.pileOrder = [];        // clés des figurines du tas
        this.winners = [];          // clés des figurines déposées dans la zone des gagnants, dans l'ordre
        this.slots = new Map();     // clé → place dans le tas { x, y, row }
        this.leaving = new Set();   // figurines qui disparaissent
        this.state = 'empty';       // empty | filling | idle | searching | reveal | returning | done
        this.chosen = null;         // participant tiré
        this.held = null;           // figurine dans la pince
        this.revealReady = false;
        this.run = 0;               // incrémenté à chaque annulation : les étapes en cours s'arrêtent
        this.timers = new Set();
        this.claw = { x: 0, drop: 0 };
        this.speed = 1;             // rythme du tirage : accélère les étapes pour tenir la durée réglée
        this.clock = 0;             // heure prévue de la fin de l'étape en cours (performance.now)
        this.unit = 12;

        this.buildDom();
        this.bindEvents();
        this.bindSettings();
        this.layout(false);
        this.parkClaw();
        this.setMarquee(null);
        this.refresh();
        // Le détecteur de visages se charge pendant que la machine se remplit
        loadFaceDetector();
    }

    // ---------- Structure ----------

    buildDom() {
        this.root = el('div', 'claw-picker');
        this.root.innerHTML = `
            <div class="cw-room"></div>
            <div class="cw-cabinet">
                <div class="cw-marquee">
                    <div class="cw-bulbs"></div>
                    <div class="cw-title" role="status" aria-live="assertive"></div>
                </div>
                <div class="cw-glass">
                    <div class="cw-back"></div>
                    <div class="cw-prize"><div class="cw-shelves"></div></div>
                    <div class="cw-rail"></div>
                    <div class="cw-stage"></div>
                    <div class="cw-claw">
                        <div class="cw-carriage"></div>
                        <div class="cw-cable"></div>
                        <div class="cw-clawhead">
                            <div class="cw-prong cw-m"></div>
                            <div class="cw-prong cw-l"></div>
                            <div class="cw-prong cw-r"></div>
                            <div class="cw-hub"></div>
                        </div>
                    </div>
                    <div class="cw-shine"></div>
                </div>
                <div class="cw-base">
                    <div class="cw-controls">
                        <div class="cw-coin"><span>Insert coin</span></div>
                        <div class="cw-stick"><i></i></div>
                        <div class="cw-button"></div>
                    </div>
                    <div class="cw-prize-label">🏆<span> Gagnants</span></div>
                </div>
            </div>
            <div class="cw-message"></div>
            <div class="cw-hint"></div>`;
        this.title = this.root.querySelector('.cw-title');
        this.stage = this.root.querySelector('.cw-stage');
        this.shelves = this.root.querySelector('.cw-shelves');
        this.clawEl = this.root.querySelector('.cw-claw');
        this.cable = this.root.querySelector('.cw-cable');
        this.clawHead = this.root.querySelector('.cw-clawhead');
        this.message = this.root.querySelector('.cw-message');
        this.hint = this.root.querySelector('.cw-hint');
        this.container.appendChild(this.root);
    }

    bindEvents() {
        this.onClick = (e) => {
            if (e.button !== 0) return;
            this.sounds.unlock();
            this.action();
        };
        this.onKeyDown = (e) => {
            if (!this.isVisible()) return;
            if (e.target instanceof Element && e.target.closest('input, textarea, select, button')) return;
            if (document.getElementById('setup-form')?.classList.contains('active')) return;
            if (e.key !== ' ' && e.key !== 'Enter') return;
            e.preventDefault();
            this.sounds.unlock();
            this.action();
        };
        this.onResize = () => {
            this.layout(false);
            if (this.state !== 'searching') this.parkClaw();
        };
        this.root.addEventListener('click', this.onClick);
        document.addEventListener('keydown', this.onKeyDown);
        window.addEventListener('resize', this.onResize);
    }

    // Réglages du mode (durée, fausses prises, bruitages) dans le panneau de configuration
    bindSettings() {
        const input = panelElement('claw-duration');
        const output = panelElement('claw-duration-value');
        if (input) {
            input.min = String(CLAW_DURATION_MIN);
            input.max = String(CLAW_DURATION_MAX);
            input.step = String(CLAW_DURATION_STEP);
            input.value = String(this.duration);
            if (output) output.textContent = formatSeconds(this.duration);
            input.addEventListener('input', () => {
                this.duration = Number(input.value);
                saveClawDuration(this.duration);
                if (output) output.textContent = formatSeconds(this.duration);
            });
        }

        const tricksInput = panelElement('claw-tricks-input');
        if (tricksInput) {
            tricksInput.checked = this.tricks;
            tricksInput.addEventListener('change', () => {
                this.tricks = tricksInput.checked;
                saveClawTricks(this.tricks);
            });
            this.trickQuota.bindInput('claw-tricks-max', tricksInput);
        }

        const soundInput = panelElement('claw-sound-input');
        if (soundInput) {
            soundInput.checked = this.sounds.enabled;
            soundInput.addEventListener('change', () => this.sounds.setEnabled(soundInput.checked));
        }
    }

    show() {
        this.root.style.display = '';
        this.layout(false);
        this.parkClaw();
        this.refresh();
    }

    // Quitter le mode interrompt le tirage en cours
    hide() {
        this.reset();
        this.root.style.display = 'none';
    }

    isVisible() {
        return this.root.style.display !== 'none';
    }

    // ---------- Minuteries (annulées avec le tirage) ----------

    later(ms, fn) {
        const id = setTimeout(() => {
            this.timers.delete(id);
            fn();
        }, ms);
        this.timers.add(id);
        return id;
    }

    // Promesse résolue après `seconds` : false si le tirage a été annulé entre-temps
    wait(seconds, run) {
        return new Promise(resolve => this.later(seconds * 1000, () => resolve(run === this.run)));
    }

    clearTimers() {
        this.timers.forEach(id => clearTimeout(id));
        this.timers.clear();
    }

    // ---------- Mise en page ----------

    // Dimensionne la machine, calcule l'unité de taille et place les figurines
    // (sauf celles de `skip`, qui tombent dans la machine, et celle que tient la pince)
    layout(animate, skip = null) {
        const w = window.innerWidth;
        const h = window.innerHeight;
        // Sous les boutons du haut ; sur un écran étroit, le bandeau d'info passe sur deux lignes
        const top = w < 640 ? 128 : 72;
        const bottom = 64;
        const cabW = Math.max(240, Math.min(w - 24, 1400));
        const cabH = Math.max(260, h - top - bottom);
        const mh = clamp(cabH * 0.11, 40, 88);
        const bh = clamp(cabH * 0.09, 32, 66);
        this.cabW = cabW;
        this.mh = mh;
        this.gw = cabW - 2 * FRAME;
        this.gh = cabH - mh - bh;
        this.floorY = this.gh - FLOOR_PAD;
        this.winW = Math.round(this.gw * (this.gw < 640 ? 0.34 : 0.27));
        this.root.classList.toggle('is-narrow', this.winW < 160);
        this.pileLeft = 10;
        this.pileRight = this.gw - this.winW - 14;
        const pileW = this.pileRight - this.pileLeft;
        const avail = this.floorY - RAIL_Y;

        // Unité : la meilleure répartition en rangs si toutes les figurines étaient dans le tas,
        // pour que la taille ne change pas au fil du tour
        const total = Math.max(1, this.toys.size);
        let best = 0;
        for (let rows = 1; rows <= total; rows++) {
            const perRow = Math.ceil(total / rows);
            const byWidth = pileW / ((perRow + (rows > 1 ? 0.5 : 0)) * SLOT);
            const byHeight = avail / (FIG_H + (rows - 1) * PITCH + CLEAR);
            best = Math.max(best, Math.min(byWidth, byHeight));
            if (byHeight < best) break;
        }
        const u = clamp(best, MIN_UNIT, MAX_UNIT);
        this.unit = u;

        // Zone des gagnants : figurines réduites, en rangs, assez petites pour y tenir toutes
        const winHeight = avail - CLEAR * u;
        let scale = 0.7;
        let cols = 1;
        for (; scale > 0.2; scale -= 0.02) {
            cols = Math.max(1, Math.floor((this.winW - 12) / (SLOT * u * scale)));
            const rows = Math.ceil(total / cols);
            if (((rows - 1) * SHELF + FIG_H) * u * scale <= winHeight) break;
        }
        this.winScale = scale;
        this.winCols = cols;

        const style = this.root.style;
        style.setProperty('--u', `${u}px`);
        style.setProperty('--cab-left', `${(w - cabW) / 2}px`);
        style.setProperty('--cab-top', `${top}px`);
        style.setProperty('--cab-w', `${cabW}px`);
        style.setProperty('--cab-h', `${cabH}px`);
        style.setProperty('--mh', `${mh}px`);
        style.setProperty('--bh', `${bh}px`);
        style.setProperty('--frame', `${FRAME}px`);
        style.setProperty('--win-w', `${this.winW}px`);
        style.setProperty('--rail-y', `${RAIL_Y}px`);
        style.setProperty('--floor-pad', `${FLOOR_PAD}px`);
        this.fitMarquee();

        this.layoutPile(pileW);

        this.pileOrder.forEach((key) => {
            const toy = this.toys.get(key);
            const slot = this.slots.get(key);
            if (!toy || toy.zone !== 'pile' || skip?.has(key)) return;
            toy.el.style.zIndex = String(20 + slot.row * 2);
            toy.rank.textContent = '';
            this.settle(toy, slot.x + toy.jx * u, slot.y + toy.jy * u, toy.rot, 1, animate);
        });
        this.winners.forEach((key, index) => {
            const toy = this.toys.get(key);
            if (!toy || skip?.has(key)) return;
            const slot = this.winSlot(index);
            toy.el.style.zIndex = '60';
            toy.rank.textContent = String(index + 1);
            this.settle(toy, slot.x, slot.y, toy.wrot, this.winScale, animate);
        });

        // Étagères de la zone des gagnants, au-dessus du fond du bac
        const shelves = [];
        for (let row = 1; row < Math.ceil(total / cols); row++) {
            const shelf = el('div', 'cw-shelf');
            shelf.style.top = `${this.floorY - row * SHELF * u * scale}px`;
            shelves.push(shelf);
        }
        this.shelves.replaceChildren(...shelves);
    }

    // Places du tas : le moins de rangs possible, ceux du fond plus haut, décalés d'une demi-place
    layoutPile(pileW) {
        const u = this.unit;
        const n = this.pileOrder.length;
        let rows = 1;
        while (rows < n && (Math.ceil(n / rows) + (rows > 1 ? 0.5 : 0)) * SLOT * u > pileW) rows++;
        // Rangs équilibrés, ceux de devant prennent le surplus
        const base = Math.floor(n / rows);
        const extra = n % rows;
        const sizes = Array.from({ length: rows }, (_, r) => base + (r >= rows - extra ? 1 : 0));
        const center = (this.pileLeft + this.pileRight) / 2;
        this.slots = new Map();
        let index = 0;
        sizes.forEach((count, row) => {
            const y = this.floorY - (rows - 1 - row) * PITCH * u;
            const offset = (rows - 1 - row) % 2 ? 0.5 : 0;
            for (let k = 0; k < count; k++, index++) {
                const x = center + (offset + k - count / 2 + 0.5) * SLOT * u;
                this.slots.set(this.pileOrder[index], { x: clamp(x, this.pileLeft + 3 * u, this.pileRight - 3 * u), y, row });
            }
        });
    }

    // Place n° `index` de la zone des gagnants : de gauche à droite, rang de devant d'abord
    winSlot(index) {
        const u = this.unit;
        const s = this.winScale;
        const col = index % this.winCols;
        const row = Math.floor(index / this.winCols);
        const width = (this.winW - 12) / this.winCols;
        const x = this.gw - this.winW + 6 + (col + 0.5) * width;
        return { x, y: this.floorY - row * SHELF * u * s, row };
    }

    // Place une figurine, en glissant si `animate` et si elle a bougé
    settle(toy, x, y, rot, scale, animate) {
        const moved = Math.abs(x - toy.x) > 1 || Math.abs(y - toy.y) > 1 || Math.abs(scale - toy.s) > 0.01 || rot !== toy.r;
        if (!moved) return;
        this.moveToy(toy, x, y, rot, scale, animate ? SLIDE_TIME : 0);
    }

    moveToy(toy, x, y, rot, scale, ms = 0, ease = 'ease-in-out') {
        toy.x = x;
        toy.y = y;
        toy.r = rot;
        toy.s = scale;
        toy.el.style.transition = ms ? `transform ${ms}ms ${ease}` : 'none';
        toy.el.style.transform = `translate(${x}px, ${y}px) rotate(${rot}deg) scale(${scale})`;
        if (!ms) void toy.el.offsetWidth;
    }

    // Petit écrasement quand une figurine touche le fond
    land(toy) {
        toy.el.classList.remove('is-landing');
        void toy.el.offsetWidth;
        toy.el.classList.add('is-landing');
    }

    // ---------- Pince ----------

    parkDrop() {
        return this.unit;
    }

    // Position de repos : au-dessus de la zone des gagnants
    parkClaw() {
        this.clawEl.style.zIndex = '';
        this.clawTo(this.gw - this.winW / 2, this.parkDrop(), 0);
    }

    // Déplace la pince (et la figurine qu'elle tient) : `drop` = longueur du câble sous le rail
    clawTo(x, drop, ms = 0, ease = 'ease-in-out') {
        const u = this.unit;
        const dx = x - this.claw.x;
        this.claw.x = x;
        this.claw.drop = drop;
        const transition = (property) => (ms ? `${property} ${ms}ms ${ease}` : 'none');
        this.clawEl.style.transition = transition('transform');
        this.cable.style.transition = transition('height');
        this.clawHead.style.transition = transition('transform');
        this.clawEl.style.transform = `translate(${x}px, ${RAIL_Y}px)`;
        this.cable.style.height = `${drop + 0.6 * u}px`;
        this.clawHead.style.transform = `translateY(${drop}px)`;
        if (this.held) this.moveToy(this.held, x, RAIL_Y + drop + HOLD * u, 0, 1, ms, ease);
        // Le joystick du pupitre suit les déplacements
        if (ms && Math.abs(dx) > 2) {
            this.root.dataset.tilt = dx < 0 ? 'left' : 'right';
            this.later(ms, () => delete this.root.dataset.tilt);
        }
        if (!ms) void this.clawEl.offsetWidth;
    }

    setClawOpen(open) {
        this.clawEl.classList.toggle('is-open', open);
    }

    // Durée d'un trajet horizontal jusqu'à `x` (ms, à vitesse normale)
    travelTime(x, from = this.claw.x) {
        return clamp((Math.abs(x - from) / Math.max(200, this.gw * 0.55)) * 1000, 280, 1400);
    }

    // Une position au hasard au-dessus du tas, à bonne distance de la position actuelle
    randomPileX() {
        const min = this.pileLeft + 3 * this.unit;
        const max = Math.max(min, this.pileRight - 3 * this.unit);
        let x = min + Math.random() * (max - min);
        for (let i = 0; i < 4 && Math.abs(x - this.claw.x) < (max - min) * 0.2; i++) {
            x = min + Math.random() * (max - min);
        }
        return x;
    }

    // ---------- Figurines ----------

    createToy(participant) {
        const key = participantKey(participant);
        const h = hash(key);
        const node = el('div', 'cw-toy-pos');
        node.style.setProperty('--shirt', SHIRTS[h % SHIRTS.length]);
        node.style.setProperty('--pants', PANTS[(h >> 3) % PANTS.length]);
        node.style.setProperty('--socle', BASES[(h >> 5) % BASES.length]);
        node.style.setProperty('--skin', SKIN_DEFAULT);
        node.innerHTML = `
            <div class="cw-toy">
                <div class="cw-legs"></div>
                <div class="cw-body"></div>
                <div class="cw-face"></div>
                <div class="cw-socle"><span></span></div>
                <b class="cw-rank"></b>
            </div>`;
        const toy = {
            key,
            participant,
            el: node,
            face: node.querySelector('.cw-face'),
            name: node.querySelector('.cw-socle span'),
            rank: node.querySelector('.cw-rank'),
            zone: 'pile',
            x: 0, y: 0, r: 0, s: 1,
            // Désordre du tas : chaque figurine penche un peu
            jx: jitter(0.5),
            jy: jitter(0.3),
            rot: jitter(11),
            wrot: jitter(5),
            photo: undefined
        };
        this.updateToy(toy, participant);
        return toy;
    }

    updateToy(toy, participant) {
        toy.participant = participant;
        const name = String(participant.name);
        if (toy.name.textContent !== name) {
            toy.name.textContent = name;
            toy.name.style.fontSize = `${clamp(5.6 / (Math.max(name.length, 1) * 0.6), 0.4, 1)}em`;
        }
        const url = hasPhoto(participant.faceUrl) ? participant.faceUrl : null;
        if (!url) {
            toy.photo = null;
            toy.el.style.setProperty('--skin', SKIN_DEFAULT);
            toy.face.style.background = PALETTE[hash(toy.key) % PALETTE.length];
            toy.face.replaceChildren(el('span', 'cw-initials', initials(participant.name)));
            return;
        }
        if (toy.photo === url) return;
        toy.photo = url;
        toy.face.style.background = '';
        // La photo d'origine, centrée, en attendant le recadrage sur le visage
        const img = el('img', 'is-raw');
        img.alt = '';
        img.draggable = false;
        img.src = url;
        toy.face.replaceChildren(img);
        cropFace(url).then((crop) => {
            if (!crop || toy.photo !== url) return;
            img.src = crop.src;
            img.classList.remove('is-raw');
            if (crop.skin) toy.el.style.setProperty('--skin', crop.skin);
        });
    }

    // Met la machine en accord avec la liste : les absents disparaissent du tas, les figurines
    // remises en jeu quittent la zone des gagnants, les nouvelles tombent du haut de la vitrine.
    // La liste ne contient que les participants à tirer : les gagnants qui n'y sont pas restent
    // dans leur zone jusqu'au tour suivant (voir newPile). Renvoie la durée de l'animation (ms).
    syncToys(animate) {
        const keys = new Set(this.list.map(participantKey));
        let moved = false;
        this.toys.forEach((toy, key) => {
            if (toy.zone === 'winner') {
                if (keys.has(key)) {
                    toy.zone = 'pile';
                    this.insertInPile(key);
                    moved = true;
                }
            } else if (!keys.has(key)) {
                this.removeToy(toy, animate);
            }
        });
        const added = [];
        this.list.forEach((participant) => {
            const key = participantKey(participant);
            const toy = this.toys.get(key);
            if (toy) {
                this.updateToy(toy, participant);
            } else {
                const created = this.createToy(participant);
                this.toys.set(key, created);
                this.stage.appendChild(created.el);
                this.insertInPile(key);
                added.push(created);
            }
        });
        this.pileOrder = this.pileOrder.filter(key => this.toys.get(key)?.zone === 'pile');
        this.winners = this.winners.filter(key => this.toys.get(key)?.zone === 'winner');

        this.layout(animate, animate ? new Set(added.map(toy => toy.key)) : null);
        if (!animate) return 0;
        // Les nouvelles figurines tombent l'une après l'autre du haut de la vitrine
        const u = this.unit;
        const stagger = Math.min(110, 900 / Math.max(1, added.length));
        added.forEach((toy, i) => {
            const slot = this.slots.get(toy.key);
            const x = slot.x + toy.jx * u;
            toy.el.style.zIndex = String(20 + slot.row * 2);
            this.moveToy(toy, x, -2 * u, toy.rot * 2, 1, 0);
            this.later(i * stagger, () => {
                this.moveToy(toy, x, slot.y + toy.jy * u, toy.rot, 1, FALL_TIME, EASE_FALL);
                this.later(FALL_TIME, () => this.land(toy));
            });
        });
        const falling = added.length ? FALL_TIME + (added.length - 1) * stagger : 0;
        return Math.max(falling, moved ? SLIDE_TIME : 0);
    }

    // Une figurine qui rejoint le tas y prend une place au hasard
    insertInPile(key) {
        const index = Math.floor(Math.random() * (this.pileOrder.length + 1));
        this.pileOrder.splice(index, 0, key);
    }

    removeToy(toy, animate) {
        this.toys.delete(toy.key);
        if (!animate) {
            toy.el.remove();
            return;
        }
        toy.el.classList.add('is-gone');
        this.leaving.add(toy);
        setTimeout(() => {
            toy.el.remove();
            this.leaving.delete(toy);
        }, 400);
    }

    clearLeaving() {
        this.leaving.forEach(toy => toy.el.remove());
        this.leaving.clear();
    }

    // ---------- API utilisée par Game ----------

    setParticipants(participants) {
        this.list = participants.filter(p => p.display !== false);
        const keys = new Set(this.list.map(participantKey));
        const chosenKey = this.chosen ? participantKey(this.chosen) : null;

        if (this.state === 'searching') {
            // L'élu n'est plus à tirer (absent, supprimé) : on recommence avec la machine à jour
            if (!keys.has(chosenKey)) this.abort();
            return;
        }
        if (this.state === 'reveal') {
            // L'élu, déjà marqué comme passé, reste affiché jusqu'au clic,
            // sauf s'il est remis dans le tirage (nouveau tour, correction manuelle)
            if (keys.has(chosenKey)) this.abort();
            return;
        }
        if (!this.list.length) {
            // Plus personne : un remplissage en cours s'arrête
            this.run++;
            this.clearTimers();
            this.state = this.state === 'done' ? 'done' : 'empty';
            this.syncToys(true);
            this.refresh();
            return;
        }
        if (this.state === 'empty' || this.state === 'done') {
            this.newPile(this.state === 'done');
            return;
        }
        // Au repos (ou pendant le remplissage) : les absents disparaissent, les nouveaux tombent
        this.syncToys(true);
        this.refresh();
    }

    // Remet la machine au repos (relance de partie, changement de mode)
    reset() {
        if (this.state === 'reveal' && this.chosen) {
            const key = participantKey(this.chosen);
            this.list = this.list.filter(p => participantKey(p) !== key);
        }
        this.abort();
    }

    dispose() {
        this.run++;
        this.clearTimers();
        this.sounds.stopAll();
        this.root.removeEventListener('click', this.onClick);
        document.removeEventListener('keydown', this.onKeyDown);
        window.removeEventListener('resize', this.onResize);
        this.root.remove();
    }

    // ---------- Tirage ----------

    action() {
        if (this.state === 'idle') {
            this.search();
        } else if (this.state === 'reveal' && this.revealReady) {
            this.dismissChosen();
        } else if (this.state === 'done') {
            // Nouveau tour : le gestionnaire remet tout le monde dans la liste et nous la renvoie
            announceRoundReset();
        }
    }

    // Annule le tirage en cours et remet la machine au repos, sans animation
    abort() {
        this.run++;
        this.clearTimers();
        this.clearLeaving();
        this.sounds.stopAll();
        this.audio?.stopSelectionMusic();
        this.audio?.stopPickSound();
        this.root.classList.remove('is-party', 'is-running', 'is-pressed', 'is-miss');
        delete this.root.dataset.tilt;
        this.held = null;
        this.toys.forEach((toy) => {
            toy.el.classList.remove('is-held', 'is-winner', 'is-landing');
            if (toy.zone === 'held') toy.zone = 'pile';
        });
        this.chosen = null;
        this.revealReady = false;
        this.setClawOpen(false);
        this.syncToys(false);
        this.parkClaw();
        this.setMarquee(null);
        this.state = this.list.length ? 'idle' : 'empty';
        this.refresh();
    }

    // La machine se remplit (premier remplissage, ou retour de participants dans une machine vide).
    // Au début d'un nouveau tour (`newRound`), les figurines des absents quittent aussi la zone
    // des gagnants ; celles des autres participants retombent dans le tas.
    async newPile(newRound) {
        const run = ++this.run;
        if (newRound) {
            const keys = new Set(this.list.map(participantKey));
            this.winners.forEach((key) => {
                const toy = this.toys.get(key);
                if (toy && !keys.has(key)) this.removeToy(toy, true);
            });
        }
        this.state = 'filling';
        this.refresh();
        const duration = this.syncToys(true);
        if (!await this.wait(duration / 1000, run)) return;
        this.state = 'idle';
        this.refresh();
    }

    // Une pièce, la pince hésite au-dessus du tas, puis va chercher l'élu
    async search() {
        if (this.state !== 'idle' || !this.pileOrder.length) return;
        const run = ++this.run;
        const candidates = this.pileOrder.map(key => this.toys.get(key).participant);
        this.chosen = pick(candidates);
        const chosenKey = participantKey(this.chosen);
        this.state = 'searching';
        this.refresh();
        this.sounds.coin();
        this.root.classList.add('is-running');
        this.audio?.playSelectionMusic('claw');
        if (!await this.wait(0.45, run)) return;

        // La pince part : elle lâchera l'élu dans la zone des gagnants `duration` secondes plus tard
        const total = this.duration * 1000;
        const toy = this.toys.get(chosenKey);
        this.clock = performance.now();
        const release = this.clock + total;

        // Fausse prise : une autre figurine est attrapée puis lâchée, si la durée réglée en laisse le temps
        let decoy = null;
        if (this.tricks && this.trickQuota.available() && this.pileOrder.length > 1 && Math.random() < TRICK_CHANCE) {
            decoy = this.toys.get(pick(this.pileOrder.filter(key => key !== chosenKey)));
            if (this.catchTime(toy, decoy) / total > TRICK_MAX_SPEED) decoy = null;
        }

        // La pince se promène au-dessus du tas pendant le temps que la prise laisse libre
        const wander = Math.max(decoy ? 0 : total * WANDER_SHARE, total - this.catchTime(toy, decoy));
        if (!await this.wander(wander, run)) return;

        // Le reste s'accélère (ou ralentit) pour tenir exactement dans le temps restant
        this.speed = this.catchTime(toy, decoy) / (release - this.clock);
        if (decoy) {
            this.trickQuota.record();
            if (!await this.grab(decoy, run, true)) return;
        }
        if (!await this.grab(toy, run, false)) return;
        this.deliver(toy, run);
    }

    // Durée à vitesse normale (ms), depuis la position actuelle de la pince, pour attraper l'élu
    // et l'amener au-dessus de la zone des gagnants, après une éventuelle fausse prise.
    // Doit additionner les mêmes étapes que grab() et deliver().
    catchTime(toy, decoy) {
        const reach = (target, from) => this.travelTime(target.x, from) + STEP.aim + STEP.open
            + this.descentTime(this.dropTo(target)) + STEP.touch + STEP.close;
        let time = 0;
        let from = this.claw.x;
        if (decoy) {
            time += reach(decoy, from) + STEP.slipLift + STEP.slipHold + FALL_TIME + STEP.slipLook
                + STEP.slipRise + STEP.slipPause + STEP.slipClose;
            from = decoy.x;
        }
        return time + reach(toy, from) + this.descentTime(this.dropTo(toy)) + STEP.lifted
            + this.travelTime(this.winSlot(this.winners.length).x, toy.x) + STEP.hover;
    }

    // La pince se promène au-dessus du tas pendant `ms`. Renvoie false si le tirage a été annulé.
    async wander(ms, run) {
        this.speed = 1;
        let remaining = ms;
        while (remaining >= WANDER_MIN) {
            const x = this.randomPileX();
            let leg = this.travelTime(x) + STEP.aim;
            // Le dernier trajet occupe tout le temps restant
            if (remaining - leg < WANDER_MIN) leg = remaining;
            this.clawTo(x, this.parkDrop(), leg - STEP.aim);
            this.sounds.motor((leg - STEP.aim) / 1000);
            if (!await this.step(leg, run)) return false;
            remaining -= leg;
        }
        return true;
    }

    // Longueur de câble pour attraper une figurine, et durée de la descente (ms, à vitesse normale)
    dropTo(toy) {
        return Math.max(this.parkDrop(), toy.y - RAIL_Y - HOLD * this.unit);
    }

    descentTime(drop) {
        return clamp(500 + (drop / this.unit) * 45, 600, 1400);
    }

    // Durée réelle (ms) d'un mouvement prévu pour `ms`, au rythme du tirage
    paced(ms) {
        return ms / this.speed;
    }

    // Attend la fin d'une étape de `ms`, au rythme du tirage. L'attente vise une heure fixe :
    // les retards des minuteries ne s'accumulent pas. Renvoie false si le tirage a été annulé.
    step(ms, run) {
        this.clock += this.paced(ms);
        return this.wait(Math.max(0, this.clock - performance.now()) / 1000, run);
    }

    // Déplace la pince au rythme du tirage, moteur en marche
    drive(x, drop, ms, ease) {
        this.clawTo(x, drop, this.paced(ms), ease);
        this.sounds.motor(this.paced(ms) / 1000);
    }

    // La pince descend sur la figurine et l'attrape ; avec `slip`, elle la lâche en remontant.
    // Renvoie false si le tirage a été annulé.
    async grab(toy, run, slip) {
        const u = this.unit;
        let ms = this.travelTime(toy.x);
        this.drive(toy.x, this.parkDrop(), ms);
        if (!await this.step(ms + STEP.aim, run)) return false;

        this.setClawOpen(true);
        this.sounds.clack(0.5);
        if (!await this.step(STEP.open, run)) return false;

        // Descente : la pince passe derrière les figurines des rangs de devant
        const row = this.slots.get(toy.key)?.row ?? 0;
        this.clawEl.style.zIndex = String(21 + row * 2);
        const drop = this.dropTo(toy);
        ms = this.descentTime(drop);
        this.root.classList.add('is-pressed');
        this.drive(toy.x, drop, ms);
        if (!await this.step(ms + STEP.touch, run)) return false;
        this.root.classList.remove('is-pressed');

        // Les griffes se referment : la figurine se redresse dans la pince
        this.setClawOpen(false);
        this.sounds.clack(1);
        this.held = toy;
        toy.zone = 'held';
        this.moveToy(toy, toy.x, RAIL_Y + drop + HOLD * u, 0, 1, this.paced(220));
        if (!await this.step(STEP.close, run)) return false;
        toy.el.classList.add('is-held');

        if (slip) {
            // Elle remonte à peine… et lâche tout
            this.drive(toy.x, Math.max(this.parkDrop(), drop - 6 * u), STEP.slipLift, 'ease-out');
            if (!await this.step(STEP.slipLift + STEP.slipHold, run)) return false;
            this.setClawOpen(true);
            this.sounds.slip();
            this.flashMarquee('Raté !');
            this.held = null;
            toy.zone = 'pile';
            toy.el.classList.remove('is-held');
            const slot = this.slots.get(toy.key);
            this.moveToy(toy, slot.x + toy.jx * u, slot.y + toy.jy * u, toy.rot, 1, this.paced(FALL_TIME), EASE_FALL);
            if (!await this.step(FALL_TIME, run)) return false;
            this.land(toy);
            this.sounds.thud();
            if (!await this.step(STEP.slipLook, run)) return false;
            this.clawEl.style.zIndex = '';
            this.drive(toy.x, this.parkDrop(), STEP.slipRise);
            if (!await this.step(STEP.slipRise + STEP.slipPause, run)) return false;
            this.setClawOpen(false);
            this.sounds.clack(0.5);
            return this.step(STEP.slipClose, run);
        }

        // Remontée avec la figurine, qui passe ensuite devant tout le monde
        this.drive(toy.x, this.parkDrop(), ms);
        if (!await this.step(ms + STEP.lifted, run)) return false;
        this.clawEl.style.zIndex = '96';
        toy.el.style.zIndex = '95';
        return true;
    }

    // La pince emporte l'élu au-dessus de la zone des gagnants et l'y dépose
    async deliver(toy, run) {
        const target = this.winSlot(this.winners.length);
        const ms = this.travelTime(target.x);
        this.drive(target.x, this.parkDrop(), ms);
        if (!await this.step(ms + STEP.hover, run)) return;

        this.setClawOpen(true);
        this.sounds.clack(0.6);
        this.held = null;
        toy.el.classList.remove('is-held');
        toy.zone = 'winner';
        this.pileOrder = this.pileOrder.filter(key => key !== toy.key);
        this.winners.push(toy.key);
        toy.rank.textContent = String(this.winners.length);
        toy.el.style.zIndex = '60';
        this.moveToy(toy, target.x, target.y, toy.wrot, this.winScale, FALL_TIME, EASE_FALL);
        if (!await this.wait(FALL_TIME / 1000, run)) return;
        this.land(toy);
        this.sounds.thud();
        this.reveal(toy, run);
    }

    // Révélation : le nom de l'élu s'allume au fronton
    async reveal(toy, run) {
        this.state = 'reveal';
        this.revealReady = false;
        announcePick(this.chosen.id);
        this.root.classList.remove('is-running');
        this.root.classList.add('is-party');
        toy.el.classList.add('is-winner');
        this.setMarquee(`🏆 ${this.chosen.name} 🏆`);
        this.audio?.stopSelectionMusic();
        this.audio?.playPickSound('claw');
        this.sounds.win();
        this.refresh();
        // Les figurines restantes se tassent
        this.layout(true);
        if (!await this.wait(0.5, run)) return;
        this.setClawOpen(false);
        if (!await this.wait(0.3, run)) return;
        this.revealReady = true;
        this.refresh();
    }

    // Clic après la révélation : la pince repart avec les figurines restantes
    dismissChosen() {
        const key = participantKey(this.chosen);
        this.audio?.stopPickSound();
        this.toys.get(key)?.el.classList.remove('is-winner');
        this.root.classList.remove('is-party');
        this.setMarquee(null);
        this.list = this.list.filter(p => participantKey(p) !== key);
        this.chosen = null;
        this.revealReady = false;
        // La liste a pu changer pendant le tirage
        const entering = this.syncToys(true);
        if (!this.list.length) {
            this.state = 'done';
            this.refresh();
            return;
        }
        this.nextSearch(Math.max(entering, 400));
    }

    // Une fois le tas en place, la pince repart toute seule
    async nextSearch(delay) {
        const run = ++this.run;
        this.state = 'returning';
        this.refresh();
        if (!await this.wait(delay / 1000, run)) return;
        this.state = 'idle';
        this.search();
    }

    // ---------- Fronton ----------

    setMarquee(text) {
        this.title.textContent = text || TITLE;
        this.root.classList.toggle('has-name', !!text);
        this.fitMarquee();
    }

    // « Raté ! » s'affiche un instant au fronton
    flashMarquee(text) {
        this.setMarquee(text);
        this.root.classList.add('is-miss');
        this.later(1100, () => {
            this.root.classList.remove('is-miss');
            if (this.state === 'searching') this.setMarquee(null);
        });
    }

    // Le texte du fronton tient sur une ligne
    fitMarquee() {
        if (!this.title || !this.mh) return;
        const length = Math.max(6, [...this.title.textContent].length);
        const size = Math.min(this.mh * 0.5, (this.cabW - 80) / (length * 0.66));
        this.title.style.fontSize = `${Math.max(12, size)}px`;
    }

    // ---------- Textes ----------

    refresh() {
        const n = this.list.length;
        let hint = '';
        if (this.state === 'idle') {
            hint = `${n} figurine${n > 1 ? 's' : ''} dans la machine · Cliquez pour lancer la pince`;
        } else if (this.state === 'reveal' && this.revealReady) {
            hint = 'Cliquez pour continuer';
        } else if (this.state === 'done') {
            hint = 'Cliquez pour un nouveau tour';
        }
        this.hint.textContent = hint;
        this.hint.classList.toggle('visible', !!hint);

        let message = null;
        if (this.state === 'empty') {
            message = ['La machine est vide', 'Ajoutez des participants pour la remplir de figurines.'];
        } else if (this.state === 'done') {
            message = ['Tout le monde est passé !', '🎉'];
        }
        if (message) {
            this.message.replaceChildren(el('strong', '', message[0]), el('span', '', message[1]));
        }
        this.message.classList.toggle('visible', !!message);
        this.root.classList.toggle('is-clickable', ['idle', 'done'].includes(this.state) || (this.state === 'reveal' && this.revealReady));
    }
}

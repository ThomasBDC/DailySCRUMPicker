// Sélecteur « Parade d'identification » : les participants sont alignés devant une toise, chacun
// tenant une pancarte à son nom, la tête détourée à partir de sa photo (headImage.js).
// Au clic, la salle s'assombrit et le projecteur s'allume directement sur l'élu, tiré au sort :
// « Prénom, avancez ! ». L'élu s'avance au premier plan, flash de l'appareil photo,
// puis deux policiers viennent l'encadrer. Au clic suivant, ils l'emmènent, les autres se
// resserrent et le projecteur repart tout seul pour la recherche suivante.
// Tous les participants restants sont présents : au-delà du maximum par rang (réglable), ils se
// répartissent sur plusieurs rangs, ceux de derrière contre le mur, décalés d'une demi-place pour
// rester visibles entre les têtes du rang de devant. Chaque suspect a une taille tirée au hasard.
// Rendu en HTML/CSS (styles/lineup.css), les dimensions suivent l'unité --u (px).

import { announcePick, announceRoundReset } from './participants.js';
import { panelElement } from './configWindow.js';
import { EXPRESS_PACE, isExpress } from './express.js';
import { cropFace, loadFaceDetector } from './faceCrop.js';
import { headImage } from './headImage.js';
import {
    loadLineupSound, saveLineupSound,
    loadRowSize, saveRowSize,
    ROW_SIZE_MIN, ROW_SIZE_MAX
} from './lineupSettings.js';

// Couleur des avatars sans photo et du cadre de la carte de l'élu
const PALETTE = ['#ff6b6b', '#ff922b', '#fcc419', '#51cf66', '#22b8cf', '#4c6ef5', '#9775fa', '#f06595'];
// Vêtements des suspects : couleurs sourdes
const SHIRTS = ['#c2522d', '#3d6b9e', '#4f7a4a', '#7b5aa6', '#a33a3a', '#b8862f', '#2f7f7c', '#5c6470', '#d07a2a', '#8a4f6b'];
const PANTS = ['#2f3644', '#3a3127', '#25303a', '#3b3b3b', '#2a3a33'];
const HEAD_HEIGHT = 4;        // tête détourée, du menton au sommet du crâne, en unités
const HEAD_MAX_WIDTH = 4.5;
const SKIN_DEFAULT = '#e2b48c';

const SLOT = 7;               // largeur d'une place sur la ligne, en unités
const FIGURE_TOP = 20.2;      // hauteur occupée au-dessus du sol (silhouette + numéro), en unités
const ROW_PITCH = 9.5;        // un rang devant l'autre : décalage vers le bas, en unités
const HEIGHT_MIN = 0.84;      // tailles des suspects (échelle de la silhouette), tirées au hasard
const HEIGHT_MAX = 1.08;
const CM_PER_UNIT = 11;       // graduation de la toise
const MAX_UNIT = 46;          // px
const ENTER_TIME = 800;       // ms, arrivée des suspects
const SLIDE_TIME = 600;       // ms, les suspects se resserrent
const STEP_TIME = 650;        // ms, l'élu s'avance au premier plan
const POLICE_TIME = 850;      // ms, les policiers arrivent jusqu'à l'élu
const FORWARD_SCALE = 1.25;   // l'élu (et les policiers) au premier plan paraissent plus grands
const POLICE_GAP = 5.2;       // distance entre l'élu et chaque policier, en unités
const COP_SKINS = ['#f1c9a5', '#e0ac69', '#c68642', '#8d5524', '#f5d0b0'];
const DARK_TIME = 0.5;        // s, la salle s'éteint avant que le projecteur s'allume
const SPOT_TIME = 0.4;        // s, l'élu dans la lumière avant l'appel

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const pick = (array) => array[Math.floor(Math.random() * array.length)];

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

// Sons synthétisés : projecteur, interphone, pas, appareil photo
class LineupSounds {
    constructor(isMuted) {
        this.isMuted = isMuted;
        this.enabled = loadLineupSound();
        this.ctx = null;
    }

    setEnabled(enabled) {
        this.enabled = enabled;
        saveLineupSound(enabled);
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

    // Clac du projecteur qui change de suspect
    spot(strength = 1) {
        if (!this.active()) return;
        this.burst('lowpass', 1400, 0.28 * strength, 0, 1.6 + Math.random() * 0.4);
        this.tone('sine', 160, 70, 0.07, 0.12 * strength);
    }

    // « Ding-dong » de l'interphone
    intercom() {
        if (!this.active()) return;
        this.tone('square', 880, 870, 0.22, 0.05);
        this.tone('square', 660, 650, 0.32, 0.05, 0.2);
    }

    // Deux pas lourds
    steps() {
        if (!this.active()) return;
        [0, 0.32].forEach((start) => {
            this.tone('sine', 110, 45, 0.16, 0.38, start);
            this.burst('lowpass', 500, 0.2, start, 0.8);
        });
    }

    // Deux coups de sifflet de police (son aigu roulé)
    whistle() {
        if (!this.active()) return;
        const ctx = this.ctx;
        [[0, 0.22], [0.3, 0.5]].forEach(([start, duration]) => {
            const t = ctx.currentTime + start;
            const osc = ctx.createOscillator();
            osc.type = 'sine';
            osc.frequency.value = 2900;
            // Le roulement de la bille : la fréquence vibre rapidement
            const trill = ctx.createOscillator();
            trill.frequency.value = 34;
            const depth = ctx.createGain();
            depth.gain.value = 180;
            trill.connect(depth).connect(osc.frequency);
            const gain = ctx.createGain();
            gain.gain.setValueAtTime(0, t);
            gain.gain.linearRampToValueAtTime(0.09, t + 0.02);
            gain.gain.setValueAtTime(0.09, t + duration - 0.04);
            gain.gain.linearRampToValueAtTime(0, t + duration);
            osc.connect(gain).connect(ctx.destination);
            osc.start(t);
            trill.start(t);
            osc.stop(t + duration + 0.02);
            trill.stop(t + duration + 0.02);
        });
    }

    // Déclic et flash de l'appareil photo
    shutter() {
        if (!this.active()) return;
        this.burst('highpass', 3000, 0.45, 0, 2.2);
        this.burst('highpass', 2200, 0.32, 0.07, 1.8);
        this.tone('sine', 2400, 5200, 0.35, 0.025, 0.09);
    }
}

// ---------- Sélecteur ----------

export class LineupPicker {
    constructor(container, audioManager = null) {
        this.container = container;
        this.audio = audioManager;
        this.sounds = new LineupSounds(() => !!audioManager?.isMuted);
        this.rowSize = loadRowSize();
        // Ancien réglage « Durée du balayage », supprimé : le projecteur va directement sur l'élu
        try {
            localStorage.removeItem('dsp_lineup_duration');
        } catch (_) {
            // Stockage inaccessible : rien à nettoyer
        }
        this.slots = new Map();     // clé → place { x, y, row, number }
        this.list = [];             // participants à passer
        this.suspects = new Map();  // clé → suspect affiché sur la ligne
        this.order = [];            // clés des suspects, de gauche à droite
        this.leaving = new Set();   // suspects qui quittent la salle
        this.state = 'empty';       // empty | entering | idle | searching | reveal | escort | done
        this.chosen = null;         // participant tiré
        this.litKey = null;         // suspect sous le projecteur
        this.revealReady = false;
        this.run = 0;               // incrémenté à chaque annulation : les étapes en cours s'arrêtent
        this.timers = new Set();
        this.cops = [];             // policiers venus chercher l'élu
        this.unit = 20;

        this.buildDom();
        this.bindEvents();
        this.bindSettings();
        this.layout(false);
        this.refresh();
        // Le détecteur de visages se charge pendant que la ligne se met en place
        loadFaceDetector();
    }

    // ---------- Structure ----------

    buildDom() {
        this.root = el('div', 'lineup-picker');
        this.root.innerHTML = `
            <div class="lu-wall"><div class="lu-scale"></div></div>
            <div class="lu-floor"></div>
            <div class="lu-nums"></div>
            <div class="lu-stage"></div>
            <div class="lu-spot"><div class="lu-pool"></div></div>
            <div class="lu-glass"></div>
            <div class="lu-flash"></div>
            <div class="lu-callout" role="status" aria-live="assertive"></div>
            <div class="lu-message"></div>
            <div class="lu-hint"></div>`;
        this.wall = this.root.querySelector('.lu-wall');
        this.scale = this.root.querySelector('.lu-scale');
        this.floor = this.root.querySelector('.lu-floor');
        this.nums = this.root.querySelector('.lu-nums');
        this.stage = this.root.querySelector('.lu-stage');
        this.spot = this.root.querySelector('.lu-spot');
        this.flashEl = this.root.querySelector('.lu-flash');
        this.callout = this.root.querySelector('.lu-callout');
        this.message = this.root.querySelector('.lu-message');
        this.hint = this.root.querySelector('.lu-hint');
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
        this.onResize = () => this.layout(false);
        this.root.addEventListener('click', this.onClick);
        document.addEventListener('keydown', this.onKeyDown);
        window.addEventListener('resize', this.onResize);
    }

    // Réglages du mode (suspects par rang, bruitages) dans le panneau de configuration
    bindSettings() {
        const rowInput = panelElement('lineup-row-size');
        const rowOutput = panelElement('lineup-row-size-value');
        if (rowInput) {
            rowInput.min = String(ROW_SIZE_MIN);
            rowInput.max = String(ROW_SIZE_MAX);
            rowInput.step = '1';
            rowInput.value = String(this.rowSize);
            if (rowOutput) rowOutput.textContent = String(this.rowSize);
            rowInput.addEventListener('input', () => {
                this.rowSize = Number(rowInput.value);
                saveRowSize(this.rowSize);
                if (rowOutput) rowOutput.textContent = String(this.rowSize);
                // Pendant un tirage, la ligne ne bouge pas : la nouvelle répartition attend le repos
                if (['idle', 'entering', 'escort'].includes(this.state)) this.layout(true);
            });
        }

        const soundInput = panelElement('lineup-sound-input');
        if (soundInput) {
            soundInput.checked = this.sounds.enabled;
            soundInput.addEventListener('change', () => this.sounds.setEnabled(soundInput.checked));
        }
    }

    show() {
        this.root.style.display = '';
        this.layout(false);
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

    // Allure des animations : ce mode n'a pas de durée réglable, le mode Express les accélère
    get pace() {
        return isExpress() ? EXPRESS_PACE : 1;
    }

    // Promesse résolue après `seconds` : false si le tirage a été annulé entre-temps
    wait(seconds, run) {
        return new Promise(resolve => this.later(seconds * 1000 * this.pace, () => resolve(run === this.run)));
    }

    clearTimers() {
        this.timers.forEach(id => clearTimeout(id));
        this.timers.clear();
    }

    // ---------- Mise en page ----------

    // Calcule l'unité de taille d'après la place disponible et place les suspects
    // (sauf ceux de `skip`, qui entrent dans la salle)
    layout(animate, skip = null) {
        const w = window.innerWidth;
        const h = window.innerHeight;
        const rows = this.rowSizes(this.order.length);
        const offsets = this.rowOffsets(rows);
        const behind = rows.length - 1;

        // Largeur occupée, en places : les rangs décalés d'une demi-place dépassent un peu
        const left = Math.min(...rows.map((count, r) => offsets[r] - count / 2));
        const right = Math.max(...rows.map((count, r) => offsets[r] + count / 2));
        const widthSlots = Math.max(1, right - left);

        // Espace sous les pieds du premier rang (sol visible, consigne)
        const bottom = clamp(h * 0.2, 90, 200);
        const byHeight = (h - bottom - 70) / (FIGURE_TOP + behind * ROW_PITCH);
        const byWidth = (w * 0.94) / (widthSlots * SLOT);
        this.unit = clamp(Math.min(byHeight, byWidth, MAX_UNIT), 3, MAX_UNIT);
        const u = this.unit;
        // Le rang du fond se tient contre le mur ; les autres sont devant, sur le sol
        this.floorY = h - bottom - behind * ROW_PITCH * u;
        // L'élu s'avance devant le premier rang, dans l'espace libre du sol
        this.forwardY = h - bottom * 0.45;

        this.root.style.setProperty('--u', `${u}px`);
        this.root.style.setProperty('--floor', `${h - this.floorY}px`);
        this.root.classList.toggle('has-rows', rows.length > 1);

        // Places : numérotées rang par rang, du fond vers l'avant, de gauche à droite
        const center = w / 2 - ((left + right) / 2) * SLOT * u;
        this.slots = new Map();
        let index = 0;
        rows.forEach((count, row) => {
            const y = this.floorY + (0.4 + row * ROW_PITCH) * u;
            for (let k = 0; k < count; k++, index++) {
                const key = this.order[index];
                const x = center + (offsets[row] - count / 2 + k + 0.5) * SLOT * u;
                this.slots.set(key, { x, y, row, number: index + 1 });
            }
        });

        this.order.forEach((key) => {
            const suspect = this.suspects.get(key);
            const slot = this.slots.get(key);
            suspect.number.textContent = `N° ${slot.number}`;
            suspect.el.style.setProperty('--row', String(slot.row + 1));
            // L'élu, sorti du rang, reste au premier plan
            if (skip?.has(key) || suspect.el.classList.contains('is-chosen')) return;
            if (!animate) {
                suspect.el.style.transition = 'none';
                this.place(suspect, slot.x, slot.y);
                void suspect.el.offsetWidth;
                suspect.el.style.transition = '';
            } else if (Math.abs(slot.x - suspect.x) > 1 || Math.abs(slot.y - suspect.y) > 1) {
                this.walk(suspect, slot.x, slot.y, SLIDE_TIME);
            }
        });

        this.drawNumbers(rows.length);
        this.drawScale();
        if (this.litKey && this.suspects.has(this.litKey)) this.moveSpot(this.litKey, 0);
    }

    // Nombre de suspects par rang, du fond vers l'avant : rangs équilibrés,
    // ceux du fond (les mieux visibles) prennent le surplus
    rowSizes(count) {
        if (!count) return [0];
        const rows = Math.ceil(count / this.rowSize);
        const base = Math.floor(count / rows);
        const extra = count % rows;
        return Array.from({ length: rows }, (_, r) => base + (r < extra ? 1 : 0));
    }

    // Décalage horizontal de chaque rang (en places) : chaque rang est décalé d'une demi-place
    // par rapport à celui de devant, pour que les têtes de devant tombent entre les suspects du fond
    rowOffsets(rows) {
        const offsets = rows.map(() => 0);
        for (let r = rows.length - 2; r >= 0; r--) {
            // Deux rangs centrés dont les effectifs diffèrent d'un nombre impair sont déjà décalés
            const staggered = (rows[r] - rows[r + 1]) % 2 !== 0;
            offsets[r] = staggered ? offsets[r + 1] : (offsets[r + 1] ? 0 : 0.5);
        }
        return offsets;
    }

    place(suspect, x, y) {
        suspect.x = x;
        suspect.y = y;
        suspect.el.style.transform = `translate(${x}px, ${y}px)`;
    }

    // Le suspect marche jusqu'à (x, y)
    walk(suspect, x, y, duration, delay = 0) {
        duration *= this.pace;
        delay *= this.pace;
        suspect.el.style.setProperty('--walk', `${duration}ms`);
        suspect.el.style.transitionDelay = `${delay}ms`;
        clearTimeout(suspect.walkTimer);
        clearTimeout(suspect.stopTimer);
        // La marche commence après le délai
        suspect.walkTimer = setTimeout(() => suspect.el.classList.add('is-walking'), delay);
        this.place(suspect, x, y);
        suspect.stopTimer = setTimeout(() => {
            suspect.el.classList.remove('is-walking');
            suspect.el.style.transitionDelay = '';
        }, delay + duration);
    }

    // Numéros au mur, au-dessus de chaque place : seulement avec un seul rang
    // (sinon, le numéro est lu sur la pancarte)
    drawNumbers(rowCount) {
        const u = this.unit;
        const plates = rowCount > 1 ? [] : this.order.map((key) => {
            const slot = this.slots.get(key);
            const plate = el('div', 'lu-num', String(slot.number));
            plate.style.transform = `translate(${slot.x}px, ${this.floorY - 19 * u}px)`;
            return plate;
        });
        this.nums.replaceChildren(...plates);
    }

    // Graduations de la toise, sur les deux bords du mur
    drawScale() {
        const u = this.unit;
        const labels = [];
        // Tous les 10 cm s'il y a la place, sinon tous les 50 cm
        const step = (10 / CM_PER_UNIT) * u >= 13 ? 10 : 50;
        for (let cm = 50; cm <= 250; cm += step) {
            const y = this.floorY - (cm / CM_PER_UNIT) * u;
            if (y < 12) break;
            ['left', 'right'].forEach((side) => {
                const label = el('span', `lu-mark lu-mark-${side}${cm % 50 === 0 ? ' is-major' : ''}`, String(cm));
                label.style.top = `${y}px`;
                labels.push(label);
            });
        }
        this.scale.replaceChildren(...labels);
    }

    // ---------- Suspects ----------

    createSuspect(participant) {
        const key = participantKey(participant);
        const h = hash(key);
        const node = el('div', 'lu-suspect');
        node.style.setProperty('--shirt', SHIRTS[h % SHIRTS.length]);
        node.style.setProperty('--pants', PANTS[(h >> 3) % PANTS.length]);
        node.style.setProperty('--skin', SKIN_DEFAULT);
        // Taille tirée au hasard à chaque entrée dans la salle
        node.style.setProperty('--h', (HEIGHT_MIN + Math.random() * (HEIGHT_MAX - HEIGHT_MIN)).toFixed(3));
        node.style.setProperty('--tilt', `${((h >> 7) % 7) - 3}deg`);
        node.style.setProperty('--delay', `${-((h >> 2) % 30) / 10}s`);
        node.innerHTML = `
            <div class="lu-body">
                <div class="lu-shadow"></div>
                <div class="lu-figure">
                    <div class="lu-pose">
                        <div class="lu-arm lu-l"></div><div class="lu-arm lu-r"></div>
                        <div class="lu-leg lu-l"></div><div class="lu-leg lu-r"></div>
                        <div class="lu-shoe lu-l"></div><div class="lu-shoe lu-r"></div>
                        <div class="lu-torso"></div>
                        <div class="lu-neck"></div>
                        <div class="lu-head"></div>
                        <div class="lu-sign">
                            <small>Accusé.e</small>
                            <strong></strong>
                            <small class="lu-sign-number"></small>
                            <div class="lu-hand lu-l"></div><div class="lu-hand lu-r"></div>
                        </div>
                    </div>
                </div>
            </div>`;
        const suspect = {
            key,
            participant,
            el: node,
            head: node.querySelector('.lu-head'),
            name: node.querySelector('.lu-sign strong'),
            number: node.querySelector('.lu-sign-number'),
            x: 0,
            photo: undefined
        };
        this.updateSuspect(suspect, participant);
        return suspect;
    }

    updateSuspect(suspect, participant) {
        suspect.participant = participant;
        const name = String(participant.name);
        if (suspect.name.textContent !== name) {
            suspect.name.textContent = name;
            // Police à chasse fixe : la taille suit la longueur du nom pour tenir sur la pancarte
            suspect.name.style.fontSize = `${clamp(4.1 / (Math.max(name.length, 1) * 0.62), 0.36, 1)}em`;
        }
        const url = hasPhoto(participant.faceUrl) ? participant.faceUrl : null;
        if (!url) {
            suspect.photo = null;
            suspect.head.classList.remove('is-cut');
            suspect.el.style.setProperty('--skin', SKIN_DEFAULT);
            suspect.head.style.background = PALETTE[hash(suspect.key) % PALETTE.length];
            suspect.head.replaceChildren(el('span', 'lu-initials', initials(participant.name)));
            return;
        }
        if (suspect.photo === url) return;
        suspect.photo = url;
        suspect.head.classList.remove('is-cut');
        suspect.el.style.setProperty('--skin', SKIN_DEFAULT);
        suspect.head.style.background = '';
        // La photo d'origine, centrée, puis recadrée sur le visage, en attendant la tête détourée
        const img = el('img', 'is-raw');
        img.alt = '';
        img.draggable = false;
        img.src = url;
        suspect.head.replaceChildren(img);
        cropFace(url).then((crop) => {
            if (!crop || suspect.photo !== url || !img.isConnected) return;
            img.src = crop.src;
            img.classList.remove('is-raw');
            if (crop.skin) suspect.el.style.setProperty('--skin', crop.skin);
        });
        headImage(url).then((head) => {
            if (head && suspect.photo === url) this.showCutout(suspect, head);
        });
    }

    // Remplace l'ovale par la tête détourée, menton au bas de l'ovale ; des cheveux longs
    // descendent sur les épaules, derrière la pancarte
    showCutout(suspect, head) {
        const scale = Math.min(HEAD_HEIGHT / head.chin, HEAD_MAX_WIDTH / head.width);
        const img = el('img');
        img.alt = '';
        img.draggable = false;
        img.src = head.src;
        img.style.width = `${(head.width * scale).toFixed(3)}em`;
        img.style.height = `${(head.height * scale).toFixed(3)}em`;
        img.style.top = `calc(100% - ${(head.chin * scale).toFixed(3)}em)`;
        suspect.head.classList.add('is-cut');
        suspect.head.replaceChildren(img);
        if (head.skin) suspect.el.style.setProperty('--skin', head.skin);
    }

    // Met la ligne en accord avec la liste : les absents sortent, les nouveaux arrivent par la droite
    syncSuspects(animate) {
        const keys = new Set(this.list.map(participantKey));
        this.suspects.forEach((suspect, key) => {
            if (!keys.has(key)) this.removeSuspect(suspect, animate);
        });
        const added = [];
        this.list.forEach((participant) => {
            const key = participantKey(participant);
            const suspect = this.suspects.get(key);
            if (suspect) {
                this.updateSuspect(suspect, participant);
            } else {
                const created = this.createSuspect(participant);
                this.suspects.set(key, created);
                this.stage.appendChild(created.el);
                added.push(created);
            }
        });
        this.order = this.order.filter(key => keys.has(key) && this.suspects.has(key))
            .concat(added.map(s => s.key));

        this.layout(animate, animate ? new Set(added.map(s => s.key)) : null);
        if (!animate) return 0;
        // Les nouveaux partent de la porte, à droite de l'écran, et entrent l'un après l'autre
        const door = window.innerWidth + SLOT * this.unit;
        const stagger = Math.min(90, 600 / Math.max(1, added.length));
        added.forEach((suspect, i) => {
            const slot = this.slots.get(suspect.key);
            suspect.el.style.transition = 'none';
            this.place(suspect, door, slot.y);
            void suspect.el.offsetWidth;
            suspect.el.style.transition = '';
            this.walk(suspect, slot.x, slot.y, ENTER_TIME, i * stagger);
        });
        return added.length ? ENTER_TIME + (added.length - 1) * stagger : 0;
    }

    removeSuspect(suspect, animate) {
        this.suspects.delete(suspect.key);
        this.order = this.order.filter(key => key !== suspect.key);
        if (!animate) {
            suspect.el.remove();
            return;
        }
        suspect.el.classList.add('is-gone');
        this.leaving.add(suspect);
        setTimeout(() => {
            suspect.el.remove();
            this.leaving.delete(suspect);
        }, 400);
    }

    clearLeaving() {
        this.leaving.forEach(suspect => suspect.el.remove());
        this.leaving.clear();
    }

    // ---------- API utilisée par Game ----------

    setParticipants(participants) {
        this.list = participants.filter(p => p.display !== false);
        const keys = new Set(this.list.map(participantKey));
        const chosenKey = this.chosen ? participantKey(this.chosen) : null;

        if (this.state === 'searching') {
            // L'élu n'est plus à tirer (absent, supprimé) : on recommence avec la ligne à jour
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
            // Plus personne : une arrivée en cours s'arrête
            this.run++;
            this.clearTimers();
            this.state = this.state === 'done' ? 'done' : 'empty';
            this.syncSuspects(true);
            this.refresh();
            return;
        }
        if (this.state === 'empty' || this.state === 'done') {
            this.newLineup();
            return;
        }
        // Au repos (ou pendant l'arrivée) : les absents sortent, les nouveaux entrent
        this.syncSuspects(true);
        this.refresh();
    }

    // Remet la ligne au repos (relance de partie, changement de mode)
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

    // Annule le tirage en cours et remet la ligne au repos, sans animation
    abort() {
        this.run++;
        this.clearTimers();
        this.clearLeaving();
        this.audio?.stopSelectionMusic();
        this.audio?.stopPickSound();
        this.clearCops();
        this.hideCallout();
        this.chosen = null;
        this.revealReady = false;
        this.light(null);
        this.root.classList.remove('is-dark', 'has-chosen');
        this.suspects.forEach(suspect => suspect.el.classList.remove('is-chosen', 'is-walking'));
        this.syncSuspects(false);
        this.state = this.list.length ? 'idle' : 'empty';
        this.refresh();
    }

    // Une nouvelle ligne de suspects entre dans la salle
    async newLineup() {
        const run = ++this.run;
        this.state = 'entering';
        this.refresh();
        const duration = this.syncSuspects(true);
        if (!await this.wait(duration / 1000, run)) return;
        this.state = 'idle';
        this.refresh();
    }

    // La salle s'éteint, puis le projecteur s'allume directement sur l'élu
    async search() {
        if (this.state !== 'idle' || !this.order.length) return;
        const run = ++this.run;
        const candidates = this.order.map(key => this.suspects.get(key).participant);
        this.chosen = pick(candidates);
        this.state = 'searching';
        this.refresh();
        this.root.classList.add('is-dark');
        if (!await this.wait(DARK_TIME, run)) return;

        this.light(participantKey(this.chosen));
        this.spot.classList.add('visible');
        this.sounds.spot(1.4);
        if (!await this.wait(SPOT_TIME, run)) return;
        this.callChosen(run);
    }

    // « Prénom, avancez ! » : l'élu s'avance au premier plan, flash, puis deux policiers
    // viennent l'encadrer ; au clic suivant, ils le font sortir
    async callChosen(run) {
        const key = participantKey(this.chosen);
        this.state = 'reveal';
        this.revealReady = false;
        announcePick(this.chosen.id);
        this.refresh();

        this.sounds.intercom();
        this.showCallout(this.chosen.name);
        if (!await this.wait(0.6, run)) return;

        // L'élu sort du rang et marche jusqu'au premier plan, devant tout le monde
        const suspect = this.suspects.get(key);
        const u = this.unit;
        const margin = (POLICE_GAP + 3.8) * FORWARD_SCALE * u; // place pour les policiers
        const x = clamp(suspect.x, margin, window.innerWidth - margin);
        suspect.el.classList.add('is-chosen');
        this.root.classList.add('has-chosen');
        this.walk(suspect, x, this.forwardY, STEP_TIME);
        this.moveSpot(key, STEP_TIME / 1000);
        this.spot.classList.add('is-forward');
        this.sounds.steps();
        if (!await this.wait(STEP_TIME / 1000 + 0.05, run)) return;

        this.sounds.shutter();
        this.flash();
        this.audio?.playPickSound('lineup');
        if (!await this.wait(0.25, run)) return;

        // Coup de sifflet : les policiers arrivent par la gauche et l'encadrent
        this.sounds.whistle();
        this.cops = [-1, 1].map((side) => {
            const cop = this.createCop(side);
            this.stage.appendChild(cop.el);
            cop.el.style.transition = 'none';
            this.place(cop, -SLOT * u * (side < 0 ? 2 : 1), this.forwardY);
            void cop.el.offsetWidth;
            cop.el.style.transition = '';
            this.walk(cop, x + side * POLICE_GAP * FORWARD_SCALE * u, this.forwardY, POLICE_TIME, side < 0 ? 0 : 120);
            return cop;
        });
        this.sounds.steps();
        if (!await this.wait(POLICE_TIME / 1000 + 0.05, run)) return;
        this.cops.forEach(cop => cop.el.classList.add('is-holding'));

        this.revealReady = true;
        this.refresh();
    }

    // Un policier, en uniforme, qui se place du côté `side` (-1 à gauche, 1 à droite) de l'élu
    createCop(side) {
        const node = el('div', `lu-suspect lu-cop ${side < 0 ? 'lu-cop-left' : 'lu-cop-right'}`);
        node.style.setProperty('--shirt', '#1f3561');
        node.style.setProperty('--pants', '#161e30');
        node.style.setProperty('--skin', pick(COP_SKINS));
        node.style.setProperty('--h', (1 + Math.random() * 0.08).toFixed(3));
        node.style.setProperty('--delay', `${-Math.random() * 3}s`);
        node.innerHTML = `
            <div class="lu-body">
                <div class="lu-shadow"></div>
                <div class="lu-figure">
                    <div class="lu-pose">
                        <div class="lu-arm lu-l"></div><div class="lu-arm lu-r"></div>
                        <div class="lu-leg lu-l"></div><div class="lu-leg lu-r"></div>
                        <div class="lu-shoe lu-l"></div><div class="lu-shoe lu-r"></div>
                        <div class="lu-torso"><div class="lu-badge"></div><div class="lu-belt"></div></div>
                        <div class="lu-neck"></div>
                        <div class="lu-head"><div class="lu-shades"></div><div class="lu-mouth"></div></div>
                        <div class="lu-cap"></div>
                    </div>
                </div>
            </div>`;
        return { el: node, x: 0, y: 0 };
    }

    // Retire les policiers (annulation)
    clearCops() {
        this.cops.forEach(cop => cop.el.remove());
        this.cops = [];
    }

    // Clic après la révélation : les policiers emmènent l'élu par la gauche, les autres se resserrent
    dismissChosen() {
        const key = participantKey(this.chosen);
        const suspect = this.suspects.get(key);
        this.audio?.stopPickSound();
        this.hideCallout();
        this.light(null);
        this.root.classList.remove('is-dark', 'has-chosen');
        this.list = this.list.filter(p => participantKey(p) !== key);
        this.chosen = null;
        this.revealReady = false;

        // Le groupe (policiers et élu) avance d'un bloc jusqu'à sortir de l'écran
        const group = [...this.cops, suspect].filter(Boolean);
        this.cops = [];
        let duration = 0;
        if (group.length) {
            const u = this.unit;
            const right = Math.max(...group.map(member => member.x));
            const shift = right + (SLOT + 2) * FORWARD_SCALE * u;
            duration = clamp((shift / (14 * FORWARD_SCALE * u)) * 1000, 800, 2000);
            if (suspect) {
                this.suspects.delete(key);
                this.order = this.order.filter(k => k !== key);
                suspect.el.classList.add('is-leaving');
            }
            group.forEach((member) => {
                this.leaving.add(member);
                this.walk(member, member.x - shift, member.y, duration);
                setTimeout(() => {
                    member.el.remove();
                    this.leaving.delete(member);
                }, duration + 50);
            });
        }
        // Les autres se resserrent ; la liste a pu changer pendant le tirage
        const entering = this.syncSuspects(true);
        if (!this.list.length) {
            this.state = 'done';
            this.refresh();
            return;
        }
        this.nextSearch(Math.max(duration, entering, SLIDE_TIME));
    }

    // Une fois les policiers sortis (et la ligne resserrée), le projecteur repart tout seul
    async nextSearch(delay) {
        const run = ++this.run;
        this.state = 'escort';
        this.refresh();
        if (!await this.wait(delay / 1000, run)) return;
        this.state = 'idle';
        this.search();
    }

    // ---------- Projecteur ----------

    light(key, seconds = 0) {
        if (this.litKey && this.suspects.has(this.litKey)) {
            this.suspects.get(this.litKey).el.classList.remove('is-lit');
        }
        this.litKey = key;
        if (!key) {
            this.spot.classList.remove('visible', 'is-forward');
            return;
        }
        this.suspects.get(key)?.el.classList.add('is-lit');
        this.moveSpot(key, seconds);
    }

    moveSpot(key, seconds) {
        const suspect = this.suspects.get(key);
        if (!suspect) return;
        seconds *= this.pace;
        // Le rond de lumière suit les pieds du suspect, quel que soit son rang
        this.spot.style.transitionDuration = `${seconds}s, .3s`;
        this.spot.style.transform = `translateX(${suspect.x}px)`;
        this.spot.style.setProperty('--foot', `${suspect.y}px`);
        this.spot.querySelector('.lu-pool').style.transitionDuration = `${seconds}s, .25s`;
    }

    // ---------- Effets ----------

    flash() {
        if (!this.flashEl.animate) return;
        this.flashEl.animate([{ opacity: 0.85 }, { opacity: 0 }], { duration: 450, easing: 'ease-out' });
    }

    showCallout(name) {
        this.callout.replaceChildren(
            el('span', 'lu-callout-icon', '📢'),
            el('span', '', `${name}, avancez !`)
        );
        this.callout.classList.add('visible');
    }

    hideCallout() {
        this.callout.classList.remove('visible');
    }

    // ---------- Textes ----------

    refresh() {
        const n = this.list.length;
        let hint = '';
        if (this.state === 'idle') {
            hint = `${n} suspect${n > 1 ? 's' : ''} à passer · Cliquez pour lancer l'identification`;
        } else if (this.state === 'reveal' && this.revealReady) {
            hint = 'Cliquez pour continuer';
        } else if (this.state === 'done') {
            hint = 'Cliquez pour un nouveau tour';
        }
        this.hint.textContent = hint;
        this.hint.classList.toggle('visible', !!hint);

        let message = null;
        if (this.state === 'empty') {
            message = ['La salle est vide', 'Ajoutez des participants pour les aligner devant la toise.'];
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

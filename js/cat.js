// Sélecteur « Le chat sur la table » : chaque participant est une tasse à son effigie (photo
// recadrée sur le visage, nom dessous), posée au bord d'une table. Au clic, le chat se promène,
// hésite, pose la patte sur une tasse et la pousse dans le vide en vous fixant. La caméra suit la
// chute : la tasse se brise par terre, et le chat se penche pour admirer le résultat.
// Caprices (réglables) : il fait semblant et change d'avis, ou s'endort et il faut cliquer pour le
// réveiller. Au clic suivant, on remonte à la table et il recommence.
// Rendu en HTML/CSS (styles/cat.css), le chat en SVG (catRig.js).

import { announcePick, announceRoundReset } from './participants.js';
import { panelElement } from './configWindow.js';
import { drawTime, isExpress } from './express.js';
import { cropFace, loadFaceDetector } from './faceCrop.js';
import { decorSpot, setField } from './quickBar.js';
import { formatSeconds } from './ovniSettings.js';
import { CatRig } from './catRig.js';
import { CatSounds } from './catSounds.js';
import { CatWall } from './catWall.js';
import { CAT_MOODS, CAT_PHRASES } from './catPhrases.js';
import { setupPhrasesEditor } from './phrasesEditor.js';
import {
    loadCatDuration, saveCatDuration,
    loadCatTricks, saveCatTricks,
    loadCatPhrases, saveCatPhrases,
    CAT_DURATION_MIN, CAT_DURATION_MAX, CAT_DURATION_STEP
} from './catSettings.js';
import { MishapQuota, CAT_TRICKS_MAX_KEY } from './mishaps.js';

// Émail des tasses : couleur et ombre
const GLAZES = [
    ['#f4f1ea', '#c9c0b0'], ['#5aa9d6', '#2f719b'], ['#e4635f', '#a5383a'], ['#7cc08a', '#458558'],
    ['#f2c14e', '#b98a22'], ['#a78bda', '#6f55a3'], ['#f29bb7', '#b8617f'], ['#4a5a78', '#2b374f'],
    ['#58c4bd', '#2f8b86'], ['#c98f63', '#8c5a35']
];

// Dimensions, en px
const MIN_PITCH = 84;          // écart minimal entre deux tasses : au-delà, la caméra suit le chat
const MAX_MUG = 140;
const MUG_RATIO = 1.08;        // hauteur / largeur d'une tasse
const PITCH_RATIO = 0.74;      // largeur d'une tasse / écart
const REACH = 46;              // distance entre le chat et la tasse qu'il touche (u, voir catRig.js)

// Durées (ms)
const FALL_TIME = 820;
const RISE_TIME = 800;         // la caméra remonte à la table
const LOOK_TIME = 700;
const TAP_TIME = 1500;
const FAKE_TIME = 3000;
const PUSH_MIN = 1800;         // la vraie poussée, de la patte levée au basculement
const PUSH_MAX = 3900;
const PUSH_SHARE = 0.6;        // au plus cette part du tirage, pour les durées éclair
const WALK_MIN = 280;          // le plus petit déplacement
const WALK_SPEED = 235;        // u/s
const CALL_GAP = 250;          // écart minimal entre deux appels pour le réveiller

// Morceaux de la tasse brisée (% de la tasse) : le premier garde la photo et le nom, les autres volent.
// dx, dy : où ils finissent (en largeurs de tasse) ; turn : rotation finale (°)
const FRONT_PIECE = '7% 7%, 28% 11%, 47% 5%, 70% 12%, 92% 6%, 95% 40%, 90% 68%, 95% 93%, 62% 99%, 40% 94%, 9% 98%, 4% 60%';
const PIECES = [
    { shape: '-4% -12%, 40% -12%, 47% 5%, 28% 11%, 7% 7%, -4% 24%', dx: -0.95, dy: 0.78, turn: -130 },
    { shape: '40% -12%, 101% -12%, 101% 22%, 92% 6%, 70% 12%, 47% 5%', dx: 0.62, dy: 0.98, turn: 95 },
    { shape: '-4% 24%, 7% 7%, 4% 60%, -4% 76%', dx: -0.62, dy: 0.5, turn: -75 },
    { shape: '-4% 76%, 4% 60%, 9% 98%, 40% 94%, 46% 106%, -4% 106%', dx: -0.42, dy: 0.16, turn: 28 },
    { shape: '46% 106%, 40% 94%, 62% 99%, 95% 93%, 90% 68%, 101% 66%, 101% 106%', dx: 0.36, dy: 0.13, turn: -24 },
    { shape: '101% 22%, 92% 6%, 95% 40%, 90% 68%, 101% 66%', dx: 0.42, dy: 0.42, turn: 110 },
    { shape: '101% -5%, 145% -5%, 145% 106%, 101% 106%', dx: 0.78, dy: 0.34, turn: 78 }
];

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const lerp = (a, b, k) => a + (b - a) * k;
const pick = (array) => array[Math.floor(Math.random() * array.length)];
const smooth = (t) => t * t * (3 - 2 * t);
const outCubic = (t) => 1 - Math.pow(1 - t, 3);
const calmMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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

export class CatPicker {
    constructor(container, audioManager = null) {
        this.container = container;
        this.audio = audioManager;
        this.sounds = new CatSounds(() => !!audioManager?.isMuted);
        this.duration = loadCatDuration();
        this.tricks = loadCatTricks();
        this.trickQuota = new MishapQuota(CAT_TRICKS_MAX_KEY);   // caprices de la partie : feintes et siestes
        this.phrases = loadCatPhrases();
        this.lastLine = {};         // dernière phrase dite à chaque moment, pour ne pas la répéter
        this.near = null;           // tasse devant laquelle se trouve le chat
        this.list = [];             // participants à passer
        this.mugs = new Map();      // clé → tasse sur la table
        this.rings = new Map();     // emplacement → rond de café laissé par une tasse
        this.capacity = 0;          // emplacements utilisés depuis le début du tour : les tasses ne bougent pas en route
        this.state = 'empty';       // empty | filling | idle | searching | asleep | reveal | returning | done
        this.chosen = null;         // participant tiré
        this.revealReady = false;
        this.napDue = null;         // sieste prévue pendant ce tirage : 'sleep' (couché) ou 'doze' (la patte sur la tasse)
        this.callsLeft = 0;
        this.lastCall = 0;
        this.onAwake = null;
        this.wreck = null;          // tasse brisée affichée en grand
        this.run = 0;               // incrémenté à chaque annulation : les étapes en cours s'arrêtent
        this.tweens = new Set();    // animations et attentes en cours, annulées avec le tirage
        this.pointer = null;        // souris, que le chat suit des yeux au repos
        this.home = 0.5;            // position du chat, en fraction de la table
        this.focus = 0;             // 0 : plan large, 1 : gros plan sur le chat
        this.zoom = 0;
        this.drop = 0;              // 0 : la table, 1 : le sol
        this.shake = 0;
        this.camX = null;
        this.bubbleUntil = 0;
        this.clock = 0;             // s, temps d'animation
        this.napped = 0;            // s, durée de la sieste du tirage en cours
        this.frame = null;

        this.buildDom();
        this.bindEvents();
        this.bindSettings();
        this.layout();
        this.rig.snap();
        this.refresh();
        this.startLoop();
        // Le détecteur de visages se charge pendant qu'on met la table
        loadFaceDetector();
    }

    // ---------- Structure ----------

    buildDom() {
        const svg = (name) => `<svg class="ct-cat ${name}" aria-hidden="true"></svg>`;
        this.root = el('div', 'cat-picker');
        this.root.innerHTML = `
            <div class="ct-world">
                <div class="ct-wall"></div>
                <div class="ct-window">
                    <div class="ct-sky"><b class="ct-orb"></b><b class="ct-clouds"></b><b class="ct-hills"></b><b class="ct-mist"></b><b class="ct-drops"></b><b class="ct-flash"></b></div>
                    <i></i>
                </div>
                <div class="ct-frames"></div>
                <div class="ct-shelf"><i class="ct-pot"></i><i class="ct-jar"></i><i class="ct-pot is-small"></i></div>
                <div class="ct-under"></div>
                <div class="ct-floor"></div>
                <div class="ct-debris"></div>
                <div class="ct-leg is-left"></div>
                <div class="ct-leg is-right"></div>
                <div class="ct-table"></div>
                <div class="ct-apron"></div>
                <div class="ct-rings"></div>
                ${svg('is-back')}
                <div class="ct-mugs"></div>
                ${svg('is-front')}
                <div class="ct-fall"></div>
                <div class="ct-zzz"><i>z</i><i>z</i><i>Z</i></div>
                <div class="ct-bubble"><span></span></div>
                <div class="ct-call"></div>
            </div>
            <div class="ct-plate" role="status" aria-live="assertive"><strong></strong><span></span></div>
            <div class="ct-message"></div>
            <div class="ct-hint"></div>`;
        const find = selector => this.root.querySelector(selector);
        this.world = find('.ct-world');
        this.debris = find('.ct-debris');
        this.ringLayer = find('.ct-rings');
        this.mugLayer = find('.ct-mugs');
        this.fallLayer = find('.ct-fall');
        this.zzz = find('.ct-zzz');
        this.bubble = find('.ct-bubble');
        this.call = find('.ct-call');
        this.plate = find('.ct-plate');
        this.message = find('.ct-message');
        this.hint = find('.ct-hint');
        this.rig = new CatRig(find('.ct-cat.is-back'), find('.ct-cat.is-front'));
        this.wall = new CatWall(this.root);
        this.root.querySelectorAll('.ct-cat').forEach(cat => decorSpot(cat, {
            text: () => {
                if (isExpress()) return 'Caprices coupés par le mode Express';
                return this.tricks ? 'Caprices activés · cliquez pour un chat sage' : 'Chat sage · cliquez pour ses caprices';
            },
            action: () => this.toggleTricks()
        }));
        this.container.appendChild(this.root);
    }

    // Clic sur le chat entre deux tirages : avec ou sans caprices. Il répond d'un miaulement.
    toggleTricks() {
        if (isExpress()) return;
        setField(panelElement('cat-tricks-input'), !this.tricks);
        this.sounds.unlock();
        this.sounds.meow(this.tricks ? 1.3 : 0.9, 0.4);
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
            // Touche maintenue : un seul appel par appui
            if (e.repeat) return;
            this.sounds.unlock();
            this.action();
        };
        this.onPointerMove = (e) => { this.pointer = { x: e.clientX, y: e.clientY }; };
        this.onPointerLeave = () => { this.pointer = null; };
        this.onResize = () => this.layout();
        this.root.addEventListener('click', this.onClick);
        this.root.addEventListener('pointermove', this.onPointerMove);
        this.root.addEventListener('pointerleave', this.onPointerLeave);
        document.addEventListener('keydown', this.onKeyDown);
        window.addEventListener('resize', this.onResize);
    }

    // Réglages du mode (durée, caprices, bruitages, phrases) dans le panneau de configuration ;
    // ceux du mur sont dans catWall.js
    bindSettings() {
        const input = panelElement('cat-duration');
        const output = panelElement('cat-duration-value');
        if (input) {
            input.min = String(CAT_DURATION_MIN);
            input.max = String(CAT_DURATION_MAX);
            input.step = String(CAT_DURATION_STEP);
            input.value = String(this.duration);
            if (output) output.textContent = formatSeconds(this.duration);
            input.addEventListener('input', () => {
                this.duration = Number(input.value);
                saveCatDuration(this.duration);
                if (output) output.textContent = formatSeconds(this.duration);
            });
        }

        const tricksInput = panelElement('cat-tricks-input');
        if (tricksInput) {
            tricksInput.checked = this.tricks;
            tricksInput.addEventListener('change', () => {
                this.tricks = tricksInput.checked;
                saveCatTricks(this.tricks);
            });
            this.trickQuota.bindInput('cat-tricks-max', tricksInput);
        }

        const soundInput = panelElement('cat-sound-input');
        if (soundInput) {
            soundInput.checked = this.sounds.enabled;
            soundInput.addEventListener('change', () => this.sounds.setEnabled(soundInput.checked));
        }
        setupPhrasesEditor({ prefix: 'cat', moods: CAT_MOODS, defaults: CAT_PHRASES, phrases: this.phrases, save: saveCatPhrases });
    }

    show() {
        this.root.style.display = '';
        this.layout();
        this.refresh();
        this.startLoop();
    }

    // Quitter le mode interrompt le tirage en cours
    hide() {
        this.reset();
        this.root.style.display = 'none';
        this.stopLoop();
    }

    isVisible() {
        return this.root.style.display !== 'none';
    }

    // ---------- Horloge ----------

    startLoop() {
        if (this.frame !== null) return;
        let last = performance.now();
        const tick = (now) => {
            this.frame = requestAnimationFrame(tick);
            const dt = clamp((now - last) / 1000, 0, 0.25);
            last = now;
            this.update(dt);
        };
        this.frame = requestAnimationFrame(tick);
    }

    stopLoop() {
        if (this.frame !== null) cancelAnimationFrame(this.frame);
        this.frame = null;
    }

    // Appelle step(0 → 1) pendant `ms`. Promesse : false si le tirage a été annulé entre-temps
    tween(ms, run, step = null, ease = null) {
        return new Promise((resolve) => {
            if (run !== this.run) {
                resolve(false);
                return;
            }
            this.tweens.add({ elapsed: 0, ms: Math.max(1, ms), run, step, ease, resolve });
        });
    }

    wait(ms, run) {
        return this.tween(ms, run);
    }

    update(dt) {
        this.clock += dt;
        [...this.tweens].forEach((tween) => {
            tween.elapsed += dt * 1000;
            const t = Math.min(1, tween.elapsed / tween.ms);
            tween.step?.(tween.ease ? tween.ease(t) : t);
            if (t < 1) return;
            this.tweens.delete(tween);
            tween.resolve(tween.run === this.run);
        });
        this.rig.x = this.home * this.tableW;
        // Image en retard : les mouvements à ressort avancent moins, pour rester stables
        const step = Math.min(dt, 0.05);
        this.rig.update(step);
        this.mugs.forEach(mug => this.drawMug(mug, step));
        this.updateCamera(dt);
        this.updateBubble();
    }

    // ---------- Mise en page ----------

    layout() {
        const w = window.innerWidth;
        const h = window.innerHeight;
        const count = Math.max(1, this.capacity);
        const margin = clamp(w * 0.05, 18, 90);
        const maxMug = Math.min(MAX_MUG, h * 0.17);
        const pitch = clamp((w - 2 * margin) / count, MIN_PITCH, (maxMug / PITCH_RATIO) * 1.15);
        this.view = { w, h };
        this.pitch = pitch;
        this.mugW = Math.min(pitch * PITCH_RATIO, maxMug);
        this.mugH = this.mugW * MUG_RATIO;
        this.tableW = Math.max(w, count * pitch + 2 * margin);
        this.edgeY = h * 0.73;                      // bord de la table
        this.depth = h * 0.12;                      // profondeur visible du plateau
        this.groundY = this.edgeY - this.depth * 0.68;   // où marche le chat
        this.restY = this.edgeY - this.depth * 0.17;     // où sont posées les tasses
        this.fallDepth = this.edgeY - h * 0.25;     // descente de la caméra : le bord de la table reste visible en haut
        this.floorTop = h * 0.5 + this.fallDepth;
        this.wreckY = h * 0.72 + this.fallDepth;    // où se brise la tasse
        this.wreckW = Math.min(h * 0.33, w * 0.58);

        this.rig.scale = Math.min(h * 0.0021, w * 0.0033);
        this.rig.y = this.groundY;
        this.rig.edge = (this.edgeY - this.groundY) / this.rig.scale;

        const vars = {
            '--w': w, '--h': h, '--table-w': this.tableW, '--edge': this.edgeY, '--depth': this.depth,
            '--floor': this.floorTop, '--world-h': h + this.fallDepth, '--m': this.mugW, '--wreck': this.wreckW,
            '--wreck-y': this.wreckY
        };
        Object.entries(vars).forEach(([name, value]) => this.root.style.setProperty(name, `${value.toFixed(2)}px`));
        this.wall.layout({ w, h, middle: this.tableW / 2 });
        this.rings.forEach((ring, slot) => this.placeRing(ring, slot));
        if (this.wreck) this.wreck.node.style.left = `${this.slotX(this.wreck.slot)}px`;
        this.camX = null;
    }

    slotX(slot) {
        return this.tableW / 2 + (slot - (Math.max(1, this.capacity) - 1) / 2) * this.pitch;
    }

    placeRing(ring, slot) {
        ring.style.transform = `translate(${this.slotX(slot)}px, ${this.restY}px)`;
    }

    updateCamera(dt) {
        const { w, h } = this.view;
        const calm = calmMotion();
        const k = 1 - Math.exp(-4 * dt);
        this.zoom = lerp(this.zoom, calm ? 0 : this.focus, k);
        const cat = this.rig.x;
        let goal = this.tableW / 2;
        if (this.tableW > w + 1) {
            // Table plus large que l'écran : on suit le chat, ou on la parcourt au repos
            const at = this.state === 'idle' ? this.tableW / 2 + Math.sin(this.clock * 0.35) * this.tableW / 2 : cat;
            goal = clamp(at, w / 2, this.tableW - w / 2);
        }
        if (this.fallX !== undefined && this.drop > 0) goal = lerp(goal, this.fallX, smooth(Math.min(1, this.drop * 1.6)));
        const head = this.rig.headPosition();
        goal = lerp(goal, head.x, this.focus * 0.45);
        this.camX = this.camX === null ? goal : lerp(this.camX, goal, this.drop > 0 ? 1 - Math.exp(-10 * dt) : k);
        const cy = lerp(h / 2, head.y + h * 0.14, this.zoom * 0.45) + this.drop * this.fallDepth;
        const z = 1 + this.zoom * 0.2;
        this.shake = Math.max(0, this.shake - dt * 2.4);
        const jolt = calm ? 0 : this.shake * this.shake * 16;
        const jx = Math.sin(this.clock * 71) * jolt;
        const jy = Math.cos(this.clock * 83) * jolt;
        this.world.style.transform = `translate(${(w / 2 + jx).toFixed(2)}px, ${(h / 2 + jy).toFixed(2)}px) scale(${z.toFixed(4)}) translate(${(-this.camX).toFixed(2)}px, ${(-cy).toFixed(2)}px)`;
    }

    // Position de l'écran → position dans la scène
    toWorld(point) {
        const box = this.world.getBoundingClientRect();
        const z = 1 + this.zoom * 0.2;
        return { x: (point.x - box.left) / z, y: (point.y - box.top) / z };
    }

    // ---------- Tasses ----------

    chosenMug() {
        return this.chosen ? this.mugs.get(participantKey(this.chosen)) : null;
    }

    createMug(participant, slot) {
        const key = participantKey(participant);
        const [glaze, shade] = GLAZES[hash(key) % GLAZES.length];
        const node = el('div', 'ct-mug');
        node.style.setProperty('--glaze', glaze);
        node.style.setProperty('--shade', shade);
        node.style.setProperty('--delay', `${(-Math.random() * 3).toFixed(2)}s`);
        node.innerHTML = `
            <div class="ct-steam"><i></i><i></i></div>
            <div class="ct-cup-box">
                <div class="ct-handle"></div>
                <div class="ct-cup">
                    <div class="ct-face"></div>
                    <div class="ct-name"><span></span></div>
                </div>
                <div class="ct-rim"></div>
            </div>`;
        const mug = {
            key, participant, slot,
            el: node,
            cup: node.querySelector('.ct-cup-box'),
            face: node.querySelector('.ct-face'),
            name: node.querySelector('.ct-name span'),
            push: 0,        // 0 : à sa place, 1 : au bord du vide
            lift: 0,        // hauteur au-dessus de la table (px), à l'arrivée
            tilt: 0, spin: 0, // balancement (°) et sa vitesse
            falling: null,  // { x, y, rot, scale } du centre, pendant la chute
            photo: undefined
        };
        this.updateMug(mug, participant);
        return mug;
    }

    updateMug(mug, participant) {
        mug.participant = participant;
        const name = String(participant.name);
        if (mug.name.textContent !== name) {
            mug.name.textContent = name;
            mug.name.style.fontSize = `max(9px, ${clamp(4.3 / (Math.max([...name].length, 1) * 0.6), 0.42, 0.95).toFixed(2)}em)`;
        }
        const url = hasPhoto(participant.faceUrl) ? participant.faceUrl : null;
        if (!url) {
            mug.photo = null;
            mug.face.replaceChildren(el('span', 'ct-initials', initials(name)));
            return;
        }
        if (mug.photo === url) return;
        mug.photo = url;
        // La photo d'origine, centrée, en attendant le recadrage sur le visage
        const img = el('img');
        img.alt = '';
        img.draggable = false;
        img.src = url;
        mug.face.replaceChildren(img);
        cropFace(url).then((crop) => {
            if (crop && mug.photo === url) img.src = crop.src;
        });
    }

    // Place la tasse : posée (et qui se balance si on la touche), ou en pleine chute
    drawMug(mug, dt) {
        if (mug.falling) {
            const { x, y, rot, scale } = mug.falling;
            mug.el.style.transform = `translate(${(x - this.mugW / 2).toFixed(2)}px, ${(y - this.mugH / 2).toFixed(2)}px) rotate(${rot.toFixed(2)}deg) scale(${scale.toFixed(4)})`;
            return;
        }
        // Ressort amorti : la tasse oscille puis se stabilise
        mug.spin += (-190 * mug.tilt - 7 * mug.spin) * dt;
        mug.tilt += mug.spin * dt;
        const x = this.slotX(mug.slot) - this.mugW / 2;
        const y = this.mugBase(mug) - this.mugH - mug.lift;
        mug.el.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`;
        mug.cup.style.transform = Math.abs(mug.tilt) > 0.05 ? `rotate(${mug.tilt.toFixed(2)}deg)` : '';
    }

    // Bas de la tasse : de sa place jusqu'à déborder de la table
    mugBase(mug) {
        return this.restY + mug.push * this.depth * 0.42;
    }

    mugTop(mug) {
        return { x: this.slotX(mug.slot), y: this.mugBase(mug) - this.mugH * 0.94 };
    }

    // Petite secousse
    nudge(mug, strength) {
        mug.spin += strength * this.rig.dir;
    }

    // Premier emplacement libre
    freeSlot() {
        const used = new Set([...this.mugs.values()].map(mug => mug.slot));
        let slot = 0;
        while (used.has(slot)) slot++;
        return slot;
    }

    // Met la table en accord avec la liste : les tasses des absents disparaissent, les nouvelles
    // prennent les places libres. Renvoie la durée de l'animation (ms).
    syncMugs(animate) {
        const keys = new Set(this.list.map(participantKey));
        this.mugs.forEach((mug, key) => {
            if (!keys.has(key)) this.removeMug(mug, animate);
        });
        // Nouvelle tournée sur une table vide : on repart du premier emplacement
        if (!this.mugs.size && this.list.length) {
            this.capacity = 0;
            this.rings.forEach(ring => ring.remove());
            this.rings.clear();
            this.debris.replaceChildren();
        }
        const added = [];
        this.list.forEach((participant) => {
            const key = participantKey(participant);
            const mug = this.mugs.get(key);
            if (mug) {
                this.updateMug(mug, participant);
                return;
            }
            const created = this.createMug(participant, this.freeSlot());
            this.capacity = Math.max(this.capacity, created.slot + 1);
            this.mugs.set(key, created);
            this.mugLayer.appendChild(created.el);
            if (!this.rings.has(created.slot)) {
                const ring = el('i', 'ct-ring');
                ring.style.setProperty('--gap', `${Math.floor(Math.random() * 360)}deg`);
                this.ringLayer.appendChild(ring);
                this.rings.set(created.slot, ring);
            }
            added.push(created);
        });

        this.layout();
        if (!animate || !added.length) return 0;
        // Les nouvelles tasses arrivent d'en haut, l'une après l'autre
        const stagger = Math.min(80, 900 / added.length);
        added.forEach((mug, i) => {
            mug.lift = this.view.h;
            this.wait(i * stagger, this.run).then(async (ok) => {
                const landed = ok && await this.tween(320, this.run, (t) => { mug.lift = (1 - t) * this.view.h * 0.5; }, t => t * t);
                mug.lift = 0;
                if (landed) {
                    this.nudge(mug, (Math.random() - 0.5) * 90);
                    this.sounds.tink(0.5);
                }
            });
        });
        return 320 + (added.length - 1) * stagger;
    }

    removeMug(mug, animate) {
        this.mugs.delete(mug.key);
        if (!animate) {
            mug.el.remove();
            return;
        }
        mug.el.classList.add('is-gone');
        setTimeout(() => mug.el.remove(), 350);
    }

    // ---------- API utilisée par Game ----------

    setParticipants(participants) {
        this.list = participants.filter(p => p.display !== false);
        const keys = new Set(this.list.map(participantKey));
        const chosenKey = this.chosen ? participantKey(this.chosen) : null;

        if (this.state === 'searching' || this.state === 'asleep') {
            // L'élu n'est plus à tirer (absent, supprimé) : on recommence avec la table à jour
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
            // Plus personne : une mise en place ou un retour à la table en cours s'arrête
            this.cancel();
            this.clearWreck();
            this.drop = 0;
            this.fallX = undefined;
            this.state = this.state === 'done' ? 'done' : 'empty';
            this.syncMugs(true);
            this.rest();
            this.refresh();
            return;
        }
        if (this.state === 'empty' || this.state === 'done') {
            this.fill();
            return;
        }
        // Au repos (ou pendant la mise en place) : les absents disparaissent, les nouveaux arrivent
        this.syncMugs(true);
        this.refresh();
    }

    // Remet la table au repos (relance de partie, changement de mode)
    reset() {
        if (this.state === 'reveal' && this.chosen) {
            const key = participantKey(this.chosen);
            this.list = this.list.filter(p => participantKey(p) !== key);
        }
        this.abort();
    }

    dispose() {
        this.cancel();
        this.stopLoop();
        this.sounds.stopAll();
        this.audio?.stopSelectionMusic();
        this.audio?.stopPickSound();
        this.root.removeEventListener('click', this.onClick);
        this.root.removeEventListener('pointermove', this.onPointerMove);
        this.root.removeEventListener('pointerleave', this.onPointerLeave);
        document.removeEventListener('keydown', this.onKeyDown);
        window.removeEventListener('resize', this.onResize);
        this.root.remove();
    }

    // ---------- Tirage ----------

    action() {
        if (this.state === 'idle') {
            this.search();
        } else if (this.state === 'asleep') {
            this.wake();
        } else if (this.state === 'reveal' && this.revealReady) {
            this.dismissChosen();
        } else if (this.state === 'done') {
            // Nouveau tour : le gestionnaire remet tout le monde dans la liste et nous la renvoie
            announceRoundReset();
        }
    }

    // Arrête net toutes les animations et attentes en cours
    cancel() {
        this.run++;
        this.tweens.clear();
        this.onAwake = null;
        this.mugs.forEach((mug) => { mug.lift = 0; });
    }

    // Annule le tirage en cours et remet la table au repos, sans animation
    abort() {
        this.cancel();
        this.clearWreck();
        this.plate.classList.remove('visible');
        this.sounds.stopAll();
        this.audio?.stopSelectionMusic();
        this.audio?.stopPickSound();
        this.mugs.forEach((mug) => {
            Object.assign(mug, { push: 0, tilt: 0, spin: 0, falling: null });
            mug.el.classList.remove('is-falling');
            if (mug.el.parentNode !== this.mugLayer) this.mugLayer.appendChild(mug.el);
        });
        this.chosen = null;
        this.revealReady = false;
        this.drop = 0;
        this.shake = 0;
        this.zoom = 0;
        this.fallX = undefined;
        this.home = 0.5;
        this.syncMugs(false);
        this.state = this.list.length ? 'idle' : 'empty';
        this.rest();
        this.rig.snap();
        this.refresh();
    }

    // Le chat au repos : assis, il suit la souris des yeux ; sur une table vide, il dort
    rest() {
        this.focus = 0;
        this.napDue = null;
        this.root.classList.remove('is-asleep');
        this.sounds.stopPurr();
        this.hush();
        const lazy = this.state === 'done';
        Object.assign(this.rig, {
            pose: lazy ? 'sleep' : 'sit', mood: lazy ? 'asleep' : 'calm',
            reach: null, armFront: false, headFront: false,
            gaze: () => (this.pointer ? this.toWorld(this.pointer) : this.rig.headPosition())
        });
        this.root.classList.toggle('is-asleep', lazy);
    }

    // Met la table (premier affichage, nouveau tour)
    async fill() {
        this.cancel();
        const run = this.run;
        this.state = 'filling';
        this.rest();
        this.refresh();
        const duration = this.syncMugs(true);
        if (!await this.wait(duration, run)) return;
        this.state = 'idle';
        this.refresh();
    }

    // Le chat se promène d'une tasse à l'autre, puis pousse celle de l'élu
    async search() {
        if (this.state !== 'idle' || !this.mugs.size) return;
        this.cancel();
        const run = this.run;
        const mug = pick([...this.mugs.values()]);
        this.chosen = mug.participant;
        this.state = 'searching';
        this.refresh();
        this.audio?.playSelectionMusic('cat');
        this.sounds.meow(1.1, 0.4);
        // Un caprice au plus par tirage : une feinte ou une sieste
        const trick = this.tricks && this.trickQuota.roll() ? pick(['fake', 'nap']) : null;
        this.napDue = trick === 'nap' ? pick(['sleep', 'doze']) : null;

        // La tasse bascule `duration` secondes après le clic (sans compter la sieste)
        const total = drawTime(this.duration) * 1000;
        const start = this.clock;
        this.napped = 0;
        const pushTime = clamp(total * 0.42, Math.min(PUSH_MIN, total * PUSH_SHARE), PUSH_MAX);
        const { stops, lastWalk } = this.planWalk(mug, total - pushTime, trick === 'fake');
        for (const stop of stops) {
            if (!await this.walkTo(stop.mug, stop.walk, run)) return;
            if (!await this[stop.kind](stop.mug, stop.pause, run)) return;
            if (this.napDue === 'sleep' && !await this.nap(run)) return;
        }
        if (!await this.walkTo(mug, lastWalk, run)) return;
        if (this.napDue === 'sleep' && !await this.nap(run)) return;
        // Les étapes précédentes ont pu déborder de quelques images : la poussée rattrape le retard
        const left = total - (this.clock - start - this.napped) * 1000;
        if (!await this.shove(mug, clamp(left, pushTime * 0.65, pushTime), run)) return;
        this.fall(mug, run);
    }

    // Où le chat s'installe pour toucher une tasse : du côté d'où il vient, sans sortir de la table
    spotFor(mug, from) {
        const reach = REACH * this.rig.scale;
        const margin = Math.min(this.view.w * 0.2, 60 * this.rig.scale);
        const x = this.slotX(mug.slot);
        const spots = [{ x: x - reach, dir: 1 }, { x: x + reach, dir: -1 }]
            .sort((a, b) => Math.abs(a.x - from) - Math.abs(b.x - from));
        return spots.find(spot => spot.x >= margin && spot.x <= this.tableW - margin) || spots[0];
    }

    walkTime(from, to) {
        const distance = Math.abs(to - from) / this.rig.scale;
        return distance < 6 ? 0 : Math.max(WALK_MIN, (distance / WALK_SPEED) * 1000);
    }

    // Prépare la promenade : des arrêts devant des tasses au hasard, qui tiennent dans `budget` (ms),
    // dont un faux départ si `fake` et si la place le permet
    planWalk(chosen, budget, fake) {
        const all = [...this.mugs.values()];
        const stops = [];
        let x = this.rig.x;
        let left = budget;
        let last = null;
        let fakes = fake ? 1 : 0;
        for (let misses = 0; misses < 10;) {
            const others = all.filter(mug => mug !== last);
            const mug = pick(others.length ? others : all);
            const spot = this.spotFor(mug, x).x;
            const kinds = [['look', LOOK_TIME], ['tap', TAP_TIME]];
            // Le faux départ est prioritaire dès qu'il a la place
            const [kind, pause] = fakes > 0 && misses < 5 ? ['fake', FAKE_TIME] : pick(kinds);
            const walk = this.walkTime(x, spot);
            const back = this.walkTime(spot, this.spotFor(chosen, spot).x);
            if (walk + pause + back > left) {
                misses++;
                continue;
            }
            if (kind === 'fake') fakes--;
            stops.push({ mug, kind, walk, pause });
            left -= walk + pause;
            x = spot;
            last = mug;
        }
        // Les arrêts dans le désordre : le faux départ n'arrive pas toujours en premier
        const kindsLeft = stops.map(({ kind, pause }) => ({ kind, pause })).sort(() => Math.random() - 0.5);
        stops.forEach((stop, i) => Object.assign(stop, kindsLeft[i]));

        const walk = this.walkTime(x, this.spotFor(chosen, x).x);
        // Le temps restant allonge les hésitations ; s'il en manque, le chat presse le pas
        const spare = left - walk;
        if (stops.length) stops.forEach((stop) => { stop.pause += Math.max(0, spare) / stops.length; });
        return { stops, lastWalk: stops.length ? walk : Math.max(WALK_MIN, budget) };
    }

    async walkTo(mug, ms, run) {
        this.near = mug;
        const start = this.home;
        const spot = this.spotFor(mug, this.rig.x);
        const goal = spot.x / this.tableW;
        if (Math.abs(spot.x - this.rig.x) > 4) {
            const cat = this.rig;
            cat.dir = Math.sign(spot.x - cat.x);
            // Court trajet étalé sur une longue durée : il regarde d'abord où il va
            const walk = Math.min(ms, this.walkTime(cat.x, spot.x) * 1.4);
            cat.mood = 'calm';
            cat.gaze = () => this.mugTop(mug);
            if (ms - walk > 50 && !await this.wait(ms - walk, run)) return false;
            cat.pose = 'stand';
            if (!await this.tween(walk, run, (t) => { this.home = lerp(start, goal, t); }, t => lerp(t, smooth(t), 0.6))) return false;
        }
        this.home = goal;
        this.rig.dir = spot.dir;
        return true;
    }

    // Il renifle la tasse
    async look(mug, ms, run) {
        const cat = this.rig;
        cat.pose = 'sniff';
        cat.mood = 'curious';
        cat.gaze = () => this.mugTop(mug);
        if (Math.random() < 0.6) this.say('look', ms + 250);
        if (!await this.wait(ms * 0.75, run)) return false;
        cat.mood = 'calm';
        return this.wait(ms * 0.25, run);
    }

    // Il s'assoit et pose la patte sur la tasse
    async grab(mug, ms, run) {
        const cat = this.rig;
        const lifted = 26 * cat.scale;
        cat.pose = 'sit';
        cat.mood = 'curious';
        cat.gaze = () => this.mugTop(mug);
        if (!await this.wait(ms * 0.35, run)) return false;
        // La patte monte derrière les tasses, puis se pose devant
        cat.reach = () => {
            const top = this.mugTop(mug);
            return { x: top.x, y: top.y - lifted };
        };
        if (!await this.wait(ms * 0.35, run)) return false;
        cat.armFront = true;
        cat.reach = () => this.mugTop(mug);
        if (!await this.wait(ms * 0.3, run)) return false;
        this.nudge(mug, 25);
        this.sounds.tink(0.8);
        return true;
    }

    // Il retire sa patte comme si de rien n'était
    async letGo(mug, ms, run) {
        const cat = this.rig;
        const lifted = 26 * cat.scale;
        cat.reach = () => {
            const top = this.mugTop(mug);
            return { x: top.x - cat.dir * lifted * 0.6, y: top.y - lifted };
        };
        if (!await this.wait(ms * 0.5, run)) return false;
        cat.armFront = false;
        cat.reach = null;
        return this.wait(ms * 0.5, run);
    }

    // Deux petits coups de patte, pour voir
    async tap(mug, ms, run) {
        const cat = this.rig;
        if (!await this.grab(mug, ms * 0.45, run)) return false;
        if (Math.random() < 0.6) this.say('tap', ms * 0.55 + 250);
        for (let i = 0; i < 2; i++) {
            const lifted = 14 * cat.scale;
            cat.reach = () => {
                const top = this.mugTop(mug);
                return { x: top.x, y: top.y - lifted };
            };
            if (!await this.wait(ms * 0.09, run)) return false;
            cat.reach = () => this.mugTop(mug);
            if (!await this.wait(ms * 0.09, run)) return false;
            this.nudge(mug, 45);
            this.sounds.tink();
        }
        return this.letGo(mug, ms * 0.19, run);
    }

    // Pousse la tasse jusqu'à `to` (0 : à sa place, 1 : au bord du vide)
    slide(mug, to, ms, run) {
        const from = mug.push;
        this.sounds.slide(ms / 1000);
        return this.tween(ms, run, (t) => { mug.push = lerp(from, to, t); }, smooth);
    }

    // Commun à la feinte et à la vraie poussée : la patte sur la tasse, il vous fixe et la pousse un peu
    async threaten(mug, ms, run) {
        const cat = this.rig;
        if (!await this.grab(mug, ms * 0.4, run)) return false;
        cat.gaze = null;
        cat.mood = 'stare';
        this.focus = 1;
        if (!await this.wait(ms * 0.32, run)) return false;
        if (!await this.slide(mug, 0.5, ms * 0.28, run)) return false;
        if (this.napDue === 'doze') return this.nap(run);
        return true;
    }

    // Il fait semblant… et change d'avis
    async fake(mug, ms, run) {
        this.trickQuota.record();
        const cat = this.rig;
        if (!await this.threaten(mug, ms * 0.56, run)) return false;
        this.say('stare', ms * 0.2);
        if (!await this.wait(ms * 0.14, run)) return false;
        cat.mood = 'innocent';
        cat.gaze = () => {
            const head = cat.headPosition();
            return { x: head.x - cat.dir * 200, y: head.y - 160 };
        };
        this.say('fake', ms * 0.42);
        this.focus = 0;
        // Il la ramène discrètement à sa place
        if (!await this.slide(mug, 0, ms * 0.13, run)) return false;
        return this.letGo(mug, ms * 0.17, run);
    }

    // La vraie : jusqu'au bord, une pause, et le coup de patte de trop
    async shove(mug, ms, run) {
        if (!await this.threaten(mug, ms * 0.56, run)) return false;
        this.say('stare', ms * 0.4);
        if (!await this.wait(ms * 0.16, run)) return false;
        if (!await this.slide(mug, 0.95, ms * 0.12, run)) return false;
        this.nudge(mug, 70);
        return this.wait(ms * 0.16, run);
    }

    // Il s'endort : couché, ou assis la patte sur la tasse. Il faut cliquer pour le réveiller.
    async nap(run) {
        const cat = this.rig;
        const back = { pose: cat.pose, mood: cat.mood, gaze: cat.gaze, focus: this.focus };
        const lying = this.napDue === 'sleep';
        const start = this.clock;
        this.napDue = null;
        this.trickQuota.record();
        cat.mood = 'drowsy';
        this.focus = 0.6;
        if (lying) this.say('nap', 1300);
        if (!await this.wait(700, run)) return false;
        cat.pose = lying ? 'sleep' : 'doze';
        if (!await this.wait(700, run)) return false;
        cat.mood = 'asleep';
        this.hush();
        this.sounds.purr();
        this.callsLeft = 2 + Math.floor(Math.random() * 2);
        this.lastCall = 0;
        this.state = 'asleep';
        this.root.classList.add('is-asleep');
        this.refresh();

        await new Promise((resolve) => { this.onAwake = resolve; });
        if (run !== this.run) return false;
        this.state = 'searching';
        this.root.classList.remove('is-asleep');
        this.refresh();
        this.sounds.stopPurr();
        this.sounds.meow(1.5, 0.45);
        this.focus = 0;
        this.hush();
        cat.mood = 'shock';
        cat.gaze = null;
        cat.pose = back.pose === 'sniff' ? 'stand' : back.pose;
        if (!await this.wait(600, run)) return false;
        this.say('awake', 1300);
        if (lying) {
            // Il s'étire en bâillant
            cat.pose = 'stretch';
            cat.mood = 'yawn';
            if (!await this.wait(850, run)) return false;
            cat.pose = 'stand';
        }
        cat.mood = 'calm';
        if (!await this.wait(550, run)) return false;
        cat.mood = back.mood;
        cat.gaze = back.gaze;
        this.focus = back.focus;
        this.napped = this.clock - start;
        return true;
    }

    // Un clic pendant la sieste : il ouvre un œil, grogne, et finit par se lever
    wake() {
        const now = performance.now();
        if (now - this.lastCall < CALL_GAP || !this.onAwake) return;
        this.lastCall = now;
        this.callsLeft--;
        const awake = this.callsLeft <= 0;
        this.shout(awake ? 'loud' : 'calls');
        this.rig.twitchEar();
        if (awake) {
            const resolve = this.onAwake;
            this.onAwake = null;
            resolve();
            return;
        }
        this.sounds.meow(0.7, 0.35);
        this.say('sleepy', 1500);
    }

    // La tasse bascule, la caméra suit la chute jusqu'au sol
    async fall(mug, run) {
        const cat = this.rig;
        const start = { x: this.slotX(mug.slot), y: this.mugBase(mug) - this.mugH / 2 };
        const scale = this.wreckW / this.mugW;
        const goal = this.wreckY - (this.wreckW * MUG_RATIO) / 2;
        const side = cat.dir;
        this.fallX = start.x;
        this.focus = 0;
        this.hush();
        mug.falling = { ...start, rot: 0, scale: 1 };
        mug.cup.style.transform = '';
        mug.el.classList.add('is-falling');
        this.fallLayer.appendChild(mug.el);
        this.sounds.fall(FALL_TIME / 1000);
        // La patte accompagne la tasse, puis il se penche pour regarder
        cat.reach = () => ({ x: start.x, y: this.edgeY - this.mugH * 0.5 });
        cat.gaze = () => mug.falling || start;
        this.wait(140, run).then((ok) => {
            if (!ok) return;
            cat.reach = null;
            cat.mood = 'curious';
            cat.pose = 'peek';
            cat.headFront = true;
        });
        const landed = await this.tween(FALL_TIME, run, (t) => {
            const e = t * t * 0.85 + t * 0.15;
            mug.falling.y = lerp(start.y, goal, e);
            mug.falling.scale = lerp(1, scale, e);
            mug.falling.rot = side * (360 * e) - 7 * e;
            this.drop = smooth(clamp((t - 0.12) / 0.88, 0, 1));
        });
        if (landed) this.reveal(mug, run);
    }

    // Crac : c'est au tour du propriétaire de la tasse
    async reveal(mug, run) {
        this.state = 'reveal';
        this.revealReady = false;
        this.shake = 1;
        this.smash(mug);
        announcePick(this.chosen.id);
        this.plate.replaceChildren(el('strong', '', this.chosen.name), el('span', '', this.line('slogan')));
        this.plate.classList.add('visible');
        this.audio?.stopSelectionMusic();
        this.audio?.playPickSound('cat');
        this.sounds.crash();
        this.refresh();
        if (!await this.wait(650, run)) return;
        this.revealReady = true;
        this.refresh();
        // Il admire le résultat, puis vous fixe, sans le moindre remords
        this.rig.gaze = null;
        this.rig.mood = 'stare';
        if (!await this.wait(350, run)) return;
        this.say('fall', 3500);
        this.sounds.meow(0.95, 0.5);
    }

    // Remplace la tasse par ses morceaux : la face avec la photo reste debout, le reste s'éparpille
    smash(mug) {
        this.clearWreck();
        const node = el('div', 'ct-wreck');
        node.style.left = `${this.slotX(mug.slot)}px`;
        node.appendChild(el('div', 'ct-puddle'));
        const calm = calmMotion();
        const unit = this.wreckW;
        const piece = (shape, className) => {
            const part = mug.el.cloneNode(true);
            part.className = `ct-mug ct-piece ${className}`;
            part.style.transform = '';
            part.querySelector('.ct-steam').remove();
            part.style.clipPath = `polygon(${shape})`;
            const holder = el('div', 'ct-piece-holder');
            holder.appendChild(part);
            node.appendChild(holder);
            return holder;
        };
        PIECES.forEach(({ shape, dx, dy, turn }) => {
            const end = `translate(${dx * unit}px, ${dy * unit}px) rotate(${turn}deg)`;
            piece(shape, 'is-shard').animate([
                { transform: 'none', easing: 'cubic-bezier(.1, .7, .4, 1)' },
                { transform: `translate(${dx * unit * 0.75}px, ${(dy - 0.75 - Math.random() * 0.4) * unit}px) rotate(${turn * 0.7}deg)`, easing: 'cubic-bezier(.6, 0, .9, .5)', offset: 0.45 },
                { transform: end }
            ], { duration: calm ? 1 : 560 + Math.random() * 160, fill: 'forwards' });
        });
        piece(FRONT_PIECE, 'is-front').animate([
            { transform: 'rotate(-7deg)' },
            { transform: `translateY(${-unit * 0.12}px) rotate(3deg)`, offset: 0.3 },
            { transform: 'rotate(-9deg)', offset: 0.62 },
            { transform: 'rotate(-5deg)' }
        ], { duration: calm ? 1 : 520, easing: 'ease-out', fill: 'forwards' });
        for (let i = 0; i < 24; i++) {
            const drop = el('i', 'ct-drop');
            const angle = (Math.random() - 0.5) * 2.5;
            const reach = unit * (0.45 + Math.random() * 0.85);
            drop.style.setProperty('--dx', `${Math.sin(angle) * reach}px`);
            drop.style.setProperty('--dy', `${-Math.cos(angle) * reach * 0.8}px`);
            drop.style.setProperty('--size', `${unit * (0.02 + Math.random() * 0.045)}px`);
            node.appendChild(drop);
        }
        mug.el.style.visibility = 'hidden';
        this.fallLayer.appendChild(node);
        this.wreck = { node, slot: mug.slot };
    }

    clearWreck() {
        this.wreck?.node.remove();
        this.wreck = null;
        this.mugs.forEach((mug) => { mug.el.style.visibility = ''; });
    }

    // Quelques éclats restent par terre jusqu'à la fin du tour
    leaveDebris(mug) {
        const [glaze, shade] = GLAZES[hash(mug.key) % GLAZES.length];
        const { h } = this.view;
        for (let i = 0; i < 3; i++) {
            const chip = el('i');
            const side = Math.random() < 0.5 ? -1 : 1;
            chip.style.left = `${this.slotX(mug.slot) + side * this.wreckW * (0.9 + Math.random() * 0.9)}px`;
            chip.style.top = `${this.floorTop + h * (0.05 + Math.random() * 0.3)}px`;
            chip.style.setProperty('--size', `${this.wreckW * (0.06 + Math.random() * 0.08)}px`);
            chip.style.background = `linear-gradient(135deg, ${glaze} 55%, ${shade})`;
            chip.style.transform = `rotate(${Math.floor(Math.random() * 360)}deg)`;
            this.debris.appendChild(chip);
        }
    }

    // Clic après la révélation : on balaie, la caméra remonte à la table et le chat repart
    async dismissChosen() {
        const mug = this.chosenMug();
        const key = participantKey(this.chosen);
        this.cancel();
        const run = this.run;
        this.audio?.stopPickSound();
        this.plate.classList.remove('visible');
        this.hush();
        this.list = this.list.filter(p => participantKey(p) !== key);
        this.chosen = null;
        this.revealReady = false;
        this.state = 'returning';
        this.refresh();
        const cat = this.rig;
        Object.assign(cat, { pose: 'sit', mood: 'calm', reach: null, armFront: false, headFront: false });
        if (mug) {
            this.mugs.delete(key);
            mug.el.remove();
            this.leaveDebris(mug);
        }
        if (!await this.tween(RISE_TIME, run, (t) => { this.drop = 1 - t; }, smooth)) return;
        this.fallX = undefined;
        this.clearWreck();
        // La liste a pu changer pendant le tirage
        const entering = this.syncMugs(true);
        if (!this.list.length) {
            this.state = 'done';
            this.rest();
            this.refresh();
            await this.stroll(0.5, run);
            return;
        }
        if (!await this.wait(entering, run)) return;
        this.state = 'idle';
        this.search();
    }

    // Table vide : il retourne au milieu et se couche, le travail est fait
    async stroll(to, run) {
        const cat = this.rig;
        const from = this.home;
        const distance = (to - from) * this.tableW;
        if (Math.abs(distance) > 30) {
            this.root.classList.remove('is-asleep');
            Object.assign(cat, { pose: 'stand', mood: 'calm', dir: Math.sign(distance) });
            const ms = this.walkTime(0, distance);
            if (!await this.tween(ms, run, (t) => { this.home = lerp(from, to, t); }, t => lerp(t, smooth(t), 0.6))) return;
        }
        this.rest();
    }

    // ---------- Textes ----------

    // Phrase au hasard pour ce moment, jamais deux fois de suite la même ; vide s'il n'y en a aucune
    line(mood) {
        const all = this.phrases[mood];
        const fresh = all.filter(phrase => phrase !== this.lastLine[mood]);
        const phrase = pick(fresh.length ? fresh : all) ?? '';
        this.lastLine[mood] = phrase;
        return phrase.replaceAll('{nom}', () => String(this.near?.participant.name ?? ''));
    }

    // Bulle du chat, pendant `ms`
    say(mood, ms) {
        const text = this.line(mood);
        if (!text) return;
        this.bubble.firstElementChild.textContent = text;
        this.bubble.classList.add('visible');
        this.bubbleUntil = this.clock + ms / 1000;
    }

    hush() {
        this.bubble.classList.remove('visible');
        this.bubbleUntil = 0;
    }

    // La bulle et les « z » suivent la tête du chat
    updateBubble() {
        if (this.bubbleUntil && this.clock > this.bubbleUntil) this.hush();
        const head = this.rig.headPosition();
        const s = this.rig.scale;
        // Tête penchée au bord de la table : la bulle se place à côté, ou dessous sur un écran étroit
        const peeking = this.rig.headFront;
        const beside = peeking && this.view.w > 700;
        const under = peeking && !beside;
        this.bubble.classList.toggle('is-beside', beside);
        this.bubble.classList.toggle('is-under', under);
        const x = beside ? head.x + 58 * s : head.x;
        const y = head.y + (under ? 38 : beside ? -18 : -70) * s;
        this.bubble.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
        this.zzz.style.transform = `translate(${(head.x + 26 * s).toFixed(1)}px, ${(head.y - 48 * s).toFixed(1)}px)`;
    }

    // Ce que l'équipe crie au chat
    shout(mood) {
        const text = this.line(mood);
        if (!text) return;
        const head = this.rig.headPosition();
        const side = Math.random() < 0.5 ? -1 : 1;
        this.call.textContent = text;
        this.call.style.left = `${clamp(head.x + side * 150 * this.rig.scale, this.camX - this.view.w / 2 + 90, this.camX + this.view.w / 2 - 90)}px`;
        this.call.style.top = `${head.y - (30 + Math.random() * 60) * this.rig.scale}px`;
        this.call.classList.toggle('is-loud', mood === 'loud');
        this.call.classList.remove('visible');
        void this.call.offsetWidth;
        this.call.classList.add('visible');
    }

    refresh() {
        const n = this.list.length;
        let hint = '';
        if (this.state === 'idle') {
            hint = `${n} tasse${n > 1 ? 's' : ''} sur la table · Cliquez pour laisser faire le chat`;
        } else if (this.state === 'asleep') {
            hint = 'Le chat s\'est endormi ! Cliquez pour le réveiller';
        } else if (this.state === 'reveal' && this.revealReady) {
            hint = 'Cliquez pour continuer';
        } else if (this.state === 'done') {
            hint = 'Cliquez pour un nouveau tour';
        }
        this.hint.textContent = hint;
        this.hint.classList.toggle('visible', !!hint);
        this.hint.classList.toggle('is-urgent', this.state === 'asleep');

        let message = null;
        if (this.state === 'empty') {
            message = ['La table est vide', 'Ajoutez des participants pour y poser leurs tasses.'];
        } else if (this.state === 'done') {
            message = ['Tout le monde est passé !', 'Plus une seule tasse. Le chat est satisfait.'];
        }
        if (message) this.message.replaceChildren(el('strong', '', message[0]), el('span', '', message[1]));
        this.message.classList.toggle('visible', !!message);
        this.root.classList.toggle('is-clickable', ['idle', 'asleep', 'done'].includes(this.state) || (this.state === 'reveal' && this.revealReady));
    }
}

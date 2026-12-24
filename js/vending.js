// Sélecteur « Le distributeur de boissons » : chaque participant est une canette à son effigie
// (photo recadrée sur le visage, nom sur l'étiquette), rangée dans la spirale d'un distributeur.
// Au clic, on glisse une pièce : la machine tremble, les canettes s'agitent, puis la spirale de
// l'élu tourne et sa canette tombe dans le compartiment de récupération, d'où elle ressort en grand.
// Parfois (réglable), la canette reste coincée : il faut cliquer pour secouer la machine.
// Au clic suivant, la canette vide part au recyclage et le distributeur recommence.
// Rendu en HTML/CSS (styles/vending.css), les dimensions suivent l'unité --u (px).

import { announcePick, announceRoundReset } from './participants.js';
import { panelElement } from './configWindow.js';
import { cropFace, loadFaceDetector } from './faceCrop.js';
import { formatSeconds } from './ovniSettings.js';
import { VendingSounds } from './vendingSounds.js';
import {
    loadVendingDuration, saveVendingDuration,
    loadVendingJams, saveVendingJams,
    VENDING_DURATION_MIN, VENDING_DURATION_MAX, VENDING_DURATION_STEP
} from './vendingSettings.js';
import { MishapQuota, VENDING_JAMS_MAX_KEY } from './mishaps.js';

// Couleurs des canettes : fond et vague
const FLAVORS = [
    ['#d6293e', '#ff8a5c'], ['#1c6fd6', '#66d0ff'], ['#2b9348', '#b5e655'], ['#7b2cbf', '#e07bff'],
    ['#e8630a', '#ffd23f'], ['#0b8a8f', '#7af0d0'], ['#c2185b', '#ff9ecb'], ['#30343f', '#ffcf33'],
    ['#4338ca', '#a5b4fc'], ['#8a4b16', '#f2b766']
];
const TITLE = 'Boissons fraîches';
const SLOGANS = [
    'Servi bien frais !',
    'Bien agiter avant de parler',
    '100 % pur jus de sprint',
    'À déguster en moins de 2 minutes',
    'Sans sucre, mais avec des tickets',
    'Riche en story points',
    'Garanti sans blocage'
];
const JAM_SLOGAN = 'Un peu secoué·e, mais servi·e !';
const SHAKE_TEXTS = ['Encore !', 'Plus fort !', 'Presque…'];

// Dimensions, en unités (--u)
const CAN_W = 4.6;
const CAN_H = 8;
const SLOT_W = 5.8;           // largeur minimale d'un emplacement
const ROW_H = 10.4;           // hauteur minimale d'une étagère (étiquette comprise)
const LABEL_H = 1.5;          // étiquette sous les canettes
const MAX_UNIT = 24;          // px
const MIN_UNIT = 3;           // px
const FRAME = 16;             // px, montants de la machine
const GAP = 12;               // px, entre la vitre et le compartiment
const FEET = 14;              // px, bas de la machine sous le compartiment
const SIDE_MIN = 200;         // px, place nécessaire à côté de la machine pour la poubelle et la pancarte

// Durées (ms)
const SPIRAL_TIME = 750;      // la spirale pousse la canette
const FALL_TIME = 480;        // chute derrière la vitre
const TRAY_TIME = 200;        // arrivée dans le compartiment
const SUSPENSE_MIN = 300;
const LOCK_TIME = 500;        // le code de l'élu reste affiché avant que la spirale tourne
const HOP_TIME = 650;         // la canette sort du compartiment
const SLIDE_TIME = 500;
const JAM_CHANCE = 0.35;      // probabilité qu'une canette se coince
const SHAKE_GAP = 200;        // écart minimal entre deux secousses
const EASE_FALL = 'cubic-bezier(.55, 0, 1, .45)';
const EASE_POP = 'cubic-bezier(.2, 1.25, .4, 1)';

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

export class VendingPicker {
    constructor(container, audioManager = null) {
        this.container = container;
        this.audio = audioManager;
        this.sounds = new VendingSounds(() => !!audioManager?.isMuted);
        this.duration = loadVendingDuration();
        this.jams = loadVendingJams();
        this.jamQuota = new MishapQuota(VENDING_JAMS_MAX_KEY);   // canettes coincées de la partie
        this.list = [];             // participants à passer
        this.cans = new Map();      // clé → canette affichée
        this.capacity = 0;          // emplacements utilisés depuis le début du tour : la taille ne change pas en route
        this.leaving = new Set();   // éléments de canettes qui disparaissent
        this.state = 'empty';       // empty | filling | idle | searching | stuck | reveal | returning | done
        this.chosen = null;         // participant tiré
        this.revealReady = false;
        this.wasStuck = false;
        this.pace = 1;              // < 1 : la canette est servie plus vite, pour les durées éclair
        this.shakesLeft = 0;
        this.lastShake = 0;
        this.shakeSide = 1;
        this.kickAnimation = null;
        this.run = 0;               // incrémenté à chaque annulation : les étapes en cours s'arrêtent
        this.timers = new Set();
        this.unit = 12;
        this.cols = 1;
        this.rows = 1;

        this.buildDom();
        this.bindEvents();
        this.bindSettings();
        this.layout(false);
        this.setMarquee(null);
        this.refresh();
        // Le détecteur de visages se charge pendant que la machine se remplit
        loadFaceDetector();
    }

    // ---------- Structure ----------

    buildDom() {
        this.root = el('div', 'vending-picker');
        this.root.innerHTML = `
            <div class="vd-room"></div>
            <div class="vd-sign"><b>⚠️</b>Interdit de secouer la machine<small>(merci)</small></div>
            <div class="vd-bin-back"></div>
            <div class="vd-shadow"></div>
            <div class="vd-cabinet">
                <div class="vd-marquee"><div class="vd-title" role="status" aria-live="assertive"></div></div>
                <div class="vd-glass">
                    <div class="vd-shelves"></div>
                    <div class="vd-stage"></div>
                    <div class="vd-coils"></div>
                    <div class="vd-drop"></div>
                    <div class="vd-shine"></div>
                </div>
                <div class="vd-panel">
                    <div class="vd-lcd"><small></small><strong></strong></div>
                    <div class="vd-keys">${'<i></i>'.repeat(12)}</div>
                    <div class="vd-coin"><i></i></div>
                    <div class="vd-brand">❄</div>
                </div>
                <div class="vd-tray">
                    <div class="vd-trayload"></div>
                    <div class="vd-flap"><span>Poussez</span></div>
                </div>
            </div>
            <div class="vd-veil"></div>
            <div class="vd-front"></div>
            <div class="vd-bin"><span>♻</span></div>
            <div class="vd-plate"><strong></strong><span></span></div>
            <div class="vd-message"></div>
            <div class="vd-hint"></div>`;
        const find = selector => this.root.querySelector(selector);
        this.cabinet = find('.vd-cabinet');
        this.title = find('.vd-title');
        this.shelves = find('.vd-shelves');
        this.coils = find('.vd-coils');
        // Calques où peut se trouver une canette
        this.layers = {
            stage: find('.vd-stage'),      // dans sa spirale
            drop: find('.vd-drop'),        // coincée ou en chute, devant les spirales
            tray: find('.vd-trayload'),    // dans le compartiment
            front: find('.vd-front')       // sortie de la machine
        };
        this.lcdSmall = find('.vd-lcd small');
        this.lcdBig = find('.vd-lcd strong');
        this.plate = find('.vd-plate');
        this.message = find('.vd-message');
        this.hint = find('.vd-hint');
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
            // Touche maintenue : une seule secousse par appui
            if (e.repeat) return;
            this.sounds.unlock();
            this.action();
        };
        this.onResize = () => this.layout(false);
        this.root.addEventListener('click', this.onClick);
        document.addEventListener('keydown', this.onKeyDown);
        window.addEventListener('resize', this.onResize);
    }

    // Réglages du mode (durée, canettes coincées, bruitages) dans le panneau de configuration
    bindSettings() {
        const input = panelElement('vending-duration');
        const output = panelElement('vending-duration-value');
        if (input) {
            input.min = String(VENDING_DURATION_MIN);
            input.max = String(VENDING_DURATION_MAX);
            input.step = String(VENDING_DURATION_STEP);
            input.value = String(this.duration);
            if (output) output.textContent = formatSeconds(this.duration);
            input.addEventListener('input', () => {
                this.duration = Number(input.value);
                saveVendingDuration(this.duration);
                if (output) output.textContent = formatSeconds(this.duration);
            });
        }

        const jamsInput = panelElement('vending-jams-input');
        if (jamsInput) {
            jamsInput.checked = this.jams;
            jamsInput.addEventListener('change', () => {
                this.jams = jamsInput.checked;
                saveVendingJams(this.jams);
            });
            this.jamQuota.bindInput('vending-jams-max', jamsInput);
        }

        const soundInput = panelElement('vending-sound-input');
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

    // Promesse résolue après `ms` : false si le tirage a été annulé entre-temps
    wait(ms, run) {
        return new Promise(resolve => this.later(Math.max(0, ms), () => resolve(run === this.run)));
    }

    clearTimers() {
        this.timers.forEach(id => clearTimeout(id));
        this.timers.clear();
    }

    // ---------- Mise en page ----------

    // Dimensionne la machine, calcule l'unité de taille et place les canettes
    // (sauf celles de `skip`, qui arrivent dans la machine)
    layout(animate, skip = null) {
        const w = window.innerWidth;
        const h = window.innerHeight;
        // Sous les boutons du haut ; sur un écran étroit, le bandeau d'info passe sur deux lignes
        const top = w < 640 ? 128 : 72;
        const cabH = Math.max(280, h - top - 64);
        const mh = clamp(cabH * 0.1, 40, 84);
        const trayH = clamp(cabH * 0.16, 54, 140);
        const panelW = w < 560 ? 0 : clamp(cabH * 0.17, 88, 140);
        const sides = 2 * FRAME + (panelW ? panelW + FRAME : 0);
        const glassH = cabH - mh - GAP - trayH - FEET;
        const maxGlassW = Math.max(120, Math.min(w - 24, cabH * 1.35) - sides);

        // Le moins de colonnes possible parmi les grilles qui donnent les plus grandes canettes
        const count = Math.max(1, this.capacity);
        const unitFor = cols => Math.min(maxGlassW / (cols * SLOT_W), glassH / (Math.ceil(count / cols) * ROW_H), MAX_UNIT);
        let cols = 1;
        for (let c = 2; c <= count; c++) {
            if (unitFor(c) > unitFor(cols) * 1.02) cols = c;
        }
        const u = Math.max(MIN_UNIT, unitFor(cols));
        // La machine garde une allure de distributeur : la place en trop devient des emplacements vides
        const glassW = clamp(cols * SLOT_W * u, Math.min(maxGlassW, glassH * 0.6), maxGlassW);
        cols = Math.max(cols, Math.floor(glassW / (SLOT_W * u)));
        const rows = Math.max(Math.ceil(count / cols), Math.floor(glassH / (ROW_H * u)));

        const cabW = glassW + sides;
        Object.assign(this, { unit: u, cols, rows, mh, trayH, glassW, glassH, cabW, cabH });
        this.cabLeft = (w - cabW) / 2;
        this.cabTop = top;
        this.hasSide = this.cabLeft >= SIDE_MIN;
        this.root.classList.toggle('has-side', this.hasSide);
        this.root.classList.toggle('no-panel', !panelW);

        const vars = {
            '--u': u, '--cab-left': this.cabLeft, '--cab-top': top, '--cab-w': cabW, '--cab-h': cabH,
            '--mh': mh, '--glass-w': glassW, '--glass-h': glassH, '--panel-w': panelW,
            '--tray-h': trayH, '--frame': FRAME, '--gap': GAP, '--feet': FEET
        };
        Object.entries(vars).forEach(([name, value]) => this.root.style.setProperty(name, `${value}px`));
        this.fitMarquee();
        this.buildGrid();

        this.cans.forEach((can) => {
            if (can.layer === 'stage' && !skip?.has(can.key)) {
                const { x, y } = this.slotAt(can.slot);
                this.moveCan(can, x, y, 0, 1, animate ? SLIDE_TIME : 0);
            }
        });
        const chosen = this.chosenCan();
        if (chosen && this.state === 'stuck') this.placeStuck(chosen, 0);
        if (chosen && this.state === 'reveal') this.placeHero(chosen, 0);
    }

    // Étagères, étiquettes et spirales de tous les emplacements
    buildGrid() {
        const u = this.unit;
        const shelves = [];
        const coils = [];
        for (let row = 0; row < this.rows; row++) {
            const shelf = el('div', 'vd-shelf');
            shelf.style.top = `${this.shelfY(row)}px`;
            for (let col = 0; col < this.cols; col++) {
                const index = row * this.cols + col;
                const { x, y } = this.slotAt(index);
                const label = el('span', '', this.codeOf(index));
                label.style.left = `${x}px`;
                shelf.appendChild(label);
                const coil = el('i', 'vd-coil');
                coil.style.transform = `translate(${x}px, ${y + (CAN_H / 2 - 2.6) * u}px)`;
                coil.appendChild(el('b'));
                coils.push(coil);
            }
            shelves.push(shelf);
        }
        this.shelves.replaceChildren(...shelves);
        this.coils.replaceChildren(...coils);
    }

    shelfY(row) {
        return ((row + 1) * this.glassH) / this.rows - LABEL_H * this.unit;
    }

    // Centre de la canette de l'emplacement n° `index`, dans la vitrine
    slotAt(index) {
        const col = index % this.cols;
        const row = Math.floor(index / this.cols);
        return {
            x: ((col + 0.5) * this.glassW) / this.cols,
            y: this.shelfY(row) - (CAN_H / 2) * this.unit
        };
    }

    // Code affiché sous l'emplacement : A1, A2… B1…
    codeOf(index) {
        return `${String.fromCharCode(65 + Math.floor(index / this.cols))}${(index % this.cols) + 1}`;
    }

    // Place une canette (point d'ancrage : son centre) dans le repère de son calque
    moveCan(can, x, y, rot, scale, ms = 0, ease = 'ease-in-out') {
        Object.assign(can, { x, y, rot, scale });
        can.el.style.transition = ms ? `transform ${ms}ms ${ease}` : 'none';
        can.el.style.transform = `translate(${x}px, ${y}px) rotate(${rot}deg) scale(${scale})`;
        if (!ms) void can.el.offsetWidth;
    }

    setLayer(can, layer) {
        if (can.layer === layer) return;
        can.layer = layer;
        this.layers[layer].appendChild(can.el);
    }

    // Canette coincée : penchée entre sa spirale et la vitre, un peu plus basse à chaque secousse
    placeStuck(can, ms) {
        const { x, y } = this.slotAt(can.slot);
        const u = this.unit;
        this.moveCan(can, x + can.lean * 0.03 * u, y + can.sag * u, can.lean, 1.1, ms, EASE_POP);
    }

    // Canette de l'élu, en grand au milieu de l'écran
    placeHero(can, ms) {
        const w = window.innerWidth;
        const h = window.innerHeight;
        const height = Math.min(h * 0.5, w * 0.95, 460);
        const y = h * 0.42;
        this.root.style.setProperty('--hero-x', `${w / 2}px`);
        this.root.style.setProperty('--hero-top', `${y - height / 2}px`);
        this.root.style.setProperty('--hero-bottom', `${y + height / 2}px`);
        this.moveCan(can, w / 2, y, 0, height / (CAN_H * this.unit), ms, EASE_POP);
    }

    // ---------- Canettes ----------

    chosenCan() {
        return this.chosen ? this.cans.get(participantKey(this.chosen)) : null;
    }

    createCan(participant, slot) {
        const key = participantKey(participant);
        const [base, wave] = FLAVORS[hash(key) % FLAVORS.length];
        const node = el('div', 'vd-can-pos');
        node.style.setProperty('--base', base);
        node.style.setProperty('--wave', wave);
        // Chaque canette s'agite à son rythme
        node.style.setProperty('--jiggle', `${(0.15 + Math.random() * 0.12).toFixed(3)}s`);
        node.style.setProperty('--delay', `${(-Math.random() * 0.3).toFixed(3)}s`);
        node.innerHTML = `
            <div class="vd-can">
                <div class="vd-tab"></div>
                <div class="vd-lid"></div>
                <div class="vd-foot"></div>
                <div class="vd-body">
                    <div class="vd-face"></div>
                    <div class="vd-name"><span></span></div>
                </div>
            </div>`;
        const can = {
            key, participant, slot,
            el: node,
            face: node.querySelector('.vd-face'),
            name: node.querySelector('.vd-name span'),
            layer: null,
            x: 0, y: 0, rot: 0, scale: 1,
            lean: 0, sag: 0,
            photo: undefined
        };
        this.updateCan(can, participant);
        return can;
    }

    updateCan(can, participant) {
        can.participant = participant;
        const name = String(participant.name);
        if (can.name.textContent !== name) {
            can.name.textContent = name;
            can.name.style.fontSize = `${clamp(3.8 / (Math.max([...name].length, 1) * 0.62), 0.45, 1.05)}em`;
        }
        const url = hasPhoto(participant.faceUrl) ? participant.faceUrl : null;
        if (!url) {
            can.photo = null;
            can.face.replaceChildren(el('span', 'vd-initials', initials(name)));
            return;
        }
        if (can.photo === url) return;
        can.photo = url;
        // La photo d'origine, centrée, en attendant le recadrage sur le visage
        const img = el('img');
        img.alt = '';
        img.draggable = false;
        img.src = url;
        can.face.replaceChildren(img);
        cropFace(url).then((crop) => {
            if (crop && can.photo === url) img.src = crop.src;
        });
    }

    // Premier emplacement libre
    freeSlot() {
        const used = new Set([...this.cans.values()].map(can => can.slot));
        let slot = 0;
        while (used.has(slot)) slot++;
        return slot;
    }

    // Met la machine en accord avec la liste : les canettes des absents disparaissent, les nouvelles
    // prennent les emplacements libres. Renvoie la durée de l'animation (ms).
    syncCans(animate) {
        const keys = new Set(this.list.map(participantKey));
        this.cans.forEach((can, key) => {
            if (!keys.has(key)) this.removeCan(can, animate);
        });
        // Nouvelle fournée dans une machine vide : on repart du premier emplacement.
        // Tant qu'elle reste vide, la machine garde sa taille.
        if (!this.cans.size && this.list.length) this.capacity = 0;
        const added = [];
        this.list.forEach((participant) => {
            const key = participantKey(participant);
            const can = this.cans.get(key);
            if (can) {
                this.updateCan(can, participant);
                return;
            }
            const created = this.createCan(participant, this.freeSlot());
            this.capacity = Math.max(this.capacity, created.slot + 1);
            this.cans.set(key, created);
            this.setLayer(created, 'stage');
            added.push(created);
        });

        this.layout(animate, animate ? new Set(added.map(can => can.key)) : null);
        if (!animate || !added.length) return 0;
        // Les nouvelles canettes arrivent du fond de la machine, l'une après l'autre
        const stagger = Math.min(70, 800 / added.length);
        added.forEach((can, i) => {
            const { x, y } = this.slotAt(can.slot);
            this.moveCan(can, x, y - this.unit, 0, 0.3);
            can.el.classList.add('is-new');
            this.later(i * stagger, () => {
                const slot = this.slotAt(can.slot);
                can.el.classList.remove('is-new');
                this.moveCan(can, slot.x, slot.y, 0, 1, 380, EASE_POP);
            });
        });
        return 380 + (added.length - 1) * stagger;
    }

    removeCan(can, animate) {
        this.cans.delete(can.key);
        if (!animate) {
            can.el.remove();
            return;
        }
        can.el.classList.add('is-gone');
        this.discard(can, 400);
    }

    // Retire l'élément d'une canette dans `ms`
    discard(can, ms) {
        this.leaving.add(can.el);
        setTimeout(() => {
            can.el.remove();
            this.leaving.delete(can.el);
        }, ms);
    }

    clearLeaving() {
        this.leaving.forEach(node => node.remove());
        this.leaving.clear();
    }

    // Une seule canette éclairée à la fois, son code sur l'écran
    light(can, label = 'Sélection') {
        this.root.querySelectorAll('.vd-can-pos.is-lit').forEach(node => node.classList.remove('is-lit'));
        if (!can) return;
        can.el.classList.add('is-lit');
        this.setLcd(label, this.codeOf(can.slot));
    }

    // ---------- API utilisée par Game ----------

    setParticipants(participants) {
        this.list = participants.filter(p => p.display !== false);
        const keys = new Set(this.list.map(participantKey));
        const chosenKey = this.chosen ? participantKey(this.chosen) : null;

        if (this.state === 'searching' || this.state === 'stuck') {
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
            this.syncCans(true);
            this.refresh();
            return;
        }
        if (this.state === 'empty' || this.state === 'done') {
            this.fill();
            return;
        }
        // Au repos (ou pendant le remplissage) : les absents disparaissent, les nouveaux arrivent
        this.syncCans(true);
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
        this.audio?.stopSelectionMusic();
        this.audio?.stopPickSound();
        this.root.removeEventListener('click', this.onClick);
        document.removeEventListener('keydown', this.onKeyDown);
        window.removeEventListener('resize', this.onResize);
        this.root.remove();
    }

    // ---------- Tirage ----------

    action() {
        if (this.state === 'idle') {
            this.search();
        } else if (this.state === 'stuck') {
            this.shake();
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
        this.clearFoam();
        this.plate.classList.remove('visible');
        this.kickAnimation?.cancel();
        this.sounds.stopAll();
        this.audio?.stopSelectionMusic();
        this.audio?.stopPickSound();
        this.root.classList.remove('is-running', 'is-shaking', 'is-kicked', 'is-stuck', 'is-open', 'is-party');
        this.light(null);
        this.cans.forEach((can) => {
            can.el.classList.remove('is-new', 'is-opened');
            this.setLayer(can, 'stage');
        });
        this.chosen = null;
        this.revealReady = false;
        this.state = 'idle';
        this.syncCans(false);
        this.setMarquee(null);
        this.state = this.list.length ? 'idle' : 'empty';
        this.refresh();
    }

    // Remplit une machine vide (premier remplissage, nouveau tour)
    async fill() {
        const run = ++this.run;
        this.state = 'filling';
        this.refresh();
        const duration = this.syncCans(true);
        if (!await this.wait(duration, run)) return;
        this.state = 'idle';
        this.refresh();
    }

    // Une pièce, la machine tremble de plus en plus fort, puis la spirale de l'élu tourne
    async search() {
        if (this.state !== 'idle' || !this.cans.size) return;
        const run = ++this.run;
        const can = pick([...this.cans.values()]);
        this.chosen = can.participant;
        this.wasStuck = false;
        this.state = 'searching';
        this.refresh();
        this.sounds.coin();
        this.audio?.playSelectionMusic('vending');
        this.setLcd('Merci', '• • •');

        // La canette arrive dans le compartiment `duration` secondes après la pièce
        const total = this.duration * 1000;
        const serving = SPIRAL_TIME + FALL_TIME + TRAY_TIME;
        this.pace = Math.min(1, total / (SUSPENSE_MIN + serving));
        const suspense = total - serving * this.pace;
        if (!await this.tremble(can, suspense, run)) return;
        if (!await this.dispense(can, run)) return;
        if (this.jams && this.jamQuota.available() && Math.random() < JAM_CHANCE) this.jam(can);
        else this.drop(can, run);
    }

    // Tremblements pendant `ms` : les codes défilent sur l'écran, ralentissent et s'arrêtent sur l'élu.
    // Renvoie false si le tirage a été annulé.
    async tremble(chosen, ms, run) {
        const start = performance.now();
        const lock = Math.min(LOCK_TIME, ms * 0.35);
        const others = [...this.cans.values()].filter(can => can !== chosen);
        this.setShake(0.2);
        this.root.classList.add('is-running', 'is-shaking');
        this.sounds.tremble(ms / 1000);
        let last = null;
        for (;;) {
            const elapsed = performance.now() - start;
            const remaining = ms - lock - elapsed;
            if (remaining <= 20) break;
            const progress = elapsed / ms;
            this.setShake(0.2 + 0.8 * progress);
            // Jamais deux fois de suite la même canette, ni l'élu juste avant l'arrêt
            const choices = [chosen, ...others].filter(can => can !== last && (remaining > 700 || can !== chosen));
            last = pick(choices) || chosen;
            this.light(last);
            this.sounds.beep();
            if (!await this.wait(Math.min(remaining, 80 + 240 * progress * progress), run)) return false;
        }
        this.setShake(1);
        this.light(chosen);
        this.sounds.beep();
        return this.wait(ms - (performance.now() - start), run);
    }

    setShake(level) {
        this.root.style.setProperty('--shake', level.toFixed(2));
    }

    // La spirale tourne et pousse la canette contre la vitre. Renvoie false si le tirage a été annulé.
    async dispense(can, run) {
        this.root.classList.remove('is-shaking');
        this.coils.children[can.slot]?.classList.add('is-turning');
        const spiral = SPIRAL_TIME * this.pace;
        this.sounds.motor(spiral / 1000);
        const { x, y } = this.slotAt(can.slot);
        this.moveCan(can, x, y + 0.3 * this.unit, 0, 1.12, spiral, 'linear');
        if (!await this.wait(spiral, run)) return false;
        this.coils.children[can.slot]?.classList.remove('is-turning');
        return true;
    }

    // La canette bascule… et reste coincée : il faut secouer la machine (voir shake)
    jam(can) {
        this.state = 'stuck';
        this.jamQuota.record();
        this.wasStuck = true;
        this.shakesLeft = 2 + Math.floor(Math.random() * 3);
        this.lastShake = 0;
        this.shakeSide = Math.random() < 0.5 ? 1 : -1;
        can.lean = this.shakeSide * 24;
        can.sag = 1.3;
        this.setLayer(can, 'drop');
        void can.el.offsetWidth;
        this.placeStuck(can, 260);
        this.root.classList.add('is-stuck');
        this.sounds.jam();
        this.setLcd('Oups', 'Coincée');
        this.setMarquee('Coincée !');
        this.refresh();
    }

    // Un coup dans la machine : la canette glisse un peu, et finit par tomber
    async shake() {
        const now = performance.now();
        if (now - this.lastShake < SHAKE_GAP) return;
        this.lastShake = now;
        const run = this.run;
        const can = this.chosenCan();
        this.shakeSide = -this.shakeSide;
        this.shakesLeft--;
        this.kick(this.shakeSide, 1);
        this.sounds.kick();

        if (this.shakesLeft > 0) {
            can.lean = this.shakeSide * (18 + Math.random() * 18);
            can.sag += 0.4;
            this.placeStuck(can, 260);
            const text = this.shakesLeft === 1 ? SHAKE_TEXTS[2] : pick(SHAKE_TEXTS.slice(0, 2));
            this.setMarquee(text);
            return;
        }
        this.state = 'searching';
        this.root.classList.remove('is-stuck');
        this.setMarquee(null);
        this.refresh();
        if (!await this.wait(160, run)) return;
        this.drop(can, run);
    }

    // La machine penche d'un côté puis retombe, les canettes s'entrechoquent
    kick(side, strength) {
        this.kickAnimation?.cancel();
        if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            const lurch = (x, angle) => `translateX(${side * x * strength}px) rotate(${side * angle * strength}deg)`;
            this.kickAnimation = this.cabinet.animate([
                { transform: 'none' },
                { transform: lurch(22, 2.6), offset: 0.2 },
                { transform: lurch(-12, -1.5), offset: 0.48 },
                { transform: lurch(5, 0.6), offset: 0.74 },
                { transform: 'none' }
            ], { duration: 480, easing: 'ease-out' });
        }
        this.setShake(1.5 * strength);
        this.root.classList.add('is-kicked');
        clearTimeout(this.kickTimer);
        this.kickTimer = this.later(480, () => this.root.classList.remove('is-kicked'));
    }

    // Chute derrière la vitre, puis dans le compartiment de récupération
    async drop(can, run) {
        const u = this.unit;
        const side = can.x < this.glassW / 2 ? 1 : -1;
        this.light(null);
        this.setLayer(can, 'drop');
        void can.el.offsetWidth;
        this.moveCan(can, can.x, this.glassH + CAN_H * u, side * 70, 1.1, FALL_TIME * this.pace, EASE_FALL);
        if (!await this.wait(FALL_TIME * this.pace, run)) return;

        // Dans le compartiment, la canette est couchée et réduite si besoin pour y tenir
        const scale = Math.min(1, (this.trayH * 0.72) / (CAN_W * this.unit));
        const half = (CAN_H / 2) * this.unit * scale + 8;
        const x = clamp(can.x, half, Math.max(half, this.glassW - half));
        this.setLayer(can, 'tray');
        this.moveCan(can, x, -CAN_H * this.unit * scale, side * 60, scale);
        this.moveCan(can, x, this.trayH - (CAN_W / 2) * this.unit * scale - 6, side * 90, scale, TRAY_TIME * this.pace, EASE_FALL);
        if (!await this.wait(TRAY_TIME * this.pace, run)) return;
        this.sounds.clunk();
        this.kick(side, 0.25);
        this.reveal(can, run);
    }

    // La canette sort du compartiment, grandit et s'ouvre : c'est au tour de son propriétaire
    async reveal(can, run) {
        const code = this.codeOf(can.slot);
        if (!await this.wait(280, run)) return;
        this.root.classList.add('is-open');
        const left = this.cabLeft + FRAME;
        const top = this.cabTop + this.mh + this.glassH + GAP;
        this.setLayer(can, 'front');
        this.moveCan(can, left + can.x, top + can.y, can.rot, can.scale);
        this.placeHero(can, HOP_TIME);
        this.root.classList.add('is-party');
        if (!await this.wait(HOP_TIME - 100, run)) return;

        this.state = 'reveal';
        this.revealReady = false;
        announcePick(this.chosen.id);
        this.root.classList.remove('is-running');
        can.el.classList.add('is-opened');
        this.plate.replaceChildren(
            el('strong', '', this.chosen.name),
            el('span', '', this.wasStuck ? JAM_SLOGAN : pick(SLOGANS))
        );
        this.plate.classList.add('visible');
        this.setMarquee(this.chosen.name);
        this.setLcd('Servi', code);
        this.audio?.stopSelectionMusic();
        this.audio?.playPickSound('vending');
        this.sounds.open();
        this.spawnFoam();
        this.refresh();
        if (!await this.wait(500, run)) return;
        this.revealReady = true;
        this.refresh();
    }

    // Bulles et mousse qui jaillissent de la canette ouverte
    spawnFoam() {
        this.clearFoam();
        this.foam = el('div', 'vd-foam');
        for (let i = 0; i < 26; i++) {
            const drop = el('i');
            const angle = (Math.random() - 0.5) * 1.7;
            const reach = 90 + Math.random() * 190;
            drop.style.setProperty('--dx', `${Math.sin(angle) * reach}px`);
            drop.style.setProperty('--dy', `${-Math.cos(angle) * reach}px`);
            drop.style.setProperty('--size', `${6 + Math.random() * 14}px`);
            drop.style.animationDelay = `${Math.random() * 0.35}s`;
            this.foam.appendChild(drop);
        }
        this.root.appendChild(this.foam);
    }

    clearFoam() {
        this.foam?.remove();
        this.foam = null;
    }

    // Clic après la révélation : la canette vide part au recyclage, la machine repart
    dismissChosen() {
        const can = this.chosenCan();
        const key = participantKey(this.chosen);
        this.audio?.stopPickSound();
        this.clearFoam();
        this.plate.classList.remove('visible');
        this.root.classList.remove('is-party', 'is-open');
        this.setMarquee(null);
        this.list = this.list.filter(p => participantKey(p) !== key);
        this.chosen = null;
        this.revealReady = false;
        this.state = 'returning';
        if (can) this.recycle(can);
        // La liste a pu changer pendant le tirage
        const entering = this.syncCans(true);
        if (!this.list.length) {
            this.state = 'done';
            this.refresh();
            return;
        }
        this.nextSearch(Math.max(entering, 900));
    }

    // La canette est écrasée puis jetée dans la poubelle (ou hors de l'écran s'il n'y a pas la place)
    recycle(can) {
        this.cans.delete(can.key);
        can.el.classList.add('is-crushed');
        this.sounds.crush();
        const h = window.innerHeight;
        const size = 90 / (CAN_H * this.unit);
        const target = this.hasSide
            ? { x: this.cabLeft - 110, y: this.cabTop + this.cabH - 50 }
            : { x: -80, y: h * 0.7 };
        const apex = { x: (can.x + target.x) / 2, y: Math.min(can.y - 60, h * 0.3) };
        setTimeout(() => this.moveCan(can, apex.x, apex.y, -200, (can.scale + size) / 2, 260, 'ease-out'), 160);
        setTimeout(() => this.moveCan(can, target.x, target.y, -420, size, 340, 'ease-in'), 420);
        this.discard(can, 780);
    }

    // Une fois la canette jetée, la machine repart toute seule
    async nextSearch(delay) {
        const run = ++this.run;
        this.refresh();
        if (!await this.wait(delay, run)) return;
        this.state = 'idle';
        this.search();
    }

    // ---------- Textes ----------

    setLcd(small, big) {
        this.lcdSmall.textContent = small;
        this.lcdBig.textContent = big;
        this.lcdBig.classList.toggle('is-long', big.length > 5);
    }

    setMarquee(text) {
        this.title.textContent = text || TITLE;
        this.root.classList.toggle('has-name', !!text);
        this.fitMarquee();
    }

    // Le texte du fronton tient sur une ligne
    fitMarquee() {
        if (!this.mh) return;
        const length = Math.max(6, [...this.title.textContent].length);
        const size = Math.min(this.mh * 0.5, (this.cabW - 70) / (length * 0.66));
        this.title.style.fontSize = `${Math.max(12, size)}px`;
    }

    refresh() {
        const n = this.list.length;
        let hint = '';
        if (this.state === 'idle') {
            hint = `${n} canette${n > 1 ? 's' : ''} dans le distributeur · Cliquez pour insérer une pièce`;
            this.setLcd('Insérez', '1 pièce');
        } else if (this.state === 'stuck') {
            hint = 'La canette est coincée ! Cliquez pour secouer la machine';
        } else if (this.state === 'reveal' && this.revealReady) {
            hint = 'Cliquez pour continuer';
        } else if (this.state === 'done') {
            hint = 'Cliquez pour un nouveau tour';
        }
        this.hint.textContent = hint;
        this.hint.classList.toggle('visible', !!hint);

        let message = null;
        if (this.state === 'empty') {
            message = ['Le distributeur est vide', 'Ajoutez des participants pour le remplir de canettes.'];
        } else if (this.state === 'done') {
            message = ['Tout le monde est passé !', '🎉'];
        }
        if (message) {
            this.message.replaceChildren(el('strong', '', message[0]), el('span', '', message[1]));
            this.setLcd('Machine', 'Vide');
        }
        this.message.classList.toggle('visible', !!message);
        this.root.classList.toggle('is-clickable', ['idle', 'stuck', 'done'].includes(this.state) || (this.state === 'reveal' && this.revealReady));
    }
}

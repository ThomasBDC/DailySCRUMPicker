// Sélecteur « Le lancement de fusées » : chaque participant est au hublot de sa fusée (tête recadrée
// sur le visage de la photo, nom sur la coque). Au clic, le compte à rebours commence, puis les
// fusées décollent une à une… sauf celle de l'élu : son moteur tousse, cale, et elle reste au sol.
// Au clic suivant, elle finit par partir de travers, les autres reviennent se poser et on recommence.
//
// Les fusées sont en HTML/CSS (styles/rocket.css), placées à chaque image par tick() selon leur
// phase et l'heure ; la fumée est dessinée par rocketSmoke.js. Les dimensions suivent l'unité --u (px).

import { announcePick, announceRoundReset } from './participants.js';
import { panelElement } from './configWindow.js';
import { cropFace, loadFaceDetector } from './faceCrop.js';
import { formatSeconds } from './ovniSettings.js';
import { RocketSounds } from './rocketSounds.js';
import { RocketSmoke } from './rocketSmoke.js';
import {
    loadRocketDuration, saveRocketDuration, loadRocketCountdown, saveRocketCountdown,
    ROCKET_DURATION_MIN, ROCKET_DURATION_MAX, ROCKET_DURATION_STEP
} from './rocketSettings.js';

const COLORS = ['#e03131', '#1c7ed6', '#2f9e44', '#f08c00', '#9c36b5', '#0c8599', '#d6336c', '#4263eb', '#66a80f', '#e8590c'];
const BOARD_IDLE = 'Prêts au décollage';
const SLOGANS = [
    'Panne moteur : la parole est à toi !',
    'Houston, on a un orateur',
    'Décollage annulé, daily confirmé',
    'Plus de carburant, mais des choses à dire',
    'Un petit pas vers le daily, un grand pas pour l’équipe',
    'Mission reportée : raconte-nous ta journée d’hier'
];

// Dimensions, en unités (--u)
const ROCKET_H = 13;          // du nez aux ailerons
const SLOT = 7.4;             // largeur d'une place
const PITCH = 11.4;           // un rang devant l'autre : le nom de celui de derrière reste visible
const PAD_ROOM = 1.6;         // sous la première rangée
const MAX_UNIT = 22;          // px
const MIN_UNIT = 3;           // px

// Chronologie du tirage (s), en part de la durée réglée
const COUNT_SHARE = 0.36;     // compte à rebours
const COUNT_MAX = 4.5;
const IGNITION = 0.6;         // sans compte à rebours : les moteurs chauffent avant le premier départ
const COUGH_SHARE = 0.26;     // le moteur de l'élu tousse
const COUGH_MIN = 1.1;
const FULL_TIME = 4;          // tirage plus court : toutes les étapes s'accélèrent d'autant
const COUGH_MAX = 2.6;
const CLEAR_TIME = 0.45;      // la dernière fusée s'éloigne avant la première toux

// Mouvements (ms)
const HOLD_TIME = 220;        // la fusée tremble, puis part
const FLIGHT_TIME = 1150;
const LAND_TIME = 950;
const HOP_TIME = 260;         // un soubresaut
const HERO_TIME = 650;        // la fusée en panne vient au premier plan
const EXIT_TIME = 1300;       // elle part enfin, de travers

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const lerp = (a, b, t) => a + (b - a) * t;
const pick = (array) => array[Math.floor(Math.random() * array.length)];

function shuffle(array) {
    const copy = [...array];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

// Dépasse un peu l'arrivée avant de s'y poser
function easeOutBack(t) {
    const x = t - 1;
    return 1 + 2.2 * x * x * x + 1.2 * x * x;
}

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

// Coque dessinée dans un repère de 60 × 130 (10 = une unité) ; la couleur vient de --hull
const HULL = `
    <svg class="rk-hull" viewBox="0 0 60 130" aria-hidden="true">
        <path class="rk-paint" d="M10 80C-1 92-1 110 1 130L17 117ZM50 80C61 92 61 110 59 130L43 117Z"/>
        <path fill="#5b6275" d="M20 120H40L43 129H17Z"/>
        <path fill="#f5f3ee" d="M30 0C46 16 52 40 52 70C52 95 48 112 44 122H16C12 112 8 95 8 70C8 40 14 16 30 0Z"/>
        <path class="rk-paint" d="M30 0C38 8 43.5 18 47 29.75H13C16.5 18 22 8 30 0Z"/>
        <path class="rk-paint" d="M12.5 108H47.5L46.2 114H13.8Z"/>
        <path fill="rgba(20,16,50,.2)" d="M30 0C46 16 52 40 52 70C52 95 48 112 44 122H36C46 96 47 40 30 0Z"/>
        <path fill="rgba(255,255,255,.6)" d="M17 34C13.5 46 12.5 60 12.5 72C12.5 82 13 90 14 98H16.5C15.5 88 15 80 15 70C15 58 16.5 45 20 34Z"/>
        <path class="rk-paint" d="M27.5 100H32.5V130H27.5Z"/>
    </svg>`;

export class RocketPicker {
    constructor(container, audioManager = null) {
        this.container = container;
        this.audio = audioManager;
        this.sounds = new RocketSounds(() => !!audioManager?.isMuted);
        this.duration = loadRocketDuration();
        this.countdown = loadRocketCountdown();
        this.calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        this.list = [];             // participants à passer
        this.rockets = new Map();   // clé → fusée
        this.capacity = 0;          // plus grand nombre de fusées du tour : leur taille ne change pas en route
        this.leaving = new Set();   // fusées qui quittent l'écran pour de bon
        this.state = 'empty';       // empty | filling | idle | searching | reveal | returning | done
        this.chosen = null;         // participant tiré
        this.revealReady = false;
        this.shake = 0;             // tremblement des fusées au sol (0 à 1)
        this.run = 0;               // incrémenté à chaque annulation : les étapes en cours s'arrêtent
        this.timers = new Set();
        this.unit = 12;
        this.frame = null;
        this.lastFrame = 0;

        this.buildDom();
        this.bindEvents();
        this.bindSettings();
        this.layout(false);
        this.setBoard(BOARD_IDLE);
        this.refresh();
        this.startLoop();
        // Le détecteur de visages se charge pendant que les fusées se posent
        loadFaceDetector();
    }

    // ---------- Structure ----------

    buildDom() {
        this.root = el('div', 'rocket-picker');
        this.root.innerHTML = `
            <div class="rk-sky"><i class="rk-moon"></i><i class="rk-planet"></i></div>
            <div class="rk-hills"></div>
            <div class="rk-ground"></div>
            <div class="rk-pads"></div>
            <div class="rk-stage"></div>
            <div class="rk-board" role="status" aria-live="assertive"><span></span></div>
            <div class="rk-veil"></div>
            <div class="rk-front"></div>
            <canvas class="rk-smoke"></canvas>
            <div class="rk-count" aria-hidden="true"></div>
            <div class="rk-plate"><strong></strong><span></span></div>
            <div class="rk-message"></div>
            <div class="rk-hint"></div>`;
        const find = selector => this.root.querySelector(selector);
        this.pads = find('.rk-pads');
        this.stage = find('.rk-stage');
        this.front = find('.rk-front');
        this.board = find('.rk-board');
        this.boardText = find('.rk-board span');
        this.count = find('.rk-count');
        this.plate = find('.rk-plate');
        this.message = find('.rk-message');
        this.hint = find('.rk-hint');
        this.smoke = new RocketSmoke(find('.rk-smoke'));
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
            if (e.repeat) return;
            this.sounds.unlock();
            this.action();
        };
        this.onResize = () => this.layout(false);
        this.root.addEventListener('click', this.onClick);
        document.addEventListener('keydown', this.onKeyDown);
        window.addEventListener('resize', this.onResize);
    }

    // Réglages du mode (durée, compte à rebours, bruitages) dans le panneau de configuration
    bindSettings() {
        const input = panelElement('rocket-duration');
        const output = panelElement('rocket-duration-value');
        if (input) {
            input.min = String(ROCKET_DURATION_MIN);
            input.max = String(ROCKET_DURATION_MAX);
            input.step = String(ROCKET_DURATION_STEP);
            input.value = String(this.duration);
            if (output) output.textContent = formatSeconds(this.duration);
            input.addEventListener('input', () => {
                this.duration = Number(input.value);
                saveRocketDuration(this.duration);
                if (output) output.textContent = formatSeconds(this.duration);
            });
        }

        const countdownInput = panelElement('rocket-countdown-input');
        if (countdownInput) {
            countdownInput.checked = this.countdown;
            countdownInput.addEventListener('change', () => {
                this.countdown = countdownInput.checked;
                saveRocketCountdown(this.countdown);
                this.refresh();
            });
        }

        const soundInput = panelElement('rocket-sound-input');
        if (soundInput) {
            soundInput.checked = this.sounds.enabled;
            soundInput.addEventListener('change', () => this.sounds.setEnabled(soundInput.checked));
        }
    }

    show() {
        this.root.style.display = '';
        this.layout(false);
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

    // Calcule l'unité de taille et la place de chaque fusée ; sans `animate`, elles y sont aussitôt
    layout(animate) {
        const w = window.innerWidth;
        const h = window.innerHeight;
        // Sous les boutons du haut ; sur un écran étroit, le bandeau d'info passe sur deux lignes
        const boardTop = w < 640 ? 132 : 72;
        const boardH = clamp(h * 0.075, 38, 64);
        const top = boardTop + boardH + 10;
        const bottom = h - 66;
        const width = Math.min(w - 24, 1700);

        // La meilleure répartition en rangs pour toutes les fusées du tour
        const count = Math.max(1, this.capacity);
        let best = 0;
        for (let rows = 1; rows <= count; rows++) {
            const byWidth = width / ((Math.ceil(count / rows) + (rows > 1 ? 0.5 : 0)) * SLOT);
            const byHeight = (bottom - top) / (ROCKET_H + PAD_ROOM + (rows - 1) * PITCH);
            best = Math.max(best, Math.min(byWidth, byHeight));
            if (byHeight < best) break;
        }
        const u = clamp(best, MIN_UNIT, MAX_UNIT);
        this.unit = u;

        // Le moins de rangs possible, équilibrés ; ceux de devant prennent le surplus
        const rockets = [...this.rockets.values()];
        const n = rockets.length;
        let rows = 1;
        while (rows < n && (Math.ceil(n / rows) + (rows > 1 ? 0.5 : 0)) * SLOT * u > width + 1) rows++;
        const base = Math.floor(n / rows);
        const extra = n % rows;
        // Le groupe est posé au bas de l'écran, ou un peu plus haut s'il y a de la place
        const used = (ROCKET_H + PAD_ROOM + (rows - 1) * PITCH) * u;
        const floor = bottom - PAD_ROOM * u - Math.max(0, bottom - top - used) * 0.22;
        const pads = [];
        let index = 0;
        for (let row = 0; row < rows; row++) {
            const size = base + (row >= rows - extra ? 1 : 0);
            const shift = rows > 1 ? ((rows - 1 - row) % 2 ? 0.25 : -0.25) : 0;
            const spacing = Math.min(SLOT * 1.35 * u, width / (size + (rows > 1 ? 0.5 : 0)));
            for (let k = 0; k < size; k++, index++) {
                const rocket = rockets[index];
                rocket.home = {
                    x: w / 2 + (k - (size - 1) / 2 + shift) * spacing,
                    y: floor - (rows - 1 - row) * PITCH * u
                };
                rocket.el.style.zIndex = String(10 + row);
                const pad = el('i', 'rk-pad');
                pad.style.transform = `translate(${rocket.home.x}px, ${rocket.home.y}px)`;
                pads.push(pad);
                if (!animate && rocket.phase === 'pad') {
                    rocket.x = rocket.home.x;
                    rocket.y = rocket.home.y;
                }
            }
        }
        this.pads.replaceChildren(...pads);

        const style = this.root.style;
        style.setProperty('--u', `${u}px`);
        style.setProperty('--board-top', `${boardTop}px`);
        style.setProperty('--board-h', `${boardH}px`);
        style.setProperty('--horizon', `${floor - (rows - 1) * PITCH * u - 3.2 * u}px`);
        this.smoke.resize(w, h);
        this.fitBoard();
    }

    // ---------- Boucle d'affichage ----------

    startLoop() {
        if (this.frame !== null) return;
        this.lastFrame = performance.now();
        const loop = () => {
            this.frame = requestAnimationFrame(loop);
            this.tick(performance.now());
        };
        this.frame = requestAnimationFrame(loop);
    }

    stopLoop() {
        cancelAnimationFrame(this.frame);
        this.frame = null;
    }

    tick(now) {
        const dt = Math.min(0.1, (now - this.lastFrame) / 1000);
        this.lastFrame = now;
        const all = [...this.rockets.values(), ...this.leaving];
        // La fumée est partagée entre les moteurs allumés
        const burning = all.filter(rocket => rocket.burning).length;
        const rate = Math.min(45, 420 / Math.max(1, burning));
        all.forEach(rocket => this.pose(rocket, now, dt, rate));
        this.smoke.step(dt);
    }

    // Place une fusée selon sa phase :
    // pad (au sol) | landing (se pose) | flying (décolle) | gone (partie) | hero (premier plan) | exit (part de travers)
    pose(rocket, now, dt, rate) {
        const u = this.unit;
        const t = now - rocket.since;
        let { x, y } = rocket;
        let rot = 0;
        let scale = 1;
        const tremble = (amount) => (this.calm ? 0 : (Math.random() - 0.5) * amount * u);

        if (rocket.phase === 'gone') return;
        if (rocket.phase === 'pad') {
            // Rejoint sa place en glissant si le groupe s'est resserré
            const ease = 1 - Math.exp(-dt * 7);
            rocket.x = x = lerp(x, rocket.home.x, ease);
            rocket.y = y = lerp(y, rocket.home.y, ease);
            x += tremble(0.28 * this.shake);
            const hop = clamp((now - rocket.hopAt) / HOP_TIME, 0, 1);
            if (hop < 1) {
                // Le moteur tousse : elle se soulève à peine et retombe
                y -= Math.sin(hop * Math.PI) * rocket.hop * u;
                rot = Math.sin(hop * Math.PI * 2) * 3 * rocket.hop * rocket.side;
            }
            if (rocket.stalled) rot += rocket.side * 5 * clamp((now - rocket.stalledAt) / 260, 0, 1);
        } else if (rocket.phase === 'landing') {
            const p = clamp(t / LAND_TIME, 0, 1);
            x = rocket.x = rocket.home.x;
            y = rocket.y = lerp(-2 * u, rocket.home.y, 1 - Math.pow(1 - p, 3));
            if (t < 0) y = -30 * u;
            if (p === 1) {
                this.setPhase(rocket, 'pad');
                this.burn(rocket, false);
                for (let i = 0; i < 4; i++) this.smoke.puff('steam', x, y, u * 0.8, { spread: 2, alpha: 0.35 });
            }
        } else if (rocket.phase === 'flying') {
            const p = Math.max(0, (t - HOLD_TIME) / FLIGHT_TIME);
            if (!p) {
                x += tremble(0.5);
            } else {
                y -= (rocket.y + 8 * u) * Math.pow(p, 2.3);
                x += rocket.side * 2.4 * u * p * p;
                rot = rocket.side * 4 * p;
            }
            if (p >= 1) {
                this.setPhase(rocket, 'gone');
                this.burn(rocket, false);
                rocket.el.style.visibility = 'hidden';
                return;
            }
        } else {
            // Au premier plan, puis en fuite
            const hero = this.heroSpot();
            const p = clamp(t / HERO_TIME, 0, 1);
            if (rocket.phase === 'hero') {
                const e = easeOutBack(p);
                x = lerp(x, hero.x, e);
                y = lerp(y, hero.y, e);
                scale = lerp(1, hero.scale, e);
                rot = rocket.side * 5 + Math.sin(now / 700) * 0.8;
            } else {
                const q = clamp(t / EXIT_TIME, 0, 1);
                const go = Math.max(0, (q - 0.18) / 0.82);
                scale = hero.scale * (1 - 0.45 * go);
                x = hero.x + Math.sin(go * 11) * go * 16 * u + tremble(0.8);
                y = hero.y - (hero.y + 6 * u) * go * go;
                rot = Math.cos(go * 11) * go * 38 * rocket.side + (1 - go) * 5 * rocket.side;
                if (q === 1) {
                    this.leaving.delete(rocket);
                    rocket.el.remove();
                    return;
                }
            }
        }

        rocket.el.style.transform = `translate(${x}px, ${y}px) rotate(${rot}deg) scale(${scale})`;

        // Fumée sous la tuyère
        rocket.debt += dt * (rocket.burning ? rate : rocket.stalled ? 9 : 0);
        while (rocket.debt >= 1) {
            rocket.debt--;
            const sooty = rocket.stalled || rocket.phase === 'exit';
            const ground = rocket.phase === 'pad' || (rocket.phase === 'flying' && t < HOLD_TIME + 200);
            this.smoke.puff(sooty ? 'soot' : 'steam', x, y + 0.4 * u * scale, u * (sooty ? 0.6 * scale : 0.75), {
                spread: ground ? 1.7 : 0.5,
                rise: rocket.stalled ? 3 : 0,
                alpha: sooty ? 0.5 : 0.42
            });
        }
    }

    // Place de la fusée en panne au premier plan (le bas de la fusée)
    heroSpot() {
        const h = window.innerHeight;
        const height = Math.min(h * 0.46, window.innerWidth * 0.95, 440);
        const y = h * 0.43 + height / 2;
        this.root.style.setProperty('--hero-bottom', `${y}px`);
        return { x: window.innerWidth / 2, y, scale: height / (ROCKET_H * this.unit) };
    }

    setPhase(rocket, phase, delay = 0) {
        rocket.phase = phase;
        rocket.since = performance.now() + delay;
        if (phase !== 'gone') rocket.el.style.visibility = '';
        // Au sol, la flamme s'écrase sur le pas de tir
        rocket.el.classList.toggle('is-airborne', ['landing', 'flying', 'exit'].includes(phase));
    }

    // Allume ou coupe le moteur
    burn(rocket, on) {
        rocket.burning = on;
        rocket.el.classList.toggle('is-burning', on);
    }

    // ---------- Fusées ----------

    chosenRocket() {
        return this.chosen ? this.rockets.get(participantKey(this.chosen)) : null;
    }

    // Couleur tirée du nom, ou la suivante la moins portée : deux fusées ne se ressemblent que s'il le faut
    freeColor(key) {
        const worn = COLORS.map(color => [...this.rockets.values()].filter(rocket => rocket.color === color).length);
        const least = Math.min(...worn);
        let i = hash(key) % COLORS.length;
        while (worn[i] > least) i = (i + 1) % COLORS.length;
        return COLORS[i];
    }

    createRocket(participant) {
        const key = participantKey(participant);
        const node = el('div', 'rk-rocket');
        const color = this.freeColor(key);
        node.style.setProperty('--hull', color);
        node.innerHTML = `
            <div class="rk-body">
                <div class="rk-flame"><i></i></div>
                ${HULL}
                <div class="rk-window"><div class="rk-face"></div></div>
                <div class="rk-name"><span></span></div>
            </div>`;
        const rocket = {
            key, participant, color,
            el: node,
            face: node.querySelector('.rk-face'),
            name: node.querySelector('.rk-name span'),
            home: { x: 0, y: 0 },
            x: 0, y: 0,
            phase: 'pad', since: 0,
            side: Math.random() < 0.5 ? -1 : 1,
            burning: false, stalled: false, stalledAt: 0,
            hopAt: -1e9, hop: 0,
            debt: 0,                // bouffées de fumée à émettre
            photo: undefined
        };
        this.updateRocket(rocket, participant);
        return rocket;
    }

    updateRocket(rocket, participant) {
        rocket.participant = participant;
        const name = String(participant.name);
        if (rocket.name.textContent !== name) {
            rocket.name.textContent = name;
            // Un nom court tient sur la coque ; un nom long garde une taille lisible et la plaque déborde
            const width = Math.max([...name].length, 1) * 0.62;
            rocket.name.style.fontSize = `${clamp(Math.max(3.7 / width, Math.min(0.78, 6.3 / width)), 0.5, 1.05)}em`;
        }
        const url = hasPhoto(participant.faceUrl) ? participant.faceUrl : null;
        if (!url) {
            rocket.photo = null;
            rocket.face.replaceChildren(el('span', 'rk-initials', initials(name)));
            return;
        }
        if (rocket.photo === url) return;
        rocket.photo = url;
        // La photo d'origine, centrée, en attendant le recadrage sur le visage
        const img = el('img');
        img.alt = '';
        img.draggable = false;
        img.src = url;
        rocket.face.replaceChildren(img);
        cropFace(url).then((crop) => {
            if (crop && rocket.photo === url) img.src = crop.src;
        });
    }

    // Met la base en accord avec la liste : les fusées des absents s'effacent, les nouvelles (et
    // celles qui ont décollé) viennent se poser. Renvoie la durée de l'animation (ms).
    syncRockets(animate) {
        const keys = new Set(this.list.map(participantKey));
        this.rockets.forEach((rocket, key) => {
            if (!keys.has(key)) this.removeRocket(rocket, animate);
        });
        // Nouveau groupe sur une base vide : la taille est recalculée
        if (!this.rockets.size && this.list.length) this.capacity = 0;
        this.list.forEach((participant) => {
            const key = participantKey(participant);
            const known = this.rockets.get(key);
            if (known) {
                this.updateRocket(known, participant);
                return;
            }
            const rocket = this.createRocket(participant);
            rocket.phase = 'gone';
            this.rockets.set(key, rocket);
            this.stage.appendChild(rocket.el);
        });
        this.capacity = Math.max(this.capacity, this.rockets.size);

        const arriving = [...this.rockets.values()].filter(rocket => rocket.phase === 'gone' || rocket.phase === 'flying');
        if (!animate) {
            arriving.forEach((rocket) => {
                this.setPhase(rocket, 'pad');
                this.burn(rocket, false);
            });
            this.layout(false);
            return 0;
        }
        this.layout(true);
        if (!arriving.length) return 0;
        const stagger = Math.min(90, 700 / arriving.length);
        shuffle(arriving).forEach((rocket, i) => {
            this.setPhase(rocket, 'landing', i * stagger);
            this.burn(rocket, true);
        });
        const total = LAND_TIME + (arriving.length - 1) * stagger;
        this.sounds.land(total / 1000);
        return total;
    }

    removeRocket(rocket, animate) {
        this.rockets.delete(rocket.key);
        if (!animate) {
            rocket.el.remove();
            return;
        }
        rocket.el.classList.add('is-gone');
        setTimeout(() => rocket.el.remove(), 350);
    }

    // ---------- API utilisée par Game ----------

    setParticipants(participants) {
        this.list = participants.filter(p => p.display !== false);
        const keys = new Set(this.list.map(participantKey));
        const chosenKey = this.chosen ? participantKey(this.chosen) : null;

        if (this.state === 'searching') {
            // L'élu n'est plus à tirer (absent, supprimé) : on recommence avec la base à jour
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
            // Plus personne : un atterrissage en cours s'arrête
            this.run++;
            this.clearTimers();
            this.state = this.state === 'done' ? 'done' : 'empty';
            this.syncRockets(true);
            this.refresh();
            return;
        }
        if (this.state === 'empty' || this.state === 'done') {
            this.fill();
            return;
        }
        // Au repos (ou pendant les atterrissages) : les absents s'effacent, les nouveaux se posent
        this.syncRockets(true);
        this.refresh();
    }

    // Remet la base au repos (relance de partie, changement de mode)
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
        this.stopLoop();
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
        } else if (this.state === 'reveal' && this.revealReady) {
            this.dismissChosen();
        } else if (this.state === 'done') {
            // Nouveau tour : le gestionnaire remet tout le monde dans la liste et nous la renvoie
            announceRoundReset();
        }
    }

    // Annule le tirage en cours et remet la base au repos, sans animation
    abort() {
        this.run++;
        this.clearTimers();
        this.sounds.stopAll();
        this.audio?.stopSelectionMusic();
        this.audio?.stopPickSound();
        this.smoke.clear();
        this.leaving.forEach(rocket => rocket.el.remove());
        this.leaving.clear();
        this.shake = 0;
        this.root.classList.remove('is-party', 'is-running');
        this.count.classList.remove('visible');
        this.plate.classList.remove('visible');
        this.rockets.forEach((rocket) => {
            rocket.stalled = false;
            rocket.hopAt = -1e9;
            rocket.el.classList.remove('is-sooty');
            this.burn(rocket, false);
            this.setPhase(rocket, 'pad');
            if (rocket.el.parentNode !== this.stage) this.stage.appendChild(rocket.el);
        });
        this.chosen = null;
        this.revealReady = false;
        this.syncRockets(false);
        this.setBoard(BOARD_IDLE);
        this.state = this.list.length ? 'idle' : 'empty';
        this.refresh();
    }

    // Les fusées viennent se poser sur une base vide (premier affichage, nouveau tour)
    async fill() {
        const run = ++this.run;
        this.state = 'filling';
        this.refresh();
        const duration = this.syncRockets(true);
        if (!await this.wait(duration, run)) return;
        this.state = 'idle';
        this.refresh();
    }

    // Compte à rebours (s'il est activé), décollages, puis la panne : `duration` secondes en tout
    async search() {
        if (this.state !== 'idle' || !this.rockets.size) return;
        const run = ++this.run;
        const rocket = pick([...this.rockets.values()]);
        this.chosen = rocket.participant;
        this.state = 'searching';
        this.refresh();
        this.root.classList.add('is-running');
        this.audio?.playSelectionMusic('rocket');

        const start = performance.now();
        const total = this.duration;
        const pace = Math.min(1, total / FULL_TIME);
        const count = this.countdown ? Math.min(total * COUNT_SHARE, COUNT_MAX) : 0;
        const cough = clamp(total * COUGH_SHARE, COUGH_MIN * pace, COUGH_MAX);
        // Attend l'heure `seconds` du tirage : les retards des minuteries ne s'accumulent pas
        const until = seconds => this.wait(start + seconds * 1000 - performance.now(), run);

        const digits = !count ? 0 : count > 3.5 ? 5 : 3;
        for (let i = digits; i > 0; i--) {
            this.showCount(String(i));
            this.setBoard(`T − ${i}`);
            this.sounds.beep();
            this.shake = 0.5 * (1 - (i - 1) / digits);
            if (!await until((count * (digits - i + 1)) / digits)) return;
        }

        // Tous les moteurs s'allument, celui de l'élu compris
        this.showCount('Décollage !', true);
        this.setBoard('Décollage !');
        this.shake = 1;
        this.rockets.forEach(other => this.burn(other, true));
        this.sounds.beep(true);
        const quiet = total - cough;
        this.sounds.rumble(quiet - count);

        // Les autres partent une à une, de moins en moins vite pour faire durer le doute
        const others = shuffle([...this.rockets.values()].filter(other => other !== rocket));
        const first = count ? count + 0.2 * pace : IGNITION * pace;
        const span = Math.max(0, quiet - CLEAR_TIME * pace - first);
        for (let i = 0; i < others.length; i++) {
            const p = others.length > 1 ? i / (others.length - 1) : 1;
            if (!await until(first + span * (0.55 * p + 0.45 * p * p))) return;
            this.launch(others[i]);
            const left = others.length - i;
            if (left > 1) this.setBoard(`Encore ${left} au sol`);
        }
        if (!await until(quiet)) return;
        if (!await this.choke(rocket, cough, quiet, until)) return;
        this.reveal(rocket, run);
    }

    launch(rocket) {
        this.setPhase(rocket, 'flying');
        this.sounds.roar();
    }

    // Le moteur de l'élu tousse de plus en plus, puis cale. Renvoie false si le tirage a été annulé.
    async choke(rocket, length, from, until) {
        const coughs = Math.max(2, Math.round(length / 0.55));
        this.shake = 0.5;
        this.setBoard('Teuf… teuf…');
        for (let i = 0; i < coughs; i++) {
            this.burn(rocket, false);
            this.hop(rocket, 0.35 + Math.random() * 0.45);
            this.puffs(rocket, 6);
            this.sounds.cough(0.8 + Math.random() * 0.4);
            // La flamme se rallume un instant : on y croit encore
            if (!await until(from + (length * (i + 0.55)) / (coughs + 1))) return false;
            this.burn(rocket, true);
            if (!await until(from + (length * (i + 1)) / (coughs + 1))) return false;
        }
        // Dernier soubresaut
        this.shake = 0;
        this.burn(rocket, false);
        this.hop(rocket, 1.3);
        this.puffs(rocket, 22);
        rocket.stalled = true;
        rocket.stalledAt = performance.now();
        rocket.el.classList.add('is-sooty');
        this.sounds.stall();
        this.setBoard('Panne moteur !');
        return until(from + length);
    }

    hop(rocket, height) {
        rocket.hop = this.calm ? 0 : height;
        rocket.hopAt = performance.now();
    }

    // Bouffées noires et étincelles
    puffs(rocket, count) {
        const u = this.unit;
        for (let i = 0; i < count; i++) {
            this.smoke.puff('soot', rocket.x, rocket.y + 0.2 * u, u * 0.85, { spread: 1.5, rise: 3, alpha: 0.75, life: 1.3 });
            if (i % 3 === 0) this.smoke.puff('spark', rocket.x, rocket.y, u * 0.28, { spread: 3.5, rise: 12, alpha: 1, life: 0.5 });
        }
    }

    // La fusée en panne vient au premier plan : c'est au tour de son pilote
    async reveal(rocket, run) {
        this.state = 'reveal';
        this.revealReady = false;
        announcePick(this.chosen.id);
        this.root.classList.remove('is-running');
        this.root.classList.add('is-party');
        this.front.appendChild(rocket.el);
        this.setPhase(rocket, 'hero');
        this.plate.replaceChildren(el('strong', '', this.chosen.name), el('span', '', pick(SLOGANS)));
        this.plate.classList.add('visible');
        this.setBoard(this.chosen.name);
        this.audio?.stopSelectionMusic();
        this.audio?.playPickSound('rocket');
        this.sounds.sad();
        this.refresh();
        if (!await this.wait(HERO_TIME + 150, run)) return;
        this.revealReady = true;
        this.refresh();
    }

    // Clic après la révélation : la fusée en panne part enfin, les autres reviennent
    dismissChosen() {
        const rocket = this.chosenRocket();
        const key = participantKey(this.chosen);
        this.audio?.stopPickSound();
        this.plate.classList.remove('visible');
        this.root.classList.remove('is-party');
        this.list = this.list.filter(p => participantKey(p) !== key);
        this.chosen = null;
        this.revealReady = false;
        this.state = 'returning';
        if (rocket) {
            this.rockets.delete(key);
            this.leaving.add(rocket);
            rocket.stalled = false;
            this.setPhase(rocket, 'exit');
            this.burn(rocket, true);
            this.sounds.cough();
            this.sounds.roar();
        }
        this.setBoard(BOARD_IDLE);
        // La liste a pu changer pendant le tirage
        const landing = this.syncRockets(true);
        if (!this.list.length) {
            this.state = 'done';
            this.refresh();
            return;
        }
        this.nextSearch(Math.max(landing, EXIT_TIME) + 250);
    }

    // Une fois les fusées posées, le tirage suivant part tout seul
    async nextSearch(delay) {
        const run = ++this.run;
        this.refresh();
        if (!await this.wait(delay, run)) return;
        this.state = 'idle';
        this.search();
    }

    // ---------- Textes ----------

    // Grand chiffre au milieu de l'écran, qui s'efface tout seul
    showCount(text, isWord = false) {
        this.count.textContent = text;
        this.count.classList.toggle('is-word', isWord);
        this.count.classList.remove('visible');
        void this.count.offsetWidth;
        this.count.classList.add('visible');
    }

    setBoard(text) {
        this.boardText.textContent = text;
        this.fitBoard();
    }

    // Le texte du panneau tient sur une ligne
    fitBoard() {
        const height = parseFloat(this.root.style.getPropertyValue('--board-h')) || 48;
        const length = Math.max(8, [...this.boardText.textContent].length);
        const width = Math.min(window.innerWidth - 24, 620) - 48;
        this.boardText.style.fontSize = `${Math.max(11, Math.min(height * 0.52, width / (length * 0.62)))}px`;
    }

    refresh() {
        const n = this.list.length;
        let hint = '';
        if (this.state === 'idle') {
            hint = `${n} fusée${n > 1 ? 's' : ''} sur la base · Cliquez pour lancer ${this.countdown ? 'le compte à rebours' : 'les fusées'}`;
        } else if (this.state === 'reveal' && this.revealReady) {
            hint = 'Cliquez pour continuer';
        } else if (this.state === 'done') {
            hint = 'Cliquez pour un nouveau tour';
        }
        this.hint.textContent = hint;
        this.hint.classList.toggle('visible', !!hint);

        let message = null;
        if (this.state === 'empty') {
            message = ['La base de lancement est vide', 'Ajoutez des participants pour y poser des fusées.'];
        } else if (this.state === 'done') {
            message = ['Tout le monde est passé !', '🚀'];
        }
        if (message) {
            this.message.replaceChildren(el('strong', '', message[0]), el('span', '', message[1]));
            this.setBoard(this.state === 'done' ? 'Mission accomplie' : 'Base vide');
        } else if (this.state === 'filling') {
            this.setBoard(BOARD_IDLE);
        }
        this.message.classList.toggle('visible', !!message);
        this.root.classList.toggle('is-clickable', ['idle', 'done'].includes(this.state) || (this.state === 'reveal' && this.revealReady));
    }
}

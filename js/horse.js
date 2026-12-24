// Sélecteur « La course à élimination » : chaque participant monte son cheval (tête détourée
// à partir de la photo). Au clic, une course part entre ceux qui restent : le premier qui touche
// la ligne est désigné. La fin se joue au ralenti, en zoom, et la photo de l'arrivée sert
// d'annonce. Au clic suivant, l'action reprend là où elle s'est figée : il file devant et quitte la
// course, les autres galopent vers la ligne suivante. Pendant ce temps, ils râlent dans des bulles.
// Le tout dernier court seul : son cheval s'étale sur la ligne et l'éjecte (this.fallen) ; la photo le
// montre assis par terre, avec un petit coucou gêné.
//
// La piste est sans fin : tout est placé le long de `x`, compté en unités --u (px) depuis le tout
// premier départ, et vu par une caméra (this.cam, bord gauche de l'écran). Le vainqueur est tiré
// au sort au départ ; planRace() donne à chacun un parcours qui le mène à la ligne dans le bon ordre.

import { announcePick, announceRoundReset } from './participants.js';
import { panelElement } from './configWindow.js';
import { drawTime } from './express.js';
import { cropFace, loadFaceDetector } from './faceCrop.js';
import { formatSeconds } from './ovniSettings.js';
import { COATS, STANDS_RATIO, fallenSvg, horseParts, horseSvg, poseHorse, standsImage } from './horseArt.js';
import { HorseDust } from './horseDust.js';
import { headImage } from './headImage.js';
import { HorseSounds } from './horseSounds.js';
import { MOODS, PHRASES } from './horsePhrases.js';
import { setupPhrasesEditor } from './phrasesEditor.js';
import {
    loadHorseDuration, saveHorseDuration, loadHorseTalk, saveHorseTalk, loadHorsePhrases, saveHorsePhrases,
    HORSE_DURATION_MIN, HORSE_DURATION_MAX, HORSE_DURATION_STEP
} from './horseSettings.js';

const SILKS = ['#e03131', '#1c7ed6', '#f2b100', '#9c36b5', '#0c8599', '#e8590c', '#d6336c', '#4263eb', '#2b8a3e', '#343a40'];
const BOARD_IDLE = 'Faites vos jeux !';
const SLOGANS = [
    'Premier à l’arrivée, premier à parler !',
    'Victoire d’une courte tête',
    'La parole est au galop',
    'Le podium est à toi, le micro aussi',
    'Un tour d’honneur… et un tour de parole',
    'Personne n’avait misé là-dessus'
];
const FALL_SLOGANS = [
    'Arrivée validée… même sans cheval',
    'La chute est bonne, la parole aussi',
    'Rien de cassé, sauf l’amour-propre',
    'Tout est sous contrôle. Coucou !'
];

// Dimensions, en unités (--u)
const HORSE_LENGTH = 15.5;    // de la queue au nez, point d'ancrage du cheval
const HORSE_HEIGHT = 13.8;    // casquette du cavalier comprise
const HEAD_INK = '#2a1a14';     // trait autour de la tête, comme celui du cheval
const HEAD_CHIN = 3.2;        // menton du cavalier, depuis le haut du dessin du cheval
const HEAD_HEIGHT = 4.4;      // du menton au sommet du crâne
const HEAD_MAX_WIDTH = 5;
const LINE_WIDTH = 2.4;       // ligne d'arrivée (.hr-finish)
const LANE_MIN = 3.9;         // un couloir devant l'autre : la tête du cavalier de derrière reste visible
const LANE_MAX = 8.5;
const MAX_UNIT = 15;          // px
const MIN_UNIT = 3.5;         // px

// Course
const READY_TIME = 0.8;       // s, « À vos marques » avant le départ, compris dans la durée réglée
const READY_SHARE = 0.2;      // au plus cette part de la durée réglée, pour les courses éclair
const ACCEL_TIME = 1.2;       // s
const RESUME_TIME = 0.5;      // s, élan quand la course reprend après une photo
const ACCEL_SHARE = 0.3;      // au plus cette part de la course
const LAST_STRETCH = 0.8;     // part de la course où commence la dernière ligne droite
const SLOW_TIME = 2.2;        // s, ralenti avant la ligne, compris dans la durée réglée
const SLOW_SHARE = 0.35;      // au plus cette part de la course
const SLOW_RATE = 0.18;       // vitesse de l'action au plus fort du ralenti
const SLOW_MEAN = SLOW_RATE + (1 - SLOW_RATE) / 3;     // vitesse moyenne pendant le ralenti
const STEADY_AT = 0.6;        // part du ralenti où la caméra se fixe : plus rien ne bouge que les chevaux
const LINE_SPOT = 0.61;       // place de la ligne d'arrivée à l'écran, avant zoom (part de la largeur)
const MIN_ZOOM = 1.45;

// Chute du dernier (unités, depuis la ligne d'arrivée, et secondes)
const FALL_TIME = 1.45;       // du cheval qui trébuche à la photo
const FLIGHT_START = 0.12;    // le cavalier décolle…
const FLIGHT_END = 0.98;      // … et atterrit
const FALL_SLIDE = 2.5;       // glissade du cheval
const FALL_DROP = 3;          // le cheval s'aplatit d'autant
const RIDER_FROM = -7.5;
const RIDER_TO = 8;
const FALL_WIDTH = 27.2;      // largeur à cadrer : cheval étalé et cavalier assis
const FALL_CENTER = -0.1;

// Mouvements (ms)
const PHOTO_TIME = 900;       // la photo se pose
const UNZOOM_TIME = 1000;     // retour à la vue de la piste
const BUBBLE_TIME = 2500;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const lerp = (a, b, t) => a + (b - a) * t;
const pick = (array) => array[Math.floor(Math.random() * array.length)];
const between = (min, max) => min + Math.random() * (max - min);
const smooth = (t) => {
    const x = clamp(t, 0, 1);
    return x * x * (3 - 2 * x);
};

function shuffle(array) {
    const copy = [...array];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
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

// Distance parcourue après `t` secondes : départ arrêté, `accel` secondes d'élan, puis vitesse constante
function travelled(speed, accel, t) {
    if (t <= 0) return 0;
    return t < accel ? (speed * t * t) / (2 * accel) : speed * (t - accel / 2);
}

// Prépare une course de `time` secondes : le parcours de chaque cheval, l'élu arrivant le premier.
// `view` : largeur visible (unités). Renvoie { time, length, speed, accel, rival, paths }, `rival` étant le deuxième ; paths[clé](t) donne
// la distance depuis le départ. Quand la course continue après une photo, `behind` donne le retard
// de chaque cheval sur la ligne qui vient d'être franchie : il le rattrape au fil du parcours.
export function planRace(keys, winner, time, view, behind = null) {
    const speed = clamp(view * 0.4, 50, 85);
    const accel = Math.min(behind ? RESUME_TIME : ACCEL_TIME, time * ACCEL_SHARE);
    const length = travelled(speed, accel, time);
    // Écarts de position en cours de route ; réduits sur une course courte, où ils feraient reculer un cheval
    const sway = Math.min(clamp((view - 12) * 0.2, 4, 24), length * 0.1);
    const rivals = shuffle(keys.filter(key => key !== winner));
    // Écarts à l'arrivée : un rival juste derrière, les autres échelonnés dans la largeur visible
    const spread = Math.min(70, (view - 14) * 0.6);
    const step = Math.min(7, spread / Math.max(1, rivals.length));
    const paths = {};
    [winner, ...rivals].forEach((key, rank) => {
        const gap = rank ? 2.5 + step * (rank - 1) + Math.random() * step * 0.6 : 0;
        const arrival = time + gap / speed;
        const late = behind?.[key] ?? 0;
        const ownSpeed = (length + late) / (arrival - accel / 2);
        // L'élu traîne souvent en route, son plus proche rival mène : le doute dure jusqu'au bout
        const bias = rank === 0 ? between(-0.7, 0.25) : rank === 1 ? between(0, 0.6) : between(-0.5, 0.5);
        const [f1, f2] = [between(0.08, 0.16), between(0.2, 0.34)];
        const [p1, p2] = [between(0, 6.28), between(0, 6.28)];
        paths[key] = (t) => {
            let x = travelled(ownSpeed, accel, t) - late;
            if (t > 0 && t < arrival) {
                const envelope = Math.sin((Math.PI * t) / arrival) ** 2;
                x += sway * envelope * (bias + 0.5 * Math.sin(6.28 * f1 * t + p1) + 0.4 * Math.sin(6.28 * f2 * t + p2));
            }
            return x;
        };
    });
    return { time, length, speed, accel, rival: rivals[0] ?? winner, paths };
}

export class HorsePicker {
    constructor(container, audioManager = null) {
        this.container = container;
        this.audio = audioManager;
        this.sounds = new HorseSounds(() => !!audioManager?.isMuted);
        this.duration = loadHorseDuration();
        this.talk = loadHorseTalk();
        this.phrases = loadHorsePhrases();
        this.calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        this.list = [];             // participants à passer
        this.horses = new Map();    // clé → cheval
        this.capacity = 0;          // plus grand nombre de chevaux du tour : leur taille ne change pas en route
        this.leaving = null;        // vainqueur qui quitte la course
        this.fallen = null;         // dernier cavalier, tombé : { horse, start, el, tumble, x, down, landed }
        this.shot = null;           // { horse } : photo de l'arrivée affichée
        this.unzoom = null;         // { from, start } : retour à la vue de la piste
        this.frameView = { z: 1, x: 0, y: 0 };     // zoom et décalage (px) de la scène
        this.state = 'empty';       // empty | filling | idle | searching | reveal | done
        this.chosen = null;         // participant tiré
        this.revealReady = false;
        this.run = 0;               // incrémenté à chaque annulation : les étapes en cours s'arrêtent
        this.timers = new Set();
        this.unit = 12;
        this.view = 100;            // largeur visible (unités)
        this.origin = 0;            // début de la course : ligne de départ, ou dernière arrivée franchie
        this.startX = 0;            // ligne de départ
        this.passed = null;         // dernière arrivée franchie
        this.finish = null;         // ligne d'arrivée
        this.cam = 0;
        this.camMove = null;        // { from, start, time } : la caméra rejoint le départ suivant
        this.race = null;           // course en cours (planRace) et son heure de départ
        this.leader = null;
        this.bubbles = new Map();   // cheval → bulle
        this.recent = [];           // dernières phrases dites
        this.nextTalk = 0;
        this.nextHoof = 0;
        this.hoofBeat = 0;
        this.nextRanking = 0;
        this.frame = null;
        this.lastFrame = 0;

        this.buildDom();
        this.bindEvents();
        this.bindSettings();
        this.layout();
        this.setBoard(BOARD_IDLE);
        this.refresh();
        this.startLoop();
        // Le détecteur de visages se charge pendant que les chevaux arrivent
        loadFaceDetector();
    }

    // ---------- Structure ----------

    buildDom() {
        this.root = el('div', 'horse-picker');
        this.root.innerHTML = `
            <div class="hr-world">
            <div class="hr-layer hr-clouds"></div>
            <div class="hr-layer hr-hills"></div>
            <div class="hr-layer hr-stands"></div>
            <div class="hr-layer hr-rail hr-rail-back"></div>
            <div class="hr-layer hr-track"></div>
            <div class="hr-line hr-start"><span>Départ</span></div>
            <div class="hr-line hr-finish hr-passed"><span>Arrivée</span></div>
            <div class="hr-line hr-finish hr-next"><span>Arrivée</span></div>
            <canvas class="hr-dust"></canvas>
            <div class="hr-field"></div>
            <div class="hr-layer hr-rail hr-rail-front"></div>
            </div>
            <div class="hr-photo"></div>
            <div class="hr-board"><span></span></div>
            <div class="hr-bubbles"></div>
            <div class="hr-flash"></div>
            <div class="hr-plate" role="status" aria-live="assertive"><strong></strong><span></span></div>
            <div class="hr-message"></div>
            <div class="hr-hint"></div>`;
        const find = selector => this.root.querySelector(selector);
        this.field = find('.hr-field');
        this.world = find('.hr-world');
        this.bubbleLayer = find('.hr-bubbles');
        this.startLine = find('.hr-start');
        this.passedLine = find('.hr-passed');
        this.finishLine = find('.hr-next');
        this.board = find('.hr-board');
        this.boardText = find('.hr-board span');
        this.flash = find('.hr-flash');
        this.plate = find('.hr-plate');
        this.message = find('.hr-message');
        this.hint = find('.hr-hint');
        this.dust = new HorseDust(find('.hr-dust'));
        // Le décor défile plus ou moins vite selon son éloignement ; `tile` (px) est fixé par layout()
        this.layers = [
            { el: find('.hr-clouds'), speed: 0.04, tile: 900 },
            { el: find('.hr-hills'), speed: 0.12, tile: 800 },
            { el: find('.hr-stands'), speed: 0.45, tile: 1000 },
            { el: find('.hr-rail-back'), speed: 1, tile: 100 },
            { el: find('.hr-track'), speed: 1, tile: 100 },
            { el: find('.hr-rail-front'), speed: 1.08, tile: 100 }
        ];
        find('.hr-stands').style.backgroundImage = standsImage();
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
        this.onResize = () => {
            this.layout();
            // Action figée par la photo : les chevaux rejoignent tout de suite leur nouveau couloir
            if (this.shot || this.fallen?.down) this.horses.forEach((horse) => { horse.y = horse.lane; });
        };
        this.root.addEventListener('click', this.onClick);
        document.addEventListener('keydown', this.onKeyDown);
        window.addEventListener('resize', this.onResize);
    }

    // Réglages du mode (durée, bulles, bruitages) dans le panneau de configuration
    bindSettings() {
        const input = panelElement('horse-duration');
        const output = panelElement('horse-duration-value');
        if (input) {
            input.min = String(HORSE_DURATION_MIN);
            input.max = String(HORSE_DURATION_MAX);
            input.step = String(HORSE_DURATION_STEP);
            input.value = String(this.duration);
            if (output) output.textContent = formatSeconds(this.duration);
            input.addEventListener('input', () => {
                this.duration = Number(input.value);
                saveHorseDuration(this.duration);
                if (output) output.textContent = formatSeconds(this.duration);
            });
        }

        const talkInput = panelElement('horse-talk-input');
        if (talkInput) {
            talkInput.checked = this.talk;
            talkInput.addEventListener('change', () => {
                this.talk = talkInput.checked;
                saveHorseTalk(this.talk);
                if (!this.talk) this.clearBubbles();
            });
        }
        setupPhrasesEditor({ prefix: 'horse', moods: MOODS, defaults: PHRASES, phrases: this.phrases, save: saveHorsePhrases });

        const soundInput = panelElement('horse-sound-input');
        if (soundInput) {
            soundInput.checked = this.sounds.enabled;
            soundInput.addEventListener('change', () => this.sounds.setEnabled(soundInput.checked));
        }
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

    // Calcule l'unité de taille, la piste et le couloir de chaque cheval
    layout() {
        const w = window.innerWidth;
        const h = window.innerHeight;
        // Sous les boutons du haut
        const boardTop = 72;
        const boardH = clamp(h * 0.07, 36, 60);
        const top = boardTop + boardH + 8;
        const bottom = h - 66;

        // Assez petit pour que tous les couloirs tiennent, et pour voir deux longueurs de cheval
        const lanes = Math.max(1, this.capacity);
        const u = clamp(Math.min(w / 34, (bottom - top) / (HORSE_HEIGHT + 1.5 + (lanes - 1) * LANE_MIN)), MIN_UNIT, MAX_UNIT);
        this.unit = u;
        this.view = w / u;

        // La piste garde sa taille pendant le tour ; les chevaux restants s'y répartissent
        const room = (bottom - top) / u - HORSE_HEIGHT - 1.5;
        const pitchFor = count => (count > 1 ? Math.min(LANE_MAX, room / (count - 1)) : 0);
        const used = (lanes - 1) * pitchFor(lanes);
        const last = bottom - 1.5 * u - Math.max(0, room - used) * u * 0.3;
        const first = last - used * u;
        const horses = [...this.horses.values()];
        const pitch = Math.min(pitchFor(horses.length), horses.length > 1 ? used / (horses.length - 1) : 0);
        horses.forEach((horse, i) => {
            horse.lane = (first + last) / 2 + (i - (horses.length - 1) / 2) * pitch * u;
            if (horse.y === null) horse.y = horse.lane;
            horse.el.style.zIndex = String(10 + i);
        });

        const trackTop = first - 2.6 * u;
        const trackBottom = last + 1.6 * u;
        const standsH = clamp(trackTop - boardTop * 0.6, 110, 300);
        const tiles = [900, 800, standsH * STANDS_RATIO, 9 * u, 24 * u, 11 * u];
        this.layers.forEach((layer, i) => {
            layer.tile = tiles[i];
            layer.el.style.width = `${w + tiles[i]}px`;
        });
        this.captionH = w < 640 ? 140 : 156;
        const style = this.root.style;
        style.setProperty('--caption-h', `${this.captionH}px`);
        style.setProperty('--u', `${u}px`);
        style.setProperty('--board-top', `${boardTop}px`);
        style.setProperty('--board-h', `${boardH}px`);
        style.setProperty('--track-top', `${trackTop}px`);
        style.setProperty('--track-bottom', `${trackBottom}px`);
        style.setProperty('--stands-h', `${standsH}px`);
        this.dust.resize(w, h);
        this.fitBoard();
    }

    // Place du nez des chevaux au départ (unités, depuis le bord gauche)
    startSpot() {
        return Math.max(HORSE_LENGTH + 1.5, this.view * 0.24);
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

    // Temps écoulé dans la course (s), vitesse à laquelle il passe et avancée du ralenti (0 à 1) :
    // l'action ralentit avant la ligne, puis s'arrête net quand le premier la touche
    raceClock(now) {
        const { start, time, slow } = this.race;
        const elapsed = Math.max(0, (now - start) / 1000);
        const from = time - slow * SLOW_MEAN;
        if (elapsed < from) return { t: elapsed, rate: 1, slowed: 0 };
        const q = Math.min(1, (elapsed - from) / slow);
        const left = 1 - q;
        return {
            t: from + slow * (SLOW_RATE * q + ((1 - SLOW_RATE) * (1 - left ** 3)) / 3),
            rate: q < 1 ? SLOW_RATE + (1 - SLOW_RATE) * left * left : 0,
            slowed: q
        };
    }

    // Cadre de la fin de course, le même pour le ralenti et pour la photo : la ligne, le vainqueur
    // entier et, si les couloirs le permettent, son plus proche rival (le doute dure jusqu'au bout)
    finishView() {
        const u = this.unit;
        const w = window.innerWidth;
        const h = window.innerHeight;
        const top = this.board.offsetTop + this.board.offsetHeight + 6;
        const bottom = h - this.captionH;
        const room = (bottom - top) * 0.92;
        const winner = this.horses.get(this.race.winner);
        const rival = this.horses.get(this.race.rival);
        const tall = HORSE_HEIGHT * u;
        const { fall } = this.race;
        // Le dernier va tomber : il faut la place du cheval étalé et du cavalier assis devant
        const largest = Math.min((room * 0.85) / tall, fall ? w / (FALL_WIDTH * u) : (w * 0.84) / (HORSE_LENGTH * u));
        const z = Math.max(1, Math.min(largest, Math.max(MIN_ZOOM, room / (tall + Math.abs(winner.lane - rival.lane)))));
        const slack = Math.max(0, (room / z - tall) / 2);
        const middle = winner.lane + clamp((rival.lane - winner.lane) / 2, -slack, slack) - 6.4 * u;
        const line = this.view * LINE_SPOT * u;
        // Sans découvrir les bords de la scène (l'herbe se prolonge en bas, jusque sous la légende)
        return {
            z,
            x: clamp(w / 2 - (line + (fall ? FALL_CENTER : -6.5) * u) * z, w * (1 - z), 0),
            y: clamp((top + bottom) / 2 - middle * z, bottom - h * z, 0)
        };
    }

    // Cadre la scène : un seul mouvement vers la ligne, puis plus rien ne bouge jusqu'après la photo
    moveView(now, clock) {
        let from = { z: 1, x: 0, y: 0 };
        let to = from;
        let p = 0;
        if (this.shot || (clock && clock.slowed > 0 && !this.calm)) {
            to = this.finishView();
            p = this.shot ? 1 : smooth(clock.slowed / STEADY_AT);
            this.unzoom = null;
        } else if (this.unzoom) {
            from = this.unzoom.from;
            p = smooth((now - this.unzoom.start) / UNZOOM_TIME);
            if (p >= 1) this.unzoom = null;
        }
        const view = { z: lerp(from.z, to.z, p), x: lerp(from.x, to.x, p), y: lerp(from.y, to.y, p) };
        this.frameView = view;
        this.world.style.transform = view.z === 1 ? '' : `translate(${view.x}px, ${view.y}px) scale(${view.z})`;
    }

    // La caméra suit le peloton, puis se fixe devant la ligne d'arrivée
    moveCamera(now, clock) {
        const start = this.startSpot();
        if (clock) {
            const { time, speed, accel, spot: from } = this.race;
            const p = Math.min(1, clock.t / time);
            const ref = travelled(speed, accel, clock.t);
            const follow = this.origin + ref - lerp(from, this.view * 0.6, smooth(p / 0.5));
            const steady = this.finish - this.view * LINE_SPOT;
            this.cam = Math.max(this.cam, lerp(follow, steady, smooth(clock.slowed / STEADY_AT)));
        } else if (this.camMove) {
            const p = (now - this.camMove.start) / this.camMove.time;
            this.cam = lerp(this.camMove.from, this.origin - start, smooth(p));
            if (p >= 1) this.camMove = null;
        } else {
            this.cam = this.origin - start;
        }
    }

    tick(now) {
        const dt = clamp((now - this.lastFrame) / 1000, 0.001, 0.1);
        this.lastFrame = now;
        const u = this.unit;
        const clock = this.race ? this.raceClock(now) : null;
        const before = this.cam;
        this.moveCamera(now, clock);

        this.layers.forEach(({ el: node, speed, tile }) => {
            const offset = (((this.cam * u * speed) % tile) + tile) % tile;
            node.style.transform = `translate3d(${-offset}px, 0, 0)`;
        });
        this.moveView(now, clock);
        this.placeLine(this.startLine, this.startX);
        this.placeLine(this.passedLine, this.passed);
        this.placeLine(this.finishLine, this.finish);

        let fastest = 0;
        this.horses.forEach((horse) => {
            fastest = Math.max(fastest, this.moveHorse(horse, now, dt, clock));
        });
        if (this.leaving) this.moveHorse(this.leaving, now, dt, clock);
        if (this.fallen) this.moveFallen(now);
        // Pendant la chute, l'action (arrêtée sur la ligne) repart à vitesse normale
        const tempo = clock && !this.fallen?.down ? clock.rate : 1;
        this.dust.step(dt * tempo, (this.cam - before) * u);

        // Le galop s'entend quand les chevaux courent : ta-ga-da, ta-ga-da (plus lent au ralenti)
        if (fastest > 0.25 && now >= this.nextHoof && tempo > 0) {
            this.sounds.hoof(fastest * (this.hoofBeat % 3 === 2 ? 1 : 0.65));
            this.nextHoof = now + (this.hoofBeat % 3 === 2 ? 190 : 105) / (0.6 + fastest * 0.4) / Math.max(0.35, tempo);
            this.hoofBeat++;
        }
        if (clock && tempo > 0) this.comment(now, clock);
        this.chatter(now, clock);
        this.bubbles.forEach((bubble, horse) => this.placeBubble(bubble, horse));
    }

    placeLine(node, x) {
        const left = x === null ? -1e4 : (x - this.cam) * this.unit;
        const visible = left > -20 * this.unit && left < window.innerWidth + 20 * this.unit;
        node.style.visibility = visible ? '' : 'hidden';
        if (visible) node.style.transform = `translate(${left}px, 0)`;
    }

    // Avance un cheval et le dessine ; renvoie son allure (0 : arrêt, 1 : galop)
    moveHorse(horse, now, dt, clock) {
        const u = this.unit;
        const previous = horse.x;
        const leaving = horse === this.leaving;
        if (leaving && clock) {
            // Le vainqueur accélère devant les autres jusqu'à sortir de l'écran
            horse.x = this.origin + horse.slid + travelled(this.race.speed, this.race.accel, clock.t) + (this.view * 0.5 + 30) * (clock.t / 1.5) ** 2;
        } else if (clock) {
            // Un cheval encore en chemin au départ rattrape son retard en début de course
            horse.x = this.origin + this.race.paths[horse.key](clock.t) - horse.lag * (1 - smooth(clock.t / Math.min(1.5, this.race.time * 0.6)));
        } else if (horse.move) {
            const p = (now - horse.move.start) / horse.move.time;
            horse.x = lerp(horse.move.from, horse.move.to, smooth(p));
            if (p >= 1) horse.move = null;
        } else if (!leaving) {
            horse.x = this.origin;
        }
        const falling = this.fallen?.down && this.fallen.horse === horse;
        const fallTime = falling ? (now - this.fallen.start) / 1000 : 0;
        if (falling) {
            horse.slid = FALL_SLIDE * (1 - (1 - clamp(fallTime / 0.8, 0, 1)) ** 2);
            horse.x += horse.slid;
            horse.down = smooth((fallTime - 0.05) / 0.4);
        } else {
            horse.down = Math.max(0, horse.down - dt * 2.8);
        }
        if (leaving && (clock ? horse.x - HORSE_LENGTH > this.cam + this.view : !horse.move)) {
            this.removeLeaving();
            return 0;
        }
        if (!clock || clock.rate > 0) horse.y = lerp(horse.y, horse.lane, 1 - Math.exp(-dt * 5));
        const moved = Math.max(0, horse.x - previous);
        // Au ralenti, et quand la course reprend après la photo, l'allure reste celle du galop
        const target = falling ? 0 : clock && (clock.rate < 1 || this.race.resumed) ? 1 : clamp(moved / dt / 42, 0, 1);
        const gait = lerp(horse.gait, target, 1 - Math.exp(-dt * 10));
        horse.gait = gait;

        const stepBefore = Math.floor(horse.stride * 2);
        horse.stride += moved / lerp(8, 27, gait);
        if (gait > 0.3 && Math.floor(horse.stride * 2) !== stepBefore) {
            const back = Math.floor(horse.stride * 2) % 2 ? 11.5 : 6;
            this.dust.kick((horse.x - this.cam - back) * u, horse.y, u * 0.75);
            this.dust.kick((horse.x - this.cam - back) * u, horse.y, u * 0.75);
        }
        // Au galop, tout le corps balance
        const beat = Math.PI * 2 * horse.stride;
        const sway = this.calm ? 0.3 : 1;
        const stumble = falling ? Math.sin(Math.PI * clamp(fallTime / 0.5, 0, 1)) * 17 : 0;
        const bob = (smooth(horse.down) * FALL_DROP - (0.5 + 0.5 * Math.sin(beat + 0.6)) * 0.75 * gait * sway) * u;
        const pitch = Math.sin(beat + 2.2) * 4.5 * gait * sway + stumble;
        horse.el.style.transform = `translate(${(horse.x - this.cam) * u}px, ${horse.y}px)`;
        horse.body.style.transform = `translate(0, ${bob}px) rotate(${pitch}deg)`;
        poseHorse(horse.parts, horse.stride, gait, now / 1000 + horse.seed, horse.down);
        return falling ? 0 : gait;
    }

    // ---------- Chute du dernier ----------

    // Le cheval trébuche sur la ligne : son cavalier s'envole et retombe assis, face à nous
    startFall(horse) {
        this.removeFallen();
        const node = el('div', 'hr-fallen');
        const { body, front } = fallenSvg();
        node.innerHTML = `
            <div class="hr-shadow"></div>
            <div class="hr-tumble"><div class="hr-seated">
                <div class="hr-seated-part">${body}</div>
                <div class="hr-seated-head"></div>
                <div class="hr-seated-part">${front}</div>
            </div></div>`;
        node.style.setProperty('--silk', SILKS[horse.silk]);
        this.fallen = {
            horse,
            start: performance.now(),
            el: node,
            tumble: node.querySelector('.hr-tumble'),
            x: this.finish,         // ligne où il est tombé
            down: true,             // le cheval est à terre, jusqu'au clic
            landed: false
        };
        this.dressFallen();
        horse.el.classList.add('is-riderless');
        this.field.appendChild(node);
        this.moveFallen(this.fallen.start);
        this.setBoard('Oh non…');
        this.sounds.fall(FLIGHT_END);
    }

    // Donne au cavalier assis la même tête qu'à cheval
    dressFallen() {
        const { horse, el: node } = this.fallen;
        const head = (horse.cutout.hidden ? horse.head : horse.cutout).cloneNode(true);
        node.querySelector('.hr-seated-head').replaceChildren(head);
        node.style.setProperty('--skin', horse.el.style.getPropertyValue('--skin') || '#f3c9a5');
    }

    moveFallen(now) {
        const { start, el: node, tumble, x: line, horse } = this.fallen;
        const u = this.unit;
        const time = (now - start) / 1000;
        const p = clamp((time - FLIGHT_START) / (FLIGHT_END - FLIGHT_START), 0, 1);
        const x = line + lerp(RIDER_FROM, RIDER_TO, p) - this.cam;
        if (x < -8) {
            this.removeFallen();
            return;
        }
        // Un saut périlleux, puis un petit rebond sur les fesses
        const bounce = clamp((time - FLIGHT_END) / 0.22, 0, 1);
        const height = 4.5 * (1 - p) + 18 * p * (1 - p) + 2.4 * bounce * (1 - bounce);
        const turn = this.calm ? 0 : 360 * p;
        node.style.transform = `translate(${x * u}px, ${horse.y}px)`;
        tumble.style.transform = `translate(0, ${-height * u}px) rotate(${turn}deg)`;
        if (p === 1 && !this.fallen.landed) {
            this.fallen.landed = true;
            node.classList.add('is-landed');
            for (let i = 0; i < 14; i++) this.dust.kick((x + between(-3, 5)) * u, horse.y, u * 0.8);
        } else if (time > 0.25 && time < 0.7) {
            this.dust.kick((horse.x - this.cam - between(2, 11)) * u, horse.y, u * 0.75);
        }
    }

    removeFallen() {
        this.fallen?.el.remove();
        this.fallen = null;
    }

    // ---------- Chevaux ----------

    chosenHorse() {
        return this.chosen ? this.horses.get(participantKey(this.chosen)) : null;
    }

    // Tirée du nom, ou la suivante la moins portée : deux chevaux ne se ressemblent que s'il le faut
    freeIndex(key, count, field) {
        const worn = Array.from({ length: count }, (_, i) => [...this.horses.values()].filter(horse => horse[field] === i).length);
        const least = Math.min(...worn);
        let i = hash(key) % count;
        while (worn[i] > least) i = (i + 1) % count;
        return i;
    }

    createHorse(participant) {
        const key = participantKey(participant);
        const coat = this.freeIndex(key, COATS.length, 'coat');
        const silk = this.freeIndex(key, SILKS.length, 'silk');
        const numbers = new Set([...this.horses.values()].map(horse => horse.number));
        let number = 1;
        while (numbers.has(number)) number++;

        const node = el('div', 'hr-horse');
        const [fur, shade, mane] = COATS[coat];
        node.style.setProperty('--coat', fur);
        node.style.setProperty('--shade', shade);
        node.style.setProperty('--mane', mane);
        node.style.setProperty('--silk', SILKS[silk]);
        node.innerHTML = `
            <div class="hr-shadow"></div>
            <div class="hr-body">
                ${horseSvg(number)}
                <div class="hr-head"><div class="hr-face"></div><i class="hr-cap"></i></div>
                <img class="hr-cutout" alt="" draggable="false" hidden>
                <div class="hr-dizzy"><i>★</i><i>★</i><i>★</i></div>
                <div class="hr-name"></div>
            </div>`;
        const horse = {
            key, participant, coat, silk, number,
            el: node,
            body: node.querySelector('.hr-body'),
            head: node.querySelector('.hr-head'),
            face: node.querySelector('.hr-face'),
            cutout: node.querySelector('.hr-cutout'),
            name: node.querySelector('.hr-name'),
            parts: horseParts(node),
            x: this.origin, y: null, lane: 0,
            lag: 0,                 // retard au départ de la course (unités)
            slid: 0, down: 0,       // chute : glissade (unités), et 0 (debout) à 1 (étalé)
            move: null,             // { from, to, start, time } : trajet hors course
            gait: 0, stride: Math.random(), seed: Math.random() * 100,
            photo: undefined
        };
        this.updateHorse(horse, participant);
        return horse;
    }

    updateHorse(horse, participant) {
        horse.participant = participant;
        horse.name.textContent = String(participant.name);
        const url = hasPhoto(participant.faceUrl) ? participant.faceUrl : null;
        if (!url) {
            horse.photo = null;
            this.showCutout(horse, null);
            horse.face.replaceChildren(el('span', 'hr-initials', initials(participant.name)));
            return;
        }
        if (horse.photo === url) return;
        horse.photo = url;
        this.showCutout(horse, null);
        // La photo d'origine, centrée, puis recadrée sur le visage, en attendant la tête détourée
        const img = el('img');
        img.alt = '';
        img.draggable = false;
        img.src = url;
        horse.face.replaceChildren(img);
        cropFace(url).then((crop) => {
            if (crop && horse.photo === url) img.src = crop.src;
        });
        headImage(url, HEAD_INK).then((head) => {
            if (head && horse.photo === url) this.showCutout(horse, head);
        });
    }

    // Remplace la tête en ovale et sa toque par la tête détourée, menton à la hauteur du col
    // (null : revient à l'ovale)
    showCutout(horse, head) {
        horse.head.hidden = !!head;
        horse.cutout.hidden = !head;
        if (!head) {
            horse.cutout.removeAttribute('src');
            horse.el.style.removeProperty('--skin');
            if (this.fallen?.horse === horse) this.dressFallen();
            return;
        }
        const scale = Math.min(HEAD_HEIGHT / head.chin, HEAD_MAX_WIDTH / head.width);
        const units = value => `calc(var(--u) * ${value.toFixed(3)})`;
        horse.cutout.src = head.src;
        if (head.skin) horse.el.style.setProperty('--skin', head.skin);
        horse.cutout.style.width = units(head.width * scale);
        horse.cutout.style.height = units(head.height * scale);
        horse.cutout.style.top = units(HEAD_CHIN - head.chin * scale);
        if (this.fallen?.horse === horse) this.dressFallen();
    }

    // Met la piste en accord avec la liste : les absents s'effacent, les nouveaux arrivent au trot
    // jusqu'au départ. Renvoie la durée des trajets (ms).
    syncHorses(animate) {
        const keys = new Set(this.list.map(participantKey));
        this.horses.forEach((horse, key) => {
            if (!keys.has(key)) this.removeHorse(horse, animate);
        });
        // Nouveau groupe sur une piste vide : la taille est recalculée
        if (!this.horses.size && this.list.length) this.capacity = 0;
        const arriving = [];
        this.list.forEach((participant) => {
            const key = participantKey(participant);
            const known = this.horses.get(key);
            if (known) {
                this.updateHorse(known, participant);
                return;
            }
            const horse = this.createHorse(participant);
            this.horses.set(key, horse);
            arriving.push(horse);
        });
        this.capacity = Math.max(this.capacity, this.horses.size);
        this.layout();
        arriving.forEach(horse => this.field.appendChild(horse.el));
        if (!animate) {
            this.horses.forEach((horse) => {
                horse.move = null;
                horse.x = this.origin;
                horse.y = horse.lane;
            });
            return 0;
        }
        arriving.forEach((horse) => {
            horse.x = Math.min(this.cam, this.origin - this.startSpot()) - between(1, 14);
            this.trot(horse, between(1200, 1900));
        });
        const now = performance.now();
        return Math.max(0, ...[...this.horses.values()].map(horse => (horse.move ? horse.move.start + horse.move.time - now : 0)));
    }

    // Le cheval rejoint la ligne de départ
    trot(horse, time) {
        horse.move = { from: horse.x, to: this.origin, start: performance.now(), time };
    }

    removeLeaving() {
        this.leaving?.el.remove();
        this.leaving = null;
    }

    removeHorse(horse, animate) {
        this.horses.delete(horse.key);
        this.dropBubble(horse);
        if (!animate) {
            horse.el.remove();
            return;
        }
        horse.el.classList.add('is-gone');
        setTimeout(() => horse.el.remove(), 350);
    }

    // ---------- Bulles de dialogue ----------

    // Fait parler un cheval de temps en temps
    chatter(now, clock) {
        if (!this.talk || !this.horses.size || (now < this.nextTalk && !(clock && clock.slowed > 0))) return;
        const racing = this.state === 'searching';
        if (!racing && this.state !== 'idle') return;
        // La fin de la course se joue sans commentaire
        if (clock && clock.slowed > 0) {
            this.clearBubbles();
            return;
        }
        const count = this.horses.size;
        this.nextTalk = now + (racing ? between(650, 1300) : between(1500, 3000)) * (count < 4 ? 1.6 : 1);
        if (this.bubbles.size >= (count < 4 ? 1 : count < 9 ? 2 : 3)) return;

        // Pas deux bulles l'une sur l'autre, ni un cheval hors de l'écran
        const talking = [...this.bubbles.keys()];
        const candidates = [...this.horses.values()].filter((horse) => {
            const x = horse.x - this.cam;
            return x > 6 && x < this.view + 3 && talking.every(other => other !== horse
                && (Math.abs(other.y - horse.y) > 95 || Math.abs(other.x - horse.x) * this.unit > 290));
        });
        if (!candidates.length) return;
        const horse = pick(candidates);
        this.say(horse, this.moodOf(horse, clock));
    }

    moodOf(horse, clock) {
        if (this.race?.resumed && clock.t < 2.5) return 'back';
        if (this.horses.size === 1) return 'solo';
        if (!clock) return 'start';
        const order = [...this.horses.values()].sort((a, b) => b.x - a.x);
        if (clock.t > 2 && Math.random() < 0.7) {
            if (horse === order[0]) return 'lead';
            if (horse === order[order.length - 1]) return 'last';
        }
        return 'race';
    }

    say(horse, mood, time = BUBBLE_TIME) {
        this.dropBubble(horse);
        const phrases = this.phrases[mood];
        if (!phrases.length) return;
        // Évite de répéter les dernières phrases
        const fresh = phrases.filter(phrase => !this.recent.includes(phrase));
        const phrase = pick(fresh.length ? fresh : phrases);
        this.recent = [...this.recent, phrase].slice(-12);
        // Espace insécable avant la ponctuation : pas de « ! » seul à la ligne
        const text = phrase.replace(/ ([!?:»])/g, '\u00a0$1').replace(/\{nom\}/gi, () => horse.participant.name);
        const node = el('div', 'hr-bubble', text);
        node.append(el('i'));
        this.bubbleLayer.appendChild(node);
        const bubble = { el: node, width: node.offsetWidth, height: node.offsetHeight, timer: null };
        bubble.timer = this.later(time, () => this.dropBubble(horse));
        bubble.ahead = this.bubbleGoesAhead(bubble, horse);
        node.classList.toggle('is-ahead', bubble.ahead);
        this.bubbles.set(horse, bubble);
        this.placeBubble(bubble, horse);
    }

    // Bout du nez (x), sol (y) et taille d'un cheval à l'écran, zoom compris (px)
    screenSpot(horse) {
        const { z, x, y } = this.frameView;
        return { x: x + (horse.x - this.cam) * this.unit * z, y: y + horse.y * z, scale: z };
    }

    // Devant le nez du cheval si la place est libre (la bulle ne cache alors personne) ou s'il est
    // juste sous le panneau, sinon au-dessus de sa tête
    bubbleGoesAhead(bubble, horse) {
        const { x, y, scale } = this.screenSpot(horse);
        const u = this.unit * scale;
        if (this.fallen?.horse === horse) return false;     // le cavalier est assis devant
        if (x + bubble.width + 24 + (this.shot ? LINE_WIDTH * u : 0) > window.innerWidth) return false;
        const boardBottom = this.board.offsetTop + this.board.offsetHeight;
        if (this.shot || y - 12.7 * u - bubble.height - 12 < boardBottom) return true;
        return [...this.horses.values()].every((other) => {
            const spot = this.screenSpot(other);
            return other === horse || spot.x < x + 10 || spot.x - HORSE_LENGTH * u > x + bubble.width + 24
                || Math.abs(spot.y - y) > 11 * u;
        });
    }

    // Accroche la bulle à son cheval, sans sortir de l'écran
    placeBubble(bubble, horse) {
        const spot = this.screenSpot(horse);
        const u = this.unit * spot.scale;
        const right = Math.max(8, window.innerWidth - bubble.width - 8);
        let left;
        let top;
        if (bubble.ahead) {
            // Sur la photo, elle passe derrière la ligne d'arrivée, qui reste visible
            left = clamp(spot.x + 16 + (this.shot ? LINE_WIDTH * u : 0), 8, right);
            top = spot.y - 8.6 * u - bubble.height / 2;
        } else {
            const head = spot.x - 2.6 * u;
            left = clamp(head - bubble.width * 0.35, 8, right);
            top = spot.y - (12.7 - 3.2 * horse.down) * u - bubble.height - 12;
            bubble.el.style.setProperty('--tip', `${clamp(head - left, 18, bubble.width - 18)}px`);
        }
        bubble.el.style.transform = `translate(${left}px, ${Math.max(8, top)}px)`;
    }

    dropBubble(horse) {
        const bubble = this.bubbles.get(horse);
        if (!bubble) return;
        clearTimeout(bubble.timer);
        this.timers.delete(bubble.timer);
        this.bubbles.delete(horse);
        bubble.el.remove();
    }

    clearBubbles() {
        [...this.bubbles.keys()].forEach(horse => this.dropBubble(horse));
    }

    // ---------- API utilisée par Game ----------

    setParticipants(participants) {
        this.list = participants.filter(p => p.display !== false);
        const keys = new Set(this.list.map(participantKey));
        const chosenKey = this.chosen ? participantKey(this.chosen) : null;

        if (this.state === 'searching') {
            // L'élu n'est plus à tirer (absent, supprimé) : on recommence avec la piste à jour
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
            // Plus personne : une mise en place en cours s'arrête
            this.run++;
            this.clearBubbles();
            this.clearTimers();
            this.state = this.state === 'done' ? 'done' : 'empty';
            this.syncHorses(true);
            this.refresh();
            return;
        }
        if (this.state === 'empty' || this.state === 'done') {
            this.fill();
            return;
        }
        // Au repos : les absents s'effacent, les nouveaux arrivent
        this.syncHorses(true);
        this.refresh();
    }

    // Remet la piste au repos (relance de partie, changement de mode)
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

    // Annule le tirage en cours et remet les chevaux au départ, sans animation
    abort() {
        this.run++;
        this.clearBubbles();
        this.clearTimers();
        this.sounds.stopAll();
        this.audio?.stopSelectionMusic();
        this.audio?.stopPickSound();
        this.dust.clear();
        this.removeLeaving();
        this.removeFallen();
        this.race = null;
        this.camMove = null;
        this.startX = this.origin;
        this.passed = null;
        this.finish = null;
        this.shot = null;
        this.unzoom = null;
        this.root.classList.remove('is-photo');
        this.flash.classList.remove('visible');
        this.plate.classList.remove('visible');
        this.horses.forEach((horse) => {
            horse.gait = 0;
            horse.slid = 0;
            horse.down = 0;
            horse.el.classList.remove('is-riderless');
        });
        this.chosen = null;
        this.revealReady = false;
        this.syncHorses(false);
        this.setBoard(BOARD_IDLE);
        this.state = this.list.length ? 'idle' : 'empty';
        this.refresh();
    }

    // Les chevaux entrent sur une piste vide (premier affichage, nouveau tour)
    async fill() {
        const run = ++this.run;
        this.state = 'filling';
        this.refresh();
        if (!await this.wait(this.syncHorses(true), run)) return;
        this.state = 'idle';
        this.nextTalk = performance.now() + 700;
        this.refresh();
    }

    // Une course : `duration` secondes du clic à l'arrivée du premier
    async search() {
        if (this.state !== 'idle' || !this.horses.size) return;
        const run = ++this.run;
        const winner = pick([...this.horses.values()]);
        this.chosen = winner.participant;
        this.state = 'searching';
        this.refresh();
        this.setBoard('À vos marques…');
        this.sounds.whinny();
        const duration = drawTime(this.duration);
        const ready = Math.min(READY_TIME, duration * READY_SHARE);
        const start = performance.now() + ready * 1000;
        if (!await this.wait(ready * 1000, run)) return;

        this.camMove = null;
        this.horses.forEach((horse) => {
            horse.lag = this.origin - horse.x;
            horse.move = null;
        });
        this.sounds.bell();
        this.setBoard('Et c’est parti !');
        this.gallop(winner, run, start, duration - ready, this.startSpot());
    }

    // De la ligne de départ (ou de la dernière photo, avec `behind`) jusqu'à la ligne suivante, en
    // `wall` secondes. `spot` : place du début de la course à l'écran (unités).
    async gallop(winner, run, start, wall, spot, behind = null) {
        // Pendant le ralenti, l'action avance moins vite que la montre
        const slow = Math.min(SLOW_TIME, wall * SLOW_SHARE);
        const time = wall - slow * (1 - SLOW_MEAN);
        const plan = planRace([...this.horses.keys()], winner.key, time, this.view, behind);
        this.race = { ...plan, start, slow, spot, winner: winner.key, resumed: !!behind, fall: this.horses.size === 1 };
        this.finish = this.origin + plan.length;
        this.leader = null;
        this.nextRanking = start + 1300;
        this.nextTalk = Math.min(this.nextTalk, start + 500);

        if (!await this.wait(start + wall * 1000 - performance.now(), run)) return;
        if (this.race.fall) {
            this.startFall(winner);
            if (!await this.wait(FALL_TIME * 1000, run)) return;
        }
        this.reveal(winner, run);
    }

    // Annonce le cheval de tête sur le panneau
    comment(now, clock) {
        if (now < this.nextRanking || this.horses.size < 2) return;
        this.nextRanking = now + 450;
        if (clock.t / this.race.time > LAST_STRETCH) {
            this.setBoard('Dernière ligne droite !');
            return;
        }
        const leader = [...this.horses.values()].reduce((a, b) => (b.x > a.x ? b : a));
        if (leader === this.leader) return;
        this.leader = leader;
        this.setBoard(`En tête : ${leader.participant.name}`);
    }

    // Le premier touche la ligne : flash, et la photo de l'arrivée, cadrée sur lui, le désigne
    async reveal(horse, run) {
        this.state = 'reveal';
        this.revealReady = false;
        announcePick(this.chosen.id);
        this.clearBubbles();
        this.shot = { horse };
        // Aucun autre cheval ne le cache sur la photo
        horse.el.style.zIndex = '1000';
        this.root.classList.add('is-photo');
        this.flash.classList.add('visible');
        this.plate.replaceChildren(el('strong', '', this.chosen.name), el('span', '', pick(this.race.fall ? FALL_SLOGANS : SLOGANS)));
        this.plate.classList.add('visible');
        this.setBoard(this.race.fall ? 'Arrivée… sans le cheval !' : 'Photo finish !');
        this.sounds.shutter();
        this.audio?.playPickSound('horse');
        this.refresh();
        if (!await this.wait(PHOTO_TIME, run)) return;
        this.sounds.whinny();
        if (this.talk) this.say(horse, this.race.fall ? 'fall' : 'win', 60000);
        this.revealReady = true;
        this.refresh();
    }

    // Clic après la révélation : le vainqueur s'en va et la course continue sans lui
    dismissChosen() {
        const horse = this.chosenHorse();
        const key = participantKey(this.chosen);
        const now = performance.now();
        this.audio?.stopPickSound();
        this.clearBubbles();
        this.plate.classList.remove('visible');
        this.root.classList.remove('is-photo');
        this.flash.classList.remove('visible');
        this.shot = null;
        this.unzoom = { from: this.frameView, start: now };
        // Le cheval se relève et file ; son cavalier reste assis là
        if (this.fallen) this.fallen.down = false;
        this.list = this.list.filter(p => participantKey(p) !== key);
        this.chosen = null;
        this.revealReady = false;
        this.removeLeaving();
        if (horse) {
            this.horses.delete(key);
            this.leaving = horse;
        }
        if (this.list.length) this.resume(now);
        else this.finishRound(horse, now);
    }

    // L'action reprend là où la photo l'a figée, vers une nouvelle ligne d'arrivée
    resume(now) {
        const run = ++this.run;
        this.passed = this.finish;
        this.origin = this.finish;
        // La liste a pu changer pendant la course : les nouveaux arrivent par la gauche
        this.syncHorses(true);
        const behind = {};
        this.horses.forEach((horse) => {
            behind[horse.key] = Math.max(0, this.origin - horse.x);
            horse.lag = 0;
            horse.move = null;
        });
        const winner = pick([...this.horses.values()]);
        this.chosen = winner.participant;
        this.state = 'searching';
        this.setBoard('Et ça continue !');
        this.refresh();
        this.nextTalk = now + 500;
        this.gallop(winner, run, now, drawTime(this.duration), this.origin - this.cam, behind);
    }

    // Plus personne : le dernier s'en va, et la caméra rejoint la ligne de départ du prochain tour
    finishRound(horse, now) {
        this.run++;
        this.race = null;
        this.state = 'done';
        this.origin = this.cam + this.view * 1.15 + 40;
        this.startX = this.origin;
        this.passed = null;
        const time = clamp((this.origin - this.startSpot() - this.cam) / 65, 2, 3.2) * 1000;
        this.camMove = { from: this.cam, start: now, time };
        if (horse) horse.move = { from: horse.x, to: this.origin + this.view + 20, start: now, time: time * 0.75 };
        this.syncHorses(true);
        this.refresh();
    }

    // ---------- Textes ----------

    setBoard(text) {
        this.boardText.textContent = text;
        this.fitBoard();
    }

    // Le texte du panneau tient sur une ligne
    fitBoard() {
        const height = parseFloat(this.root.style.getPropertyValue('--board-h')) || 48;
        const length = Math.max(8, [...this.boardText.textContent].length);
        const width = Math.min(window.innerWidth - 24, 620) - 48;
        this.boardText.style.fontSize = `${Math.max(11, Math.min(height * 0.5, width / (length * 0.62)))}px`;
    }

    refresh() {
        const n = this.list.length;
        let hint = '';
        if (this.state === 'idle') {
            hint = `${n} ${n > 1 ? 'chevaux' : 'cheval'} au départ · Cliquez pour lancer la course`;
        } else if (this.state === 'reveal' && this.revealReady) {
            hint = 'Cliquez pour continuer';
        } else if (this.state === 'done') {
            hint = 'Cliquez pour un nouveau tour';
        }
        this.hint.textContent = hint;
        this.hint.classList.toggle('visible', !!hint);

        let message = null;
        if (this.state === 'empty') {
            message = ['L’écurie est vide', 'Ajoutez des participants pour leur donner un cheval.'];
        } else if (this.state === 'done') {
            message = ['Tout le monde est passé !', 'Les chevaux ont bien mérité leur carotte 🥕'];
        }
        if (message) {
            this.message.replaceChildren(el('strong', '', message[0]), el('span', '', message[1]));
            this.setBoard(this.state === 'done' ? 'Fin des courses' : 'Piste vide');
        } else if (this.state === 'filling') {
            this.setBoard(BOARD_IDLE);
        }
        this.message.classList.toggle('visible', !!message);
        this.root.classList.toggle('is-clickable', ['idle', 'done'].includes(this.state) || (this.state === 'reveal' && this.revealReady));
    }
}

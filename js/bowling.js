// Sélecteur « Bowling humain » : les participants sont des quilles (corps habillé, tête détourée
// de leur photo) au bout d'une piste rétro en 3D. Au clic, la boule — avec l'image choisie dans
// les réglages — part dans les quilles : elles tombent, les dernières vacillent… et celle qui
// reste debout est l'élu. Pendant qu'il s'avance en dansant, la machine balaie la piste et repose les
// quilles restantes derrière lui : au clic suivant, la boule repart aussitôt.
//
// Décor et quilles : bowlingScene.js ; chocs : bowlingPhysics.js. L'élu est tiré au hasard avant
// le lancer ; la trajectoire de la boule est ensuite choisie pour l'éviter.

import { announcePick, announceRoundReset } from './participants.js';
import { panelElement } from './configWindow.js';
import { drawTime } from './express.js';
import { resizeImage } from './image.js';
import { loadFaceDetector } from './faceCrop.js';
import { formatSeconds } from './ovniSettings.js';
import { BowlingScene, PinFigure } from './bowlingScene.js';
import { BowlingWorld, PinBody, LANE_W, DECK_END, BALL_R, PIN_R, SIGN_BOTTOM } from './bowlingPhysics.js';
import { BowlingSounds } from './bowlingSounds.js';
import { BowlingLoader } from './bowlingLoader.js';
import { cutoutModelProgress } from './headCutout.js';
import {
    loadBowlingDuration, saveBowlingDuration,
    loadBallImage, saveBallImage,
    loadBowlingTitle, saveBowlingTitle, BOWLING_TITLE_DEFAULT, BOWLING_TITLE_MAX_LENGTH,
    BOWLING_DURATION_MIN, BOWLING_DURATION_MAX, BOWLING_DURATION_STEP
} from './bowlingSettings.js';

const BALL_IMAGE_MAX_SIZE = 512;   // px, l'image est réduite avant d'être stockée
const SPACING = 1.13;              // écart entre deux quilles, à l'échelle 1
const ROW_DEPTH = 1.02;            // écart entre deux rangs, en part de l'écart entre quilles
const MARGIN = 0.12;               // la boule passe au moins à cette distance de l'élu

// Boule
const BALL_REST = new THREE.Vector3(1.75, BALL_R, 3.5);  // au repos, devant la caméra
const BALL_BACK_Z = 11;            // point le plus reculé de l'élan
const BALL_MAX_X = LANE_W / 2 - BALL_R;
const HIT_SPEED = 8.5;             // vitesse visée à l'arrivée dans les quilles (unités/s)

// Chronologie du lancer (s)
const WINDUP_MAX = 1.2;            // élan
const SETTLE_TIME = 1.7;           // de l'impact à la révélation, sans quille retardataire
const LATE_MAX = 4;                // quilles qui tombent une à une après l'impact
const LATE_GAP_MIN = 0.7;
const LATE_GAP_MAX = 1.8;
const LATE_FIRST = 0.9;            // de l'impact à la chute de la première retardataire
const FALLOUT = 0.45;              // les quilles que personne n'a touchées tombent dans ce délai
const FALLOUT_ROOM = 1.5;          // … si la révélation a lieu au moins ce temps après l'impact

// L'élu quitte la piste en dansant pendant que la machine la range (s)
const STAR_SPOT = { x: -1.3, z: 4 };   // où il finit sa danse, devant la piste, à l'opposé de la boule
const STAR_JOY = 0.5;              // il saute d'abord de joie sur place
const STAR_WALK = 1.2;             // de sa place à STAR_SPOT
const STAR_CLEAR = 0.9;            // il est assez loin pour que la barre descende
const STAR_EXIT = 0.8;             // au clic, il file sur le côté
const STAR_EXIT_X = -8;            // hors champ

// Entre deux lancers (s)
const SWEEP_TIME = 0.9;
const RACK_TIME = 0.95;
const BALL_RETURN = 0.9;           // la boule revient pendant que les quilles descendent

// Chargement (ms)
const LIST_DELAY = 200;            // attente de la liste des participants
const SKIP_AFTER = 4000;           // on peut commencer sans attendre les têtes
const HEADS_MAX = 25000;           // au-delà, la partie commence toute seule

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); };
const pick = array => array[Math.floor(Math.random() * array.length)];

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function participantKey(participant) {
    return participant.id || participant.name;
}

function shuffle(array) {
    const copy = [...array];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

// Laisse le navigateur afficher la page avant un long calcul (ou continue si l'onglet est masqué)
function nextPaint() {
    return new Promise((resolve) => {
        requestAnimationFrame(() => setTimeout(resolve, 0));
        setTimeout(resolve, 150);
    });
}

// Places des quilles : triangle pointe vers le joueur (1, 2, 3, 4…), resserré s'il y a du monde
function rackSpots(count) {
    if (count === 2) return { scale: 1, spots: [{ x: -SPACING / 2, z: 0 }, { x: SPACING / 2, z: 0 }] };
    let rows = 0;
    while ((rows * (rows + 1)) / 2 < count) rows++;
    const spacing = Math.min(SPACING, (LANE_W - 0.55) / Math.max(1, rows - 1), -(DECK_END + 0.6) / (Math.max(1, rows - 1) * ROW_DEPTH));
    const spots = [];
    for (let row = 1; row <= rows; row++) {
        // Le dernier rang, incomplet, garde les places du triangle (quilles visibles entre celles de devant)
        const missing = Math.max(0, spots.length + row - count);
        const first = Math.floor(missing / 2);
        for (let k = first; k < row - (missing - first); k++) {
            spots.push({ x: (k - (row - 1) / 2) * spacing, z: -(row - 1) * spacing * ROW_DEPTH });
        }
    }
    return { scale: spacing / SPACING, spots };
}

export class BowlingPicker {
    constructor(container, audioManager = null) {
        this.container = container;
        this.audio = audioManager;
        this.sounds = new BowlingSounds(() => !!audioManager?.isMuted);
        this.duration = loadBowlingDuration();
        this.ballImage = loadBallImage();
        this.title = loadBowlingTitle();   // titre de l'enseigne
        this.list = [];             // participants à passer
        this.pins = new Map();      // clé → { key, figure, body, state, ... }
        this.state = 'loading';     // loading | empty | racking | idle | searching | reveal | returning | done
        this.chosen = null;         // participant tiré
        this.star = null;           // quille de l'élu, une fois sortie de la piste
        this.tidying = null;        // rangement de la piste pendant la révélation (promesse)
        this.tidied = false;        // rangement terminé : la boule peut repartir
        this.revealReady = false;
        this.run = 0;               // incrémenté à chaque annulation : les étapes en cours s'arrêtent
        this.timers = new Set();
        this.tweens = new Set();    // mouvements en cours (machine, quille qui s'élève)
        this.shot = null;           // lancer en cours (voir planShot)
        this.view = 'idle';         // cadrage : idle | follow | impact | reveal
        this.time = 0;
        this.lastFrame = 0;
        this.frame = null;

        this.buildDom();
        this.stage = null;          // salle 3D, construite par load()
        this.world = new BowlingWorld();
        this.world.beforeStep = (time, dt) => this.stepShot(time, dt);
        this.world.onHit = (strength, byBall) => this.onHit(strength, byBall);
        this.bindEvents();
        this.bindSettings();
        this.refresh();
        this.load().catch((error) => {
            console.error('Impossible de préparer la piste de bowling :', error);
            this.loader?.fail();
        });
    }

    // ---------- Chargement ----------

    // Construit la salle derrière l'écran d'attente, puis attend que les têtes soient détourées.
    // La construction et la première image figent la page : l'écran d'attente est affiché avant.
    async load() {
        this.loader = new BowlingLoader(this.root, this.title);
        // Le détecteur de visages se télécharge pendant que la salle se construit
        loadFaceDetector();
        await nextPaint();
        if (this.disposed) return;

        this.stage = new BowlingScene(this.root, this.title);
        this.stage.setBallImage(this.ballImage);
        this.resetBall();
        this.placeCamera(1);
        this.loader.setStep('room', 0.2);
        await nextPaint();
        if (this.disposed) return;

        // À l'ouverture de la page, la liste arrive un peu après la création du mode
        if (!this.list.length) await new Promise(resolve => setTimeout(resolve, LIST_DELAY));
        if (this.disposed) return;

        // Première image, machine comprise : le navigateur prépare tous les matériaux
        this.rack(false);
        this.stage.sweep.visible = true;
        this.stage.plate.visible = true;
        this.stage.render();
        this.hideMachine();
        this.loader.setStep('lights', 0.4);
        await nextPaint();

        await this.waitForHeads();
        if (this.disposed) return;
        this.loader.setStep('ready', 1);
        this.stage.render();
        await nextPaint();
        if (this.disposed) return;

        this.loader.close();
        this.loader = null;
        this.state = 'empty';
        if (this.isVisible()) {
            this.startLoop();
            if (this.list.length) this.newRack();
            else this.refresh();
            return;
        }
        // Mode quitté pendant le chargement : tout est en place, sans animation ni bruit
        this.rack(false);
        this.state = this.list.length ? 'idle' : 'empty';
        this.refresh();
    }

    // Attend que toutes les têtes soient prêtes, sauf si l'utilisateur préfère commencer tout de suite
    async waitForHeads() {
        let skipped = false;
        const skip = new Promise((resolve) => {
            this.skipLoading = () => {
                skipped = true;
                resolve();
            };
        });
        const offer = setTimeout(() => this.loader?.offerSkip(), SKIP_AFTER);
        const limit = setTimeout(this.skipLoading, HEADS_MAX);
        // Le téléchargement du modèle (la première fois) compte pour la moitié de l'attente
        const report = () => {
            const heads = [...this.pins.values()].filter(pin => pin.figure.photo);
            const done = heads.filter(pin => pin.figure.settled).length;
            const model = done ? 1 : cutoutModelProgress();
            this.loader?.setHeads(done, heads.length, 0.4 + 0.3 * model + 0.3 * (done / Math.max(1, heads.length)));
        };
        const ticker = setInterval(report, 200);
        while (!skipped && !this.disposed) {
            // La liste peut changer pendant l'attente
            const pending = [...this.pins.values()].filter(pin => !pin.figure.settled);
            if (!pending.length) break;
            report();
            await Promise.race([skip, ...pending.map(pin => pin.figure.ready)]);
        }
        clearTimeout(offer);
        clearTimeout(limit);
        clearInterval(ticker);
        this.skipLoading = null;
    }

    // ---------- Structure ----------

    buildDom() {
        this.root = el('div', 'bowling-picker');
        this.root.innerHTML = `
            <div class="bw-winner" role="status" aria-live="assertive">
                <small>Dernière quille debout</small>
                <strong></strong>
            </div>
            <div class="bw-message"></div>
            <div class="bw-hint"></div>`;
        this.winner = this.root.querySelector('.bw-winner');
        this.winnerName = this.root.querySelector('.bw-winner strong');
        this.message = this.root.querySelector('.bw-message');
        this.hint = this.root.querySelector('.bw-hint');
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
        this.onResize = () => this.stage?.resize();
        this.root.addEventListener('click', this.onClick);
        document.addEventListener('keydown', this.onKeyDown);
        window.addEventListener('resize', this.onResize);
    }

    // Réglages du mode (titre, durée, image de la boule, bruitages) dans le panneau de configuration
    bindSettings() {
        const titleInput = panelElement('bowling-title-input');
        if (titleInput) {
            titleInput.maxLength = BOWLING_TITLE_MAX_LENGTH;
            titleInput.placeholder = BOWLING_TITLE_DEFAULT;
            titleInput.value = this.title === BOWLING_TITLE_DEFAULT ? '' : this.title;
            titleInput.addEventListener('input', () => this.setTitle(titleInput.value));
        }

        const input = panelElement('bowling-duration');
        const output = panelElement('bowling-duration-value');
        if (input) {
            input.min = String(BOWLING_DURATION_MIN);
            input.max = String(BOWLING_DURATION_MAX);
            input.step = String(BOWLING_DURATION_STEP);
            input.value = String(this.duration);
            if (output) output.textContent = formatSeconds(this.duration);
            input.addEventListener('input', () => {
                this.duration = Number(input.value);
                saveBowlingDuration(this.duration);
                if (output) output.textContent = formatSeconds(this.duration);
            });
        }

        const imageInput = panelElement('bowling-ball-input');
        this.ballThumb = panelElement('bowling-ball-thumb');
        this.ballRemove = panelElement('bowling-ball-remove');
        if (imageInput) {
            imageInput.addEventListener('change', async () => {
                const file = imageInput.files?.[0];
                imageInput.value = '';
                if (!file) return;
                try {
                    this.setBallImage(await resizeImage(file, BALL_IMAGE_MAX_SIZE));
                } catch (error) {
                    console.warn("Impossible de lire l'image de la boule :", error);
                }
            });
            this.ballThumb?.addEventListener('click', () => imageInput.click());
            panelElement('bowling-ball-choose')?.addEventListener('click', () => imageInput.click());
        }
        this.ballRemove?.addEventListener('click', () => this.setBallImage(null));
        this.updateBallThumb();

        const soundInput = panelElement('bowling-sound-input');
        if (soundInput) {
            soundInput.checked = this.sounds.enabled;
            soundInput.addEventListener('change', () => this.sounds.setEnabled(soundInput.checked));
        }
    }

    setTitle(text) {
        this.title = saveBowlingTitle(text);
        this.loader?.setTitle(this.title);
        // Pendant la révélation, l'enseigne porte le nom de l'élu : le titre y revient ensuite
        if (!this.revealed) this.stage?.setSign(this.title);
    }

    setBallImage(dataUrl) {
        this.ballImage = dataUrl;
        saveBallImage(dataUrl);
        this.updateBallThumb();
        this.stage?.setBallImage(dataUrl);
    }

    updateBallThumb() {
        if (this.ballThumb) {
            if (this.ballImage) this.ballThumb.src = this.ballImage;
            else this.ballThumb.removeAttribute('src');
        }
        if (this.ballRemove) this.ballRemove.hidden = !this.ballImage;
    }

    show() {
        this.root.style.display = '';
        if (this.state === 'loading') return;
        this.stage.resize();
        this.placeCamera(1);
        this.refresh();
        this.startLoop();
    }

    // Quitter le mode interrompt le lancer en cours
    hide() {
        this.reset();
        this.root.style.display = 'none';
        this.stopLoop();
    }

    isVisible() {
        return this.root.style.display !== 'none';
    }

    // ---------- Minuteries et mouvements (annulés avec le lancer) ----------

    later(ms, fn) {
        const id = setTimeout(() => {
            this.timers.delete(id);
            fn();
        }, ms);
        this.timers.add(id);
        return id;
    }

    // Promesse résolue après `seconds` : false si le lancer a été annulé entre-temps
    wait(seconds, run) {
        return new Promise(resolve => this.later(seconds * 1000, () => resolve(run === this.run)));
    }

    // Appelle fn(0 → 1) à chaque image pendant `seconds`, puis attend la fin.
    // fn(1) est toujours appelé, même si l'onglet n'est pas affiché.
    async animateFor(seconds, run, fn) {
        const tween = { start: performance.now(), length: seconds * 1000, fn };
        fn(0);
        this.tweens.add(tween);
        const alive = await this.wait(seconds, run);
        this.tweens.delete(tween);
        if (alive) fn(1);
        return alive;
    }

    clearTimers() {
        this.timers.forEach(id => clearTimeout(id));
        this.timers.clear();
        this.tweens.clear();
    }

    // ---------- Boucle d'affichage ----------

    startLoop() {
        if (this.frame !== null) return;
        this.lastFrame = performance.now();
        const loop = () => {
            this.frame = requestAnimationFrame(loop);
            this.tick();
            this.stage.render();
        };
        this.frame = requestAnimationFrame(loop);
    }

    stopLoop() {
        cancelAnimationFrame(this.frame);
        this.frame = null;
    }

    tick() {
        const now = performance.now();
        const dt = (now - this.lastFrame) / 1000;
        this.lastFrame = now;
        this.time += dt;
        // La physique suit l'horloge, même après une pause de l'affichage
        this.world.advance(dt);
        this.tweens.forEach(tween => tween.fn(clamp((now - tween.start) / tween.length, 0, 1)));
        this.pins.forEach(pin => this.posePin(pin));
        if (this.star) {
            if (this.star.exit && this.time - this.star.exit.time >= STAR_EXIT) this.removeStar();
            else this.posePin(this.star);
        }
        this.stage.ball.position.copy(this.world.ball.pos);
        this.placeCamera(1 - Math.exp(-Math.min(dt, 0.1) * (this.view === 'follow' || this.star?.walk ? 5 : 3.2)));
        this.stage.updateBulbs(this.time, this.state === 'searching' ? 9 : this.state === 'reveal' ? 7 : 2.5);
        const { ball } = this.world;
        this.sounds.rolling(ball.active && ball.pos.z > DECK_END ? clamp(Math.hypot(ball.v.x, ball.v.z) / 10, 0, 1) : 0);
    }

    // ---------- Quilles ----------

    // Met une quille à sa place à l'écran, selon ce qu'elle fait
    posePin(pin) {
        const { figure, body } = pin;
        const { group } = figure;
        if (body.falling) {
            body.basePosition(group.position);
            group.quaternion.copy(body.q);
            // Les bras s'agitent pendant la chute
            const panic = clamp(body.v.length() / 5, 0, 1);
            figure.setArms(0.75 * panic + 0.12, Math.sin(this.time * 24 + pin.phase) * 0.35 * panic);
            return;
        }
        group.position.set(body.home.x, pin.lift, body.home.z);
        const t = this.world.time;
        const wobble = body.kick;
        group.rotation.set(
            wobble * Math.sin(t * 7.3 + pin.phase),
            Math.sin(this.time * 0.9 + pin.phase) * 0.05,
            wobble * 0.8 * Math.sin(t * 6.1 + pin.phase * 2)
        );
        if (pin.joy) {
            // L'élu saute de joie, les bras en l'air
            const { x, z, stride, turn } = this.starStep(pin);
            const jump = Math.abs(Math.sin((this.time - pin.joy) * 5));
            // En chemin, il saute plus haut, par-dessus les quilles tombées
            group.position.set(x, jump * (0.3 + 0.35 * stride) * body.scale + 0.12 * stride, z);
            group.rotation.y = Math.sin((this.time - pin.joy) * 2.5) * 0.22 + turn;
            group.rotation.z += Math.sin((this.time - pin.joy) * 5) * 0.14 * stride;
            figure.setArms(1, Math.sin(this.time * 10) * 0.12);
        } else {
            const breath = Math.sin(this.time * 1.8 + pin.phase) * 0.03;
            figure.setArms(clamp(wobble * 3.2, 0, 0.7) + breath, Math.sin(t * 7 + pin.phase) * wobble);
        }
    }

    // Où en est l'élu : position au sol, élan (0 sur place, 1 en plein trajet) et orientation
    starStep(pin) {
        const { home } = pin.body;
        if (!pin.walk) return { x: home.x, z: home.z, stride: 0, turn: 0 };
        const t = clamp((this.time - pin.walk) / STAR_WALK, 0, 1);
        const step = {
            x: lerp(home.x, STAR_SPOT.x, smooth(t)),
            z: lerp(home.z, STAR_SPOT.z, smooth(t)),
            stride: Math.sin(Math.PI * t),
            turn: 0
        };
        if (pin.exit) {
            const out = clamp((this.time - pin.exit.time) / STAR_EXIT, 0, 1);
            step.x = lerp(pin.exit.x, STAR_EXIT_X, out * out);
            step.z = pin.exit.z;
            step.stride = Math.max(step.stride, smooth(out * 3));
            step.turn = -0.7 * smooth(out * 3);
        }
        return step;
    }

    removeStar() {
        this.star?.figure.dispose();
        this.star = null;
    }

    // Met la piste en accord avec la liste : quilles créées, mises à jour ou retirées, puis
    // placées en triangle. `mix` tire de nouvelles places au hasard.
    rack(mix) {
        const keys = new Set(this.list.map(participantKey));
        this.pins.forEach((pin) => {
            if (!keys.has(pin.key)) this.removePin(pin);
        });
        this.list.forEach((participant) => {
            const key = participantKey(participant);
            const pin = this.pins.get(key);
            if (pin) {
                pin.figure.update(participant);
                return;
            }
            const figure = new PinFigure(participant, this.stage.anisotropy);
            this.stage.scene.add(figure.group);
            this.pins.set(key, {
                key, figure, body: new PinBody(), order: Math.random(),
                phase: Math.random() * Math.PI * 2, lift: 0, joy: 0, walk: 0, exit: null
            });
        });
        const pins = [...this.pins.values()];
        if (mix) pins.forEach((pin) => { pin.order = Math.random(); });
        pins.sort((a, b) => a.order - b.order);
        const { scale, spots } = rackSpots(pins.length);
        pins.forEach((pin, i) => {
            pin.body.placeAt(spots[i].x, spots[i].z, scale);
            pin.lift = 0;
            pin.joy = 0;
            pin.figure.group.scale.setScalar(scale);
            pin.figure.group.visible = true;
        });
        this.world.bodies = pins.map(pin => pin.body);
        this.pinScale = scale;
    }

    removePin(pin) {
        this.pins.delete(pin.key);
        pin.figure.dispose();
        this.world.bodies = this.world.bodies.filter(body => body !== pin.body);
    }

    resetBall() {
        this.world.ball.active = false;
        this.world.ball.pos.copy(BALL_REST);
        this.world.ball.v.set(0, 0, 0);
        this.stage.ball.quaternion.setFromEuler(new THREE.Euler(-0.12, -0.12, 0));
        this.stage.ball.visible = true;
    }

    // La boule revient en roulant à sa place, depuis derrière la caméra
    returnBall(run) {
        this.resetBall();
        const { ball } = this.stage;
        const rest = ball.quaternion.clone();
        const axis = new THREE.Vector3(1, 0, 0);
        this.animateFor(BALL_RETURN, run, (t) => {
            const z = lerp(BALL_BACK_Z, BALL_REST.z, 1 - (1 - t) * (1 - t));
            this.world.ball.pos.z = z;
            ball.quaternion.setFromAxisAngle(axis, (z - BALL_REST.z) / BALL_R).multiply(rest);
        });
    }

    // Range la machine : barre et plateau hors de vue
    hideMachine() {
        this.world.sweepZ = null;
        this.stage.sweep.visible = false;
        this.stage.plate.visible = false;
    }

    // ---------- API utilisée par Game ----------

    setParticipants(participants) {
        this.list = participants.filter(p => p.display !== false);
        const keys = new Set(this.list.map(participantKey));
        const chosenKey = this.chosen ? participantKey(this.chosen) : null;

        if (this.state === 'loading') {
            // Les quilles sont créées dès que la salle existe, pour préparer leurs têtes
            if (this.stage) this.rack(false);
            return;
        }
        if (this.state === 'searching') {
            // L'élu n'est plus à tirer (absent, supprimé) : on recommence avec la piste à jour
            if (!keys.has(chosenKey)) this.abort();
            return;
        }
        if (this.state === 'reveal') {
            // L'élu, déjà marqué comme passé, reste affiché jusqu'au clic,
            // sauf s'il est remis dans le tirage (nouveau tour, correction manuelle)
            if (keys.has(chosenKey)) this.abort();
            else if (this.tidied) this.rack(false);
            else this.listChanged = true;
            return;
        }
        if (this.state === 'returning') {
            // La machine repose les quilles : la liste à jour est prise en compte quand elle a fini
            this.listChanged = true;
            return;
        }
        if (!this.list.length) {
            this.run++;
            this.clearTimers();
            this.hideMachine();
            this.state = this.state === 'done' ? 'done' : 'empty';
            this.rack(false);
            this.refresh();
            return;
        }
        if (this.state === 'empty' || this.state === 'done') {
            this.newRack();
            return;
        }
        // Au repos (ou pendant la pose) : les quilles se resserrent ou s'écartent
        const lifted = this.state === 'racking' ? Math.max(0, ...[...this.pins.values()].map(pin => pin.lift)) : 0;
        this.rack(false);
        this.pins.forEach((pin) => { pin.lift = lifted; });
        this.refresh();
    }

    // Remet la piste au repos (relance de partie, changement de mode)
    reset() {
        if (this.state === 'loading') return;
        if (this.state === 'reveal' && this.chosen) {
            const key = participantKey(this.chosen);
            this.list = this.list.filter(p => participantKey(p) !== key);
        }
        this.abort();
    }

    dispose() {
        this.disposed = true;
        this.skipLoading?.();
        this.run++;
        this.clearTimers();
        this.stopLoop();
        this.sounds.stopAll();
        this.root.removeEventListener('click', this.onClick);
        document.removeEventListener('keydown', this.onKeyDown);
        window.removeEventListener('resize', this.onResize);
        this.pins.forEach(pin => pin.figure.dispose());
        this.pins.clear();
        this.removeStar();
        this.stage?.dispose();
        this.root.remove();
    }

    // ---------- Tirage ----------

    action() {
        if (this.state === 'loading') {
            if (this.loader?.skippable) this.skipLoading?.();
        } else if (this.state === 'idle') {
            this.search();
        } else if (this.state === 'reveal' && this.revealReady) {
            this.dismissChosen();
        } else if (this.state === 'done') {
            // Nouveau tour : le gestionnaire remet tout le monde dans la liste et nous la renvoie
            announceRoundReset();
        }
    }

    // Annule le lancer en cours et remet la piste au repos, sans animation
    abort() {
        this.run++;
        this.clearTimers();
        this.sounds.stopAll();
        this.audio?.stopSelectionMusic();
        this.audio?.stopPickSound();
        this.shot = null;
        this.chosen = null;
        this.revealReady = false;
        this.listChanged = false;
        this.tidying = null;
        this.tidied = false;
        this.removeStar();
        this.world.reset();
        this.hideMachine();
        this.hideWinner();
        this.resetBall();
        this.rack(false);
        this.view = 'idle';
        this.state = this.list.length ? 'idle' : 'empty';
        this.refresh();
    }

    // La machine pose les quilles (premier affichage, ou nouveau tour)
    async newRack() {
        const run = ++this.run;
        this.clearTimers();
        this.state = 'racking';
        this.view = 'idle';
        this.world.reset();
        this.resetBall();
        this.rack(true);
        this.refresh();
        if (!await this.lowerPins(run)) return;
        this.state = 'idle';
        this.refresh();
    }

    // Le plateau descend avec les quilles, les pose, puis remonte
    async lowerPins(run) {
        const { plate } = this.stage;
        const height = SIGN_BOTTOM + 0.6;
        const top = 2.2 * this.pinScale + 0.12;
        const place = (lift) => {
            plate.visible = lift < height;
            plate.position.y = top + lift;
        };
        this.sounds.machine(RACK_TIME);
        const lowered = await this.animateFor(RACK_TIME, run, (t) => {
            const lift = height * (1 - smooth(t));
            // Les quilles sortent de derrière le fronton
            this.pins.forEach((pin) => {
                pin.lift = lift;
                pin.figure.group.visible = lift < height * 0.98;
            });
            place(lift);
        });
        if (!lowered) return false;
        this.sounds.set();
        this.animateFor(0.6, run, t => place(height * t * t));
        return true;
    }

    // Un élu au hasard, puis la boule part
    async search() {
        if (this.state !== 'idle' || !this.pins.size) return;
        const run = ++this.run;
        this.clearTimers();
        this.hideMachine();
        const chosenPin = pick([...this.pins.values()]);
        this.chosen = chosenPin.figure.participant;
        this.state = 'searching';
        this.refresh();
        this.audio?.playSelectionMusic('bowling');
        this.world.reset();
        const duration = drawTime(this.duration);
        this.shot = this.planShot(chosenPin, duration);
        this.world.ball.active = true;
        this.view = 'follow';
        if (!await this.wait(duration, run)) return;
        // L'onglet a pu être en arrière-plan : la partie est rejouée jusqu'ici avant la révélation
        this.tick();
        this.reveal(chosenPin, run);
    }

    // Prépare le lancer : trajectoire qui évite l'élu, quilles retardataires et leur heure de chute
    planShot(chosenPin, duration) {
        const others = [...this.pins.values()].filter(pin => pin !== chosenPin);
        const scale = this.pinScale;

        // Quilles qui résistent à l'impact et tombent ensuite une à une, si la durée le permet
        const spare = duration * 0.55 - SETTLE_TIME;
        const wanted = others.length > 1 ? Math.min(LATE_MAX, Math.floor(others.length * 0.35) + 1) : 0;
        const lateCount = clamp(Math.floor(spare / LATE_GAP_MIN), 0, wanted);

        const line = this.chooseLine(chosenPin, others, lateCount, scale);
        const late = shuffle(line.missed).slice(0, lateCount);
        const gap = late.length ? clamp(spare / late.length, LATE_GAP_MIN, LATE_GAP_MAX) : 0;
        const impact = duration - (Math.min(SETTLE_TIME, duration * 0.5) + late.length * gap);

        chosenPin.body.guarded = true;
        late.forEach((pin) => { pin.body.guarded = true; });
        const falls = late.map((pin, i) => ({ pin, at: impact + LATE_FIRST + i * gap }));
        // Celles que ni la boule ni une autre quille n'aurait touchées
        others.filter(pin => !late.includes(pin)).forEach((pin) => {
            // (plus tôt si la révélation suit de près l'impact)
            const quick = Math.min(1, (duration - impact) / FALLOUT_ROOM);
            falls.push({ pin, at: impact + (0.12 + Math.random() * FALLOUT) * quick, soft: true });
        });
        falls.sort((a, b) => a.at - b.at);

        const windup = Math.min(WINDUP_MAX, impact * 0.28);
        const roll = impact - windup;
        const distance = BALL_BACK_Z - line.contactZ;
        return {
            chosenPin, late, line, impact, duration, windup, roll, distance, falls, hit: false,
            // Départ tranquille, puis la boule accélère pour arriver à bonne vitesse
            steady: clamp((6 - (HIT_SPEED * roll) / distance) / 5, 0.45, 1),
            exitSpeed: clamp(distance / roll, 6, 9),
            swings: Math.max(1, Math.round(roll / 1.4)),
            side: Math.random() < 0.5 ? -1 : 1,
            finalWobble: 0.1 + Math.random() * 0.08
        };
    }

    // Ligne droite à travers les quilles : elle évite l'élu et en renverse le plus possible,
    // en laissant assez de quilles debout pour les retardataires
    chooseLine(chosenPin, others, lateCount, scale) {
        const reach = BALL_R + PIN_R * scale;
        const target = chosenPin.body.home;
        let best = null;
        for (let i = 0; i < 260; i++) {
            const x0 = (Math.random() * 2 - 1) * BALL_MAX_X;
            const x1 = clamp(x0 + (Math.random() * 2 - 1) * 1.5, -BALL_MAX_X, BALL_MAX_X);
            const slope = (x1 - x0) / DECK_END;   // dx/dz
            const length = Math.hypot(1, slope);
            const away = home => Math.abs(home.x - (x0 + slope * home.z)) / length;
            const clearance = away(target) - reach;
            if (clearance < MARGIN && i < 250) continue;
            const hits = others.filter(pin => away(pin.body.home) < reach - 0.12);   // un vrai choc, pas un frôlement
            const missed = others.filter(pin => away(pin.body.home) >= reach + 0.05);
            const score = (hits.length ? 4 : 0) + hits.length + 1.5 * Math.min(lateCount, missed.length) + Math.random() * 1.2
                + Math.min(0, clearance - MARGIN) * 100;
            if (best && score <= best.score) continue;
            // Premier contact : la quille touchée la plus proche du joueur
            const first = hits.length ? Math.max(...hits.map(pin => pin.body.home.z)) : target.z;
            best = { score, x0, slope, missed, contactZ: first + reach * 0.8 };
        }
        return best;
    }

    // Position de la boule à l'instant t du lancer
    ballAt(shot, t, target) {
        const { line } = shot;
        const lineX = z => clamp(line.x0 + line.slope * z, -BALL_MAX_X, BALL_MAX_X);
        target.y = BALL_R;
        if (t < shot.windup) {
            // Élan : elle recule vers le joueur
            const p = smooth(t / shot.windup);
            target.x = lerp(BALL_REST.x, 0, p);
            target.z = lerp(BALL_REST.z, BALL_BACK_Z, p);
        } else if (t < shot.impact) {
            // Elle descend la piste en zigzaguant au ras des gouttières, puis prend sa ligne
            const p = (t - shot.windup) / shot.roll;
            const progress = shot.steady * p + (1 - shot.steady) * Math.pow(p, 6);
            target.z = BALL_BACK_Z - shot.distance * progress;
            const sway = shot.side * Math.sin(p * Math.PI * shot.swings) * BALL_MAX_X * 0.8 * smooth(p * 4);
            target.x = lerp(sway, lineX(target.z), smooth((p - 0.55) / 0.45));
        } else {
            // Elle traverse les quilles et tombe dans la fosse
            target.z = line.contactZ - (t - shot.impact) * shot.exitSpeed;
            target.x = lineX(target.z);
            if (target.z < DECK_END) {
                const fall = (DECK_END - target.z) / shot.exitSpeed;
                target.y = Math.max(BALL_R - 1.5, BALL_R - 9 * fall * fall);
                target.z = Math.max(target.z, DECK_END - 1.5);
            }
        }
        return target;
    }

    // Un pas de la simulation : boule, chutes programmées, vacillement
    stepShot(time, dt) {
        const { shot } = this;
        const { ball } = this.world;
        if (!shot) return;
        if (ball.active) {
            const from = this.ballFrom || (this.ballFrom = new THREE.Vector3());
            from.copy(ball.pos);
            this.ballAt(shot, time, ball.pos);
            ball.v.copy(ball.pos).sub(from).divideScalar(dt);
            const speed = Math.hypot(ball.v.x, ball.v.z);
            if (speed > 0.01) {
                const axis = new THREE.Vector3(ball.v.z / speed, 0, -ball.v.x / speed);
                this.stage.ball.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, (speed * dt) / BALL_R));
            }
            if (time > shot.impact + 2.2) {
                ball.active = false;
                this.stage.ball.visible = false;
            }
        }
        if (time < shot.impact) return;

        if (!shot.hit) {
            shot.hit = true;
            this.view = 'impact';
            // La piste tremble : les quilles qui résistent se mettent à vaciller
            [shot.chosenPin, ...shot.late].forEach((pin) => { pin.body.kick = Math.max(pin.body.kick, 0.09); });
        }
        while (shot.falls.length && shot.falls[0].at <= time) {
            const { pin, soft } = shot.falls.shift();
            if (!pin.body.falling) this.dropPin(pin, shot, soft);
        }
        // Le vacillement de l'élu s'éteint juste avant la révélation ; les autres le gardent
        const left = shot.duration - time;
        shot.late.forEach((pin) => {
            if (!pin.body.falling) pin.body.kick = Math.max(0.07, pin.body.kick * Math.exp(-0.7 * dt));
        });
        const { body } = shot.chosenPin;
        const floor = shot.finalWobble * smooth(left / 0.9);
        body.kick = left > 0.9
            ? Math.max(floor, body.kick * Math.exp(-0.9 * dt))
            : Math.min(body.kick, 0.3 * smooth(left / 0.9));
    }

    // Une quille perd l'équilibre, à l'opposé de l'élu
    dropPin(pin, shot, soft) {
        const { home } = pin.body;
        const target = shot.chosenPin.body.home;
        let dx = home.x - target.x;
        let dz = home.z - target.z;
        const length = Math.hypot(dx, dz) || 1;
        dx = dx / length + (Math.random() - 0.5) * 0.7;
        dz = dz / length + (Math.random() - 0.5) * 0.7;
        pin.body.topple(dx, dz, pin.figure.group.quaternion, soft ? 2.6 : 1.9);
        // L'élu a eu chaud
        if (!soft) shot.chosenPin.body.kick = Math.max(shot.chosenPin.body.kick, 0.2);
        this.sounds.clack(0.4);
    }

    onHit(strength, byBall) {
        if (byBall && this.shot && !this.shot.crashed) {
            this.shot.crashed = true;
            this.sounds.crash();
        } else {
            this.sounds.clack(strength);
        }
    }

    // Révélation : gros plan sur la dernière quille debout, qui s'avance pendant le rangement
    async reveal(pin, run) {
        this.state = 'reveal';
        this.revealReady = false;
        this.shot = null;
        // Sécurité : seul l'élu est debout
        this.pins.forEach((other) => {
            if (other !== pin && !other.body.falling) {
                other.body.topple(other.body.home.x - pin.body.home.x, other.body.home.z - pin.body.home.z, null, 3);
            }
        });
        pin.body.kick = 0;
        pin.joy = this.time;
        this.revealed = pin;
        this.view = 'reveal';
        announcePick(this.chosen.id);
        this.audio?.stopSelectionMusic();
        this.audio?.playPickSound('bowling');
        this.sounds.win();
        this.winnerName.textContent = this.chosen.name;
        this.winner.classList.add('visible');
        this.stage.setSign(this.chosen.name);
        this.confetti();
        this.refresh();
        this.tidied = false;
        this.tidying = this.tidyLane(pin, run);
        if (!await this.wait(0.8, run)) return;
        this.revealReady = true;
        this.refresh();
    }

    confetti() {
        if (typeof window.confetti !== 'function') return;
        [0.12, 0.88].forEach(x => window.confetti({
            particleCount: 60,
            angle: x < 0.5 ? 60 : 120,
            spread: 60,
            startVelocity: 48,
            origin: { x, y: 0.85 },
            colors: ['#c4302b', '#2a9d94', '#ffd166', '#fdf1d3'],
            disableForReducedMotion: true
        }));
    }

    hideWinner() {
        this.winner.classList.remove('visible');
        this.revealed = null;
        if (this.stage.signText !== this.title) this.stage.setSign(this.title);
    }

    // Pendant la révélation : l'élu quitte la piste en dansant, la barre la balaie, puis la machine
    // repose les quilles restantes. Renvoie false si le lancer a été annulé entre-temps.
    async tidyLane(pin, run) {
        if (!await this.wait(STAR_JOY, run)) return false;
        this.pins.delete(pin.key);
        this.world.bodies = this.world.bodies.filter(body => body !== pin.body);
        this.star = pin;
        pin.walk = this.time;
        if (!await this.wait(STAR_CLEAR, run)) return false;
        if (this.pins.size && !await this.sweepLane(run)) return false;

        this.returnBall(run);
        // La liste a pu changer entre-temps ; après le clic, l'élu peut même y avoir été remis
        this.list = this.list.filter(p => participantKey(p) !== pin.key || this.state === 'returning');
        this.listChanged = false;
        this.rack(true);
        if (this.list.length) {
            if (!await this.lowerPins(run)) return false;
            // Le plateau finit de remonter
            if (!await this.wait(0.45, run)) return false;
            if (this.listChanged) this.rack(false);
            this.listChanged = false;
        }
        this.tidied = true;
        return true;
    }

    // Clic après la révélation : l'élu file sur le côté et la boule repart aussitôt
    // (ou dès que la machine a fini, si le clic arrive plus tôt)
    async dismissChosen() {
        const { run, star } = this;
        const key = participantKey(this.chosen);
        this.audio?.stopPickSound();
        this.list = this.list.filter(p => participantKey(p) !== key);
        this.hideWinner();
        this.chosen = null;
        this.revealReady = false;
        this.state = 'returning';
        this.view = 'idle';
        this.refresh();
        if (star) {
            const { x, z } = this.starStep(star);
            star.exit = { time: this.time, x, z };
        }

        if (!await this.tidying || run !== this.run) return;
        if (!this.list.length) {
            this.state = 'done';
            this.refresh();
            return;
        }
        this.state = 'idle';
        this.search();
    }

    // La barre descend devant les quilles tombées et les pousse dans la fosse
    async sweepLane(run) {
        const { sweep } = this.stage;
        const start = 1.6;
        sweep.visible = true;
        this.sounds.machine(SWEEP_TIME + 0.25);
        const down = await this.animateFor(0.25, run, (t) => {
            sweep.position.set(0, 2.6 * (1 - smooth(t)), start);
        });
        if (!down) return false;
        const swept = await this.animateFor(SWEEP_TIME, run, (t) => {
            sweep.position.z = lerp(start, DECK_END - 0.2, t);
            this.world.sweepZ = sweep.position.z;
        });
        if (!swept) return false;
        this.hideMachine();
        return true;
    }

    // ---------- Caméra ----------

    // Rapproche la caméra de son cadrage ; `ease` = 1 pour s'y placer aussitôt
    placeCamera(ease) {
        const { camera, look, pullBack } = this.stage;
        const eye = this.eye || (this.eye = new THREE.Vector3());
        const aim = this.aim || (this.aim = new THREE.Vector3());
        const { ball } = this.world;
        if (this.view === 'follow') {
            // Derrière la boule, sans s'approcher trop des quilles
            aim.set(ball.pos.x * 0.25, 0.9, -0.2);
            eye.set(ball.pos.x * 0.45, 3.2 + Math.max(0, ball.pos.z) * 0.06, Math.max(ball.pos.z + 7.4, 8));
        } else if (this.view === 'impact') {
            // Resserre sur les quilles encore debout
            let x = 0, z = 0, count = 0, spread = 0;
            this.pins.forEach(({ body }) => {
                if (body.falling) return;
                x += body.home.x;
                z += body.home.z;
                count++;
            });
            if (count) {
                x /= count;
                z /= count;
                this.pins.forEach(({ body }) => {
                    if (!body.falling) spread = Math.max(spread, Math.hypot(body.home.x - x, body.home.z - z));
                });
            }
            aim.set(x * 0.8, 1, z * 0.8);
            eye.set(x * 0.6, 3.1, z * 0.8 + 6.2 + Math.min(2, spread * 0.8));
        } else if (this.view === 'reveal' && this.revealed) {
            // L'élu, que l'on suit quand il s'avance
            const { scale } = this.revealed.body;
            const { x, z, stride } = this.starStep(this.revealed);
            aim.set(x, (0.78 + 0.35 * stride) * scale, z);
            // Un peu de recul en chemin : il saute plus haut, et la caméra a un temps de retard
            eye.set(x * 0.85, 1.6 * scale + 0.1, z + 5.5 * scale + 2.4 * stride);
        } else {
            aim.set(0, 1.5, 0);
            eye.set(0, 4.9, 10.4);
        }
        // Écran étroit : on recule dans l'axe du regard
        const pull = this.view === 'reveal' ? Math.max(1, pullBack * 0.7) : pullBack;
        eye.sub(aim).multiplyScalar(pull).add(aim);
        eye.y = Math.min(eye.y, 7);
        camera.position.lerp(eye, ease);
        look.lerp(aim, ease);
    }

    // ---------- Textes ----------

    refresh() {
        const n = this.list.length;
        let hint = '';
        if (this.state === 'idle') {
            hint = `${n} quille${n > 1 ? 's' : ''} sur la piste · Cliquez pour lancer la boule`;
        } else if (this.state === 'reveal' && this.revealReady) {
            hint = 'Cliquez pour continuer';
        } else if (this.state === 'done') {
            hint = 'Cliquez pour un nouveau tour';
        }
        this.hint.textContent = hint;
        this.hint.classList.toggle('visible', !!hint);

        let message = null;
        if (this.state === 'empty') {
            message = ['La piste est vide', 'Ajoutez des participants pour installer les quilles.'];
        } else if (this.state === 'done') {
            message = ['Tout le monde est passé !', '🎳'];
        }
        if (message) {
            this.message.replaceChildren(el('strong', '', message[0]), el('span', '', message[1]));
        }
        this.message.classList.toggle('visible', !!message);
        this.root.classList.toggle('is-clickable', ['idle', 'done'].includes(this.state) || (this.state === 'reveal' && this.revealReady));
    }
}

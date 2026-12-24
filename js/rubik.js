// Sélecteur « Rubik's cube » : un cube 3x3 en 3D dont chaque face est la photo d'un participant,
// découpée en 9 carrés. Le cube est toujours mélangé ; au clic il tourne tout seul jusqu'à ce
// qu'une seule face soit reconstituée, celle de l'élu (tiré au sort parmi les visages du cube),
// puis se tourne vers l'écran. Le reste du cube reste mélangé.
// Avec plus de 6 participants, 6 d'entre eux (au hasard) sont sur le cube à chaque tirage ;
// avec moins de 6, les faces restantes gardent les couleurs classiques du Rubik's cube.
// Rendu avec Three.js (global THREE, chargé dans index.html), sur son propre canvas.

import { announcePick, announceRoundReset } from './participants.js';
import { panelElement } from './configWindow.js';
import { drawTime } from './express.js';
import { formatSeconds } from './ovniSettings.js';
import { randomMoves, inverseMoves, keepFaceScramble } from './rubikMoves.js';
import {
    loadSolveDuration, saveSolveDuration, loadRubikSound, saveRubikSound,
    SOLVE_DURATION_MIN, SOLVE_DURATION_MAX, SOLVE_DURATION_STEP
} from './rubikSettings.js';

// Couleurs des faces sans photo et des cadres, attribuées d'après l'identifiant du participant
const PALETTE = ['#ff6b6b', '#ff922b', '#fcc419', '#51cf66', '#22b8cf', '#4c6ef5', '#9775fa', '#f06595'];
// Faces sans participant : couleurs classiques (blanc, rouge, vert, orange, jaune, bleu)
const CLASSIC = ['#f8f9fa', '#e03131', '#2f9e44', '#f76707', '#fcc419', '#1971c2'];

// Les 6 faces : normale n, et vecteurs « droite » r et « haut » u vus de l'extérieur (r × u = n)
const FACES = [
    { n: [0, 0, 1], r: [1, 0, 0], u: [0, 1, 0] },   // devant
    { n: [1, 0, 0], r: [0, 0, -1], u: [0, 1, 0] },  // droite
    { n: [0, 0, -1], r: [-1, 0, 0], u: [0, 1, 0] }, // derrière
    { n: [-1, 0, 0], r: [0, 0, 1], u: [0, 1, 0] },  // gauche
    { n: [0, 1, 0], r: [1, 0, 0], u: [0, 0, -1] },  // dessus
    { n: [0, -1, 0], r: [1, 0, 0], u: [0, 0, 1] }   // dessous
];

const TEXTURE_SIZE = 512;
const STICKER_SIZE = 0.88;   // taille d'une vignette dans sa case (case = 1)
const STICKER_RADIUS = 0.1;
const BODY_SIZE = 0.97;
const MOVES_PER_SECOND = 3.2; // nombre de mouvements de la résolution, par seconde de durée
const TURN_TIME = 1.1;        // s, le cube se tourne vers la face de l'élu

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const pick = (array) => array[Math.floor(Math.random() * array.length)];
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutBack = (t) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);

function shuffle(array) {
    const copy = array.slice();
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

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// Chargement des photos (partagé entre les faces)
const imageCache = new Map();
function loadImage(url) {
    if (!imageCache.has(url)) {
        imageCache.set(url, new Promise((resolve) => {
            const img = new Image();
            if (!url.startsWith('data:')) img.crossOrigin = 'anonymous';
            img.onload = () => resolve(img);
            img.onerror = () => resolve(null);
            img.src = url;
        }));
    }
    return imageCache.get(url);
}

// ---------- Bruitages ----------

// Clac d'une face qui tourne, synthétisé (bruit filtré très court)
class RubikSounds {
    constructor(isMuted) {
        this.isMuted = isMuted;
        this.enabled = loadRubikSound();
        this.ctx = null;
    }

    setEnabled(enabled) {
        this.enabled = enabled;
        saveRubikSound(enabled);
    }

    unlock() {
        if (this.ctx) {
            if (this.ctx.state === 'suspended') this.ctx.resume();
            return;
        }
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        this.ctx = new Ctx();
        const length = Math.floor(this.ctx.sampleRate * 0.05);
        this.noise = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
        const data = this.noise.getChannelData(0);
        for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 3);
    }

    click(strength = 1) {
        if (!this.enabled || !this.ctx || this.isMuted()) return;
        const ctx = this.ctx;
        const source = ctx.createBufferSource();
        source.buffer = this.noise;
        source.playbackRate.value = 0.8 + Math.random() * 0.5;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 1800 + Math.random() * 900;
        filter.Q.value = 1.4;
        const gain = ctx.createGain();
        gain.gain.value = 0.35 * strength;
        source.connect(filter).connect(gain).connect(ctx.destination);
        source.start();
    }

    // Petit « tadam » quand la face de l'élu est reconstituée
    solved() {
        if (!this.enabled || !this.ctx || this.isMuted()) return;
        const ctx = this.ctx;
        const now = ctx.currentTime;
        [659.25, 830.61, 987.77, 1318.5].forEach((freq, i) => {
            const osc = ctx.createOscillator();
            osc.type = 'triangle';
            osc.frequency.value = freq;
            const gain = ctx.createGain();
            const start = now + i * 0.07;
            gain.gain.setValueAtTime(0, start);
            gain.gain.linearRampToValueAtTime(0.16, start + 0.01);
            gain.gain.exponentialRampToValueAtTime(0.001, start + 0.5);
            osc.connect(gain).connect(ctx.destination);
            osc.start(start);
            osc.stop(start + 0.55);
        });
    }
}

// ---------- Sélecteur ----------

export class RubikPicker {
    constructor(container, audioManager = null) {
        this.container = container;
        this.audio = audioManager;
        this.sounds = new RubikSounds(() => !!audioManager?.isMuted);
        this.duration = loadSolveDuration();
        this.list = [];          // participants à passer
        this.state = 'empty';    // empty | mixing (apparition) | idle | solving | reveal | done
        this.chosen = null;      // participant tiré
        this.chosenFace = -1;
        this.revealReady = false;
        this.run = 0;            // incrémenté à chaque annulation : les étapes en cours s'arrêtent
        this.history = [];       // mouvements du mélange affiché, que le tirage défait
        this.targetFace = -1;    // face qui sera reconstituée : celle de l'élu, tirée au mélange
        this.anim = null;        // suite de mouvements animée en cours
        this.tweens = [];
        this.spin = -0.7;        // rotation du cube sur lui-même (présentation)
        this.spinSpeed = 0.35;
        this.time = 0;
        this.presentation = 'spin'; // spin | turn | front
        this.zoom = 1;              // distance de la caméra, relative à celle qui cadre le cube
        this.lift = 0;              // le cube monte pendant la révélation, pour laisser la place au prénom
        this.frame = null;

        this.buildDom();
        this.buildThree();
        this.buildCube();
        this.bindEvents();
        this.bindSettings();
        this.resize();
        this.refresh();
        this.start();
    }

    // ---------- Structure ----------

    buildDom() {
        this.root = el('div', 'rubik-picker');
        this.root.innerHTML = `
            <div class="rk-glow"></div>
            <div class="rk-floor"></div>
            <div class="rk-flash"></div>
            <div class="rk-message"></div>
            <div class="rk-reveal" role="status" aria-live="polite"></div>
            <div class="rk-hint"></div>`;
        this.glow = this.root.querySelector('.rk-glow');
        this.flashEl = this.root.querySelector('.rk-flash');
        this.message = this.root.querySelector('.rk-message');
        this.reveal = this.root.querySelector('.rk-reveal');
        this.hint = this.root.querySelector('.rk-hint');
        this.container.appendChild(this.root);
    }

    buildThree() {
        this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        this.renderer.setClearColor(0x000000, 0);
        this.renderer.domElement.className = 'rk-canvas';
        this.root.insertBefore(this.renderer.domElement, this.flashEl);

        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
        this.camera.position.set(0, 0, 14);

        this.scene.add(new THREE.AmbientLight(0xffffff, 0.62));
        const key = new THREE.DirectionalLight(0xffffff, 0.7);
        key.position.set(4, 7, 9);
        this.scene.add(key);
        const fill = new THREE.DirectionalLight(0xbfd4ff, 0.28);
        fill.position.set(-7, -3, 5);
        this.scene.add(fill);
    }

    buildCube() {
        // Le cube (orientation de présentation) contient les 26 petits cubes et le pivot des rotations
        this.cube = new THREE.Group();
        this.scene.add(this.cube);
        this.pivot = new THREE.Group();
        this.cube.add(this.pivot);

        const anisotropy = this.renderer.capabilities.getMaxAnisotropy();
        this.faces = FACES.map((face, index) => {
            const canvas = document.createElement('canvas');
            canvas.width = canvas.height = TEXTURE_SIZE;
            const texture = new THREE.CanvasTexture(canvas);
            if ('colorSpace' in texture) texture.colorSpace = THREE.SRGBColorSpace;
            else texture.encoding = THREE.sRGBEncoding;
            texture.anisotropy = anisotropy;
            const material = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.42, metalness: 0 });
            const basis = new THREE.Matrix4().makeBasis(
                new THREE.Vector3(...face.r), new THREE.Vector3(...face.u), new THREE.Vector3(...face.n)
            );
            // Orientation du cube qui amène cette face devant la caméra, à l'endroit
            const front = new THREE.Quaternion().setFromRotationMatrix(basis).invert();
            return { ...face, index, canvas, texture, material, basis, front, participant: null, drawn: null };
        });

        const bodyGeometry = new THREE.BoxGeometry(BODY_SIZE, BODY_SIZE, BODY_SIZE);
        const bodyMaterial = new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.55, metalness: 0.1 });
        this.disposables = [bodyGeometry, bodyMaterial];
        this.cubies = [];
        for (let x = -1; x <= 1; x++) {
            for (let y = -1; y <= 1; y++) {
                for (let z = -1; z <= 1; z++) {
                    if (!x && !y && !z) continue;
                    const cubie = new THREE.Group();
                    cubie.userData.home = new THREE.Vector3(x, y, z);
                    cubie.add(new THREE.Mesh(bodyGeometry, bodyMaterial));
                    this.faces.forEach((face) => {
                        if (dot([x, y, z], face.n) !== 1) return;
                        const geometry = this.stickerGeometry(dot([x, y, z], face.r), dot([x, y, z], face.u));
                        this.disposables.push(geometry);
                        const sticker = new THREE.Mesh(geometry, face.material);
                        sticker.quaternion.setFromRotationMatrix(face.basis);
                        sticker.position.set(...face.n).multiplyScalar(BODY_SIZE / 2 + 0.004);
                        cubie.add(sticker);
                    });
                    this.cube.add(cubie);
                    this.cubies.push(cubie);
                }
            }
        }
        this.resetCubies();
        this.cube.scale.setScalar(0.001);
        this.cube.visible = false;
    }

    // Vignette arrondie qui affiche sa case (col, row ∈ {-1, 0, 1}) de la photo de la face
    stickerGeometry(col, row) {
        const h = STICKER_SIZE / 2;
        const r = STICKER_RADIUS;
        const shape = new THREE.Shape();
        shape.moveTo(-h + r, -h);
        shape.lineTo(h - r, -h);
        shape.quadraticCurveTo(h, -h, h, -h + r);
        shape.lineTo(h, h - r);
        shape.quadraticCurveTo(h, h, h - r, h);
        shape.lineTo(-h + r, h);
        shape.quadraticCurveTo(-h, h, -h, h - r);
        shape.lineTo(-h, -h + r);
        shape.quadraticCurveTo(-h, -h, -h + r, -h);
        const geometry = new THREE.ShapeGeometry(shape, 5);
        const position = geometry.attributes.position;
        const uv = geometry.attributes.uv;
        for (let i = 0; i < position.count; i++) {
            uv.setXY(i, (col + 1.5 + position.getX(i)) / 3, (row + 1.5 + position.getY(i)) / 3);
        }
        uv.needsUpdate = true;
        return geometry;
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
        this.onResize = () => this.resize();
        // Le nombre de mouvements du mélange dépend de la durée du tirage
        this.onExpress = () => { if (this.state === 'idle' && this.isVisible()) this.scramble(); };
        this.root.addEventListener('click', this.onClick);
        document.addEventListener('keydown', this.onKeyDown);
        window.addEventListener('expressChanged', this.onExpress);
        window.addEventListener('resize', this.onResize);
    }

    // Réglages du mode (durée, bruitages) dans le panneau de configuration
    bindSettings() {
        const input = panelElement('rubik-duration');
        const output = panelElement('rubik-duration-value');
        if (input) {
            input.min = String(SOLVE_DURATION_MIN);
            input.max = String(SOLVE_DURATION_MAX);
            input.step = String(SOLVE_DURATION_STEP);
            input.value = String(this.duration);
            if (output) output.textContent = formatSeconds(this.duration);
            input.addEventListener('input', () => {
                this.duration = Number(input.value);
                saveSolveDuration(this.duration);
                if (output) output.textContent = formatSeconds(this.duration);
            });
            // Le nombre de mouvements suit la durée : le cube au repos est re-mélangé en conséquence
            input.addEventListener('change', () => {
                if (this.state === 'idle') this.scramble();
            });
        }

        const soundInput = panelElement('rubik-sound-input');
        if (soundInput) {
            soundInput.checked = this.sounds.enabled;
            soundInput.addEventListener('change', () => this.sounds.setEnabled(soundInput.checked));
        }
    }

    show() {
        this.root.style.display = '';
        this.resize();
        this.refresh();
        this.start();
    }

    // Quitter le mode interrompt le tirage en cours
    hide() {
        this.reset();
        this.root.style.display = 'none';
        this.stop();
    }

    isVisible() {
        return this.root.style.display !== 'none';
    }

    // ---------- Boucle de rendu ----------

    start() {
        if (this.frame !== null) return;
        this.last = performance.now();
        const loop = (now) => {
            this.frame = requestAnimationFrame(loop);
            const dt = Math.min((now - this.last) / 1000, 0.05);
            this.last = now;
            this.update(dt);
            this.renderer.render(this.scene, this.camera);
        };
        this.frame = requestAnimationFrame(loop);
    }

    stop() {
        if (this.frame !== null) cancelAnimationFrame(this.frame);
        this.frame = null;
    }

    resize() {
        const w = window.innerWidth;
        const h = window.innerHeight;
        this.renderer.setSize(w, h);
        this.camera.aspect = w / h;
        // Le cube (sphère de rayon ~2,6) occupe ~70 % du plus petit côté de l'écran
        const vHalf = THREE.MathUtils.degToRad(this.camera.fov / 2);
        const hHalf = Math.atan(Math.tan(vHalf) * this.camera.aspect);
        this.fitDistance = 2.6 / Math.tan(Math.min(vHalf, hHalf)) / 0.7;
        this.camera.position.z = this.fitDistance * (this.zoom ?? 1);
        this.camera.updateProjectionMatrix();
    }

    update(dt) {
        this.time += dt;
        this.updateTweens(dt);
        this.updateMoves(dt);

        if (this.presentation === 'spin') {
            this.spin += dt * this.spinSpeed;
            const tilt = 0.45 + Math.sin(this.time * 0.6) * 0.07;
            this.cube.rotation.set(tilt, this.spin, Math.sin(this.time * 0.43) * 0.05, 'XYZ');
        }
        // L'élu flotte doucement face à l'écran
        const float = this.presentation === 'front' ? Math.sin(this.time * 1.6) * 0.06 : 0;
        this.cube.position.y = this.lift + float;
    }

    // Animation générique : fn(t) avec t de 0 à 1 ; renvoie une promesse (false si annulée)
    tween(duration, fn) {
        return new Promise((resolve) => {
            this.tweens.push({ duration, elapsed: 0, fn, resolve });
            fn(0);
        });
    }

    updateTweens(dt) {
        if (!this.tweens.length) return;
        this.tweens = this.tweens.filter((tw) => {
            tw.elapsed += dt;
            const t = clamp(tw.elapsed / tw.duration, 0, 1);
            tw.fn(t);
            if (t >= 1) tw.resolve(true);
            return t < 1;
        });
    }

    clearTweens() {
        this.tweens.forEach(tw => tw.resolve(false));
        this.tweens = [];
    }

    // ---------- Mouvements du cube ----------

    // Remet chaque petit cube à sa place, cube résolu
    resetCubies() {
        this.cubies.forEach((cubie) => {
            this.cube.attach(cubie);
            cubie.position.copy(cubie.userData.home);
            cubie.quaternion.identity();
            cubie.scale.setScalar(1);
        });
        this.pivot.rotation.set(0, 0, 0);
        this.history = [];
    }

    layerCubies(move) {
        return this.cubies.filter(c => Math.round(c.position[move.axis]) === move.layer);
    }

    // Recale un petit cube sur la grille après une rotation (sans dérive des arrondis)
    snap(cubie) {
        cubie.position.set(Math.round(cubie.position.x), Math.round(cubie.position.y), Math.round(cubie.position.z));
        const m = new THREE.Matrix4().makeRotationFromQuaternion(cubie.quaternion);
        [0, 1, 2, 4, 5, 6, 8, 9, 10].forEach((i) => { m.elements[i] = Math.round(m.elements[i]); });
        cubie.quaternion.setFromRotationMatrix(m);
        cubie.scale.setScalar(1);
    }

    applyMove(move) {
        const axis = new THREE.Vector3(move.axis === 'x' ? 1 : 0, move.axis === 'y' ? 1 : 0, move.axis === 'z' ? 1 : 0);
        const q = new THREE.Quaternion().setFromAxisAngle(axis, move.dir * Math.PI / 2);
        this.layerCubies(move).forEach((cubie) => {
            cubie.position.applyQuaternion(q);
            cubie.quaternion.premultiply(q);
            this.snap(cubie);
        });
    }

    // Joue une suite de mouvements, chacun avec sa durée (s) ; promesse : false si annulée
    playMoves(moves, durations) {
        this.cancelMoves();
        if (!moves.length) return Promise.resolve(true);
        return new Promise((resolve) => {
            this.anim = { moves, durations, index: 0, elapsed: 0, layer: null, resolve };
        });
    }

    updateMoves(dt) {
        const anim = this.anim;
        if (!anim) return;
        anim.elapsed += dt;
        while (this.anim === anim) {
            const move = anim.moves[anim.index];
            const duration = anim.durations[anim.index];
            if (!anim.layer) {
                anim.layer = this.layerCubies(move);
                this.pivot.rotation.set(0, 0, 0);
                anim.layer.forEach(c => this.pivot.attach(c));
            }
            const t = clamp(anim.elapsed / duration, 0, 1);
            this.pivot.rotation[move.axis] = move.dir * Math.PI / 2 * easeInOut(t);
            if (t < 1) break;

            this.endMove(anim);
            this.sounds.click(duration < 0.1 ? 0.5 : 1);
            anim.elapsed -= duration;
            anim.index++;
            if (anim.index >= anim.moves.length) {
                this.anim = null;
                anim.resolve(true);
            }
        }
    }

    endMove(anim) {
        const move = anim.moves[anim.index];
        this.pivot.rotation[move.axis] = move.dir * Math.PI / 2;
        this.pivot.updateMatrixWorld(true);
        anim.layer.forEach((cubie) => {
            this.cube.attach(cubie);
            this.snap(cubie);
        });
        this.pivot.rotation.set(0, 0, 0);
        anim.layer = null;
    }

    // Arrête la suite en cours (le mouvement entamé est terminé net)
    cancelMoves() {
        const anim = this.anim;
        if (!anim) return;
        if (anim.layer) this.endMove(anim);
        this.anim = null;
        anim.resolve(false);
    }

    // Nombre de mouvements du mélange : la résolution les rejoue à l'envers pendant la durée réglée
    moveCount() {
        return clamp(Math.round(drawTime(this.duration) * MOVES_PER_SECOND), 10, 70);
    }

    // Mélange le cube. La face de l'élu est tirée dès maintenant parmi les visages du cube :
    // le cube est d'abord amené dans un état où seule cette face est reconstituée (le reste est
    // mélangé), puis mélangé par des mouvements au hasard que le tirage défera.
    scramble() {
        this.cancelMoves();
        this.resetCubies();
        const candidates = this.faces.filter(face => face.participant);
        this.targetFace = candidates.length ? pick(candidates).index : -1;
        const base = this.targetFace >= 0 ? keepFaceScramble(this.faces[this.targetFace].n) : randomMoves(40);
        base.forEach(m => this.applyMove(m));
        this.history = randomMoves(this.moveCount());
        this.history.forEach(m => this.applyMove(m));
    }

    // ---------- Faces ----------

    // Répartit les participants sur les faces. keep : garde ceux déjà affichés s'ils restent à passer
    assignFaces(keep) {
        const byKey = new Map(this.list.map(p => [participantKey(p), p]));
        const slots = this.faces.map(face => (keep && face.participant ? byKey.get(participantKey(face.participant)) || null : null));
        const shown = new Set(slots.filter(Boolean).map(participantKey));
        const others = shuffle(this.list.filter(p => !shown.has(participantKey(p))));
        shuffle(this.faces.map((_, i) => i)).forEach((i) => {
            if (!slots[i] && others.length) slots[i] = others.pop();
        });
        this.faces.forEach((face, i) => {
            face.participant = slots[i];
            this.drawFace(face);
        });
    }

    drawFace(face) {
        const participant = face.participant;
        const photo = participant && hasPhoto(participant.faceUrl) ? participant.faceUrl : null;
        const signature = participant ? `${participantKey(participant)}|${participant.name}|${photo}` : `classic${face.index}`;
        if (face.drawn === signature) return;
        face.drawn = signature;
        this.paintFace(face, participant, null);
        if (photo) {
            loadImage(photo).then((img) => {
                if (img && face.drawn === signature) this.paintFace(face, participant, img);
            });
        }
    }

    paintFace(face, participant, img) {
        const S = TEXTURE_SIZE;
        const ctx = face.canvas.getContext('2d');
        ctx.clearRect(0, 0, S, S);

        if (!participant) {
            // Couleur classique, avec un léger reflet
            ctx.fillStyle = CLASSIC[face.index];
            ctx.fillRect(0, 0, S, S);
            const sheen = ctx.createLinearGradient(0, 0, S, S);
            sheen.addColorStop(0, 'rgba(255,255,255,.22)');
            sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
            sheen.addColorStop(1, 'rgba(0,0,0,.12)');
            ctx.fillStyle = sheen;
            ctx.fillRect(0, 0, S, S);
            face.texture.needsUpdate = true;
            return;
        }

        const color = PALETTE[hash(participantKey(participant)) % PALETTE.length];
        let drewPhoto = false;
        if (img) {
            const scale = Math.max(S / img.width, S / img.height);
            const w = img.width * scale;
            const h = img.height * scale;
            ctx.drawImage(img, (S - w) / 2, (S - h) / 2, w, h);
            drewPhoto = true;
            try {
                // Une photo d'un autre site sans autorisation CORS ne peut pas aller dans WebGL
                ctx.getImageData(0, 0, 1, 1);
            } catch (_) {
                ctx.clearRect(0, 0, S, S);
                drewPhoto = false;
            }
        }
        if (!drewPhoto) {
            const bg = ctx.createRadialGradient(S * 0.35, S * 0.3, S * 0.05, S / 2, S / 2, S * 0.75);
            bg.addColorStop(0, '#ffffff55');
            bg.addColorStop(0.01, color);
            bg.addColorStop(1, shade(color, -0.35));
            ctx.fillStyle = bg;
            ctx.fillRect(0, 0, S, S);
            ctx.fillStyle = 'rgba(255,255,255,.95)';
            ctx.font = `800 ${S * 0.36}px Inter, "Segoe UI", Arial, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(initials(participant.name), S / 2, S * 0.44);
        }

        // Bandeau du prénom, en bas de la face
        const band = ctx.createLinearGradient(0, S * 0.72, 0, S);
        band.addColorStop(0, 'rgba(0,0,0,0)');
        band.addColorStop(1, 'rgba(0,0,0,.6)');
        ctx.fillStyle = band;
        ctx.fillRect(0, S * 0.72, S, S * 0.28);
        let size = S * 0.1;
        ctx.font = `800 ${size}px Inter, "Segoe UI", Arial, sans-serif`;
        const width = ctx.measureText(participant.name).width;
        if (width > S * 0.86) {
            size *= (S * 0.86) / width;
            ctx.font = `800 ${size}px Inter, "Segoe UI", Arial, sans-serif`;
        }
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = '#fff';
        ctx.shadowColor = 'rgba(0,0,0,.5)';
        ctx.shadowBlur = 8;
        ctx.fillText(participant.name, S / 2, S * 0.93);
        ctx.shadowBlur = 0;
        // Liseré à la couleur du participant
        ctx.strokeStyle = color;
        ctx.lineWidth = S * 0.02;
        ctx.strokeRect(S * 0.01, S * 0.01, S * 0.98, S * 0.98);
        face.texture.needsUpdate = true;
    }

    // ---------- API utilisée par Game ----------

    setParticipants(participants) {
        this.list = participants.filter(p => p.display !== false);
        const keys = new Set(this.list.map(participantKey));
        const chosenKey = this.chosen ? participantKey(this.chosen) : null;

        if (this.state === 'solving') {
            // L'élu n'est plus à tirer (absent, supprimé) : on recommence avec un nouveau cube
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
            // Plus personne : un mélange en cours s'arrête
            this.run++;
            this.clearTweens();
            this.cancelMoves();
            this.state = this.state === 'done' ? 'done' : 'empty';
            this.hideCube();
            this.refresh();
            return;
        }
        if (this.state === 'empty' || this.state === 'done') {
            this.newCube(false);
            return;
        }
        // Au repos : seules les faces concernées changent. Si la face qui sera reconstituée
        // n'a plus de participant, le cube est re-mélangé pour en viser une autre.
        this.assignFaces(true);
        if (!this.faces[this.targetFace]?.participant) this.scramble();
        this.refresh();
    }

    // Remet le cube au repos (relance de partie, changement de mode)
    reset() {
        if (this.state === 'reveal' && this.chosen) {
            const key = participantKey(this.chosen);
            this.list = this.list.filter(p => participantKey(p) !== key);
        }
        this.abort();
    }

    dispose() {
        this.stop();
        this.clearTweens();
        this.cancelMoves();
        this.root.removeEventListener('click', this.onClick);
        document.removeEventListener('keydown', this.onKeyDown);
        window.removeEventListener('expressChanged', this.onExpress);
        window.removeEventListener('resize', this.onResize);
        this.faces.forEach((face) => {
            face.texture.dispose();
            face.material.dispose();
        });
        this.disposables.forEach(item => item.dispose());
        this.renderer.dispose();
        this.root.remove();
    }

    // ---------- Tirage ----------

    action() {
        if (this.state === 'idle') {
            this.solve();
        } else if (this.state === 'reveal' && this.revealReady) {
            this.dismissChosen();
        } else if (this.state === 'done') {
            // Nouveau tour : le gestionnaire remet tout le monde dans la liste et nous la renvoie
            announceRoundReset();
        }
    }

    // Annule le tirage en cours et repart d'un cube mélangé au repos
    abort() {
        this.run++;
        this.clearTweens();
        this.cancelMoves();
        this.audio?.stopSelectionMusic();
        this.audio?.stopPickSound();
        this.hideReveal();
        this.chosen = null;
        this.chosenFace = -1;
        this.revealReady = false;
        this.zoom = 1;
        this.lift = 0;
        this.camera.position.z = this.fitDistance;
        this.presentation = 'spin';
        this.spinSpeed = 0.35;
        if (this.list.length) {
            this.state = 'idle';
            this.assignFaces(false);
            this.scramble();
            this.showCube(true);
        } else {
            this.state = 'empty';
            this.hideCube(true);
        }
        this.refresh();
    }

    // Nouveau cube, qui apparaît déjà mélangé
    async newCube(fromCurrent) {
        const run = ++this.run;
        this.state = 'mixing';
        this.refresh();
        if (fromCurrent && this.cube.visible) {
            if (!await this.tween(0.28, (t) => this.cube.scale.setScalar(Math.max(0.001, 1 - easeInOut(t))))) return;
            if (run !== this.run) return;
        }
        this.assignFaces(false);
        this.scramble();
        this.presentation = 'spin';
        this.spinSpeed = 0.35;
        this.zoom = 1;
        this.lift = 0;
        this.camera.position.z = this.fitDistance;
        this.cube.visible = true;
        if (!await this.tween(0.45, (t) => this.cube.scale.setScalar(Math.max(0.001, easeOutBack(t))))) return;
        if (run !== this.run) return;
        this.state = 'idle';
        this.refresh();
    }

    wait(seconds, run) {
        return this.tween(seconds, () => {}).then(ok => ok && run === this.run);
    }

    showCube(instant) {
        this.cube.visible = true;
        if (instant) this.cube.scale.setScalar(1);
    }

    hideCube(instant) {
        if (instant || !this.cube.visible) {
            this.cube.visible = false;
            this.cube.scale.setScalar(0.001);
            return;
        }
        this.tween(0.3, (t) => {
            this.cube.scale.setScalar(Math.max(0.001, 1 - easeInOut(t)));
            if (t >= 1) this.cube.visible = false;
        });
    }

    // Le cube tourne jusqu'à reconstituer une seule face : celle de l'élu, tirée au mélange
    // parmi les participants présents sur le cube
    async solve() {
        const face = this.faces[this.targetFace];
        if (this.state !== 'idle' || !face?.participant) return;
        const run = ++this.run;
        this.chosenFace = face.index;
        this.chosen = face.participant;
        this.state = 'solving';
        this.refresh();
        this.audio?.playSelectionMusic('rubik');

        // On défait le mélange affiché : lent au départ, rapide, puis
        // les derniers coups au ralenti pour le suspense
        const moves = inverseMoves(this.history);
        const n = moves.length;
        const weights = moves.map((_, i) => {
            const fromEnd = n - 1 - i;
            if (fromEnd < 4) return [3.4, 2.4, 1.7, 1.3][fromEnd];
            if (i < 3) return [1.8, 1.4, 1.15][i];
            return 1;
        });
        const total = weights.reduce((a, b) => a + b, 0);
        this.spinSpeed = 0.9;
        const solved = await this.playMoves(moves, weights.map(w => (w / total) * drawTime(this.duration)));
        if (!solved || run !== this.run) return;
        this.history = [];
        this.turnToChosen(run);
    }

    // La face reconstituée se tourne vers l'écran
    async turnToChosen(run) {
        const face = this.faces[this.chosenFace];
        this.audio?.stopSelectionMusic();
        this.sounds.solved();
        this.state = 'reveal';
        this.revealReady = false;
        announcePick(this.chosen.id);
        this.refresh();

        this.presentation = 'turn';
        const from = this.cube.quaternion.clone();
        const startZoom = this.zoom ?? 1;
        // Légèrement de trois quarts : on voit que le reste du cube est toujours mélangé
        const to = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.24, -0.32, 0)).multiply(face.front);
        const ok = await this.tween(TURN_TIME, (t) => {
            const e = easeInOut(t);
            this.cube.quaternion.slerpQuaternions(from, to, e);
            this.zoom = startZoom + (0.88 - startZoom) * e;
            this.lift = 0.45 * e;
            this.camera.position.z = this.fitDistance * this.zoom;
        });
        if (!ok || run !== this.run) return;
        this.presentation = 'front';
        this.audio?.playPickSound('rubik');
        this.flash();
        this.confetti();
        this.showReveal(this.chosen);
        this.revealReady = true;
        this.refresh();
    }

    // Clic après la révélation : l'élu sort du tirage, un nouveau cube se prépare
    dismissChosen() {
        const key = participantKey(this.chosen);
        this.audio?.stopPickSound();
        this.hideReveal();
        this.list = this.list.filter(p => participantKey(p) !== key);
        this.chosen = null;
        this.chosenFace = -1;
        this.revealReady = false;
        if (!this.list.length) {
            this.run++;
            this.state = 'done';
            this.hideCube();
            this.refresh();
            return;
        }
        this.newCube(true);
    }

    // ---------- Effets ----------

    flash() {
        if (!this.flashEl.animate) return;
        this.flashEl.animate([{ opacity: 0.5 }, { opacity: 0 }], { duration: 320, easing: 'ease-out' });
    }

    confetti() {
        if (typeof window.confetti !== 'function') return;
        window.confetti({
            particleCount: 120,
            spread: 110,
            startVelocity: 38,
            ticks: 160,
            origin: { x: 0.5, y: 0.45 },
            colors: ['FFFFFF', 'E03131', '2F9E44', 'F76707', 'FCC419', '1971C2']
        });
    }

    // ---------- Révélation ----------

    showReveal(participant) {
        const color = PALETTE[hash(participantKey(participant)) % PALETTE.length];
        const card = el('div', 'rk-reveal-card');
        card.style.setProperty('--c', color);
        const avatar = el('div', 'rk-reveal-avatar');
        if (hasPhoto(participant.faceUrl)) {
            const img = el('img');
            img.src = participant.faceUrl;
            img.alt = '';
            avatar.appendChild(img);
        } else {
            avatar.textContent = initials(participant.name);
        }
        const text = el('div', 'rk-reveal-text');
        text.append(el('small', '', "C'est au tour de"), el('strong', '', participant.name));
        card.append(avatar, text);
        this.reveal.replaceChildren(card);
        this.reveal.classList.add('visible');
        this.glow.classList.add('visible');
    }

    hideReveal() {
        this.reveal.classList.remove('visible');
        this.glow.classList.remove('visible');
    }

    // ---------- Textes ----------

    refresh() {
        const n = this.list.length;
        let hint = '';
        if (this.state === 'idle') {
            const onCube = Math.min(n, 6);
            const extra = n > 6 ? ` (${onCube} sur le cube)` : '';
            hint = `${n} participant${n > 1 ? 's' : ''} à passer${extra} · Cliquez pour lancer le cube`;
        } else if (this.state === 'reveal' && this.revealReady) {
            hint = 'Cliquez pour continuer';
        } else if (this.state === 'done') {
            hint = 'Cliquez pour un nouveau tour';
        }
        this.hint.textContent = hint;
        this.hint.classList.toggle('visible', !!hint);

        let message = null;
        if (this.state === 'empty') {
            message = ['Le cube est vide', 'Ajoutez des participants pour coller leurs photos sur le cube.'];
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

// Assombrit (amount < 0) ou éclaircit une couleur #rrggbb
function shade(hex, amount) {
    const value = parseInt(hex.slice(1), 16);
    const channel = (shift) => {
        const c = (value >> shift) & 255;
        const target = amount < 0 ? 0 : 255;
        return Math.round(c + (target - c) * Math.abs(amount));
    };
    return `rgb(${channel(16)}, ${channel(8)}, ${channel(0)})`;
}

// Sélecteur « Le tour du monde » : toute l'équipe est aux hublots d'un avion qui survole la Terre en
// 3D. Au clic, la sélection saute d'un hublot à l'autre, puis l'élu est éjecté : il tombe vers un
// pays, qu'on reconnaît à sa forme en approchant, et atterrit en parachute devant son monument.
// Au clic suivant, on remonte dans l'avion et le tirage suivant part tout seul.
//
// Le pays est tiré au hasard, sauf pour les participants dont la destination est réglée d'avance
// (`country`, choisie dans le panneau : planeDestinations.js). Le décor est dans planeScene.js ;
// tick() place l'avion, la caméra et le voyageur à chaque image, selon l'étape et l'heure.

import { announcePick, announceRoundReset } from './participants.js';
import { panelElement } from './configWindow.js';
import { drawTime, isExpress } from './express.js';
import { resizeImage } from './image.js';
import { formatSeconds } from './ovniSettings.js';
import { COUNTRIES, getCountry } from './planeCountries.js';
import { flagCanvas } from './planeFlags.js';
import { HeadArt, Traveller, hasPhoto } from './planeFigure.js';
import { PlaneScene, LANDING, R, smooth } from './planeScene.js';
import { PlaneSounds } from './planeSounds.js';
import {
    loadPlaneDuration, savePlaneDuration, loadPilotName, savePilotName, loadPilotPhoto, savePilotPhoto,
    PLANE_DURATION_MIN, PLANE_DURATION_MAX, PLANE_DURATION_STEP, PLANE_PILOT_NAME_DEFAULT, PLANE_PILOT_NAME_MAX_LENGTH
} from './planeSettings.js';

const PILOT_LINES = [
    'Terminus ! Enfin… surtout pour toi.',
    'Oups, mauvais bouton !',
    'On allège un peu l’appareil !',
    'Ton arrêt, je crois ?',
    'Merci d’avoir voyagé avec nous !',
    'Le parachute est en option, non ?',
    'Attention à la marche !'
];
const SCREAMS = ['Aaaaaaah !', 'Mais j’avais un hublot !', 'Et mes bagages ?!', 'Mamaaaan !', 'Je voulais un café !'];
const PILOT_PHOTO_MAX_SIZE = 400;  // px

// Chronologie du tirage (part de la durée réglée, bornes en secondes)
const FALL_SHARE = 0.56;
const FALL_MIN = 0.55;
const FALL_MAX = 6.5;
const CHUTE_AT = 0.64;             // part de la chute après laquelle le parachute s'ouvre
const RETURN_TIME = 1700;          // ms, pour remonter dans l'avion
const CRUISE_SPEED = 3.2;          // degrés de longitude par seconde, au repos
const CRUISE_LAT = 34;
const MIN_TRIP = 45;               // degrés parcourus au moins vers l'est avant l'éjection
// Places devant le monument, si plusieurs personnes atterrissent dans le même pays
const SPOTS = [[LANDING.x, LANDING.z], [-2.5, 0.9], [-0.6, 2.1], [-2.7, 2], [-0.4, 1]];

const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const lerp = (a, b, t) => a + (b - a) * t;
const pick = array => array[Math.floor(Math.random() * array.length)];
const participantKey = participant => participant.id || participant.name;

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

// Descente de la caméra : rapide au départ et à l'arrivée, plus lente au moment où l'on survole le pays
function descentCurve(t) {
    const ease = (1 - Math.cos(Math.PI * clamp(t))) / 2;
    return ease + (0.62 * Math.sin(2 * Math.PI * ease)) / (2 * Math.PI);
}

export class PlanePicker {
    constructor(container, audioManager = null) {
        this.container = container;
        this.audio = audioManager;
        this.sounds = new PlaneSounds(() => !!audioManager?.isMuted);
        this.duration = loadPlaneDuration();
        this.pilotName = loadPilotName();
        this.pilotPhoto = loadPilotPhoto();
        this.calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        this.list = [];             // participants à passer
        this.arts = new Map();      // clé → { name, url, art } : têtes des participants
        this.landed = new Map();    // clé → { figure, country } : ceux qui ont déjà atterri pendant ce tour
        this.freshCabin = true;     // les hublots seront redistribués (nouveau tour)
        this.state = 'empty';       // empty | idle | searching | reveal | returning | done
        this.chosen = null;         // participant tiré
        this.country = null;        // sa destination
        this.flight = null;         // chronologie du tirage en cours
        this.figure = null;         // l'élu, en pleine chute ou au sol
        this.returnAt = 0;
        this.revealReady = false;
        this.run = 0;               // incrémenté à chaque annulation : les étapes en cours s'arrêtent
        this.timers = new Set();
        this.frame = null;
        this.lastFrame = 0;
        this.place = { lat: CRUISE_LAT, lon: -30 };

        this.buildDom();
        this.bindEvents();
        this.bindSettings();
        try {
            this.stage = new PlaneScene(this.root);
        } catch (error) {
            console.error("Impossible d'afficher la planète :", error);
            this.stage = null;
        }
        this.updatePilot();
        this.refresh();
        this.startLoop();
    }

    // ---------- Structure ----------

    buildDom() {
        this.root = el('div', 'plane-picker');
        this.root.innerHTML = `
            <div class="pl-board" role="status" aria-live="polite"><i aria-hidden="true">✈</i><span></span></div>
            <div class="pl-pilot"><span class="pl-pilot-name"></span><span class="pl-bubble"></span></div>
            <div class="pl-bubble pl-scream"></div>
            <div class="pl-plate" role="status" aria-live="assertive">
                <strong></strong>
                <div class="pl-destination"><span class="pl-flag"></span><span class="pl-country"></span></div>
            </div>
            <div class="pl-message"></div>
            <div class="pl-hint"></div>`;
        const find = selector => this.root.querySelector(selector);
        this.board = find('.pl-board');
        this.boardText = find('.pl-board span');
        this.pilotTag = find('.pl-pilot');
        this.pilotLabel = find('.pl-pilot-name');
        this.pilotBubble = find('.pl-pilot .pl-bubble');
        this.scream = find('.pl-scream');
        this.plate = find('.pl-plate');
        this.message = find('.pl-message');
        this.hint = find('.pl-hint');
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
        this.onResize = () => this.stage?.resize();
        // Nouveau tour : tout le monde remonte à bord
        this.onRoundStarted = () => {
            this.freshCabin = true;
            this.clearLanded();
        };
        this.root.addEventListener('click', this.onClick);
        document.addEventListener('keydown', this.onKeyDown);
        window.addEventListener('resize', this.onResize);
        window.addEventListener('roundStarted', this.onRoundStarted);
    }

    // Réglages du mode (durée, pilote, bruitages) dans le panneau de configuration. Les destinations
    // sont dans planeDestinations.js.
    bindSettings() {
        const input = panelElement('plane-duration');
        const output = panelElement('plane-duration-value');
        if (input) {
            input.min = String(PLANE_DURATION_MIN);
            input.max = String(PLANE_DURATION_MAX);
            input.step = String(PLANE_DURATION_STEP);
            input.value = String(this.duration);
            if (output) output.textContent = formatSeconds(this.duration);
            input.addEventListener('input', () => {
                this.duration = Number(input.value);
                savePlaneDuration(this.duration);
                if (output) output.textContent = formatSeconds(this.duration);
            });
        }

        const nameInput = panelElement('plane-pilot-name');
        if (nameInput) {
            nameInput.maxLength = PLANE_PILOT_NAME_MAX_LENGTH;
            nameInput.placeholder = PLANE_PILOT_NAME_DEFAULT;
            nameInput.value = this.pilotName === PLANE_PILOT_NAME_DEFAULT ? '' : this.pilotName;
            nameInput.addEventListener('input', () => {
                this.pilotName = savePilotName(nameInput.value);
                this.updatePilot();
                this.refresh();
            });
        }

        const photoInput = panelElement('plane-pilot-input');
        this.pilotThumb = panelElement('plane-pilot-thumb');
        this.pilotRemove = panelElement('plane-pilot-remove');
        this.pilotWarning = panelElement('plane-pilot-warning');
        if (photoInput) {
            photoInput.addEventListener('change', async () => {
                const file = photoInput.files?.[0];
                photoInput.value = '';
                if (!file) return;
                try {
                    this.setPilotPhoto(await resizeImage(file, PILOT_PHOTO_MAX_SIZE));
                } catch (error) {
                    console.warn('Impossible de lire la photo du pilote :', error);
                    this.warnPilot('Cette image est illisible.');
                }
            });
            this.pilotThumb?.addEventListener('click', () => photoInput.click());
            panelElement('plane-pilot-choose')?.addEventListener('click', () => photoInput.click());
        }
        this.pilotRemove?.addEventListener('click', () => this.setPilotPhoto(null));

        const soundInput = panelElement('plane-sound-input');
        if (soundInput) {
            soundInput.checked = this.sounds.enabled;
            soundInput.addEventListener('change', () => this.sounds.setEnabled(soundInput.checked));
        }
    }

    setPilotPhoto(dataUrl) {
        this.pilotPhoto = dataUrl;
        const saved = savePilotPhoto(dataUrl);
        this.warnPilot(saved ? '' : 'Stockage du navigateur plein : la photo sera oubliée à la fermeture de la page.');
        this.updatePilot();
    }

    warnPilot(text) {
        if (!this.pilotWarning) return;
        this.pilotWarning.textContent = text;
        this.pilotWarning.hidden = !text;
    }

    updatePilot() {
        this.pilotLabel.textContent = `Cdt ${this.pilotName}`;
        if (this.pilotThumb) {
            this.pilotThumb.hidden = !this.pilotPhoto;
            if (this.pilotPhoto) this.pilotThumb.src = this.pilotPhoto;
            else this.pilotThumb.removeAttribute('src');
        }
        if (this.pilotRemove) this.pilotRemove.hidden = !this.pilotPhoto;
        this.stage?.setPilot(new HeadArt(this.pilotName, this.pilotPhoto));
    }

    show() {
        this.root.style.display = '';
        this.stage?.resize();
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

    // ---------- Boucle d'affichage ----------

    startLoop() {
        if (this.frame !== null || !this.stage) return;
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
        const { stage } = this;
        const dt = Math.min(0.1, (now - this.lastFrame) / 1000);
        this.lastFrame = now;
        const time = now / 1000;
        let descent = 0;
        let shift = 0;
        let shake = 0;
        let jolt = 0;

        if (this.state === 'searching' && this.flight) {
            const { start, eject, land, from, to } = this.flight;
            const t = smooth((now - start) / (eject - start));
            this.place.lat = lerp(from.lat, to.lat, t);
            this.place.lon = lerp(from.lon, to.lon, t);
            if (now < eject) {
                shake = this.calm ? 0 : 0.05 * t;
            } else {
                const u = clamp((now - eject) / (land - eject));
                descent = descentCurve((u - 0.1) / 0.76);
                // L'avion file pendant que la caméra plonge
                shift = 230 * Math.max(0, u - 0.08) ** 2;
                jolt = Math.exp(-u * 9);
                stage.setDescent(descent);
                this.fall(u, time);
            }
        } else if (this.state === 'reveal') {
            descent = 1;
            shift = 200;
            const since = (now - this.flight.land) / 1000;
            this.figure?.setChute(1, smooth(since, 0, 0.55));
            this.figure?.stand(time, this.calm ? 0.3 : 1);
        } else if (this.state === 'returning') {
            const t = clamp((now - this.returnAt) / this.returnTime);
            descent = 1 - descentCurve(t);
            shift = -60 * (1 - smooth(t, 0.35, 1));
            this.figure?.stand(time, 0.4);
        } else {
            // Au repos : l'avion avance doucement vers l'est
            this.place.lon += CRUISE_SPEED * dt;
            this.place.lat += (CRUISE_LAT - this.place.lat) * Math.min(1, dt * 0.35);
        }

        stage.setPlace(this.place.lat, this.place.lon);
        stage.setDescent(descent);
        stage.setPlane(time, shift, shake, jolt);
        stage.waveFlag(time);
        stage.stepPuffs(dt);
        this.landed.forEach(({ figure }) => { if (figure !== this.figure) figure.stand(time, 0.3); });
        this.placeTags(descent);
        stage.render();
    }

    // Place le voyageur pendant sa chute (u : de l'éjection, 0, à l'atterrissage, 1). Il reste devant
    // la caméra, puis rejoint sa place au sol.
    fall(u, time) {
        const { figure, stage } = this;
        if (!figure) return;
        const { camera, halfTan } = stage;
        const { seat, spot, turns } = this.flight;
        const ground = new THREE.Vector3(spot[0], R, spot[1]);

        // Devant la caméra : un bond vers le haut, puis la chute
        const distance = Math.min(13, camera.position.distanceTo(ground) * 0.5);
        const rise = Math.sin(clamp(u / 0.3) * Math.PI) * 0.36;
        const drift = Math.sin(time * 1.7) * 0.05;
        const falling = new THREE.Vector3(
            (drift - 0.12 * smooth(u, 0.2, 0.7)) * distance * halfTan * Math.min(1.4, camera.aspect),
            (rise - 0.12) * distance * halfTan, -distance
        );
        camera.localToWorld(falling);
        const size = (0.44 * distance * halfTan) / 1.35;

        const out = smooth(u, 0, 0.2);
        const home = smooth(u, CHUTE_AT - 0.06, 0.92);
        ground.y += 3.1 * Math.pow(1 - clamp((u - CHUTE_AT) / (1 - CHUTE_AT)), 1.35);
        figure.group.position.copy(seat).lerp(falling, out).lerp(ground, home);
        figure.group.scale.setScalar(lerp(lerp(0.7, size, out), 1, home));

        // Tourné vers la caméra tant qu'elle regarde le sol, debout à l'arrivée
        figure.group.rotation.set(camera.rotation.x * (1 - home), 0, 0);
        const chute = smooth(u, CHUTE_AT, CHUTE_AT + 0.09);
        if (u < CHUTE_AT) {
            const spin = 1 - (1 - u / CHUTE_AT) ** 1.7;
            figure.tumble(time, this.calm ? Math.sin(time * 3) * 0.3 : -spin * turns * Math.PI * 2);
        } else {
            figure.glide(time);
        }
        figure.setChute(chute);
    }

    // Étiquettes HTML accrochées à la scène : le pilote et le cri du voyageur
    placeTags(descent) {
        const { stage } = this;
        const visible = descent < 0.06 && this.state !== 'returning';
        let pilotBottom = 0; // le cri du voyageur reste sous la bulle du pilote si elles peuvent se toucher
        this.pilotTag.classList.toggle('visible', visible);
        if (visible) {
            const head = stage.pilotHead.group.localToWorld(new THREE.Vector3(0, stage.pilotHead.top + 0.95, 0));
            const { x, y } = stage.project(head);
            this.pilotTag.style.transform = `translate(${x}px, ${y}px)`;
            // Écran étroit : pas la place à droite du nom, la bulle passe au-dessus
            const room = window.innerWidth - x - this.pilotBubble.offsetWidth - 8;
            this.pilotBubble.style.left = `${Math.min(62, room)}px`;
            this.pilotBubble.style.bottom = room < 62 ? '38px' : '';
            pilotBottom = this.pilotBubble.classList.contains('visible') && room < 62 ? y : 0;
        }
        if (this.scream.classList.contains('visible') && this.figure) {
            const { x, y } = stage.project(this.figure.group.localToWorld(new THREE.Vector3(0.75, 1.25, 0)));
            const right = window.innerWidth - this.scream.offsetWidth - 8;
            this.scream.style.transform = `translate(${clamp(x, 8, right)}px, ${Math.max(y, pilotBottom + 46)}px)`;
        }
    }

    // ---------- Passagers ----------

    artOf(participant) {
        const key = participantKey(participant);
        const url = hasPhoto(participant.faceUrl) ? participant.faceUrl : null;
        const known = this.arts.get(key);
        if (known && known.name === participant.name && known.url === url) return known.art;
        const art = new HeadArt(participant.name, url);
        this.arts.set(key, { name: participant.name, url, art });
        return art;
    }

    // Met les hublots en accord avec la liste
    syncCabin() {
        const keys = new Set(this.list.map(participantKey));
        // Remis dans le tirage : il quitte le pays où il avait atterri
        [...this.landed.keys()].filter(key => keys.has(key)).forEach(key => this.removeLanded(key));
        const passengers = this.list.map(participant => ({ key: participantKey(participant), name: participant.name, art: this.artOf(participant) }));
        this.stage?.setPassengers(passengers, this.freshCabin && passengers.length > 0);
        if (passengers.length) this.freshCabin = false;
    }

    removeLanded(key) {
        this.landed.get(key)?.figure.dispose();
        this.landed.delete(key);
    }

    clearLanded() {
        [...this.landed.keys()].forEach(key => this.removeLanded(key));
    }

    // Destination de l'élu : la sienne si elle est réglée, sinon un pays au hasard, où personne n'est
    // encore allé pendant ce tour et qui n'est réservé à personne (tant qu'il en reste)
    chooseCountry(participant) {
        if (getCountry(participant.country)) return participant.country;
        const visited = new Set([...this.landed.values()].map(({ country }) => country));
        const reserved = new Set(this.list.map(p => p.country).filter(Boolean));
        const ids = COUNTRIES.map(({ id }) => id);
        const free = ids.filter(id => !reserved.has(id));
        const unseen = free.filter(id => !visited.has(id));
        return pick([unseen, free, ids].find(choices => choices.length));
    }

    // ---------- API utilisée par Game ----------

    setParticipants(participants) {
        this.list = participants.filter(p => p.display !== false);
        const keys = new Set(this.list.map(participantKey));
        const chosenKey = this.chosen ? participantKey(this.chosen) : null;

        if (this.state === 'searching') {
            // L'élu n'est plus à tirer (absent, supprimé) : on recommence avec la liste à jour
            if (!keys.has(chosenKey)) this.abort();
            return;
        }
        if (this.state === 'reveal') {
            // L'élu, déjà marqué comme passé, reste affiché jusqu'au clic,
            // sauf s'il est remis dans le tirage (nouveau tour, correction manuelle)
            if (keys.has(chosenKey)) this.abort();
            return;
        }
        if (this.state === 'returning' && this.list.length) {
            // Le tirage suivant partira avec la liste à jour
            this.syncCabin();
            return;
        }
        if (this.state === 'returning') this.abort();
        else this.state = this.list.length ? 'idle' : this.state === 'done' ? 'done' : 'empty';
        this.syncCabin();
        this.refresh();
    }

    // Remet l'avion en croisière (relance de partie, changement de mode)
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
        this.clearLanded();
        this.figure?.dispose();
        this.stage?.dispose();
        this.root.removeEventListener('click', this.onClick);
        document.removeEventListener('keydown', this.onKeyDown);
        window.removeEventListener('resize', this.onResize);
        window.removeEventListener('roundStarted', this.onRoundStarted);
        this.root.remove();
    }

    // ---------- Tirage ----------

    action() {
        if (!this.stage) return;
        if (this.state === 'idle') {
            this.search();
        } else if (this.state === 'reveal' && this.revealReady) {
            this.dismissChosen();
        } else if (this.state === 'done') {
            // Nouveau tour : le gestionnaire remet tout le monde dans la liste et nous la renvoie
            announceRoundReset();
        }
    }

    // Annule le tirage en cours et remet l'avion en croisière, sans animation
    abort() {
        this.run++;
        this.clearTimers();
        this.sounds.stopAll();
        this.audio?.stopSelectionMusic();
        this.audio?.stopPickSound();
        this.dropFigure();
        this.stage?.clearPuffs();
        this.stage?.highlight(null);
        this.stage?.setTarget(null);
        this.scream.classList.remove('visible');
        this.pilotBubble.classList.remove('visible');
        this.plate.classList.remove('visible');
        this.chosen = null;
        this.country = null;
        this.flight = null;
        this.revealReady = false;
        this.syncCabin();
        this.state = this.list.length ? 'idle' : 'empty';
        this.refresh();
    }

    // Retire l'élu de la scène, sauf s'il est resté au sol dans son pays
    dropFigure() {
        if (this.figure && ![...this.landed.values()].some(({ figure }) => figure === this.figure)) this.figure.dispose();
        this.figure = null;
    }

    // Survol du monde, éjection, chute puis atterrissage : la durée réglée en tout
    async search() {
        if (this.state !== 'idle' || !this.list.length) return;
        const run = ++this.run;
        this.dropFigure();
        this.chosen = pick(this.list);
        this.country = this.chooseCountry(this.chosen);
        const country = getCountry(this.country);
        const key = participantKey(this.chosen);

        const total = drawTime(this.duration);
        const fall = clamp(total * FALL_SHARE, FALL_MIN, FALL_MAX);
        const cruise = total - fall;
        // Peindre la carte du pays prend un instant : l'horloge ne part qu'après
        this.stage.setTarget(this.country);
        const start = performance.now();
        const until = seconds => this.wait(start + seconds * 1000 - performance.now(), run);

        // Toujours vers l'est, au moins MIN_TRIP degrés, et un tour de plus si on a le temps
        let trip = (((country.lon - this.place.lon) % 360) + 360) % 360;
        if (trip < MIN_TRIP) trip += 360;
        if (cruise > 6 && trip < 220) trip += 360;
        this.flight = {
            start, eject: start + cruise * 1000, land: start + total * 1000,
            from: { ...this.place }, to: { lat: country.lat, lon: this.place.lon + trip },
            seat: new THREE.Vector3(), spot: this.freeSpot(), turns: fall > 3 ? 3 : fall > 1.5 ? 2 : 1
        };
        this.state = 'searching';
        this.refresh();
        this.setBoard('Qui descend au prochain arrêt ?');
        this.audio?.playSelectionMusic('plane');
        this.sounds.takeOff(cruise);

        // La sélection saute d'un hublot à l'autre, de moins en moins vite, et finit sur l'élu
        const others = this.list.map(participantKey).filter(other => other !== key);
        const hops = Math.max(2, Math.round(cruise * 4.5));
        let last = null;
        for (let i = 0; i < hops; i++) {
            if (!await until(cruise * 0.86 * Math.pow(i / hops, 1.5))) return;
            const choices = [...others, key].filter(other => other !== last);
            last = i === hops - 1 || !choices.length ? key : pick(choices);
            // L'avant-dernier hublot n'est jamais celui de l'élu : la sélection doit bouger
            if (i === hops - 2 && last === key && others.length) last = pick(others);
            this.stage.highlight(last);
            this.sounds.tick(i === hops - 1);
        }
        if (!await until(cruise)) return;
        this.eject(key, fall);

        if (!await until(cruise + fall * CHUTE_AT)) return;
        this.scream.classList.remove('visible');
        this.sounds.chute();
        if (!await until(total)) return;
        this.reveal(run);
    }

    eject(key, fall) {
        const { stage } = this;
        const seat = stage.seatOf(key);
        stage.highlight(null);
        if (seat) {
            seat.mesh.getWorldPosition(this.flight.seat);
            this.flight.seat.z += 0.6;
            stage.fillSeat(seat, null);
        }
        this.figure = new Traveller(this.chosen, this.artOf(this.chosen));
        stage.scene.add(this.figure.group);
        this.fall(0, performance.now() / 1000);
        stage.puff(this.flight.seat, 0.55, 0xffffff, 12);
        this.sounds.eject(fall * CHUTE_AT);
        this.setBoard('Destination inconnue…');
        this.pilotBubble.textContent = pick(PILOT_LINES);
        this.pilotBubble.classList.add('visible');
        this.scream.textContent = pick(SCREAMS);
        this.scream.classList.add('visible');
        this.later(1600, () => this.pilotBubble.classList.remove('visible'));
    }

    // Première place libre devant le monument
    freeSpot() {
        const taken = [...this.landed.values()].filter(({ country }) => country === this.country).length;
        return SPOTS[taken % SPOTS.length];
    }

    // Atterrissage : on découvre le pays, et c'est à l'élu de parler
    async reveal(run) {
        const country = getCountry(this.country);
        const { spot } = this.flight;
        this.state = 'reveal';
        this.revealReady = false;

        // Il appartient désormais à ce pays, où il restera visible de l'avion
        const { figure } = this;
        figure.group.position.set(spot[0], -(spot[0] ** 2 + spot[1] ** 2) / (2 * R), spot[1]);
        figure.group.rotation.set(0, 0, 0);
        figure.group.scale.setScalar(1);
        this.stage.sites.get(this.country).group.add(figure.group);
        this.landed.set(participantKey(this.chosen), { figure, country: this.country });
        this.stage.puff(new THREE.Vector3(spot[0], R + 0.1, spot[1] + 0.1), 0.2, country.ground, 12, 1.3);

        announcePick(this.chosen.id);
        this.plate.querySelector('strong').textContent = this.chosen.name;
        this.plate.querySelector('.pl-country').textContent = `atterrit ${country.to}`;
        this.plate.querySelector('.pl-flag').replaceChildren(flagCanvas(this.country));
        this.plate.classList.add('visible');
        this.audio?.stopSelectionMusic();
        this.audio?.playPickSound('plane');
        this.sounds.land();
        this.refresh();
        if (!await this.wait(700, run)) return;
        this.revealReady = true;
        this.refresh();
    }

    // Clic après la révélation : on laisse l'élu dans son pays et on remonte vers l'avion
    async dismissChosen() {
        const run = ++this.run;
        const key = participantKey(this.chosen);
        this.audio?.stopPickSound();
        this.plate.classList.remove('visible');
        this.figure?.setChute(0);
        this.list = this.list.filter(p => participantKey(p) !== key);
        this.chosen = null;
        this.revealReady = false;
        this.syncCabin();
        this.state = 'returning';
        this.returnTime = RETURN_TIME * (isExpress() ? 0.5 : 1);
        this.returnAt = performance.now();
        this.sounds.climb(this.returnTime / 1000);
        this.refresh();
        if (!await this.wait(this.returnTime, run)) return;
        this.figure = null;
        this.flight = null;
        this.stage.setTarget(null);
        this.state = this.list.length ? 'idle' : 'done';
        this.refresh();
        // Le tirage suivant part tout seul
        if (this.list.length) this.search();
    }

    // ---------- Textes ----------

    setBoard(text) {
        this.boardText.textContent = text;
    }

    refresh() {
        const n = this.list.length;
        const flight = `Air ${this.pilotName}`;
        let hint = '';
        if (this.state === 'idle') {
            hint = `${n} participant${n > 1 ? 's' : ''} à passer · Cliquez pour lancer`;
            this.setBoard(`${flight} · ${n} passager${n > 1 ? 's' : ''} à bord`);
        } else if (this.state === 'reveal' && this.revealReady) {
            hint = 'Cliquez pour continuer';
        } else if (this.state === 'returning') {
            this.setBoard(this.list.length ? `${flight} reprend de l’altitude…` : `${flight} rentre à vide`);
        } else if (this.state === 'done') {
            hint = 'Cliquez pour un nouveau tour';
            this.setBoard(`${flight} · Tout le monde a débarqué`);
        } else if (this.state === 'empty') {
            this.setBoard(`${flight} · Embarquement`);
        }
        this.hint.textContent = hint;
        this.hint.classList.toggle('visible', !!hint);
        this.board.classList.toggle('visible', this.state !== 'reveal');

        let message = null;
        if (!this.stage) {
            message = ['La planète ne peut pas s’afficher', 'La 3D (WebGL) n’est pas disponible : choisissez un autre mode de jeu.'];
        } else if (this.state === 'empty') {
            message = ['L’avion est vide', 'Ajoutez des participants pour embarquer.'];
        } else if (this.state === 'done') {
            message = ['Tout le monde est passé !', '🌍'];
        }
        if (message) this.message.replaceChildren(el('strong', '', message[0]), el('span', '', message[1]));
        this.message.classList.toggle('visible', !!message);
        this.root.classList.toggle('is-clickable', !!this.stage && (['idle', 'done'].includes(this.state) || (this.state === 'reveal' && this.revealReady)));
    }
}

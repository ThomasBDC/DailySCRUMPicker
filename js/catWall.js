// Le mur du mode Le chat sur la table : la météo derrière la fenêtre, et jusqu'à trois photos
// encadrées, qui gardent leurs proportions. Les réglages sont dans catSettings.js.

import { panelElement } from './configWindow.js';
import { decorSpot, nextOption } from './quickBar.js';
import { resizeImage } from './image.js';
import {
    CAT_FRAMES_MAX, WEATHERS,
    loadCatFrames, saveCatFrames, loadCatWeather, saveCatWeather
} from './catSettings.js';

const PHOTO_MAX_SIZE = 600;     // px, une photo est réduite avant d'être stockée
const TILTS = [-1.2, 0.9, -0.5]; // °, chaque cadre est accroché un peu de travers

const TRASH = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/></svg>';

const sum = (values) => values.reduce((a, b) => a + b, 0);

// Dispose des photos (`ratios` : largeur / hauteur) dans une zone, au plus grand et sans les déformer.
// `border` : épaisseur du cadre, `gap` : écart entre deux cadres. Renvoie, dans l'ordre des photos,
// la position des cadres dans la zone et la taille des photos : [{ x, y, w, h }] (w et h sans le cadre).
export function arrangeFrames(ratios, zone, border, gap) {
    const n = ratios.length;
    if (!n) return [];
    const all = ratios.map((_, i) => i);
    const plans = [];

    // Côte à côte : même hauteur
    const h = Math.min(zone.h - 2 * border, (zone.w - 2 * border * n - gap * (n - 1)) / sum(ratios));
    plans.push(place([all.map(i => ({ i, w: ratios[i] * h, h }))]));

    // Les uns au-dessus des autres : même largeur
    if (n > 1) {
        const w = Math.min(zone.w - 2 * border, (zone.h - 2 * border * n - gap * (n - 1)) / sum(ratios.map(r => 1 / r)));
        plans.push(place(all.map(i => [{ i, w, h: w / ratios[i] }])));
    }

    // Une grande à gauche, les deux autres empilées à droite, à la même hauteur totale
    if (n === 3) {
        all.forEach((big) => {
            const [a, b] = all.filter(i => i !== big);
            const inverse = 1 / ratios[a] + 1 / ratios[b];
            // Largeur de la pile pour une grande photo de hauteur h : (h - gap - 2 cadres) / inverse
            const lost = gap + 2 * border;
            const height = Math.min(zone.h - 2 * border, (zone.w - 4 * border - gap + lost / inverse) / (ratios[big] + 1 / inverse));
            const w = (height - lost) / inverse;
            if (w <= 0) return;
            const left = { i: big, w: ratios[big] * height, h: height };
            const x = left.w + 2 * border + gap;
            const top = { i: a, x, y: 0, w, h: w / ratios[a] };
            plans.push(center([{ ...left, x: 0, y: 0 }, top, { i: b, x, y: top.h + 2 * border + gap, w, h: w / ratios[b] }]));
        });
    }

    // Range des lignes de photos, centrées
    function place(rows) {
        let y = 0;
        const boxes = [];
        rows.forEach((row) => {
            let x = 0;
            row.forEach((photo) => {
                boxes.push({ ...photo, x, y });
                x += photo.w + 2 * border + gap;
            });
            y += Math.max(...row.map(photo => photo.h)) + 2 * border + gap;
        });
        return center(boxes);
    }

    function center(boxes) {
        const right = Math.max(...boxes.map(box => box.x + box.w + 2 * border));
        const bottom = Math.max(...boxes.map(box => box.y + box.h + 2 * border));
        return boxes.map(box => ({ ...box, x: box.x + (zone.w - right) / 2, y: box.y + (zone.h - bottom) / 2 }));
    }

    // La disposition où les photos sont les plus grandes. Le produit des surfaces évite d'en sacrifier
    // une : deux timbres à côté d'une affiche valent moins que trois photos moyennes.
    const score = boxes => (boxes.some(box => box.w <= 0 || box.h <= 0) ? -1 : boxes.reduce((product, box) => product * box.w * box.h, 1));
    const best = plans.reduce((a, b) => (score(b) > score(a) ? b : a));
    return score(best) < 0 ? [] : [...best].sort((a, b) => a.i - b.i).map(({ x, y, w, h: height }) => ({ x, y, w, h: height }));
}

export class CatWall {
    constructor(root) {
        this.root = root;
        this.window = root.querySelector('.ct-window');
        this.layer = root.querySelector('.ct-frames');
        this.photos = loadCatFrames();
        this.frames = [];           // { el, img } de chaque photo
        this.view = null;
        this.setWeather(loadCatWeather());
        decorSpot(this.window, {
            text: () => `Météo : ${WEATHERS[this.weather]} · cliquez pour changer`,
            action: () => nextOption(panelElement('cat-weather'))
        });
        this.buildFrames();
        this.bindSettings();
    }

    // ---------- Fenêtre ----------

    setWeather(weather) {
        this.weather = weather;
        this.root.dataset.weather = weather;
    }

    // ---------- Cadres ----------

    buildFrames() {
        this.frames = this.photos.map((src, i) => {
            const node = document.createElement('div');
            node.className = `ct-frame is-style-${i + 1}`;
            node.style.setProperty('--tilt', `${TILTS[i]}deg`);
            const img = document.createElement('img');
            img.alt = '';
            img.draggable = false;
            // Les proportions ne sont connues qu'une fois la photo chargée
            img.onload = () => this.layout();
            img.src = src;
            node.appendChild(img);
            decorSpot(node, { text: () => 'Cliquez pour changer cette photo', action: () => this.pickPhotos(i) });
            return { el: node, img };
        });
        this.layer.replaceChildren(...this.frames.map(frame => frame.el));
        if (!this.photos.length) this.layer.appendChild(this.buildEmptyFrame());
        this.layout();
    }

    // Sans photo : un cadre en pointillé, visible entre deux tirages, pour en accrocher
    buildEmptyFrame() {
        this.emptyFrame = document.createElement('div');
        this.emptyFrame.className = 'ct-frame-empty';
        this.emptyFrame.textContent = '🖼️ +';
        decorSpot(this.emptyFrame, { text: () => 'Cliquez pour accrocher des photos', action: () => this.pickPhotos() });
        return this.emptyFrame;
    }

    // Choisit des photos depuis le décor : à la place de la photo `index`, ou en plus des autres.
    // Le champ est créé ici : celui du panneau peut être dans une autre fenêtre, où le navigateur
    // refuserait d'ouvrir le sélecteur de fichiers.
    pickPhotos(index = null) {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        input.multiple = index === null;
        input.addEventListener('change', () => this.readPhotos([...(input.files || [])], index));
        input.click();
    }

    // Place la fenêtre à gauche du chat et les cadres à droite. `view` : taille de l'écran et milieu
    // de la table (px) ; tout reste à l'écran, même étroit.
    layout(view = this.view) {
        if (!view) return;
        this.view = view;
        const { w, h, middle } = view;
        // Sous les boutons du haut
        const top = Math.max(78, h * 0.11);
        const size = Math.min(h * 0.36, w * 0.46);
        const left = Math.max(-h * 0.72, 16 - w / 2);
        Object.assign(this.window.style, { left: `${middle + left}px`, top: `${top}px`, width: `${size}px`, height: `${size}px` });

        const right = Math.min(h * 0.78, w / 2 - 16);
        const zone = { w: Math.min(h * 0.56, w * 0.42), h: Math.min(h * 0.262, w * 0.5) };
        if (!this.photos.length && this.emptyFrame) {
            const side = zone.h * 0.62;
            Object.assign(this.emptyFrame.style, {
                left: `${middle + right - (zone.w + side) / 2}px`, top: `${top + (zone.h - side) / 2}px`,
                width: `${side}px`, height: `${side}px`
            });
        }
        const loaded = this.frames.filter(({ img }) => img.naturalWidth);
        const border = Math.max(6, zone.h * 0.055);
        const spots = arrangeFrames(loaded.map(({ img }) => img.naturalWidth / img.naturalHeight), zone, border, border * 1.1);
        this.layer.style.setProperty('--border', `${border}px`);
        this.frames.forEach(({ el }) => { el.hidden = true; });
        loaded.forEach(({ el, img }, i) => {
            const spot = spots[i];
            if (!spot) return;
            el.hidden = false;
            el.style.left = `${middle + right - zone.w + spot.x}px`;
            el.style.top = `${top + spot.y}px`;
            img.style.width = `${spot.w}px`;
            img.style.height = `${spot.h}px`;
        });
    }

    // ---------- Panneau de configuration ----------

    bindSettings() {
        const weather = panelElement('cat-weather');
        if (weather) {
            weather.replaceChildren(...Object.entries(WEATHERS).map(([value, name]) => new Option(name, value)));
            weather.value = this.weather;
            weather.addEventListener('change', () => {
                this.setWeather(weather.value);
                saveCatWeather(weather.value);
            });
        }

        this.list = panelElement('cat-frames-list');
        this.add = panelElement('cat-frames-add');
        this.warning = panelElement('cat-frames-warning');
        const input = panelElement('cat-frames-input');
        if (!this.list || !this.add || !input) return;
        this.add.addEventListener('click', () => input.click());
        input.addEventListener('change', async () => {
            const files = [...(input.files || [])];
            input.value = '';
            await this.readPhotos(files);
        });
        this.refreshList();
    }

    // Encadre des photos : à la place de la photo `index`, ou en plus des autres
    async readPhotos(files, index = null) {
        const room = index === null ? CAT_FRAMES_MAX - this.photos.length : 1;
        const added = [];
        let unreadable = 0;
        for (const file of files.slice(0, room)) {
            try {
                added.push(await resizeImage(file, PHOTO_MAX_SIZE));
            } catch (error) {
                unreadable++;
                console.warn('Impossible de lire la photo :', error);
            }
        }
        if (added.length) {
            this.setPhotos(index === null
                ? [...this.photos, ...added].slice(0, CAT_FRAMES_MAX)
                : this.photos.map((photo, i) => (i === index ? added[0] : photo)));
        }
        if (unreadable) this.warn('Ce fichier n\'est pas une image lisible.');
    }

    setPhotos(photos) {
        this.photos = photos;
        this.buildFrames();
        this.refreshList();
        this.warn(saveCatFrames(photos) ? '' : 'Plus assez de place dans le navigateur : ces photos ne seront pas gardées après la fermeture de la page.');
    }

    warn(text) {
        if (!this.warning) return;
        this.warning.textContent = text;
        this.warning.hidden = !text;
    }

    // Vignettes des photos encadrées, avec un bouton pour les retirer
    refreshList() {
        if (!this.list) return;
        this.list.replaceChildren(...this.photos.map((src, i) => {
            const item = document.createElement('div');
            item.className = 'cat-frame-item';
            const img = document.createElement('img');
            img.alt = `Cadre ${i + 1}`;
            img.src = src;
            const remove = document.createElement('button');
            remove.type = 'button';
            remove.className = 'icon-button';
            remove.title = 'Retirer';
            remove.setAttribute('aria-label', `Retirer la photo du cadre ${i + 1}`);
            remove.innerHTML = TRASH;
            remove.addEventListener('click', () => this.setPhotos(this.photos.filter((_, k) => k !== i)));
            item.append(img, remove);
            return item;
        }));
        const left = CAT_FRAMES_MAX - this.photos.length;
        this.add.disabled = left <= 0;
        this.add.textContent = left > 0 ? 'Ajouter une photo' : `${CAT_FRAMES_MAX} cadres au maximum`;
    }
}

// Décor 3D du Bowling humain : une salle rétro des années 50 (bois, crème, rouge et turquoise),
// la boule, et les quilles habillées en joueurs avec la tête des participants.
// La partie (tirage, chronologie, physique) est dans bowling.js et bowlingPhysics.js.

import { LANE_W, GUTTER_W, DECK_END, BALL_R, SIGN_BOTTOM } from './bowlingPhysics.js';
import { cropFace, loadImage } from './faceCrop.js';
import { cutoutHead } from './headCutout.js';

// Couleur des têtes sans photo
const PALETTE = ['#ff6b6b', '#ff922b', '#fcc419', '#51cf66', '#22b8cf', '#4c6ef5', '#9775fa', '#f06595'];
// Chemises de bowling : couleur, empiècement
const SHIRTS = [
    ['#c92a2a', '#fff3d6'], ['#0b7285', '#fff3d6'], ['#e8890c', '#5c1f12'], ['#2b8a3e', '#fff3d6'],
    ['#5f3dc4', '#ffe066'], ['#1864ab', '#ffd8a8'], ['#d6336c', '#fff3d6'], ['#212529', '#ff8787'],
    ['#0ca678', '#20304a'], ['#f2c12e', '#9b2226']
];
const PANTS = ['#2b3a55', '#3b2a20', '#33373d', '#5a4a34', '#1f3d3a'];
const SKIN_DEFAULT = '#e2b48c';
const CREAM = 0xfdf1d3;
const RED = 0xc4302b;
const TEAL = 0x2a9d94;
export const SIGN_FONT = 'Lobster';

const LANE_START = 26;             // z du bord de la piste, derrière la caméra
const LANE_PITCH = LANE_W + 2 * GUTTER_W + 0.6;   // d'une piste à l'autre
const SIGN_Z = 0.8;               // devant les quilles, qui remontent derrière
const ROOM_W = 46;
const CEILING = 9.5;

// Quille
const BODY_TOP = 1.5;              // hauteur du corps (la tête détourée est devant le sommet)
const CHIN_Y = 1.14;
const HEAD_H = 0.9;                // du sommet du crâne au menton
const HEAD_MAX_W = 1.02;
const BODY_PROFILE = [
    [0, 0.17], [0.08, 0.195], [0.3, 0.255], [0.55, 0.305], [0.72, 0.3], [0.9, 0.25],
    [1.02, 0.175], [1.12, 0.125], [1.22, 0.135], [1.34, 0.165], [1.44, 0.12], [1.5, 0]
];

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

function canvas2d(width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return [canvas, canvas.getContext('2d')];
}

function canvasTexture(canvas, anisotropy = 8) {
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = anisotropy;
    return texture;
}

// ---------- Textures ----------

// Lattes de bois, avec les points et les flèches de la piste
function laneTexture() {
    const [canvas, ctx] = canvas2d(512, 2048);
    const boards = 20;
    const width = canvas.width / boards;
    for (let i = 0; i < boards; i++) {
        let y = -Math.random() * 500;
        while (y < canvas.height) {
            const length = 380 + Math.random() * 420;
            ctx.fillStyle = `hsl(${29 + Math.random() * 6}, ${54 + Math.random() * 12}%, ${59 + Math.random() * 10}%)`;
            ctx.fillRect(i * width, y, width, length);
            ctx.fillStyle = 'rgba(80, 40, 10, .35)';
            ctx.fillRect(i * width, y, width, 2);
            y += length;
        }
        // Veines du bois
        ctx.strokeStyle = 'rgba(120, 66, 20, .13)';
        for (let k = 0; k < 5; k++) {
            const x = (i + Math.random()) * width;
            ctx.beginPath();
            ctx.moveTo(x, 0);
            for (let v = 0; v <= canvas.height; v += 64) ctx.lineTo(x + Math.sin(v * 0.01 + k) * 2, v);
            ctx.stroke();
        }
        ctx.fillStyle = 'rgba(70, 34, 8, .4)';
        ctx.fillRect(i * width, 0, 1.4, canvas.height);
    }
    // Repères : flèches puis points
    const toY = z => ((z - DECK_END) / (LANE_START - DECK_END)) * canvas.height;
    ctx.fillStyle = '#7c2d12';
    for (let i = -3; i <= 3; i++) {
        const x = canvas.width / 2 + i * 64;
        const y = toY(4.6 + Math.abs(i) * 0.5);
        ctx.beginPath();
        ctx.moveTo(x, y - 26);
        ctx.lineTo(x + 11, y + 12);
        ctx.lineTo(x, y + 4);
        ctx.lineTo(x - 11, y + 12);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(x, toY(9.4), 6, 5, 0, 0, Math.PI * 2);
        ctx.fill();
    }
    return canvasTexture(canvas, 16);
}

// Étoile atomique des années 50
function starburst(ctx, x, y, radius, color, points = 8) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
        const r = i % 2 ? radius * 0.16 : radius * (i % 4 ? 0.62 : 1);
        const angle = (i / (points * 2)) * Math.PI * 2;
        ctx.lineTo(Math.sin(angle) * r, -Math.cos(angle) * r);
    }
    ctx.fill();
    ctx.restore();
}

// Fronton : le nom du jeu, sur un fond rétro
function drawSign(canvas, title) {
    const ctx = canvas.getContext('2d');
    const { width: w, height: h } = canvas;
    ctx.fillStyle = '#1f7a74';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fdf1d3';
    ctx.beginPath();
    ctx.moveTo(w * 0.09, h * 0.12);
    ctx.lineTo(w * 0.93, h * 0.06);
    ctx.lineTo(w * 0.91, h * 0.92);
    ctx.lineTo(w * 0.07, h * 0.86);
    ctx.fill();
    ctx.fillStyle = '#c4302b';
    ctx.beginPath();
    ctx.moveTo(w * 0.11, h * 0.18);
    ctx.lineTo(w * 0.91, h * 0.13);
    ctx.lineTo(w * 0.892, h * 0.85);
    ctx.lineTo(w * 0.092, h * 0.8);
    ctx.fill();
    starburst(ctx, w * 0.085, h * 0.24, h * 0.3, '#ffd166');
    starburst(ctx, w * 0.92, h * 0.76, h * 0.32, '#ffd166');
    starburst(ctx, w * 0.95, h * 0.2, h * 0.14, '#fdf1d3', 6);
    starburst(ctx, w * 0.04, h * 0.78, h * 0.13, '#fdf1d3', 6);

    let size = h * 0.56;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${size}px ${SIGN_FONT}, 'Brush Script MT', cursive`;
    size *= Math.min(1, (w * 0.7) / ctx.measureText(title).width);
    ctx.font = `${size}px ${SIGN_FONT}, 'Brush Script MT', cursive`;
    ctx.save();
    ctx.translate(w / 2, h * 0.49);
    ctx.rotate(-0.012);
    ctx.fillStyle = '#5c1210';
    ctx.fillText(title, size * 0.04, size * 0.06);
    ctx.fillStyle = '#fff6df';
    ctx.fillText(title, 0, 0);
    ctx.restore();
}

// Panneaux des pistes voisines
function sidePanelTexture() {
    const [canvas, ctx] = canvas2d(1024, 384);
    ctx.fillStyle = '#1f7a74';
    ctx.fillRect(0, 0, 1024, 384);
    ctx.fillStyle = '#e9c46a';
    ctx.fillRect(0, 300, 1024, 26);
    ctx.fillStyle = '#c4302b';
    ctx.fillRect(0, 332, 1024, 18);
    [[190, 150, 120, '#fdf1d3'], [520, 120, 80, '#e9c46a'], [820, 170, 130, '#e76f51'], [360, 230, 50, '#e76f51'], [660, 240, 44, '#fdf1d3']]
        .forEach(([x, y, r, color]) => starburst(ctx, x, y, r, color));
    return canvasTexture(canvas);
}

// Mur de la salle : papier peint crème et étoiles
function wallTexture() {
    const [canvas, ctx] = canvas2d(512, 512);
    ctx.fillStyle = '#f6e3b8';
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#c4302b';
    ctx.fillRect(0, 330, 512, 16);
    ctx.fillStyle = '#2a9d94';
    ctx.fillRect(0, 354, 512, 158);
    [[128, 90], [384, 210]].forEach(([x, y]) => starburst(ctx, x, y, 58, '#e8c98a'));
    const texture = canvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    return texture;
}

// Corps d'une quille : chaussures, pantalon, ceinture, chemise de bowling avec le prénom, cou
function drawBody(canvas, { shirt, trim, pants, skin, name }) {
    const ctx = canvas.getContext('2d');
    const { width: w, height: h } = canvas;
    const y = value => h * (1 - value / BODY_TOP);
    const band = (from, to, color) => {
        ctx.fillStyle = color;
        ctx.fillRect(0, y(to), w, y(from) - y(to) + 1);
    };
    band(0, 0.07, '#2a1a12');
    band(0.07, 0.47, pants);
    band(0.47, 0.53, '#3a2214');
    band(0.53, 1.04, shirt);
    band(1.04, 1.2, skin);
    band(1.2, BODY_TOP, '#fbf6ea');
    // Les deux jambes
    ctx.fillStyle = 'rgba(0, 0, 0, .55)';
    [0.5, 0, 1].forEach(u => ctx.fillRect(u * w - 5, y(0.4), 10, y(0.05) - y(0.4)));
    ctx.fillStyle = 'rgba(255, 255, 255, .12)';
    [0.41, 0.59].forEach(u => ctx.fillRect(u * w - 2, y(0.46), 4, y(0.07) - y(0.46)));
    // Boucle de ceinture
    ctx.fillStyle = '#e9c46a';
    ctx.fillRect(w * 0.5 - 15, y(0.528), 30, y(0.472) - y(0.528));
    // Empiècement et boutons
    ctx.fillStyle = trim;
    ctx.fillRect(0, y(1.04), w, y(0.945) - y(1.04));
    ctx.fillRect(w * 0.355, y(1.0), w * 0.03, y(0.53) - y(1.0));
    ctx.fillRect(w * 0.615, y(1.0), w * 0.03, y(0.53) - y(1.0));
    // Liserés rouges, comme sur le col d'une vraie quille
    band(1.055, 1.08, '#d62828');
    band(1.105, 1.13, '#d62828');
    ctx.fillStyle = 'rgba(0, 0, 0, .35)';
    ctx.fillRect(w * 0.5 - 1.5, y(0.945), 3, y(0.53) - y(0.945));
    // Prénom brodé sur la poitrine
    const text = String(name).trim();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let size = h * 0.1;
    ctx.font = `700 ${size}px Inter, Arial, sans-serif`;
    // La texture est étirée : sur le ventre, un pixel est moins large que haut
    const squeeze = (w / (2 * Math.PI * 0.3)) / (h / BODY_TOP);
    const maxWidth = (w * 0.27) / squeeze;
    size *= Math.min(1, maxWidth / ctx.measureText(text).width);
    ctx.font = `700 ${size}px Inter, Arial, sans-serif`;
    const textWidth = ctx.measureText(text).width * squeeze;
    const tagY = y(0.76);
    ctx.fillStyle = '#fffaf0';
    ctx.beginPath();
    ctx.roundRect(w / 2 - textWidth / 2 - 14, tagY - size * 0.72, textWidth + 28, size * 1.44, 12);
    ctx.fill();
    ctx.save();
    ctx.translate(w / 2, tagY + size * 0.05);
    ctx.scale(squeeze, 1);
    ctx.fillStyle = '#5c1210';
    ctx.fillText(text, 0, 0);
    ctx.restore();
}

// Tête prête à coller : contour blanc d'autocollant autour de la forme
export function stickerCanvas(shape) {
    const outline = Math.max(3, Math.round(shape.height * 0.022));
    const pad = outline + 3;
    const [canvas, ctx] = canvas2d(shape.width + 2 * pad, shape.height + 2 * pad);
    const [white, whiteCtx] = canvas2d(shape.width, shape.height);
    whiteCtx.drawImage(shape, 0, 0);
    whiteCtx.globalCompositeOperation = 'source-in';
    whiteCtx.fillStyle = '#fffaf0';
    whiteCtx.fillRect(0, 0, shape.width, shape.height);
    for (let i = 0; i < 20; i++) {
        const angle = (i / 20) * Math.PI * 2;
        ctx.drawImage(white, pad + Math.cos(angle) * outline, pad + Math.sin(angle) * outline);
    }
    ctx.drawImage(shape, pad, pad);
    return { canvas, pad };
}

// Ovale 5:6 rempli avec une image (centrée) ou avec les initiales
export function ovalCanvas(image, name, color) {
    const [canvas, ctx] = canvas2d(300, 360);
    ctx.beginPath();
    ctx.ellipse(150, 180, 149, 179, 0, 0, Math.PI * 2);
    ctx.clip();
    if (image) {
        const width = image.naturalWidth || image.width;
        const height = image.naturalHeight || image.height;
        const scale = Math.max(300 / width, 360 / height);
        ctx.drawImage(image, 150 - (width * scale) / 2, 180 - (height * scale) / 2, width * scale, height * scale);
    } else {
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, 300, 360);
        ctx.fillStyle = '#fff';
        ctx.font = '800 150px Inter, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(initials(name), 150, 188);
    }
    return canvas;
}

// Texture de la boule : résine marbrée, et l'image choisie sur ses six côtés
// (il y en a donc toujours une de face pendant qu'elle roule)
function drawBall(canvas, image) {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const { width: w, height: h } = canvas;
    const pixels = ctx.createImageData(w, h);
    const data = pixels.data;

    let source = null;
    const S = 512;
    if (image) {
        const [square, squareCtx] = canvas2d(S, S);
        const scale = Math.max(S / image.naturalWidth, S / image.naturalHeight);
        const iw = image.naturalWidth * scale;
        const ih = image.naturalHeight * scale;
        squareCtx.fillStyle = '#fdf1d3';
        squareCtx.fillRect(0, 0, S, S);
        squareCtx.drawImage(image, (S - iw) / 2, (S - ih) / 2, iw, ih);
        source = squareCtx.getImageData(0, 0, square.width, square.height).data;
    }
    // Côtés de la boule : centre, droite et haut de l'image
    const sides = [
        [[0, 0, 1], [1, 0, 0], [0, 1, 0]],
        [[0, 1, 0], [1, 0, 0], [0, 0, -1]],
        [[0, 0, -1], [1, 0, 0], [0, -1, 0]],
        [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
        [[1, 0, 0], [0, 0, -1], [0, 1, 0]],
        [[-1, 0, 0], [0, 0, 1], [0, 1, 0]]
    ];
    const RADIUS = 0.72;           // rad, taille de l'image sur la boule
    const RING = 0.765;
    const holes = [[0.52, 0.62, 0.587], [0.68, 0.5, 0.536], [0.5, 0.42, 0.757]];
    const holeAt = Math.cos(0.085);

    for (let py = 0, i = 0; py < h; py++) {
        const theta = ((py + 0.5) / h) * Math.PI;
        const sin = Math.sin(theta);
        const y = Math.cos(theta);
        for (let px = 0; px < w; px++, i += 4) {
            // Même paramétrage que SphereGeometry
            const phi = ((px + 0.5) / w) * Math.PI * 2;
            const x = -Math.cos(phi) * sin;
            const z = Math.sin(phi) * sin;
            // Marbrure rouge et bordeaux
            const swirl = Math.sin(x * 5 + Math.sin(y * 6 + z * 3) * 1.9 + Math.sin(z * 9 - x * 4) * 0.8);
            const vein = Math.pow(Math.abs(swirl), 0.7);
            let r = 122 + 92 * vein;
            let g = 14 + 34 * vein;
            let b = 24 + 26 * vein;
            if (Math.abs(swirl) < 0.07) { r = 244; g = 196; b = 160; }

            if (source) {
                for (const [c, right, up] of sides) {
                    const dot = x * c[0] + y * c[1] + z * c[2];
                    if (dot < 0.7) continue;
                    const angle = Math.acos(Math.min(1, dot));
                    if (angle > RING) continue;
                    if (angle > RADIUS) { r = 253; g = 241; b = 211; break; }
                    const spread = angle / RADIUS / (Math.sin(angle) || 1);
                    const u = 0.5 + 0.5 * spread * (x * right[0] + y * right[1] + z * right[2]);
                    const v = 0.5 - 0.5 * spread * (x * up[0] + y * up[1] + z * up[2]);
                    const j = (Math.min(S - 1, Math.max(0, Math.round(v * S))) * S + Math.min(S - 1, Math.max(0, Math.round(u * S)))) * 4;
                    r = source[j];
                    g = source[j + 1];
                    b = source[j + 2];
                    break;
                }
            }
            for (const hole of holes) {
                const dot = x * hole[0] + y * hole[1] + z * hole[2];
                if (dot > holeAt) { r = 18; g = 8; b = 10; }
            }
            data[i] = r;
            data[i + 1] = g;
            data[i + 2] = b;
            data[i + 3] = 255;
        }
    }
    ctx.putImageData(pixels, 0, 0);
}

// ---------- Quille ----------

let bodyGeometry = null;

// Profil lissé, découpé à hauteurs égales : la texture suit alors la hauteur
function sharedBodyGeometry() {
    if (bodyGeometry) return bodyGeometry;
    const curve = new THREE.SplineCurve(BODY_PROFILE.map(([y, r]) => new THREE.Vector2(r, y)));
    const samples = curve.getPoints(300);
    const points = [];
    const rows = 60;
    for (let i = 0; i <= rows; i++) {
        const y = (i / rows) * BODY_TOP;
        const k = samples.findIndex(point => point.y >= y);
        const point = k < 0 ? samples[samples.length - 1] : samples[k];
        points.push(new THREE.Vector2(Math.max(0.0001, point.x), y));
    }
    bodyGeometry = new THREE.LatheGeometry(points, 40);
    // Le milieu de la texture (la poitrine) regarde la caméra
    bodyGeometry.rotateY(Math.PI);
    return bodyGeometry;
}

export class PinFigure {
    constructor(participant, anisotropy) {
        this.anisotropy = anisotropy;
        this.disposed = false;
        this.group = new THREE.Group();
        this.group.rotation.order = 'YXZ';
        const h = hash(participant.id || participant.name);
        [this.shirt, this.trim] = SHIRTS[h % SHIRTS.length];
        this.pants = PANTS[(h >> 3) % PANTS.length];
        this.color = PALETTE[h % PALETTE.length];
        this.skin = SKIN_DEFAULT;
        this.name = null;
        this.photo = undefined;

        const [canvas] = canvas2d(1024, 768);
        this.bodyCanvas = canvas;
        this.bodyTexture = canvasTexture(canvas, anisotropy);
        this.bodyMaterial = new THREE.MeshStandardMaterial({ map: this.bodyTexture, roughness: 0.38, metalness: 0 });
        const body = new THREE.Mesh(sharedBodyGeometry(), this.bodyMaterial);
        body.castShadow = true;
        body.receiveShadow = true;
        this.group.add(body);

        this.shirtMaterial = new THREE.MeshStandardMaterial({ color: this.shirt, roughness: 0.6 });
        this.skinMaterial = new THREE.MeshStandardMaterial({ color: this.skin, roughness: 0.6 });
        this.buildArms();
        this.buildShoes();

        // Tête : plaque découpée, légèrement bombée, collée devant le sommet de la quille
        this.headMaterial = new THREE.MeshBasicMaterial({ alphaTest: 0.4, side: THREE.DoubleSide, color: 0xf7f7f7 });
        const headGeometry = new THREE.PlaneGeometry(1, 1, 16, 1);
        const position = headGeometry.attributes.position;
        for (let i = 0; i < position.count; i++) {
            position.setZ(i, -0.5 * position.getX(i) * position.getX(i));
        }
        this.head = new THREE.Mesh(headGeometry, this.headMaterial);
        this.head.position.z = 0.2;
        this.head.castShadow = true;
        this.group.add(this.head);

        this.update(participant);
    }

    // Bras : pivot à l'épaule, manche courte puis avant-bras et main
    buildArms() {
        this.arms = [-1, 1].map((side) => {
            const arm = new THREE.Group();
            arm.position.set(side * 0.2, 0.96, 0);
            const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.1, 4, 12), this.shirtMaterial);
            sleeve.position.y = -0.08;
            const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.2, 4, 12), this.skinMaterial);
            forearm.position.y = -0.26;
            const hand = new THREE.Mesh(new THREE.SphereGeometry(0.062, 14, 12), this.skinMaterial);
            hand.position.y = -0.41;
            [sleeve, forearm, hand].forEach((mesh) => {
                mesh.castShadow = true;
                arm.add(mesh);
            });
            this.group.add(arm);
            return arm;
        });
        this.setArms(0);
    }

    // Chaussures de bowling bicolores
    buildShoes() {
        this.shoeMaterials = [
            new THREE.MeshStandardMaterial({ color: RED, roughness: 0.45 }),
            new THREE.MeshStandardMaterial({ color: CREAM, roughness: 0.45 })
        ];
        [-1, 1].forEach((side) => {
            const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), this.shoeMaterials[0]);
            shoe.scale.set(0.85, 0.62, 1.5);
            shoe.position.set(side * 0.095, 0.06, 0.13);
            const toe = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), this.shoeMaterials[1]);
            toe.scale.set(0.95, 0.66, 1);
            toe.position.set(side * 0.095, 0.055, 0.22);
            shoe.castShadow = true;
            this.group.add(shoe, toe);
        });
    }

    // Bras le long du corps (0) à levés en l'air (1)
    setArms(raise, sway = 0) {
        this.arms.forEach((arm, i) => {
            const side = i ? 1 : -1;
            arm.rotation.z = side * (0.42 + raise * 2.2) + sway;
        });
    }

    update(participant) {
        this.participant = participant;
        if (this.name !== participant.name) {
            this.name = participant.name;
            this.paintBody();
            if (this.photo === null) this.photo = undefined;
        }
        const url = hasPhoto(participant.faceUrl) ? participant.faceUrl : null;
        if (this.photo === url) return;
        this.photo = url;
        // Les initiales (ou la photo entière) en attendant le détourage
        this.setOval(null);
        this.settled = !url;
        if (!url) {
            this.setSkin(null);
            return;
        }
        // `ready` : résolue quand la tête a pris sa forme définitive (détourée ou, à défaut, en ovale)
        const ready = this.loadHead(url)
            .catch(error => console.warn('Tête de la quille incomplète :', error))
            .then(() => { if (this.ready === ready) this.settled = true; });
        this.ready = ready;
    }

    // Photo centrée, puis recadrée sur le visage, puis tête détourée dès qu'elle est prête
    async loadHead(url) {
        const current = () => !this.disposed && this.photo === url;
        let cut = false;
        const cutting = cutoutHead(url).then((head) => {
            if (!head || !current()) return;
            cut = true;
            this.setHead(head.canvas, head.chin);
            this.setSkin(head.skin);
        });
        const image = await loadImage(url);
        if (image && current() && !cut) this.setOval(image);
        const crop = await cropFace(url);
        if (crop && current() && !cut) {
            const face = await loadImage(crop.src);
            if (face && current() && !cut) {
                this.setOval(face);
                this.setSkin(crop.skin);
            }
        }
        await cutting;
    }

    setOval(image) {
        this.setHead(ovalCanvas(image, this.name, this.color), 1);
    }

    // Place la tête, menton à la hauteur du cou
    setHead(shape, chin) {
        const { canvas, pad } = stickerCanvas(shape);
        this.headMaterial.map?.dispose();
        this.headMaterial.map = canvasTexture(canvas, this.anisotropy);
        this.headMaterial.needsUpdate = true;
        const scale = Math.min(HEAD_H / (shape.height * chin), HEAD_MAX_W / shape.width);
        const height = canvas.height * scale;
        this.head.scale.set(canvas.width * scale, height, Math.min(0.5, canvas.width * scale * 0.6));
        this.head.position.y = CHIN_Y + (pad + shape.height * chin) * scale - height / 2;
    }

    setSkin(color) {
        this.skin = color || SKIN_DEFAULT;
        this.skinMaterial.color.set(this.skin);
        this.paintBody();
    }

    paintBody() {
        drawBody(this.bodyCanvas, this);
        this.bodyTexture.needsUpdate = true;
    }

    dispose() {
        this.disposed = true;
        this.group.removeFromParent();
        this.headMaterial.map?.dispose();
        this.bodyTexture.dispose();
        [this.headMaterial, this.bodyMaterial, this.shirtMaterial, this.skinMaterial, ...this.shoeMaterials]
            .forEach(material => material.dispose());
        this.group.traverse((node) => {
            if (node.isMesh && node.geometry !== bodyGeometry) node.geometry.dispose();
        });
    }
}

// ---------- Salle ----------

export class BowlingScene {
    constructor(container, title) {
        this.signText = title;     // titre de l'enseigne
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.canvas = this.renderer.domElement;
        this.canvas.className = 'bw-canvas';
        container.prepend(this.canvas);
        this.anisotropy = this.renderer.capabilities.getMaxAnisotropy();

        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0xe9cf9b);
        this.camera = new THREE.PerspectiveCamera(36, 1, 0.1, 90);
        this.mirrorCamera = new THREE.PerspectiveCamera(36, 1, 0.1, 90);
        this.look = new THREE.Vector3();
        this.mirrorTarget = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType });
        this.mirrorMatrix = { value: new THREE.Matrix4() };
        this.bulbPhase = -1;
        this.hidden = [];          // le sol, à retirer pour dessiner le reflet

        this.setupEnvironment();
        this.setupLights();
        this.buildLanes();
        this.buildMachine();
        this.buildRoom();
        this.buildBall();
        this.resize();
        // L'enseigne est redessinée quand sa police est arrivée
        document.fonts?.load(`80px ${SIGN_FONT}`).then(() => this.setSign(this.signText)).catch(() => {});
    }

    // Petit studio de reflets, pour le vernis de la boule et des quilles
    setupEnvironment() {
        const studio = new THREE.Scene();
        studio.background = new THREE.Color(0x8a7350);
        const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.4, 3.4) });
        for (let i = 0; i < 4; i++) {
            const box = new THREE.Mesh(new THREE.BoxGeometry(5, 0.3, 1.1), lamp);
            box.position.set(0, 6, -7 + i * 4.5);
            studio.add(box);
        }
        const floor = new THREE.Mesh(new THREE.BoxGeometry(30, 0.2, 30), new THREE.MeshBasicMaterial({ color: 0x9c6a36 }));
        floor.position.y = -4;
        studio.add(floor);
        const generator = new THREE.PMREMGenerator(this.renderer);
        this.environment = generator.fromScene(studio, 0.03);
        this.scene.environment = this.environment.texture;
        generator.dispose();
    }

    setupLights() {
        this.scene.add(new THREE.HemisphereLight(0xfff4dc, 0xb07a44, 0.45));
        const sun = new THREE.DirectionalLight(0xfff0d0, 0.85);
        sun.position.set(3.5, 11, 9);
        sun.target.position.set(0, 0, 1);
        sun.castShadow = true;
        sun.shadow.mapSize.set(2048, 2048);
        Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 15, bottom: -8, near: 1, far: 32 });
        sun.shadow.bias = -0.0004;
        sun.shadow.normalBias = 0.02;
        this.scene.add(sun, sun.target);
        // Rampe cachée derrière le fronton, au-dessus des quilles
        const deck = new THREE.PointLight(0xfff2d8, 0.75, 12, 1.2);
        deck.position.set(0, 2.7, -1.8);
        this.scene.add(deck);
    }

    material(options) {
        return new THREE.MeshStandardMaterial({ roughness: 0.6, envMapIntensity: 0.6, ...options });
    }

    box(width, height, depth, material, x, y, z, parent = this.scene) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
        mesh.position.set(x, y, z);
        mesh.receiveShadow = true;
        parent.add(mesh);
        return mesh;
    }

    buildLanes() {
        const length = LANE_START - DECK_END;
        const middle = (LANE_START + DECK_END) / 2;
        const texture = laneTexture();
        const wood = this.material({ map: texture, roughness: 0.6, color: 0xe2d6c8, envMapIntensity: 0.4 });
        const polished = this.material({ map: texture, roughness: 0.6, color: 0xe2d6c8, envMapIntensity: 0.4 });
        this.addMirror(polished);
        const gutterMaterial = this.material({ color: 0x4b3a30, roughness: 0.5, side: THREE.DoubleSide });
        const capMaterial = this.material({ color: 0xe0cfa6, roughness: 0.5 });
        const plane = new THREE.PlaneGeometry(LANE_W, length);
        plane.rotateX(-Math.PI / 2);
        // Gouttière : demi-cylindre ouvert vers le haut
        const gutter = new THREE.CylinderGeometry(GUTTER_W / 2, GUTTER_W / 2, length, 16, 1, true, Math.PI, Math.PI);
        gutter.rotateZ(Math.PI / 2);
        gutter.rotateY(Math.PI / 2);

        for (let i = -2; i <= 2; i++) {
            const x = i * LANE_PITCH;
            const lane = new THREE.Mesh(plane, i ? wood : polished);
            lane.position.set(x, 0, middle);
            lane.receiveShadow = true;
            this.scene.add(lane);
            this.hidden.push(lane);
            [-1, 1].forEach((side) => {
                const channel = new THREE.Mesh(gutter, gutterMaterial);
                channel.position.set(x + side * (LANE_W + GUTTER_W) / 2, 0, middle);
                channel.scale.y = 0.85;
                channel.receiveShadow = true;
                this.scene.add(channel);
                this.hidden.push(channel);
            });
        }
        // Séparations entre les pistes
        for (let i = -2.5; i <= 2.5; i++) {
            this.hidden.push(this.box(0.6, 0.3, length, capMaterial, i * LANE_PITCH, -0.09, middle));
        }
    }

    // La piste du milieu est vernie : elle reflète les quilles et la boule. La salle est rendue
    // depuis sous le sol, et cette image est ajoutée au bois.
    addMirror(material) {
        material.onBeforeCompile = (shader) => {
            shader.uniforms.tMirror = { value: this.mirrorTarget.texture };
            shader.uniforms.mirrorMatrix = this.mirrorMatrix;
            shader.vertexShader = shader.vertexShader
                .replace('void main() {', 'uniform mat4 mirrorMatrix;\nvarying vec4 vMirror;\nvoid main() {')
                .replace('#include <project_vertex>', '#include <project_vertex>\nvMirror = mirrorMatrix * modelMatrix * vec4(position, 1.0);');
            shader.fragmentShader = shader.fragmentShader
                .replace('void main() {', 'uniform sampler2D tMirror;\nvarying vec4 vMirror;\nvoid main() {')
                .replace('#include <tonemapping_fragment>', `
                    vec2 mirrorUv = vMirror.xy / vMirror.w;
                    vec3 mirrored = texture2D(tMirror, mirrorUv).rgb * 0.5
                        + texture2D(tMirror, mirrorUv + vec2(0.0, 0.004)).rgb * 0.25
                        + texture2D(tMirror, mirrorUv - vec2(0.0, 0.004)).rgb * 0.25;
                    float grazing = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 2.0);
                    gl_FragColor.rgb = mix(gl_FragColor.rgb, mirrored, 0.14 + 0.5 * grazing);
                    #include <tonemapping_fragment>`);
        };
    }

    // Machine : fronton, parois, fosse, barre de balayage et plateau qui repose les quilles
    buildMachine() {
        const signHeight = 2.5;
        const signY = SIGN_BOTTOM + signHeight / 2;
        const [canvas] = canvas2d(2048, 720);
        this.signCanvas = canvas;
        this.signTexture = canvasTexture(canvas, this.anisotropy);
        this.setSign(this.signText);
        const sign = new THREE.Mesh(
            new THREE.PlaneGeometry(LANE_PITCH, signHeight),
            new THREE.MeshBasicMaterial({ map: this.signTexture })
        );
        sign.position.set(0, signY, SIGN_Z + 0.02);
        this.scene.add(sign);
        const panelMaterial = this.material({ map: sidePanelTexture() });
        [-2, -1, 1, 2].forEach((i) => {
            const panel = new THREE.Mesh(new THREE.PlaneGeometry(LANE_PITCH, signHeight), panelMaterial);
            panel.position.set(i * LANE_PITCH, signY, SIGN_Z + 0.02);
            this.scene.add(panel);
        });
        const trim = this.material({ color: CREAM, roughness: 0.35 });
        const span = 5 * LANE_PITCH;
        this.box(span, signHeight, 0.3, this.material({ color: 0x6b2a1a }), 0, signY, SIGN_Z - 0.16);
        this.box(span, 0.16, 0.5, trim, 0, SIGN_BOTTOM, SIGN_Z);
        this.box(span, 0.16, 0.5, trim, 0, SIGN_BOTTOM + signHeight, SIGN_Z);

        // Ampoules autour du fronton central
        const spots = [];
        const across = 17;
        for (let k = 0; k <= across; k++) spots.push([(k / across - 0.5) * (LANE_PITCH - 0.3), signHeight - 0.2]);
        for (let k = 1; k < 5; k++) spots.push([(LANE_PITCH - 0.3) / 2, signHeight - 0.2 - (k / 5) * (signHeight - 0.4)]);
        for (let k = across; k >= 0; k--) spots.push([(k / across - 0.5) * (LANE_PITCH - 0.3), 0.2]);
        for (let k = 4; k >= 1; k--) spots.push([-(LANE_PITCH - 0.3) / 2, signHeight - 0.2 - (k / 5) * (signHeight - 0.4)]);
        this.bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 12, 10), new THREE.MeshBasicMaterial(), spots.length);
        const matrix = new THREE.Matrix4();
        spots.forEach(([x, y], i) => {
            this.bulbs.setMatrixAt(i, matrix.makeTranslation(x, SIGN_BOTTOM + y, SIGN_Z + 0.08));
            this.bulbs.setColorAt(i, new THREE.Color(0xffe08a));
        });
        this.scene.add(this.bulbs);

        // Parois entre les pistes, au niveau des quilles, et fosse sombre
        const depth = 8.7;
        for (let i = -2.5; i <= 2.5; i++) {
            this.box(0.6, SIGN_BOTTOM, depth, this.material({ color: 0xead7a8 }), i * LANE_PITCH, SIGN_BOTTOM / 2, SIGN_Z + 0.2 - depth / 2);
            this.box(0.62, SIGN_BOTTOM, 0.1, this.material({ color: RED, roughness: 0.4 }), i * LANE_PITCH, SIGN_BOTTOM / 2, SIGN_Z + 0.24);
        }
        const dark = this.material({ color: 0x2a1512, roughness: 1, envMapIntensity: 0.1 });
        this.box(span, 6, 0.2, dark, 0, 1, -7.7);
        this.hidden.push(
            this.box(span, 0.2, 2.6, dark, 0, -1.7, DECK_END - 1.2),
            this.box(span, 1.6, 0.1, dark, 0, -0.86, DECK_END - 0.06)
        );
        this.box(span, 0.1, depth, dark, 0, SIGN_BOTTOM + 0.5, SIGN_Z - depth / 2);

        // Barre de balayage et plateau : cachés au-dessus de l'ouverture quand ils ne servent pas
        this.sweep = new THREE.Group();
        const width = LANE_W + 2 * GUTTER_W - 0.1;
        this.box(width, 0.55, 0.12, this.material({ color: RED, roughness: 0.35 }), 0, 0.33, 0, this.sweep);
        this.box(width, 0.1, 0.14, trim, 0, 0.33, 0, this.sweep);
        [-1, 1].forEach(side => this.box(0.12, 2.6, 0.12, trim, side * (width / 2 - 0.1), 1.6, 0, this.sweep));
        this.sweep.traverse((node) => { node.castShadow = true; });
        this.sweep.visible = false;
        this.scene.add(this.sweep);
        this.plate = this.box(LANE_W + 0.6, 0.22, 4.9, this.material({ color: 0x8d99a6, roughness: 0.35, metalness: 0.4 }), 0, 0, -1.9);
        this.plate.visible = false;

        this.buildNeighbours();
    }

    // Vraies quilles blanches sur les pistes voisines
    buildNeighbours() {
        const height = 1.75;
        const points = [[0, 0.13], [0.1, 0.16], [0.35, 0.235], [0.55, 0.26], [0.8, 0.22], [1.05, 0.13], [1.2, 0.105], [1.4, 0.13], [1.6, 0.14], [1.71, 0.09], [height, 0.001]]
            .map(([y, r]) => new THREE.Vector2(r, y));
        const smooth = new THREE.SplineCurve(points).getPoints(36).map(point => new THREE.Vector2(Math.max(0.001, point.x), point.y));
        const [canvas, ctx] = canvas2d(8, 256);
        ctx.fillStyle = '#fdfaf2';
        ctx.fillRect(0, 0, 8, 256);
        ctx.fillStyle = '#c4302b';
        ctx.fillRect(0, 74, 8, 9);
        ctx.fillRect(0, 90, 8, 9);
        const geometry = new THREE.LatheGeometry(smooth, 20);
        const pins = new THREE.InstancedMesh(geometry, this.material({ map: canvasTexture(canvas), roughness: 0.25 }), 40);
        const matrix = new THREE.Matrix4();
        let index = 0;
        [-2, -1, 1, 2].forEach((lane) => {
            for (let row = 0; row < 4; row++) {
                for (let k = 0; k <= row; k++) {
                    matrix.makeTranslation(lane * LANE_PITCH + (k - row / 2) * 1.05, 0, -1.4 - row * 0.92);
                    pins.setMatrixAt(index++, matrix);
                }
            }
        });
        this.scene.add(pins);
    }

    buildRoom() {
        const wall = wallTexture();
        const length = LANE_START + 8;
        const middle = LANE_START - length / 2;
        [-1, 1].forEach((side) => {
            const texture = wall.clone();
            texture.repeat.set(5, 1);
            const mesh = new THREE.Mesh(new THREE.PlaneGeometry(length, CEILING), this.material({ map: texture, roughness: 0.9 }));
            mesh.position.set(side * (ROOM_W / 2 - 2.4), CEILING / 2, middle);
            mesh.rotation.y = -side * Math.PI / 2;
            this.scene.add(mesh);
        });
        const top = SIGN_BOTTOM + 2.5;
        const back = wall.clone();
        back.repeat.set(9, 0.55);
        back.offset.set(0, 0.42);
        const backWall = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W, CEILING - top), this.material({ map: back, roughness: 0.9 }));
        backWall.position.set(0, (CEILING + top) / 2, SIGN_Z - 0.3);
        this.scene.add(backWall);
        const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W, length), this.material({ color: 0xf3e2ba, roughness: 1 }));
        ceiling.rotation.x = Math.PI / 2;
        ceiling.position.set(0, CEILING, middle);
        this.scene.add(ceiling);
        const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W, length), this.material({ color: 0x7a4a26, roughness: 0.8 }));
        floor.rotation.x = -Math.PI / 2;
        floor.position.set(0, -0.4, middle + 2.5);
        this.scene.add(floor);
        this.hidden.push(floor);

        // Suspensions : globes crème et abat-jour colorés
        const glow = new THREE.MeshBasicMaterial({ color: 0xfff3cf });
        const cord = this.material({ color: 0x3a2214 });
        const shades = [RED, TEAL, 0xe9b44c].map(color => this.material({ color, roughness: 0.35, side: THREE.DoubleSide }));
        const shadeGeometry = new THREE.CylinderGeometry(0.16, 0.72, 0.55, 28, 1, true);
        const globe = new THREE.SphereGeometry(0.34, 20, 14);
        for (let row = 0; row < 3; row++) {
            for (let i = -2; i <= 2; i++) {
                const x = (i + 0.5 * (row % 2)) * LANE_PITCH;
                const z = 1.5 + row * 5;
                const y = 7.3;
                const shade = new THREE.Mesh(shadeGeometry, shades[(row + i + 6) % 3]);
                shade.position.set(x, y, z);
                const bulb = new THREE.Mesh(globe, glow);
                bulb.position.set(x, y - 0.22, z);
                this.scene.add(shade, bulb);
                this.box(0.04, CEILING - y, 0.04, cord, x, (CEILING + y) / 2, z);
            }
        }
    }

    buildBall() {
        const [canvas] = canvas2d(1024, 512);
        this.ballCanvas = canvas;
        drawBall(canvas, null);
        this.ballTexture = canvasTexture(canvas, this.anisotropy);
        this.ball = new THREE.Mesh(
            new THREE.SphereGeometry(BALL_R, 64, 40),
            new THREE.MeshPhysicalMaterial({ map: this.ballTexture, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 0.55 })
        );
        this.ball.castShadow = true;
        this.scene.add(this.ball);
    }

    // Image collée sur la boule (null : boule marbrée)
    async setBallImage(url) {
        this.ballImage = url;
        const image = url ? await loadImage(url) : null;
        if (this.ballImage !== url) return;
        try {
            drawBall(this.ballCanvas, image);
        } catch (error) {
            console.warn("Impossible d'afficher l'image sur la boule :", error);
            drawBall(this.ballCanvas, null);
        }
        this.ballTexture.needsUpdate = true;
    }

    setSign(text) {
        this.signText = text;
        drawSign(this.signCanvas, text);
        this.signTexture.needsUpdate = true;
    }

    // Les ampoules du fronton courent, plus vite pendant le lancer
    updateBulbs(time, speed) {
        const phase = Math.floor(time * speed);
        if (phase === this.bulbPhase) return;
        this.bulbPhase = phase;
        const on = new THREE.Color(0xfff0b0);
        const off = new THREE.Color(0x9a5a1c);
        for (let i = 0; i < this.bulbs.count; i++) this.bulbs.setColorAt(i, (i + phase) % 3 ? on : off);
        this.bulbs.instanceColor.needsUpdate = true;
    }

    resize() {
        const width = window.innerWidth;
        const height = window.innerHeight;
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        this.renderer.setPixelRatio(ratio);
        this.renderer.setSize(width, height, false);
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.mirrorTarget.setSize(Math.max(1, Math.round(width * ratio / 2)), Math.max(1, Math.round(height * ratio / 2)));
        // Sur un écran étroit, la caméra recule pour garder toute la piste
        this.pullBack = Math.min(2.4, Math.max(1, 1.02 / this.camera.aspect));
    }

    render() {
        const { camera, mirrorCamera, renderer } = this;
        camera.lookAt(this.look);
        camera.updateMatrixWorld();
        // Reflet de la piste : même vue, depuis sous le sol
        mirrorCamera.fov = camera.fov;
        mirrorCamera.aspect = camera.aspect;
        mirrorCamera.position.set(camera.position.x, -camera.position.y, camera.position.z);
        mirrorCamera.lookAt(this.look.x, -this.look.y, this.look.z);
        mirrorCamera.updateProjectionMatrix();
        mirrorCamera.updateMatrixWorld();
        this.mirrorMatrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
            .multiply(mirrorCamera.projectionMatrix).multiply(mirrorCamera.matrixWorldInverse);
        this.hidden.forEach((node) => { node.visible = false; });
        renderer.setRenderTarget(this.mirrorTarget);
        renderer.render(this.scene, mirrorCamera);
        renderer.setRenderTarget(null);
        this.hidden.forEach((node) => { node.visible = true; });
        renderer.shadowMap.autoUpdate = false;
        renderer.render(this.scene, camera);
        renderer.shadowMap.autoUpdate = true;
    }

    dispose() {
        this.scene.traverse((node) => {
            if (!node.isMesh) return;
            if (node.geometry !== bodyGeometry) node.geometry.dispose();
            node.material.map?.dispose();
            node.material.dispose();
        });
        this.environment.dispose();
        this.mirrorTarget.dispose();
        this.renderer.dispose();
        this.canvas.remove();
    }
}

// Détourage de la tête (cheveux + visage, sans le cou ni le fond) pour les quilles du Bowling humain.
// Le visage est repéré par faceCrop.js, puis MediaPipe Image Segmenter (modèle « selfie multiclass »,
// ~16 Mo, téléchargé à la première utilisation du mode) sépare cheveux, visage et arrière-plan.
// Tout se passe dans le navigateur : les photos ne sont envoyées nulle part.
//
// cutoutHead(url) renvoie une promesse de { canvas, chin, skin } :
// - canvas : la tête sur fond transparent, au plus près ;
// - chin : hauteur du menton dans l'image, de 0 (haut) à 1 (bas) — des cheveux longs descendent plus bas ;
// - skin : couleur de peau moyenne.
// null si le détourage est impossible (pas de visage, hors ligne…).

import { VISION_URL, WASM_URL, loadImage, locateFace, sampleSkin } from './faceCrop.js';

const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite';

// Classes du modèle
const HAIR = 1;
const FACE = 3;
const ACCESSORY = 5;           // lunettes, chapeau, casque…

const SIZE = 512;              // px, zone analysée autour de la tête
const ZONE_SCALE = 3;          // côté de cette zone, en côtés de la boîte du visage
const ZONE_RAISE = 0.12;       // la zone est centrée un peu au-dessus du visage
const ACCESSORY_REACH = 0.32;  // les accessoires ne comptent que près du visage (part de la zone)
const MIN_FACE_AREA = 0.01;    // part minimale de la zone occupée par le visage
const MODEL_SIZE = 16.4e6;     // octets, si le serveur n'annonce pas la taille du modèle

let segmenterPromise = null;
let modelProgress = 0;         // part du modèle déjà téléchargée, de 0 à 1
const cutouts = new Map();     // url → promesse du détourage
let queue = Promise.resolve(); // un détourage à la fois, pour ne pas figer l'animation

export function cutoutModelProgress() {
    return modelProgress;
}

// Télécharge le modèle en suivant sa progression (servi par le cache du navigateur ensuite)
async function downloadModel() {
    const response = await fetch(MODEL_URL);
    if (!response.ok) throw new Error(`Modèle de détourage indisponible (${response.status})`);
    const total = Number(response.headers.get('content-length')) || MODEL_SIZE;
    const reader = response.body.getReader();
    const chunks = [];
    let received = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        received += value.length;
        modelProgress = Math.min(1, received / total);
    }
    modelProgress = 1;
    const model = new Uint8Array(received);
    let offset = 0;
    chunks.forEach((chunk) => {
        model.set(chunk, offset);
        offset += chunk.length;
    });
    return model;
}

function loadSegmenter() {
    if (!segmenterPromise) {
        segmenterPromise = (async () => {
            const { FilesetResolver, ImageSegmenter } = await import(VISION_URL);
            const [fileset, model] = await Promise.all([FilesetResolver.forVisionTasks(WASM_URL), downloadModel()]);
            return ImageSegmenter.createFromOptions(fileset, {
                baseOptions: { modelAssetBuffer: model, delegate: 'CPU' },
                runningMode: 'IMAGE',
                outputCategoryMask: false,
                outputConfidenceMasks: true
            });
        })().catch((error) => {
            console.warn('Détourage indisponible, les têtes seront en ovale :', error);
            return null;
        });
    }
    return segmenterPromise;
}

export function cutoutHead(url) {
    if (!url) return Promise.resolve(null);
    if (!cutouts.has(url)) {
        const task = queue
            .then(() => new Promise(resolve => setTimeout(resolve, 30)))
            .then(() => detectAndCut(url))
            .catch((error) => {
                console.warn('Détourage de la tête impossible :', error);
                return null;
            });
        queue = task;
        cutouts.set(url, task);
    }
    return cutouts.get(url);
}

function newCanvas(width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
}

async function detectAndCut(url) {
    const img = await loadImage(url);
    if (!img) return null;
    const face = await locateFace(img);
    if (!face) return null;
    const segmenter = await loadSegmenter();
    if (!segmenter) return null;

    // Zone carrée autour de la tête, visage redressé (transparente hors de la photo)
    const zone = newCanvas(SIZE, SIZE);
    const ctx = zone.getContext('2d', { willReadFrequently: true });
    const raise = face.size * ZONE_RAISE;
    const scale = SIZE / (face.size * ZONE_SCALE);
    ctx.translate(SIZE / 2, SIZE / 2);
    ctx.scale(scale, scale);
    ctx.rotate(-face.angle);
    ctx.translate(-(face.cx + Math.sin(face.angle) * raise), -(face.cy - Math.cos(face.angle) * raise));
    ctx.drawImage(img, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // Le modèle attend une image opaque
    const opaque = newCanvas(SIZE, SIZE);
    const opaqueCtx = opaque.getContext('2d');
    opaqueCtx.fillStyle = '#808080';
    opaqueCtx.fillRect(0, 0, SIZE, SIZE);
    opaqueCtx.drawImage(zone, 0, 0);

    const { head, faceMask } = segment(segmenter, opaque);
    const kept = keepMainShape(head, faceMask);
    if (!kept) return null;

    // Découpe : bord adouci, tout le reste devient transparent
    const pixels = ctx.getImageData(0, 0, SIZE, SIZE);
    let left = SIZE, right = 0, top = SIZE, bottom = 0, chinY = 0;
    for (let y = 0, i = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++, i++) {
            const edge = kept[i] ? Math.min(1, Math.max(0, (head[i] - 0.3) / 0.4)) : 0;
            pixels.data[i * 4 + 3] *= edge;
            if (pixels.data[i * 4 + 3] < 40) continue;
            if (x < left) left = x;
            if (x > right) right = x;
            if (y < top) top = y;
            bottom = y;
            if (faceMask[i] > 0.5) chinY = y;
        }
    }
    if (right <= left || chinY <= top) return null;
    ctx.putImageData(pixels, 0, 0);

    const width = right - left + 1;
    const height = bottom - top + 1;
    const canvas = newCanvas(width, height);
    canvas.getContext('2d').drawImage(zone, left, top, width, height, 0, 0, width, height);
    return { canvas, chin: (chinY - top + 1) / height, skin: sampleSkin(img, face.box) };
}

// Probabilité, pour chaque pixel, d'appartenir à la tête et au visage
function segment(segmenter, image) {
    const result = segmenter.segment(image);
    try {
        const masks = result.confidenceMasks;
        const { width, height } = masks[0];
        const hair = masks[HAIR].getAsFloat32Array();
        const face = masks[FACE].getAsFloat32Array();
        const accessory = masks[ACCESSORY].getAsFloat32Array();
        const head = new Float32Array(SIZE * SIZE);
        const faceMask = new Float32Array(SIZE * SIZE);
        const center = SIZE * (0.5 + ZONE_RAISE / ZONE_SCALE);
        for (let y = 0, i = 0; y < SIZE; y++) {
            const row = Math.floor((y * height) / SIZE) * width;
            for (let x = 0; x < SIZE; x++, i++) {
                const j = row + Math.floor((x * width) / SIZE);
                const near = Math.hypot(x - SIZE / 2, y - center) < SIZE * ACCESSORY_REACH;
                head[i] = hair[j] + face[j] + (near ? accessory[j] : 0);
                faceMask[i] = face[j];
            }
        }
        return { head, faceMask };
    } finally {
        result.close?.();
    }
}

// Garde la forme qui contient le visage central (les têtes voisines sont écartées) :
// remplissage de proche en proche depuis les pixels de visage du centre
function keepMainShape(head, faceMask) {
    const kept = new Uint8Array(SIZE * SIZE);
    const stack = [];
    const from = Math.floor(SIZE * 0.4);
    const to = Math.floor(SIZE * 0.65);
    for (let y = from; y < to; y++) {
        for (let x = from; x < SIZE - from; x++) {
            const i = y * SIZE + x;
            if (faceMask[i] > 0.5) {
                kept[i] = 1;
                stack.push(i);
            }
        }
    }
    let faceArea = 0;
    while (stack.length) {
        const i = stack.pop();
        if (faceMask[i] > 0.5) faceArea++;
        const x = i % SIZE;
        if (x > 0) visit(i - 1);
        if (x < SIZE - 1) visit(i + 1);
        if (i >= SIZE) visit(i - SIZE);
        if (i < SIZE * (SIZE - 1)) visit(i + SIZE);
    }
    return faceArea >= SIZE * SIZE * MIN_FACE_AREA ? kept : null;

    function visit(i) {
        if (kept[i] || head[i] <= 0.3) return;
        kept[i] = 1;
        stack.push(i);
    }
}

// Recadrage automatique des photos sur le visage, pour les têtes des suspects de la parade
// d'identification. La détection utilise MediaPipe Face Detector (BlazeFace), chargé depuis
// un CDN la première fois qu'on en a besoin : les autres modes ne le téléchargent pas.
//
// cropFace(url) renvoie une promesse de { src, skin } :
// - src : image recadrée sur la tête (ovale 5:6, yeux à l'horizontale) en data URL ;
// - skin : couleur de peau moyenne relevée sur les joues (pour les mains du suspect).
// Sans visage détecté (ou si la librairie ne se charge pas), elle renvoie null :
// la photo d'origine est alors affichée, centrée.

const VISION_VERSION = '1.3.0';
export const VISION_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VISION_VERSION}/vision_bundle.mjs`;
export const WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VISION_VERSION}/wasm`;
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';

const OUT_WIDTH = 200;
const OUT_HEIGHT = 240;          // même proportion que la tête dessinée
const HEAD_SCALE = 1.7;          // hauteur de la tête recadrée, en côtés de la boîte du visage
const HEAD_RAISE = 0.14;         // la tête est centrée un peu au-dessus du visage (front, cheveux)

let detectorPromise = null;
const crops = new Map();         // url → promesse du recadrage

// Charge le détecteur une seule fois ; null s'il n'est pas disponible (hors ligne…)
export function loadFaceDetector() {
    if (!detectorPromise) {
        detectorPromise = (async () => {
            const { FilesetResolver, FaceDetector } = await import(VISION_URL);
            const fileset = await FilesetResolver.forVisionTasks(WASM_URL);
            return FaceDetector.createFromOptions(fileset, {
                // Quelques photos à analyser : le processeur suffit, et marche partout
                baseOptions: { modelAssetPath: MODEL_URL, delegate: 'CPU' },
                runningMode: 'IMAGE',
                minDetectionConfidence: 0.5
            });
        })().catch((error) => {
            console.warn('Détection des visages indisponible, les photos seront centrées :', error);
            return null;
        });
    }
    return detectorPromise;
}

export function cropFace(url) {
    if (!url) return Promise.resolve(null);
    if (!crops.has(url)) {
        crops.set(url, detectAndCrop(url).catch((error) => {
            console.warn('Recadrage du visage impossible :', error);
            return null;
        }));
    }
    return crops.get(url);
}

// Repère le visage principal d'une image : centre et côté de sa boîte (px), inclinaison
// (radians, sens horaire). null si aucun visage n'est trouvé.
export async function locateFace(img) {
    const detector = await loadFaceDetector();
    if (!detector) return null;

    const detections = detector.detect(img).detections || [];
    // Le visage le plus grand (au premier plan), parmi ceux qui ont une boîte
    const face = detections
        .filter(d => d.boundingBox && d.boundingBox.width > 0)
        .sort((a, b) => area(b.boundingBox) - area(a.boundingBox))[0];
    if (!face) return null;

    const box = face.boundingBox;
    const cx = box.originX + box.width / 2;
    const cy = box.originY + box.height / 2;
    // La boîte n'est pas tournée avec le visage : on prend son plus grand côté
    return { box, cx, cy, size: Math.max(box.width, box.height), angle: eyeAngle(face.keypoints, img) };
}

async function detectAndCrop(url) {
    const img = await loadImage(url);
    if (!img) return null;
    const face = await locateFace(img);
    if (!face) return null;
    const { box, cx, cy, size, angle } = face;

    // Centre de la tête : un peu au-dessus du visage, dans l'axe du visage (s'il est penché)
    const raise = size * HEAD_RAISE;
    const headX = cx + Math.sin(angle) * raise;
    const headY = cy - Math.cos(angle) * raise;
    const headHeight = size * HEAD_SCALE;

    const canvas = document.createElement('canvas');
    canvas.width = OUT_WIDTH;
    canvas.height = OUT_HEIGHT;
    const ctx = canvas.getContext('2d');
    const skin = sampleSkin(img, box);
    // Si la tête dépasse de la photo, le bord est rempli avec la couleur de peau
    ctx.fillStyle = skin || '#c9a184';
    ctx.fillRect(0, 0, OUT_WIDTH, OUT_HEIGHT);
    ctx.translate(OUT_WIDTH / 2, OUT_HEIGHT / 2);
    ctx.scale(OUT_HEIGHT / headHeight, OUT_HEIGHT / headHeight);
    ctx.rotate(-angle);
    ctx.translate(-headX, -headY);
    ctx.drawImage(img, 0, 0);

    return { src: canvas.toDataURL('image/webp', 0.9), skin };
}

function area(box) {
    return box.width * box.height;
}

// Inclinaison de la tête (radians, sens horaire), pour la redresser ; 0 sans repères.
// Repères de BlazeFace : 0 et 1 les yeux, 3 la bouche. Le vecteur bouche → milieu des yeux
// donne le haut du visage, même pour une photo tournée d'un quart de tour.
function eyeAngle(keypoints, img) {
    if (!keypoints || keypoints.length < 4) return 0;
    const [eyeA, eyeB, , mouth] = keypoints;
    const upX = ((eyeA.x + eyeB.x) / 2 - mouth.x) * img.naturalWidth;
    const upY = ((eyeA.y + eyeB.y) / 2 - mouth.y) * img.naturalHeight;
    if (Math.hypot(upX, upY) < 1) return 0;
    return Math.atan2(upX, -upY);
}

// Couleur moyenne des joues et du nez, sous les yeux
export function sampleSkin(img, box) {
    try {
        const canvas = document.createElement('canvas');
        canvas.width = 6;
        canvas.height = 4;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img,
            box.originX + box.width * 0.25, box.originY + box.height * 0.5,
            box.width * 0.5, box.height * 0.25,
            0, 0, canvas.width, canvas.height);
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        let r = 0, g = 0, b = 0;
        const n = data.length / 4;
        for (let i = 0; i < data.length; i += 4) {
            r += data[i];
            g += data[i + 1];
            b += data[i + 2];
        }
        const hex = (v) => Math.round(v / n).toString(16).padStart(2, '0');
        return `#${hex(r)}${hex(g)}${hex(b)}`;
    } catch (_) {
        // Image d'un autre site sans autorisation : pas de lecture des pixels
        return null;
    }
}

export function loadImage(url) {
    return new Promise((resolve) => {
        const img = new Image();
        if (!url.startsWith('data:')) img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = url;
    });
}

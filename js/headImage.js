// Têtes détourées (cheveux compris) prêtes à poser sur un personnage en HTML/CSS : La course à
// élimination et la Parade d'identification. Le détourage est fait par headCutout.js.
//
// headImage(url, ink) renvoie une promesse de { src, width, height, chin, skin } : l'image, sa
// taille (px), la hauteur du menton (px) et la couleur de peau. `ink` : couleur du trait qui
// cerne la tête, null pour aucun. null si le détourage est impossible (pas de visage, hors ligne…).

import { cutoutHead } from './headCutout.js';

const images = new Map();     // trait + url → promesse de la tête

export function headImage(url, ink = null) {
    const key = `${ink} ${url}`;
    if (!images.has(key)) images.set(key, cutoutHead(url).then(head => head && toImage(head, ink)));
    return images.get(key);
}

function toImage({ canvas: shape, chin, skin }, ink) {
    const line = ink ? Math.max(2, Math.round(shape.height * chin * 0.028)) : 0;
    const pad = line + 1;
    const canvas = document.createElement('canvas');
    canvas.width = shape.width + 2 * pad;
    canvas.height = shape.height + 2 * pad;
    const ctx = canvas.getContext('2d');
    if (ink) {
        // Le trait : la silhouette remplie d'encre, décalée dans toutes les directions
        for (let i = 0; i < 20; i++) {
            const angle = (i / 20) * Math.PI * 2;
            ctx.drawImage(shape, pad + Math.cos(angle) * line, pad + Math.sin(angle) * line);
        }
        ctx.globalCompositeOperation = 'source-in';
        ctx.fillStyle = ink;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.globalCompositeOperation = 'source-over';
    }
    ctx.drawImage(shape, pad, pad);
    return {
        src: canvas.toDataURL('image/webp', 0.92),
        width: canvas.width, height: canvas.height,
        chin: pad + shape.height * chin,
        skin
    };
}

// Carte du mode Le tour du monde : peint la planète (mers, continents, déserts, glaces, frontières)
// sur un canvas, pour le globe entier ou pour les environs d'un pays, vus de près.
// Les contours viennent de planeWorld.js ; tout est dessiné en degrés (x = longitude, y = -latitude).

import { WORLD } from './planeWorld.js';

const LAND = '#7cc062';
const OCEAN = ['#1b5fae', '#2f8fd6'];   // aux pôles, à l'équateur

// Taches de climat, dessinées sur les terres : [lon, lat, rayon en longitude, en latitude, couleur, force]
const CLIMATES = [
    // Forêts tropicales
    [-61, -4, 17, 12, '#3f9c4a', 0.95], [21, 0, 14, 8, '#3f9c4a', 0.9], [110, 2, 24, 12, '#46a24e', 0.9], [-88, 15, 11, 6, '#4aa552', 0.8], [102, 18, 11, 10, '#58ab54', 0.8],
    // Déserts et savanes
    [4, 24, 30, 11, '#efd08d', 1], [27, 23, 14, 10, '#efd08d', 1], [47, 23, 15, 12, '#ecc988', 1], [60, 32, 12, 8, '#dfc284', 0.9], [66, 42, 15, 7, '#d9c98a', 0.85],
    [90, 40, 17, 6, '#e2c88f', 0.95], [104, 43, 11, 5, '#e2c88f', 0.9], [72, 27, 6, 6, '#e3cb8e', 0.8], [132, -25, 17, 10, '#e2a566', 1], [21, -23, 9, 8, '#dfbd7c', 0.9],
    [-109, 32, 9, 8, '#dfbf83', 0.9], [-69, -23, 4, 11, '#dcb97f', 0.9], [-69, -43, 6, 9, '#cdb87e', 0.75], [40, 5, 9, 9, '#d3c077', 0.8], [17, 13, 26, 4, '#c9c273', 0.7],
    // Montagnes et toundra
    [86, 33, 14, 5, '#cbbfa6', 0.85], [-113, 47, 7, 11, '#8fae74', 0.6], [100, 62, 60, 8, '#4f9868', 0.8], [-100, 57, 40, 7, '#4f9868', 0.75], [20, 62, 14, 5, '#4f9868', 0.7]
];

let decoded = null;

// Anneaux de chaque pays : { id, rings: [[[lon, lat], …], …] }
function countries() {
    if (decoded) return decoded;
    const { scale, translate } = WORLD.transform;
    const arcs = WORLD.arcs.map((flat) => {
        const points = [];
        let x = 0;
        let y = 0;
        for (let i = 0; i < flat.length; i += 2) {
            x += flat[i];
            y += flat[i + 1];
            points.push([x * scale[0] + translate[0], y * scale[1] + translate[1]]);
        }
        return points;
    });
    decoded = WORLD.countries.map(([id, polygons]) => {
        const rings = polygons.flat().map((ring) => {
            const points = [];
            ring.forEach((index) => {
                const arc = index < 0 ? [...arcs[~index]].reverse() : arcs[index];
                points.push(...(points.length ? arc.slice(1) : arc));
            });
            return points;
        });
        const path = new Path2D();
        const draw = (points, shift = 0) => {
            points.forEach(([lon, lat], i) => (i ? path.lineTo(lon + shift, -lat) : path.moveTo(lon + shift, -lat)));
            path.closePath();
        };
        rings.forEach((points) => {
            const crosses = id !== 'AQ' && points.some(([lon], i) => i && Math.abs(lon - points[i - 1][0]) > 180);
            if (!crosses) return draw(points);
            // À cheval sur le 180e méridien (Fidji…) : le contour est tracé des deux côtés de la carte,
            // sans quoi il la traverserait de part en part
            const whole = points.map(([lon, lat]) => [lon < 0 ? lon + 360 : lon, lat]);
            draw(whole);
            draw(whole, -360);
        });
        return { id, path };
    });
    return decoded;
}

function newCanvas(width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
}

// Peint la zone [west, east] × [south, north]. `highlight` : pays mis en valeur.
function paint(canvas, { west, east, south, north }, highlight = null) {
    const ctx = canvas.getContext('2d');
    const { width, height } = canvas;
    const kx = width / (east - west);
    const ky = height / (north - south);
    const degrees = () => ctx.setTransform(kx, 0, 0, ky, -west * kx, north * ky);
    degrees();

    const sea = ctx.createLinearGradient(0, -90, 0, 90);
    [[0, OCEAN[0]], [0.5, OCEAN[1]], [1, OCEAN[0]]].forEach(([stop, color]) => sea.addColorStop(stop, color));
    ctx.fillStyle = sea;
    ctx.fillRect(west, -north, east - west, north - south);

    const all = countries();
    // Hauts-fonds : la mer s'éclaircit près des côtes
    ctx.lineJoin = 'round';
    [[3.4, 'rgba(110, 205, 240, .2)'], [1.8, 'rgba(130, 220, 245, .3)'], [0.7, 'rgba(190, 240, 250, .6)']].forEach(([size, color]) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = size;
        all.forEach(({ path }) => ctx.stroke(path));
    });

    const lands = new Path2D();
    all.forEach(({ path }) => lands.addPath(path));
    ctx.save();
    ctx.clip(lands, 'evenodd');
    ctx.fillStyle = LAND;
    ctx.fillRect(west, -north, east - west, north - south);
    CLIMATES.forEach(([lon, lat, rx, ry, color, force]) => {
        ctx.save();
        ctx.translate(lon, -lat);
        ctx.scale(rx, ry);
        const blob = ctx.createRadialGradient(0, 0, 0, 0, 0, 1.35);
        blob.addColorStop(0, color);
        blob.addColorStop(0.55, color);
        blob.addColorStop(1, `${color}00`);
        ctx.globalAlpha = force;
        ctx.fillStyle = blob;
        ctx.fillRect(-1.4, -1.4, 2.8, 2.8);
        ctx.restore();
    });
    // Neige au nord et en Antarctique
    const snow = ctx.createLinearGradient(0, -90, 0, 90);
    [[0, 1], [0.1, 1], [0.15, 0.55], [0.19, 0], [0.8, 0], [0.84, 1], [1, 1]].forEach(([stop, alpha]) => snow.addColorStop(stop, `rgba(244, 249, 253, ${alpha})`));
    ctx.fillStyle = snow;
    ctx.fillRect(west, -north, east - west, north - south);
    ctx.fillStyle = '#f4f9fd';
    all.filter(({ id }) => id === 'GL' || id === 'AQ').forEach(({ path }) => ctx.fill(path, 'evenodd'));
    ctx.restore();

    // Frontières
    const thin = 1.6 / Math.sqrt(kx * ky);
    ctx.strokeStyle = 'rgba(255, 255, 255, .5)';
    ctx.lineWidth = Math.max(thin, highlight ? 0.05 : 0);
    all.forEach(({ path }) => ctx.stroke(path));

    const chosen = highlight && all.find(({ id }) => id === highlight);
    if (chosen) {
        // Le reste de la carte s'assombrit, le pays s'éclaire
        ctx.fillStyle = 'rgba(8, 26, 60, .3)';
        ctx.fillRect(west, -north, east - west, north - south);
        ctx.save();
        ctx.shadowColor = 'rgba(255, 240, 150, .95)';
        ctx.shadowBlur = width / 32;
        ctx.fillStyle = '#ffd24d';
        ctx.fill(chosen.path, 'evenodd');
        ctx.restore();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 0.22;
        ctx.stroke(chosen.path);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
}

export function paintGlobe(width) {
    const canvas = newCanvas(width, width / 2);
    paint(canvas, { west: -180, east: 180, south: -90, north: 90 });
    return canvas;
}

// Carte détaillée autour d'un pays ; elle se fond dans celle du globe vers les bords
export function paintRegion(canvas, area, highlight) {
    paint(canvas, area, highlight);
    const ctx = canvas.getContext('2d');
    const { width, height } = canvas;
    ctx.globalCompositeOperation = 'destination-in';
    ctx.setTransform(width / 2, 0, 0, height / 2, width / 2, height / 2);
    const fade = ctx.createRadialGradient(0, 0, 0.66, 0, 0, 0.98);
    fade.addColorStop(0, '#000');
    fade.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = fade;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
}

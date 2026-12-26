// Monuments du mode Le tour du monde : une maquette par pays (planeCountries.js), qui se voit de
// l'avion sur le globe, puis de près derrière l'élu qui vient d'atterrir.
//
// Repère d'une maquette : le sol est à y = 0, la caméra regarde depuis +z, le terrain a un rayon de
// 4. L'élu se pose à gauche, devant (x ≈ -1.5, z ≈ 1.6), et le drapeau est planté à x ≈ -3 : le
// monument est donc un peu à droite, et rien de haut ne doit se trouver devant eux.

import { Kit } from './planeKit.js';

const TAU = Math.PI * 2;

// Suite de nombres toujours identique : un décor « au hasard » ne change pas d'une fois à l'autre
function random(seed) {
    let state = seed;
    return () => {
        state = (state * 16807) % 2147483647;
        return state / 2147483647;
    };
}

// ---------- Végétation et petits décors ----------

function tree(k, x, z, s = 1, leaves = '#3f8f45', trunk = '#7a5230') {
    k.at({ x, z, s }, () => {
        k.cyl(0.05, 0.08, 0.4, trunk, 0, 0, 0, 6);
        k.ball(0.32, leaves, 0, 0.62, 0, 7);
        k.ball(0.23, leaves, 0.2, 0.5, 0.08, 7);
        k.ball(0.22, leaves, -0.18, 0.52, 0.05, 7);
    });
}

function pine(k, x, z, s = 1, color = '#2f6e4a', snow = null) {
    k.at({ x, z, s }, () => {
        k.cyl(0.05, 0.06, 0.2, '#6b4a2c', 0, 0, 0, 6);
        [[0.36, 0.5, 0.15], [0.28, 0.45, 0.42], [0.19, 0.4, 0.7]].forEach(([r, h, y]) => {
            k.cone(r, h, color, 0, y, 0, 7);
            if (snow) k.cone(r * 0.62, h * 0.62, snow, 0, y + h * 0.42, 0, 7);
        });
    });
}

function cypress(k, x, z, s = 1) {
    k.at({ x, z, s }, () => {
        k.cyl(0.04, 0.05, 0.15, '#6b4a2c', 0, 0, 0, 6);
        k.ball([0.16, 0.68, 0.16], '#2f6b3c', 0, 0.78, 0, 8);
    });
}

function palm(k, x, z, s = 1, lean = 0.15) {
    k.at({ x, z, s, rz: -lean }, () => {
        k.cyl(0.045, 0.075, 1.25, '#9a6f42', 0, 0, 0, 7);
        for (let i = 0; i < 7; i++) {
            k.at({ y: 1.24, ry: (i / 7) * TAU }, () => {
                k.at({ x: 0.2, y: 0.05, rz: 0.15 }, () => k.ball([0.24, 0.03, 0.09], '#3f9a4c', 0, 0, 0, 7));
                k.at({ x: 0.5, y: -0.05, rz: -0.75 }, () => k.ball([0.2, 0.025, 0.07], '#358a44', 0, 0, 0, 7));
            });
        }
        k.ball(0.07, '#7a4a25', 0.06, 1.17, 0.05, 6);
    });
}

function cactus(k, x, z, s = 1) {
    const green = '#4f9a55';
    k.at({ x, z, s }, () => {
        k.cyl(0.13, 0.14, 1.05, green, 0, 0, 0, 10);
        k.ball(0.13, green, 0, 1.05, 0, 10);
        [[-1, 0.42, 0.4], [1, 0.6, 0.32]].forEach(([side, y, up]) => {
            k.beam([0, y, 0], [side * 0.34, y, 0], 0.16, green, 9);
            k.ball(0.08, green, side * 0.34, y, 0, 9);
            k.cyl(0.08, 0.08, up, green, side * 0.34, y, 0, 9);
            k.ball(0.08, green, side * 0.34, y + up, 0, 9);
        });
        k.ball(0.06, '#ff6fa3', 0, 1.2, 0, 7);
    });
}

function hill(k, x, z, r, h, color) {
    k.ball([r, h, r], color, x, 0, z, 8);
}

// Bulbe : profil d'un dôme en oignon de rayon 1
const ONION = [[0.62, 0], [0.86, 0.16], [1, 0.45], [0.95, 0.78], [0.7, 1.12], [0.38, 1.42], [0.14, 1.72], [0.02, 2.05], [0, 2.1]];

function onion(k, r, color, x, y, z, sides = 24) {
    k.at({ x, y, z, s: r }, () => k.lathe(ONION, color, 0, 0, 0, sides));
}

// ---------- Monuments ----------

const LANDMARKS = {
    // Tour Eiffel
    FR(k) {
        const iron = '#8b6345';
        const dark = '#6f4c33';
        // Demi-largeur de la tour selon la hauteur
        const levels = [[0, 1.02], [0.42, 0.8], [0.86, 0.6], [1.3, 0.42], [1.72, 0.3], [2.2, 0.2], [2.7, 0.13], [3.3, 0.07]];
        k.at({ x: 0.95, z: -1.1, ry: 0.5, s: 1.12 }, () => {
            levels.slice(1).forEach(([y, w], i) => {
                const [y0, w0] = levels[i];
                const thick = 0.17 - i * 0.016;
                for (let side = 0; side < 4; side++) {
                    k.at({ ry: side * Math.PI / 2 }, () => {
                        k.beam([w0, y0, w0], [w, y, w], thick, iron);
                        if (i < 2) {
                            // Pieds séparés : le treillis reste près de chaque pilier
                            const gap0 = w0 * 0.42;
                            const gap = w * 0.42;
                            k.beam([gap0, y0, w0], [gap, y, w], thick * 0.7, iron);
                            k.beam([-gap0, y0, w0], [-gap, y, w], thick * 0.7, iron);
                            k.beam([w0, y0, w0], [gap, y, w], 0.05, dark);
                            k.beam([gap0, y0, w0], [w, y, w], 0.05, dark);
                            k.beam([-w0, y0, w0], [-gap, y, w], 0.05, dark);
                            k.beam([-gap0, y0, w0], [-w, y, w], 0.05, dark);
                        } else {
                            k.beam([-w0, y0, w0], [w, y, w], 0.05, dark);
                            k.beam([w0, y0, w0], [-w, y, w], 0.05, dark);
                        }
                    });
                }
            });
            // Arches entre les pieds
            for (let side = 0; side < 4; side++) {
                k.at({ ry: side * Math.PI / 2, y: 0.36, z: 0.83, rx: -0.4 }, () => {
                    k.add(new THREE.TorusGeometry(0.44, 0.035, 6, 16, Math.PI), dark);
                });
            }
            k.box(1.36, 0.1, 1.36, dark, 0, 0.84, 0);
            k.box(1.24, 0.09, 1.24, iron, 0, 0.94, 0);
            k.box(0.74, 0.1, 0.74, dark, 0, 1.68, 0);
            k.box(0.28, 0.12, 0.28, dark, 0, 3.24, 0);
            k.cyl(0.02, 0.05, 0.42, iron, 0, 3.34, 0, 6);
        });
        [[-2.9, -2.1], [-2.1, -2.7], [2.9, -1.3], [3.3, -0.3], [2.6, 0.6]].forEach(([x, z], i) => tree(k, x, z, 0.75 + (i % 3) * 0.12, i % 2 ? '#4c9c4a' : '#3d8a45'));
        [[-0.5, 0.4], [2.35, 0.15]].forEach(([x, z]) => k.ball([0.36, 0.16, 0.2], '#4ba04c', x, 0.08, z, 8));
    },

    // Big Ben, le Parlement, un bus et une cabine rouges
    GB(k) {
        const stone = '#d8b878';
        const dark = '#a98549';
        const slate = '#4d5b6b';
        k.at({ x: 0.7, z: -0.9, ry: -0.25 }, () => {
            k.box(0.84, 2.3, 0.84, stone);
            for (let side = 0; side < 4; side++) {
                k.at({ ry: side * Math.PI / 2 }, () => {
                    [-0.27, 0, 0.27].forEach(x => k.box(0.12, 1.85, 0.03, dark, x, 0.25, 0.42));
                    k.box(0.08, 3.1, 0.08, dark, 0.42, 0, 0.42);
                });
            }
            k.box(0.98, 0.1, 0.98, dark, 0, 2.2, 0);
            k.box(0.94, 0.78, 0.94, stone, 0, 2.3, 0);
            for (let side = 0; side < 4; side++) {
                k.at({ ry: side * Math.PI / 2, y: 2.69, z: 0.48 }, () => {
                    k.at({ rx: Math.PI / 2 }, () => {
                        k.cyl(0.36, 0.36, 0.03, '#2c3947', 0, -0.015, 0, 28);
                        k.cyl(0.31, 0.31, 0.05, '#fffdf2', 0, -0.015, 0, 28);
                    });
                    k.beam([0, 0, 0.05], [0, 0.24, 0.05], 0.04, '#1d2733');
                    k.beam([0, 0, 0.05], [0.16, -0.06, 0.05], 0.05, '#1d2733');
                });
            }
            k.box(1, 0.08, 1, dark, 0, 3.06, 0);
            k.pyramid(0.96, 0.96, 0.44, slate, 0, 3.14, 0);
            k.box(0.4, 0.14, 0.4, '#e8c050', 0, 3.4, 0);
            k.pyramid(0.44, 0.44, 0.62, slate, 0, 3.54, 0);
            k.ball(0.04, '#e8c050', 0, 4.16, 0, 7);
            // Le Parlement
            k.box(2.7, 1, 0.8, stone, 1.8, 0, -0.1);
            k.box(2.7, 0.12, 0.7, slate, 1.8, 1, -0.1);
            for (let i = 0; i < 8; i++) {
                k.box(0.07, 1.25, 0.1, dark, 0.6 + i * 0.35, 0, 0.32);
                k.cone(0.06, 0.2, dark, 0.6 + i * 0.35, 1.25, 0.32, 4);
                if (i < 7) k.arch(0.16, 0.62, '#5a4a38', 0.775 + i * 0.35, 0.2, 0.31);
            }
        });
        // Bus à impériale
        k.at({ x: 1.45, z: 1.05, ry: -0.2 }, () => {
            k.box(1.3, 0.78, 0.44, '#d3222a', 0, 0.1, 0);
            k.box(1.2, 0.17, 0.46, '#26323f', 0, 0.62, 0);
            k.box(1.2, 0.17, 0.46, '#26323f', 0, 0.3, 0);
            k.box(1.26, 0.04, 0.4, '#f4f0e6', 0, 0.88, 0);
            [-0.4, 0.42].forEach(x => k.at({ x, y: 0.12, z: 0.2, rx: Math.PI / 2 }, () => k.cyl(0.12, 0.12, 0.08, '#1b1f24', 0, -0.04, 0, 14)));
        });
        // Cabine téléphonique
        k.at({ x: -2.35, z: -0.7, ry: 0.3 }, () => {
            k.box(0.46, 1.05, 0.46, '#d3222a');
            k.box(0.3, 0.7, 0.48, '#dbe8ee', 0, 0.18, 0);
            [0.35, 0.55, 0.75].forEach(y => k.box(0.32, 0.03, 0.5, '#d3222a', 0, y, 0));
            k.dome(0.27, '#d3222a', 0, 1.05, 0, 0.35);
        });
        tree(k, 3.2, -0.2, 0.9);
        tree(k, -3.2, -2, 1);
    },

    // Pyramides de Gizeh et sphinx
    EG(k) {
        const sand = '#e0b766';
        const pyramid = (size, h, x, z, capped) => k.at({ x, z, ry: 0.55 }, () => {
            const steps = 14;
            for (let i = 0; i < steps; i++) {
                const w = size * (1 - i / steps);
                k.box(w, h / steps, w, i >= steps - 3 && capped ? '#f6e6bd' : i % 2 ? '#d9ac58' : sand, 0, (i * h) / steps, 0);
            }
        });
        pyramid(3.5, 2.9, 0.9, -1.5, false);
        pyramid(2.7, 2.2, 3, -2.1, true);
        pyramid(1.7, 1.3, -1.4, -2.3, false);
        // Sphinx
        k.at({ x: 1.75, z: 1, ry: -0.75, s: 1.05 }, () => {
            const stone = '#d2a355';
            k.ball([0.32, 0.28, 0.75], stone, 0, 0.3, -0.35, 10);
            k.box(0.5, 0.28, 1, stone, 0, 0, -0.3);
            [-0.17, 0.17].forEach(x => k.box(0.16, 0.16, 0.8, stone, x, 0, 0.55));
            k.box(0.34, 0.4, 0.3, stone, 0, 0.28, 0.2);
            k.slab([[-0.3, 0], [0.3, 0], [0.24, 0.42], [0.12, 0.56], [-0.12, 0.56], [-0.24, 0.42]], 0.24, '#c08f45', 0, 0.42, 0.26);
            k.ball([0.17, 0.21, 0.16], '#dcb06a', 0, 0.72, 0.36, 10);
            [-0.06, 0.06].forEach(x => k.ball(0.025, '#5a4020', x, 0.76, 0.51, 6));
        });
        palm(k, -2.5, -1.1, 0.95, 0.12);
        palm(k, 3.3, 0.1, 1, -0.12);
        palm(k, 2.95, 0.4, 0.75, 0.2);
    },

    // Mont Fuji, pagode, torii et cerisiers
    JP(k) {
        const snowLine = (x, y, z) => (y + 0.2 * Math.sin(Math.atan2(z, x) * 7) > 1.75 ? '#ffffff' : y > 0.8 ? '#5d7fae' : '#54789c');
        k.lathe([[2.9, 0], [2.1, 0.5], [1.45, 1.1], [0.98, 1.7], [0.66, 2.25], [0.42, 2.72], [0.34, 2.8], [0.2, 2.72], [0, 2.7]], snowLine, 0.9, 0, -2.2, 42);
        // Torii
        const red = '#d8392b';
        k.at({ x: 0.75, z: 0.55, ry: -0.18 }, () => {
            [-0.55, 0.55].forEach((x) => {
                k.cyl(0.07, 0.085, 1.35, red, x, 0, 0, 12);
                k.cyl(0.1, 0.1, 0.12, '#2a2a30', x, 0, 0, 12);
            });
            k.box(1.4, 0.1, 0.1, red, 0, 0.98, 0);
            k.box(0.12, 0.26, 0.08, red, 0, 1.06, 0);
            k.box(1.6, 0.11, 0.15, red, 0, 1.33, 0);
            k.slab([[-0.98, 0.14], [-0.9, 0.02], [-0.4, 0], [0.4, 0], [0.9, 0.02], [0.98, 0.14], [0.4, 0.1], [-0.4, 0.1]], 0.2, '#2a2a30', 0, 1.44, 0);
        });
        // Pagode à cinq étages
        k.at({ x: 2.65, z: -0.5, ry: -0.3 }, () => {
            for (let i = 0; i < 5; i++) {
                const w = 0.86 - i * 0.1;
                const y = i * 0.46;
                k.box(w * 0.78, 0.34, w * 0.78, '#f4ead6', 0, y, 0);
                [-1, 1].forEach(sx => [-1, 1].forEach(sz => k.box(0.05, 0.34, 0.05, red, sx * w * 0.37, y, sz * w * 0.37)));
                k.pagodaRoof(w * 1.55, w * 1.55, 0.24, 0, '#c4382c', 0, y + 0.3, 0);
            }
            k.cyl(0.02, 0.03, 0.55, '#e2b844', 0, 2.36, 0, 6);
        });
        const blossom = ['#ffb3cd', '#ff9fc0', '#ffc6da'];
        [[-2.2, -1], [-3, -1.9], [3.4, 0.35], [2, 0.95], [-0.9, -1]].forEach(([x, z], i) => tree(k, x, z, 0.85 + (i % 2) * 0.2, blossom[i % 3], '#5f4334'));
    },

    // Porte Gwanghwamun du palais Gyeongbokgung, tour N de Séoul
    KR(k) {
        const green = '#2f7d6b';
        const red = '#b8352c';
        const tile = '#3d4650';
        // La tour N, sur le mont Namsan
        hill(k, -0.75, -2.7, 1.5, 1.05, '#5f9d58');
        hill(k, 2.7, -2.9, 1.7, 0.9, '#6fae62');
        k.at({ x: -0.75, y: 0.95, z: -2.6 }, () => {
            k.cyl(0.07, 0.12, 1.35, '#e9edf0', 0, 0, 0, 12);
            k.cyl(0.3, 0.2, 0.16, '#cfd8dd', 0, 1.25, 0, 18);
            k.cyl(0.3, 0.3, 0.14, '#39536b', 0, 1.41, 0, 18);
            k.cyl(0.18, 0.3, 0.14, '#cfd8dd', 0, 1.55, 0, 18);
            k.cyl(0.05, 0.06, 0.4, '#e9edf0', 0, 1.69, 0, 8);
            k.cyl(0.015, 0.03, 0.6, '#e4572e', 0, 2.09, 0, 6);
        });
        k.at({ x: 1.05, z: -0.75, ry: -0.16, s: 1.05 }, () => {
            // Socle de pierre percé de trois arches
            k.box(3.7, 1, 1, '#d9d2c3');
            for (let i = 0; i < 4; i++) k.box(3.72, 0.02, 1.02, '#b9b0a0', 0, 0.2 + i * 0.2, 0);
            [[0, 0.62, 0.8], [-1.05, 0.48, 0.66], [1.05, 0.48, 0.66]].forEach(([x, w, h]) => {
                k.arch(w + 0.14, h + 0.08, '#c2b9a8', x, 0, 0.51);
                k.arch(w, h, '#3a2b26', x, 0, 0.53);
            });
            k.box(3.8, 0.1, 1.1, '#c2b9a8', 0, 1, 0);
            // Deux étages de colonnes rouges et de charpente verte
            const floor = (w, d, h, y, columns) => {
                k.box(w - 0.12, h, d - 0.12, '#e9d9b4', 0, y, 0);
                for (let i = 0; i < columns; i++) {
                    const x = -w / 2 + 0.06 + (i * (w - 0.12)) / (columns - 1);
                    k.cyl(0.05, 0.05, h, red, x, y, d / 2 - 0.04, 8);
                    if (i < columns - 1) k.box((w / columns) * 0.62, h * 0.55, 0.03, green, x + (w - 0.12) / (columns - 1) / 2, y + 0.04, d / 2 - 0.05);
                }
                k.box(w + 0.1, 0.09, d + 0.1, green, 0, y + h, 0);
                k.box(w + 0.2, 0.05, d + 0.2, '#e8a33c', 0, y + h + 0.09, 0);
            };
            floor(2.7, 0.8, 0.42, 1.1, 6);
            k.pagodaRoof(3.7, 1.7, 0.42, 1.25, tile, 0, 1.62, 0);
            floor(2.2, 0.6, 0.3, 1.92, 6);
            k.pagodaRoof(3.3, 1.5, 0.62, 0.95, tile, 0, 2.3, 0);
            k.box(0.7, 0.18, 0.04, '#20242a', 0, 2.06, 0.42);
        });
        // Haetae, les gardiens de pierre
        [[-0.7, 0.35], [2.75, 0.2]].forEach(([x, z]) => k.at({ x, z, ry: 0.1 }, () => {
            k.box(0.4, 0.3, 0.4, '#c9c1b2');
            k.ball([0.15, 0.2, 0.18], '#aaa396', 0, 0.45, 0, 8);
            k.ball(0.14, '#aaa396', 0, 0.66, 0.07, 8);
        }));
        tree(k, -2.3, -1.3, 0.9, '#ffb0c8', '#5f4334');
        pine(k, 3.35, -0.9, 1);
        pine(k, -3.1, -1.9, 1.1);
    },

    // Statue de la Liberté devant Manhattan
    US(k) {
        const copper = '#74b8a0';
        const shade = '#5fa28b';
        const towers = ['#8296ab', '#9aabbc', '#6f849b', '#a9b7c4'];
        [[-1.2, 1.5, 0.6], [-0.5, 2.1, 0.5], [2.1, 2.3, 0.6], [2.8, 1.6, 0.7], [3.4, 1.1, 0.5], [-1.9, 1.05, 0.6], [1.4, 1.7, 0.5]].forEach(([x, h, w], i) => {
            k.box(w, h, 0.5, towers[i % 4], x, 0, -2.5 + (i % 2) * 0.25);
            for (let y = 0.25; y < h - 0.15; y += 0.22) k.box(w * 0.8, 0.07, 0.52, '#ffe9a8', x, y, -2.49 + (i % 2) * 0.25);
        });
        k.cone(0.05, 0.6, '#6f849b', -0.5, 2.1, -2.5, 6);
        k.at({ x: 0.95, z: -0.7, ry: -0.2 }, () => {
            k.cyl(1.05, 1.15, 0.22, '#c8b590', 0, 0, 0, 11);
            k.box(1.02, 0.32, 1.02, '#d8c7a2', 0, 0.22, 0);
            k.cyl(0.42, 0.56, 0.72, '#cdb98f', 0, 0.54, 0, 4);
            k.box(0.86, 0.09, 0.86, '#d8c7a2', 0, 1.2, 0);
            // Robe plissée
            k.lathe([[0.36, 0], [0.33, 0.5], [0.27, 0.95], [0.25, 1.15], [0.14, 1.27], [0.09, 1.34]], (x, y, z) => (Math.sin(Math.atan2(z, x) * 11) > 0 ? copper : shade), 0, 1.29, 0, 44);
            // Bras levé et torche
            k.beam([-0.2, 2.42, 0], [-0.42, 3.02, 0.04], 0.13, copper, 9);
            k.cyl(0.09, 0.04, 0.12, shade, -0.43, 3, 0.04, 9);
            k.ball([0.075, 0.15, 0.075], '#ffc531', -0.43, 3.24, 0.04, 8);
            // Bras gauche et tablette
            k.beam([0.21, 2.4, 0], [0.3, 2.1, 0.2], 0.12, copper, 9);
            k.at({ x: 0.33, y: 1.98, z: 0.23, rz: -0.25, ry: 0.3 }, () => k.box(0.24, 0.36, 0.06, shade));
            // Tête et couronne
            k.ball([0.125, 0.16, 0.135], copper, 0, 2.76, 0.02, 14);
            k.cyl(0.17, 0.15, 0.06, shade, 0, 2.83, 0, 14);
            for (let i = 0; i < 7; i++) {
                const a = (-75 + i * 25) * Math.PI / 180;
                k.beam([Math.sin(a) * 0.14, 2.87 + Math.cos(a) * 0.03, 0.02], [Math.sin(a) * 0.36, 2.87 + Math.cos(a) * 0.26, 0.02], 0.035, copper);
            }
        });
        tree(k, 2.6, 0.2, 0.8);
        tree(k, -2.5, -1.3, 0.9);
        tree(k, 3.2, -0.9, 1);
    },

    // Tour de Pise et son baptistère
    IT(k) {
        const marble = '#f4eee0';
        const shade = '#cfc4ad';
        k.at({ x: 0.75, y: -0.05, z: -0.7, rz: -0.13 }, () => {
            k.cyl(0.66, 0.68, 0.62, marble, 0, 0, 0, 26);
            for (let i = 0; i < 12; i++) k.at({ ry: (i / 12) * TAU }, () => k.arch(0.2, 0.46, shade, 0, 0.05, 0.665));
            for (let floor = 0; floor < 6; floor++) {
                const y = 0.62 + floor * 0.42;
                k.cyl(0.52, 0.52, 0.36, shade, 0, y, 0, 22);
                k.cyl(0.7, 0.7, 0.06, marble, 0, y + 0.36, 0, 26);
                for (let i = 0; i < 18; i++) {
                    const a = (i / 18) * TAU;
                    k.cyl(0.032, 0.032, 0.36, marble, Math.cos(a) * 0.63, y, Math.sin(a) * 0.63, 6);
                }
            }
            k.cyl(0.46, 0.46, 0.4, marble, 0, 3.14, 0, 22);
            for (let i = 0; i < 8; i++) k.at({ ry: (i / 8) * TAU + 0.2 }, () => k.arch(0.18, 0.3, '#8a7c66', 0, 3.17, 0.45));
            k.cyl(0.5, 0.5, 0.06, marble, 0, 3.54, 0, 22);
        });
        // Cathédrale et coupole
        k.at({ x: 2.6, z: -1.8, ry: -0.35 }, () => {
            k.box(1.7, 0.85, 0.8, marble);
            k.slab([[-0.5, 0], [0.5, 0], [0, 0.36]], 1.72, '#b9836a', 0, 0.85, 0);
            k.cyl(0.42, 0.42, 0.5, marble, 0, 0.9, 0, 18);
            k.dome(0.44, '#b9836a', 0, 1.4, 0, 1.15);
            k.ball(0.05, '#e2b844', 0, 1.95, 0, 6);
            for (let i = 0; i < 5; i++) k.arch(0.2, 0.5, shade, -0.66 + i * 0.33, 0.08, 0.41);
        });
        [[-2.3, -1.4, 1.1], [-2.8, -2, 1.3], [-1.75, -2.1, 1.2], [3.3, -0.4, 1.1], [2.75, 0.15, 0.9]].forEach(([x, z, s]) => cypress(k, x, z, s));
        // Vespa
        k.at({ x: 1.95, z: 1.05, ry: -0.5, s: 0.9 }, () => {
            const mint = '#5fc6b2';
            [-0.3, 0.32].forEach(x => k.at({ x, y: 0.12, rx: Math.PI / 2 }, () => k.cyl(0.12, 0.12, 0.08, '#26292e', 0, -0.04, 0, 14)));
            k.ball([0.24, 0.17, 0.13], mint, 0.26, 0.31, 0, 12);
            k.box(0.4, 0.05, 0.18, mint, -0.05, 0.13, 0);
            k.at({ x: -0.28, y: 0.14, rz: 0.2 }, () => k.box(0.05, 0.5, 0.22, mint));
            k.ball([0.2, 0.05, 0.1], '#6b3f28', 0.22, 0.5, 0, 9);
            k.beam([-0.38, 0.66, -0.17], [-0.38, 0.66, 0.17], 0.04, '#26292e');
            k.ball(0.06, '#fff4c4', -0.43, 0.6, 0, 8);
        });
    },

    // Taj Mahal
    IN(k) {
        const white = '#fbf6ec';
        const shade = '#ddd2c0';
        const dark = '#8f8577';
        k.at({ x: 0.95, z: -1.25 }, () => {
            k.box(4.1, 0.3, 2.5, shade);
            k.box(4.14, 0.05, 2.54, white, 0, 0.28, 0);
            k.box(2, 1.15, 1.5, white, 0, 0.33, 0);
            // Façade : grand arc central, petits arcs superposés
            k.box(0.86, 1.35, 0.14, white, 0, 0.33, 0.74);
            k.arch(0.56, 0.98, dark, 0, 0.35, 0.82);
            k.arch(0.3, 0.55, '#4d463d', 0, 0.35, 0.85);
            [-0.72, 0.72].forEach(x => [0.4, 0.94].forEach(y => k.arch(0.28, 0.44, dark, x, y, 0.76)));
            k.box(2.06, 0.05, 1.56, shade, 0, 1.46, 0);
            // Coupole et ses quatre pavillons
            k.cyl(0.54, 0.54, 0.32, white, 0, 1.5, 0, 26);
            onion(k, 0.68, white, 0, 1.8, 0, 32);
            k.cyl(0.015, 0.03, 0.4, '#e2b844', 0, 3.18, 0, 6);
            k.ball(0.05, '#e2b844', 0, 3.3, 0, 7);
            [-1, 1].forEach(sx => [-1, 1].forEach((sz) => {
                const [x, z] = [sx * 0.74, sz * 0.5];
                for (let i = 0; i < 6; i++) k.cyl(0.025, 0.025, 0.26, white, x + Math.cos(i / 6 * TAU) * 0.18, 1.5, z + Math.sin(i / 6 * TAU) * 0.18, 5);
                onion(k, 0.23, white, x, 1.76, z, 18);
                // Minarets
                const [mx, mz] = [sx * 1.86, sz * 1.05];
                k.cyl(0.085, 0.13, 2, white, mx, 0.3, mz, 12);
                [0.95, 1.6, 2.28].forEach(y => k.cyl(0.16, 0.13, 0.06, shade, mx, y, mz, 12));
                onion(k, 0.12, white, mx, 2.34, mz, 12);
            }));
        });
        // Bassin et ses cyprès
        k.box(0.62, 0.05, 1.7, '#dccfb4', 0.95, 0, 1.15);
        k.box(0.46, 0.06, 1.55, '#58b6dc', 0.95, 0, 1.15);
        [0.5, 1.15].forEach(z => [0.35, 1.55].forEach(x => cypress(k, x, z, 0.42)));
        palm(k, -2.3, -1.6, 0.9, 0.1);
        palm(k, 3.4, 0.2, 0.85, -0.1);
    },

    // Grande Muraille
    CN(k) {
        const stone = '#c2ad8a';
        const shade = '#a18c69';
        [[1.2, -2.3, 2, 1.7], [3, -1.5, 1.5, 1.25], [-1.3, -2.7, 1.8, 1.2], [2.6, 0.2, 0.9, 0.5]].forEach(([x, z, r, h], i) => hill(k, x, z, r, h, i % 2 ? '#5f9a50' : '#6ca858'));
        // Le tracé, de la plaine jusqu'aux crêtes
        const path = [[3.5, 0.15, 1.05], [2.35, 0.3, 0.75], [1.25, 0.35, 0.15], [0.45, 0.75, -0.75], [0.95, 1.45, -1.75], [2.05, 1.5, -2.25], [2.95, 1.1, -2.1]];
        const back = [[0.95, 1.45, -1.75], [-0.1, 1.15, -2.25], [-1.15, 1.05, -2.55], [-2.2, 0.75, -2.7]];
        const wall = points => points.slice(1).forEach((to, i) => {
            const from = points[i];
            const length = Math.hypot(to[0] - from[0], to[2] - from[2]);
            const slope = (to[1] - from[1]) / length;
            const n = Math.max(3, Math.round(length / 0.17));
            k.at({ x: from[0], z: from[2], ry: -Math.atan2(to[2] - from[2], to[0] - from[0]) }, () => {
                for (let j = 0; j < n; j++) {
                    const x = ((j + 0.5) * length) / n;
                    const top = from[1] + slope * x + 0.34;
                    k.box(length / n + 0.01, top + 0.4, 0.38, stone, x, -0.4, 0);
                    // Créneaux, un sur deux
                    if (j % 2 === 0) [-0.17, 0.17].forEach(z => k.box((length / n) * 0.95, 0.13, 0.06, shade, x, top, z));
                }
            });
        });
        wall(path);
        wall(back);
        const tower = (x, y, z, s = 1) => k.at({ x, y, z, s, ry: 0.4 }, () => {
            k.box(0.72, 1.4, 0.72, stone, 0, -0.5, 0);
            k.box(0.82, 0.08, 0.82, shade, 0, 0.9, 0);
            for (let side = 0; side < 4; side++) {
                k.at({ ry: side * Math.PI / 2 }, () => {
                    [-0.32, 0, 0.32].forEach(px => k.box(0.17, 0.15, 0.08, stone, px, 0.98, 0.36));
                    [-0.17, 0.17].forEach(px => k.arch(0.15, 0.3, '#54452f', px, 0.42, 0.365));
                });
            }
        });
        tower(1.25, 0.35, 0.15, 0.95);
        tower(0.95, 1.6, -1.75, 1.05);
        tower(2.95, 1.2, -2.1, 0.8);
        tower(-1.15, 1.15, -2.55, 0.8);
        [[-2.4, -1.2], [-0.6, -0.9], [2.5, -0.5], [3.3, -0.4], [0.2, 0.6]].forEach(([x, z], i) => pine(k, x, z, 0.65 + (i % 3) * 0.14, '#3a7d4a'));
    },

    // Christ Rédempteur sur le Corcovado, Pain de Sucre
    BR(k) {
        const rock = (x, y) => (y > 0.35 ? '#5d8f56' : '#4c9a4c');
        k.lathe([[1.75, 0], [1.4, 0.35], [0.95, 0.85], [0.62, 1.3], [0.42, 1.55], [0, 1.6]], rock, 0.9, 0, -1.1, 8);
        k.ball([0.85, 0.7, 0.75], '#58a350', 1.9, 0, -0.6, 7);
        k.ball([0.95, 1.55, 0.8], '#7d8f77', 3.1, 0, -2.4, 9);
        k.ball([0.7, 0.8, 0.7], '#5a9a55', -0.9, 0, -2.4, 8);
        const white = '#f3f0e8';
        const shade = '#d9d4c8';
        k.at({ x: 0.9, y: 1.52, z: -1.1, s: 1.12 }, () => {
            k.box(0.46, 0.3, 0.42, '#6d6a66');
            k.lathe([[0.2, 0.3], [0.18, 0.7], [0.19, 1.1], [0.2, 1.32], [0.12, 1.46], [0.07, 1.5]], (x, y, z) => (Math.sin(Math.atan2(z, x) * 9) > 0 ? white : shade), 0, 0, 0, 36);
            // Bras grands ouverts, manches tombantes
            k.box(1.9, 0.15, 0.17, white, 0, 1.24, 0);
            [-1, 1].forEach((side) => {
                k.slab([[side * 0.15, 1.24], [side * 0.72, 1.24], [side * 0.62, 1.05], [side * 0.17, 0.92]], 0.16, shade);
                k.ball([0.09, 0.06, 0.07], white, side * 1, 1.31, 0, 8);
            });
            k.ball([0.1, 0.14, 0.115], white, 0, 1.62, 0, 12);
        });
        palm(k, -2.35, -1.2, 1.05, 0.15);
        palm(k, 2.7, 0.35, 1.1, -0.2);
        palm(k, 3.3, -0.4, 0.9, 0.1);
        // Ballon de foot
        k.ball(0.17, '#ffffff', 0.55, 0.17, 1.35, 10);
        [[0.55, 0.2, 1.51], [0.43, 0.27, 1.43], [0.67, 0.1, 1.45]].forEach(p => k.ball(0.05, '#23262b', ...p, 6));
    },

    // Opéra et pont de Sydney
    AU(k) {
        const steel = '#59636e';
        // Harbour Bridge, au fond
        k.at({ x: 0.6, z: -2.7 }, () => {
            const curve = (x, h) => h * (1 - (x / 2.9) ** 2);
            for (let i = -8; i < 8; i++) {
                const [a, b] = [i * 0.3625, (i + 1) * 0.3625];
                k.beam([a, 0.55 + curve(a, 1.75), 0], [b, 0.55 + curve(b, 1.75), 0], 0.1, steel);
                k.beam([a, 0.45 + curve(a, 1.35), 0], [b, 0.45 + curve(b, 1.35), 0], 0.08, steel);
                k.beam([a, 0.55, 0], [a, 0.55 + curve(a, 1.75), 0], 0.035, steel);
            }
            k.box(6.4, 0.1, 0.3, steel, 0, 0.5, 0);
            [-2.95, 2.95].forEach(x => k.box(0.36, 1.35, 0.42, '#d2b48c', x, 0, 0));
        });
        // Bras de mer
        k.ball([3.2, 0.03, 0.7], '#3f9fd8', 0.8, 0.02, -1.95, 16);
        // Une coque : quart de sphère étroit, ouvert d'un côté
        const shell = (x, z, h, side) => k.at({ x, y: 0.42, z, rz: -side * 0.22, s: [h * 0.82 * side, h, h * 0.46] }, () => {
            const geometry = new THREE.SphereGeometry(1, 14, 10, -Math.PI / 2, Math.PI, 0, Math.PI / 2);
            k.add(geometry, '#fbfaf5');
            // Verrière dans l'ouverture
            const glass = new THREE.CircleGeometry(0.93, 16, 0, Math.PI);
            glass.rotateY(Math.PI / 2);
            k.add(glass, '#7a5a43', { x: 0.03 });
        });
        k.at({ x: 1.05, z: -0.55, ry: 0.22 }, () => {
            k.box(4, 0.25, 1.75, '#c08a6c');
            k.box(3.6, 0.18, 1.45, '#d6a184', 0, 0.25, 0);
            shell(-0.35, 0.3, 1.75, -1);
            shell(-1, 0.3, 1.3, -1);
            shell(-1.5, 0.3, 0.85, -1);
            shell(0.65, 0.3, 1.25, 1);
            shell(0.35, -0.42, 1.45, -1);
            shell(-0.3, -0.42, 1.05, -1);
            shell(1.25, -0.42, 1, 1);
        });
        // Kangourou
        k.at({ x: 2.55, z: 1.1, ry: -2.5, s: 0.95 }, () => {
            const fur = '#b0713f';
            k.at({ y: 0.42, rz: 0.55 }, () => k.ball([0.17, 0.32, 0.16], fur, 0, 0, 0, 10));
            k.ball([0.18, 0.15, 0.17], fur, -0.02, 0.27, 0, 9);
            k.beam([-0.1, 0.2, 0], [-0.55, 0.05, 0], 0.09, fur, 7);
            [-0.1, 0.1].forEach((z) => {
                k.beam([0, 0.2, z], [0.12, 0.04, z], 0.09, fur, 7);
                k.box(0.32, 0.05, 0.07, fur, 0.18, 0, z);
                k.beam([-0.12, 0.55, z], [0.05, 0.42, z], 0.05, fur, 6);
                k.at({ x: -0.18, y: 0.92, z: z * 0.6, rx: z * 2 }, () => k.ball([0.03, 0.12, 0.04], fur, 0, 0.05, 0, 7));
            });
            k.ball([0.15, 0.1, 0.09], fur, -0.12, 0.82, 0, 9);
        });
        tree(k, -2.4, -1.5, 0.95, '#7f9f5a');
        tree(k, 3.5, -0.2, 0.8, '#7f9f5a');
    },

    // Parthénon sur l'Acropole
    GR(k) {
        const marble = '#f3e8cf';
        const shade = '#d3c19b';
        k.at({ x: 0.95, z: -1.15 }, () => {
            k.cyl(2.35, 2.75, 0.75, '#b89f72', 0, 0, 0, 9);
            k.cyl(2.2, 2.35, 0.14, '#c9b285', 0, 0.72, 0, 9);
        });
        k.at({ x: 0.95, y: 0.84, z: -1.1, ry: -0.42 }, () => {
            [[3.3, 1.9, 0], [3.1, 1.72, 0.1], [2.9, 1.54, 0.2]].forEach(([w, d, y]) => k.box(w, 0.1, d, marble, 0, y, 0));
            const column = (x, z) => {
                k.cyl(0.075, 0.1, 1.05, marble, x, 0.3, z, 12);
                k.box(0.23, 0.06, 0.23, marble, x, 1.35, z);
            };
            for (let i = 0; i < 9; i++) [-0.64, 0.64].forEach(z => column(-1.3 + i * 0.325, z));
            for (let i = 1; i < 4; i++) [-1.3, 1.3].forEach(x => column(x, -0.64 + i * 0.32));
            k.box(2.2, 1.05, 0.8, shade, 0, 0.3, 0);
            k.box(2.9, 0.22, 1.54, marble, 0, 1.41, 0);
            for (let i = 0; i < 13; i++) k.box(0.08, 0.13, 1.57, shade, -1.32 + i * 0.22, 1.46, 0);
            k.at({ y: 1.63, ry: Math.PI / 2 }, () => {
                k.slab([[-0.86, 0], [0.86, 0], [0, 0.44]], 3, marble);
                k.slab([[-0.6, 0.06], [0.6, 0.06], [0, 0.34]], 3.02, shade);
            });
        });
        const olive = '#8aa05c';
        [[-2.3, -1.5, 0.9], [-1.5, -2.4, 0.8], [3.35, 0.2, 0.85], [2.4, 0.85, 0.7]].forEach(([x, z, s]) => tree(k, x, z, s, olive));
        // Colonne brisée et amphore
        k.cyl(0.14, 0.15, 0.5, marble, 0.55, 0, 1.1, 12);
        k.at({ x: 1.05, z: 1.25 }, () => k.lathe([[0.07, 0], [0.16, 0.18], [0.17, 0.3], [0.08, 0.44], [0.06, 0.52], [0.09, 0.56]], (x, y) => (y > 0.2 && y < 0.32 ? '#2b2320' : '#c4683a'), 0, 0, 0, 16));
    },

    // Cathédrale Saint-Basile
    RU(k) {
        const brick = '#b5493a';
        const white = '#f6efe2';
        // Bulbes rayés en spirale
        const swirl = (a, b, n = 5, twist = 3) => (x, y, z) => (Math.sin(Math.atan2(z, x) * n + y * twist) > 0 ? a : b);
        const zigzag = (a, b) => (x, y, z) => (Math.sin(y * 9 + Math.abs(Math.sin(Math.atan2(z, x) * 4)) * 3) > 0 ? a : b);
        const tower = (x, z, r, h, dome, colors) => {
            k.cyl(r * 0.86, r, h * 0.62, brick, x, 0, z, 8);
            k.cyl(r * 1.05, r * 1.05, 0.07, white, x, h * 0.62, z, 8);
            for (let i = 0; i < 8; i++) k.at({ x, z, ry: (i / 8) * TAU + TAU / 16 }, () => k.arch(r * 0.4, h * 0.3, white, 0, h * 0.2, r * 0.87));
            k.cyl(r * 0.62, r * 0.66, h * 0.36, brick, x, h * 0.65, z, 12);
            k.cyl(r * 0.76, r * 0.68, 0.07, white, x, h * 0.98, z, 12);
            onion(k, dome, colors, x, h + 0.05, z, 40);
            k.cyl(0.012, 0.02, 0.28, '#e9bd3f', x, h + dome * 2.05, z, 5);
            k.box(0.12, 0.025, 0.02, '#e9bd3f', x, h + dome * 2.05 + 0.16, z);
        };
        k.at({ x: 0.95, z: -1.05, ry: 0.15, s: 1.02 }, () => {
            k.box(3, 0.3, 2.2, white);
            // Tour centrale en tente
            k.cyl(0.42, 0.5, 1.65, brick, 0, 0.2, 0, 8);
            k.cyl(0.56, 0.5, 0.1, white, 0, 1.8, 0, 8);
            k.cone(0.46, 1.4, (x, y) => (Math.sin(y * 18) > 0 ? '#c65a45' : '#e8dcc6'), 0, 1.9, 0, 8);
            onion(k, 0.17, '#f0c23c', 0, 3.1, 0, 20);
            k.cyl(0.012, 0.02, 0.32, '#e9bd3f', 0, 3.42, 0, 5);
            tower(-1.05, 0.35, 0.4, 1.35, 0.4, swirl('#2f7fd1', '#f7f7f7'));
            tower(1.05, 0.4, 0.4, 1.45, 0.4, swirl('#3c9b57', '#f2c94c'));
            tower(0, 0.85, 0.36, 1.05, 0.36, zigzag('#d23c3c', '#3c9b57'));
            tower(-0.75, -0.75, 0.36, 1.85, 0.36, swirl('#f2c94c', '#d2603c', 5, -3));
            tower(0.8, -0.75, 0.36, 1.95, 0.38, zigzag('#2f7fd1', '#f2f2f2'));
        });
        [[-2.2, -1.5], [-3, -2.1], [3.2, -0.6], [2.9, 0.5], [-1.4, -2.5]].forEach(([x, z], i) => pine(k, x, z, 1 + (i % 2) * 0.25, '#3a6f58', '#ffffff'));
        // Bonhomme de neige
        k.at({ x: 0.55, z: 1.35 }, () => {
            k.ball(0.24, '#ffffff', 0, 0.2, 0, 12);
            k.ball(0.17, '#ffffff', 0, 0.53, 0, 12);
            k.beam([0, 0.54, 0.15], [0, 0.53, 0.32], 0.05, '#f08c2e', 6);
            [-0.06, 0.06].forEach(x => k.ball(0.022, '#22262b', x, 0.6, 0.15, 6));
            k.cyl(0.13, 0.15, 0.13, '#5a4636', 0, 0.66, 0, 12);
        });
    },

    // Moulins et champs de tulipes
    NL(k) {
        const mill = (x, z, s, turn) => k.at({ x, z, s }, () => {
            k.cyl(0.56, 0.66, 0.62, '#a5553d', 0, 0, 0, 8);
            k.cyl(0.95, 0.95, 0.06, '#6e4a2f', 0, 0.62, 0, 8);
            for (let i = 0; i < 8; i++) k.at({ ry: (i / 8) * TAU }, () => k.box(0.72, 0.03, 0.03, '#f3ede0', 0, 0.86, 0.87));
            k.cyl(0.36, 0.55, 1.5, '#6a5138', 0, 0.68, 0, 8);
            k.arch(0.24, 0.42, '#2f6d4c', 0, 0.02, 0.63);
            [1.05, 1.6].forEach(y => k.box(0.16, 0.2, 0.06, '#f3ede0', 0, y, 0.5 - (y - 1) * 0.12));
            k.ball([0.42, 0.34, 0.46], '#54402c', 0, 2.2, 0, 9);
            // Ailes
            k.at({ y: 2.22, z: 0.62, rz: turn }, () => {
                k.at({ rx: Math.PI / 2 }, () => k.cyl(0.08, 0.08, 0.4, '#3c2c1e', 0, -0.32, 0, 8));
                for (let i = 0; i < 4; i++) {
                    k.at({ rz: (i * Math.PI) / 2 }, () => {
                        k.box(0.06, 1.5, 0.05, '#4a3626', 0, 0, 0);
                        k.box(0.3, 1.15, 0.02, '#f6f0e2', 0.18, 0.32, 0);
                        for (let j = 0; j < 7; j++) k.box(0.33, 0.025, 0.04, '#4a3626', 0.17, 0.32 + j * 0.19, 0.01);
                        k.box(0.025, 1.15, 0.04, '#4a3626', 0.33, 0.32, 0.01);
                    });
                }
            });
        });
        mill(1.05, -1.1, 1.08, 0.5);
        mill(3, -2.2, 0.72, 0.9);
        mill(-1.4, -2.7, 0.62, 0.2);
        // Rangs de tulipes
        const colors = ['#e8323c', '#ffc928', '#ff7fb0', '#f5f0fa', '#ff8a2a', '#a04fd0'];
        const rand = random(7);
        for (let row = 0; row < 6; row++) {
            const z = 0.35 + row * 0.3;
            for (let i = 0; i < 17; i++) {
                const x = -0.35 + i * 0.22 + rand() * 0.05;
                if (Math.hypot(x, z) > 3.75) continue;
                k.beam([x, 0, z], [x, 0.17, z], 0.02, '#3f8f3c');
                k.ball([0.05, 0.07, 0.05], colors[row], x, 0.21, z, 6);
            }
        }
        // Canal
        k.box(5.4, 0.03, 0.42, '#4fa9dc', 0.6, 0, -0.12);
        tree(k, -2.4, -1.3, 0.85);
    },

    // Pyramide de Chichén Itzá, cactus et sombrero
    MX(k) {
        const stone = '#d8c398';
        const shade = '#b8a274';
        k.at({ x: 0.95, z: -1.2, ry: 0.32 }, () => {
            const steps = 9;
            for (let i = 0; i < steps; i++) {
                const w = 3.5 - i * 0.27;
                k.box(w, 0.2, w, stone, 0, i * 0.24, 0);
                k.box(w - 0.1, 0.04, w - 0.1, shade, 0, 0.2 + i * 0.24, 0);
            }
            // Un escalier par face
            for (let side = 0; side < 4; side++) {
                k.at({ ry: side * Math.PI / 2 }, () => {
                    for (let i = 0; i < 18; i++) k.box(0.72, 0.12, 0.16, i % 2 ? '#e6d5ae' : '#cdb789', 0, i * 0.12, 1.86 - i * 0.0745);
                    [-0.42, 0.42].forEach(x => k.beam([x, 0.06, 1.95], [x, 2.22, 0.62], 0.12, shade));
                });
            }
            k.box(1, 0.55, 1, stone, 0, 2.16, 0);
            [-0.26, 0, 0.26].forEach(x => k.box(0.16, 0.38, 0.06, '#4c3d28', x, 2.18, 0.49));
            k.box(1.1, 0.12, 1.1, shade, 0, 2.7, 0);
        });
        cactus(k, -2.2, -1, 1.15);
        cactus(k, 3.2, 0.1, 1.05);
        cactus(k, -1.6, -2.4, 0.9);
        // Sombrero
        k.at({ x: 0.5, z: 1.45 }, () => {
            k.lathe([[0, 0.38], [0.07, 0.37], [0.13, 0.22], [0.15, 0.06], [0.34, 0.03], [0.42, 0.11], [0.43, 0.09], [0.34, 0]], (x, y) => (y > 0.08 && y < 0.17 ? '#d8392b' : '#f0c04a'), 0, 0, 0, 24);
        });
    },

    // Moaï de l'île de Pâques
    CL(k) {
        const stone = '#7d7a72';
        const shade = '#5f5c55';
        const moai = (x, z, s, turn, hat) => k.at({ x, z, s, ry: turn }, () => {
            k.at({ s: [1, 1, 0.8] }, () => k.cyl(0.42, 0.52, 0.85, stone, 0, 0, 0, 10));
            [-1, 1].forEach(side => k.at({ x: side * 0.45, y: 0.02, rz: side * 0.06 }, () => k.box(0.14, 0.72, 0.3, shade)));
            // Tête longue, front bas, grand nez
            k.at({ y: 0.8, rx: -0.07 }, () => {
                k.at({ s: [1, 1, 0.92] }, () => k.cyl(0.33, 0.4, 1.25, stone, 0, 0, 0, 10));
                k.box(0.7, 0.17, 0.2, stone, 0, 0.88, 0.27);
                k.slab([[-0.07, 0.78], [0.07, 0.78], [0.13, 0.36], [-0.13, 0.36]], 0.24, stone, 0, 0.08, 0.38);
                [-0.18, 0.18].forEach(ex => k.box(0.2, 0.15, 0.04, '#3b3934', ex, 0.72, 0.34));
                k.box(0.36, 0.05, 0.06, shade, 0, 0.27, 0.37);
                k.box(0.32, 0.06, 0.08, stone, 0, 0.19, 0.37);
                k.box(0.5, 0.14, 0.14, stone, 0, 0, 0.32);
                [-0.38, 0.38].forEach(ex => k.box(0.08, 0.72, 0.18, shade, ex, 0.3, 0));
                if (hat) k.cyl(0.34, 0.37, 0.36, '#a6503a', 0, 1.22, 0, 12);
            });
        });
        k.box(5, 0.16, 1.2, '#8d8779', 0.75, 0, -1.55);
        moai(-0.75, -1.55, 1.05, 0.08, false);
        moai(0.5, -1.5, 1.4, -0.03, true);
        moai(1.85, -1.55, 1.2, -0.1, false);
        moai(3, -1.6, 0.98, -0.16, true);
        moai(2.6, 0.55, 0.72, -0.5, false);
        hill(k, -2, -3, 1.5, 0.75, '#7fa653');
        hill(k, 1.8, -3.3, 1.7, 0.6, '#8db25c');
        const rand = random(11);
        for (let i = 0; i < 10; i++) k.ball(0.07 + rand() * 0.09, shade, -2.6 + rand() * 6, 0.03, -0.6 + rand() * 0.9, 6);
    },

    // Sagrada Família
    ES(k) {
        const sand = '#d9b27a';
        const shade = '#b98d56';
        const spire = (x, z, h, r, tip) => {
            const profile = [[r, 0], [r * 0.98, h * 0.35], [r * 0.86, h * 0.6], [r * 0.58, h * 0.82], [r * 0.24, h * 0.96], [0.03, h]];
            // Ouvertures en spirale
            k.lathe(profile, (px, y, pz) => (y > h * 0.3 && Math.sin(y * 24) > 0.1 && Math.sin(Math.atan2(pz, px) * 6) > 0.15 ? '#7d5c37' : sand), x, 0, z, 26);
            k.ball(0.07, tip, x, h + 0.05, z, 8);
            k.beam([x - 0.09, h + 0.17, z], [x + 0.09, h + 0.17, z], 0.05, '#f6f1e4');
            k.beam([x, h + 0.05, z], [x, h + 0.29, z], 0.05, '#f6f1e4');
        };
        k.at({ x: 0.95, z: -1.2, ry: -0.2 }, () => {
            k.box(2.7, 1.15, 1.6, sand, 0, 0, -0.4);
            k.slab([[-1.35, 0], [1.35, 0], [0, 0.65]], 1.5, shade, 0, 1.15, -0.4);
            [[-0.98, 2.6, '#e8503a'], [-0.36, 3.15, '#f2c230'], [0.36, 3.15, '#f2c230'], [0.98, 2.6, '#e8503a']].forEach(([x, h, tip]) => spire(x, 0.42, h, 0.27, tip));
            spire(0, -0.6, 3.75, 0.42, '#4fa3e0');
            spire(-0.85, -0.85, 2.4, 0.24, '#5fb85a');
            spire(0.85, -0.85, 2.4, 0.24, '#5fb85a');
            // Porches et rosace
            [[0, 1.05, 0.62], [-0.68, 0.75, 0.4], [0.68, 0.75, 0.4]].forEach(([x, h, w]) => {
                k.slab([[-w / 2 - 0.09, 0], [w / 2 + 0.09, 0], [0, h + 0.42]], 0.2, shade, x, 0, 0.7);
                k.arch(w * 0.72, h * 0.76, '#4b3826', x, 0, 0.81);
            });
            k.at({ y: 1.6, z: 0.4, rx: Math.PI / 2 }, () => k.cyl(0.17, 0.17, 0.08, '#4fa3e0', 0, 0, 0, 16));
        });
        [[-2.3, -1.3], [3.3, -0.5], [2.6, 0.45]].forEach(([x, z], i) => tree(k, x, z, 0.8 + i * 0.06, '#6f9f4a'));
        [2.9, 1.95].forEach(x => k.ball(0.06, '#ff9a2e', x, 0.55, 0.75, 6));
        cypress(k, -1.6, -2.3, 1.1);
    },

    // Porte de Brandebourg et tour de la télévision
    DE(k) {
        const stone = '#e0cda3';
        const shade = '#bda679';
        const bronze = '#5d9a84';
        // Tour de la télévision
        k.at({ x: -0.95, z: -2.6 }, () => {
            k.cyl(0.07, 0.17, 2.35, '#d5dadd', 0, 0, 0, 14);
            k.ball(0.33, (x, y) => (Math.abs(y) < 0.2 ? '#51626e' : '#c9d2d8'), 0, 2.5, 0, 18);
            k.cyl(0.05, 0.07, 0.4, '#d5dadd', 0, 2.8, 0, 8);
            k.cyl(0.02, 0.04, 0.75, (x, y) => (Math.sin(y * 22) > 0 ? '#d8392b' : '#f5f5f5'), 0, 3.2, 0, 8);
        });
        k.at({ x: 1.05, z: -0.95, ry: -0.16 }, () => {
            k.box(3.7, 0.12, 1.15, shade);
            for (let i = 0; i < 6; i++) {
                const x = -1.55 + i * 0.62;
                [-0.42, 0.42].forEach((z) => {
                    k.cyl(0.1, 0.125, 1.42, stone, x, 0.12, z, 14);
                    k.box(0.3, 0.08, 0.3, shade, x, 1.52, z);
                });
                k.box(0.12, 1.45, 0.6, '#cbb585', x, 0.12, 0);
            }
            k.box(3.6, 0.2, 1.15, stone, 0, 1.6, 0);
            k.box(3.72, 0.07, 1.25, shade, 0, 1.8, 0);
            for (let i = 0; i < 15; i++) k.box(0.1, 0.12, 1.19, shade, -1.68 + i * 0.24, 1.64, 0);
            k.box(2.3, 0.42, 0.95, stone, 0, 1.87, 0);
            k.box(2.4, 0.06, 1.05, shade, 0, 2.27, 0);
            // Pavillons latéraux
            [-2.05, 2.05].forEach((x) => {
                k.box(0.5, 0.95, 1, stone, x, 0, 0);
                k.slab([[-0.32, 0], [0.32, 0], [0, 0.2]], 1.1, shade, x, 0.95, 0);
            });
            // Quadrige
            k.at({ y: 2.33 }, () => {
                [-0.39, -0.13, 0.13, 0.39].forEach((x) => {
                    k.box(0.12, 0.17, 0.42, bronze, x, 0.2, 0.18);
                    k.beam([x, 0.34, 0.36], [x, 0.55, 0.47], 0.1, bronze, 7);
                    k.ball([0.05, 0.06, 0.1], bronze, x, 0.57, 0.52, 7);
                    [0.03, 0.34].forEach(z => k.box(0.1, 0.22, 0.05, bronze, x, 0, z));
                });
                k.box(0.36, 0.24, 0.3, bronze, 0, 0.1, -0.2);
                k.cyl(0.05, 0.11, 0.55, bronze, 0, 0.3, -0.2, 9);
                k.ball(0.075, bronze, 0, 0.93, -0.2, 9);
                k.beam([0.14, 0.45, -0.15], [0.14, 1.2, -0.15], 0.03, bronze);
                k.ball(0.08, bronze, 0.14, 1.22, -0.15, 8);
                [-1, 1].forEach(side => k.at({ x: side * 0.16, y: 0.62, z: -0.27, rz: -side * 0.6 }, () => k.ball([0.05, 0.24, 0.03], bronze, 0, 0.08, 0, 7)));
            });
        });
        [[-2.35, -1.5], [-3, -0.95], [3.5, -0.6], [2.7, -2.4], [0.4, -2.8]].forEach(([x, z], i) => tree(k, x, z, 0.95 + (i % 2) * 0.15));
        // Bretzel géant
        k.at({ x: 2.25, y: 0.33, z: 0.95, ry: -0.3, rx: -0.15 }, () => {
            const crust = '#a9622c';
            [-0.15, 0.15].forEach(x => k.at({ x, y: 0.05 }, () => k.add(new THREE.TorusGeometry(0.17, 0.055, 8, 18), crust)));
            k.at({ y: -0.02 }, () => k.add(new THREE.TorusGeometry(0.3, 0.055, 8, 20, Math.PI), crust));
            k.at({ y: -0.05, rz: Math.PI }, () => k.add(new THREE.TorusGeometry(0.26, 0.055, 8, 18, Math.PI), crust));
        });
    },

    // Savane au pied du mont enneigé
    KE(k) {
        k.lathe([[3.1, 0], [2.2, 0.5], [1.5, 1.05], [1.05, 1.5], [0.75, 1.75], [0, 1.85]], (x, y, z) => (y + 0.14 * Math.sin(Math.atan2(z, x) * 8) > 1.28 ? '#ffffff' : y > 0.6 ? '#7d6a86' : '#8c7a72'), 1.4, 0, -2.7, 36);
        const acacia = (x, z, s) => k.at({ x, z, s }, () => {
            k.beam([0, 0, 0], [0.06, 0.8, 0], 0.13, '#6b4a30', 7);
            [[-0.55, 1.35, 0], [0.6, 1.4, 0.1], [0.1, 1.45, -0.3]].forEach(to => k.beam([0.06, 0.78, 0], to, 0.07, '#6b4a30', 6));
            k.ball([0.75, 0.16, 0.6], '#6f8f3a', -0.35, 1.45, 0, 9);
            k.ball([0.75, 0.17, 0.65], '#7d9c40', 0.45, 1.52, 0, 9);
        });
        acacia(2.5, -0.9, 1.15);
        acacia(-2.1, -1.7, 0.95);
        const giraffe = (x, z, s, turn) => k.at({ x, z, s, ry: turn }, () => {
            const coat = '#f0b94f';
            const spots = '#a65f2b';
            const patch = (px, py, pz) => (Math.sin(px * 17 + 1) * Math.sin(py * 15) * Math.cos(pz * 14 + px * 6) > 0.12 ? spots : coat);
            k.at({ y: 1.12, rz: 0.12 }, () => k.add(new THREE.CapsuleGeometry(0.25, 0.5, 8, 18).rotateZ(Math.PI / 2), patch));
            [[-0.3, -0.13], [-0.3, 0.13], [0.32, -0.13], [0.32, 0.13]].forEach(([lx, lz]) => {
                k.cyl(0.055, 0.04, 1, coat, lx, 0.05, lz, 8);
                k.cyl(0.05, 0.055, 0.08, '#4a3323', lx, 0, lz, 8);
            });
            k.at({ x: 0.42, y: 1.22, rz: -0.28 }, () => k.add(new THREE.CylinderGeometry(0.075, 0.14, 1.35, 12, 12), patch, { y: 0.67 }));
            k.at({ x: 0.86, y: 2.58, rz: -0.35 }, () => {
                k.ball([0.23, 0.12, 0.11], coat, 0.06, 0, 0, 12);
                k.ball([0.1, 0.085, 0.09], '#d9985a', 0.24, -0.02, 0, 9);
                [-0.05, 0.05].forEach((lz) => {
                    k.beam([-0.06, 0.08, lz], [-0.1, 0.26, lz], 0.03, coat, 6);
                    k.ball(0.035, spots, -0.1, 0.27, lz, 7);
                    k.ball(0.026, '#20160e', 0.08, 0.05, lz * 2.05, 7);
                    k.ball([0.09, 0.03, 0.05], coat, -0.14, 0.05, lz * 2.6, 6);
                });
            });
            k.beam([-0.5, 1.12, 0], [-0.62, 0.65, 0], 0.03, spots);
        });
        giraffe(0.75, -0.5, 1.12, 0.35);
        giraffe(1.95, 0.45, 0.72, 2.7);
        // Herbes hautes
        const rand = random(5);
        for (let i = 0; i < 46; i++) {
            const a = rand() * TAU;
            const r = 1.2 + rand() * 2.6;
            const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
            if (x < 0 && z > 0) continue;
            k.cone(0.05, 0.18 + rand() * 0.16, rand() > 0.5 ? '#c99a3c' : '#b98a35', x, 0, z, 4);
        }
    },

    // Tour CN de Toronto, érables rouges
    CA(k) {
        const concrete = '#d3d6d8';
        k.at({ x: 0.5, z: -1.4 }, () => {
            k.at({ s: [1, 1, 1] }, () => k.cyl(0.1, 0.34, 2.5, concrete, 0, 0, 0, 6));
            k.cyl(0.42, 0.24, 0.16, '#eef1f3', 0, 2.42, 0, 24);
            k.cyl(0.46, 0.46, 0.13, '#33485a', 0, 2.58, 0, 24);
            k.cyl(0.28, 0.44, 0.14, '#eef1f3', 0, 2.71, 0, 24);
            k.cyl(0.08, 0.1, 0.42, concrete, 0, 2.85, 0, 10);
            k.cyl(0.14, 0.14, 0.08, '#eef1f3', 0, 3.26, 0, 14);
            k.cyl(0.012, 0.05, 0.75, '#d8392b', 0, 3.34, 0, 7);
        });
        // Rogers Centre et gratte-ciel
        k.cyl(0.92, 0.95, 0.42, '#b9c2c8', 1.95, 0, -1.6, 28);
        k.dome(0.92, (x, y, z) => (Math.abs(z) < 0.14 ? '#d5dde2' : '#f7f9fa'), 1.95, 0.42, -1.6, 0.52);
        [[-0.6, 1.2, '#7f9bb0'], [-1.15, 0.9, '#9db0be'], [3.1, 1.5, '#8aa3b5'], [1.3, 1.6, '#6f8ea6']].forEach(([x, h, color]) => {
            k.box(0.46, h, 0.4, color, x, 0, -2.7);
            for (let y = 0.2; y < h - 0.1; y += 0.2) k.box(0.4, 0.06, 0.42, '#e6f1f7', x, y, -2.69);
        });
        const maple = ['#d8392b', '#e8622c', '#c42f33', '#f08a2c'];
        [[-2.3, -1.2], [-3, -2], [3.3, -0.5], [2.7, 0.35], [-1.6, -1.9], [1.75, 0.05]].forEach(([x, z], i) => tree(k, x, z, 0.85 + (i % 3) * 0.13, maple[i % 4]));
        // Orignal
        k.at({ x: 0.95, z: 0.75, ry: 0.5, s: 0.95 }, () => {
            const fur = '#6b4630';
            k.at({ y: 0.62 }, () => k.ball([0.4, 0.23, 0.21], fur, 0, 0, 0, 12));
            k.ball([0.2, 0.2, 0.17], fur, 0.24, 0.74, 0, 10);
            [[-0.26, -0.1], [-0.26, 0.1], [0.24, -0.1], [0.24, 0.1]].forEach(([x, z]) => k.cyl(0.045, 0.035, 0.5, '#8a6a50', x, 0, z, 8));
            k.beam([0.3, 0.78, 0], [0.5, 0.92, 0], 0.19, fur, 9);
            k.at({ x: 0.6, y: 0.9, rz: -0.35 }, () => {
                k.ball([0.2, 0.095, 0.09], fur, 0.02, 0, 0, 10);
                k.ball([0.08, 0.08, 0.085], '#8a6a50', 0.17, -0.02, 0, 8);
            });
            [-1, 1].forEach((side) => {
                k.beam([0.5, 1, side * 0.06], [0.46, 1.1, side * 0.24], 0.04, '#d9bd8c');
                k.at({ x: 0.45, y: 1.17, z: side * 0.38, rx: side * 0.55 }, () => k.ball([0.13, 0.03, 0.2], '#d9bd8c', 0, 0, 0, 8));
                [-0.1, 0.02, 0.13].forEach(x => k.beam([0.45 + x, 1.2, side * 0.46], [0.45 + x * 1.3, 1.4, side * 0.58], 0.04, '#d9bd8c'));
            });
        });
    },

    // Cappadoce : cheminées de fées et montgolfières
    TR(k) {
        const rock = '#e8cba2';
        const chimney = (x, z, h, r) => {
            k.lathe([[r, 0], [r * 0.8, h * 0.35], [r * 0.52, h * 0.7], [r * 0.4, h * 0.86], [0, h * 0.88]], (px, y) => (Math.sin(y * 9) > 0.55 ? '#d9b387' : rock), x, 0, z, 9);
            k.lathe([[0, h * 0.84], [r * 0.62, h * 0.86], [r * 0.5, h * 0.95], [0, h * 1.12]], '#8f6a4c', x, 0, z, 8);
        };
        [[0.4, -0.9, 1.75, 0.55], [1.25, -1.35, 2.2, 0.62], [2.2, -0.9, 1.5, 0.55], [2.95, -1.6, 1.9, 0.6], [-0.6, -1.9, 1.4, 0.5], [3.3, -0.2, 0.9, 0.36], [-2.2, -2.2, 1.2, 0.5]].forEach(args => chimney(...args));
        // Habitations creusées dans la roche
        [[0.4, 0.45, -0.46], [1.25, 0.5, -0.86], [1.2, 1, -0.98], [2.2, 0.35, -0.46]].forEach(([x, y, z]) => k.arch(0.18, 0.3, '#6a4a35', x, y, z, 0.12));
        const balloon = (x, y, z, r, a, b) => k.at({ x, y, z, s: r }, () => {
            k.lathe([[0.2, -1.25], [0.5, -0.88], [0.86, -0.4], [1, 0.1], [0.92, 0.5], [0.66, 0.82], [0.32, 0.98], [0, 1.03]], (px, py, pz) => (Math.floor(((Math.atan2(pz, px) + Math.PI) / TAU) * 12) % 2 ? a : b), 0, 0, 0, 36);
            k.box(0.32, 0.26, 0.32, '#8a5a34', 0, -1.85, 0);
            [-1, 1].forEach(sx => [-1, 1].forEach(sz => k.beam([sx * 0.14, -1.6, sz * 0.14], [sx * 0.17, -1.22, sz * 0.17], 0.025, '#4a3626')));
        });
        balloon(0.35, 3, -1.9, 0.62, '#e8453c', '#ffd34d');
        balloon(2.5, 2.95, -1.4, 0.72, '#3a86d8', '#ffffff');
        balloon(-1.35, 2.5, -2.6, 0.45, '#8e4fc4', '#ff9f45');
        balloon(1.55, 3.75, -3.1, 0.42, '#2fa67c', '#fff0b8');
        balloon(3.9, 3.7, -3, 0.42, '#ff7f3f', '#ffe08a');
    },

    // Burj Khalifa et Burj Al Arab
    AE(k) {
        const glass = '#8fb2cc';
        const steel = '#d6e2ea';
        // Burj Khalifa : trois ailes en gradins
        k.at({ x: 0.75, z: -1.7 }, () => {
            for (let i = 0; i < 12; i++) {
                const y = i * 0.27;
                k.cyl(0.24 - i * 0.012, 0.24 - i * 0.012, 0.27, i % 2 ? glass : '#7fa5c2', 0, y, 0, 12);
                for (let wing = 0; wing < 3; wing++) {
                    const reach = 0.62 - (i + wing * 0.6) * 0.052;
                    if (reach < 0.16) continue;
                    k.at({ ry: (wing / 3) * TAU + 0.5 }, () => {
                        k.box(reach, 0.25, 0.24, i % 2 ? glass : '#7fa5c2', reach / 2, y, 0);
                        k.cyl(0.12, 0.12, 0.27, steel, reach, y, 0, 10);
                    });
                }
            }
            k.cyl(0.04, 0.1, 0.45, steel, 0, 3.24, 0, 8);
            k.cyl(0.008, 0.035, 0.55, steel, 0, 3.69, 0, 6);
        });
        // Burj Al Arab : la voile
        k.at({ x: 2.4, z: -0.75, ry: -0.35 }, () => {
            const sail = [[0, 0]];
            for (let i = 0; i <= 12; i++) {
                const t = i / 12;
                sail.push([1.02 * Math.pow(Math.cos(t * Math.PI / 2), 0.75), 2.05 * Math.sin(t * Math.PI / 2)]);
            }
            k.slab(sail, 0.55, '#f6fafc');
            for (let i = 1; i < 9; i++) k.box(0.95 * Math.sqrt(Math.max(0, 1 - (i * 0.21 / 2.05) ** 2)), 0.05, 0.58, '#5fa8d0', 0.46 * Math.sqrt(Math.max(0, 1 - (i * 0.21 / 2.05) ** 2)), i * 0.21, 0);
            k.box(0.09, 2.5, 0.12, '#c3ccd2', -0.04, 0, 0);
            k.cyl(0.24, 0.16, 0.05, '#c3ccd2', -0.12, 1.75, 0, 14);
        });
        // Autres tours et dunes
        [[-0.55, 1.35, '#a9c3d4'], [1.75, 1.7, '#93b0c4'], [-1.2, 0.95, '#c0d0da'], [3.35, 1.2, '#a9c3d4']].forEach(([x, h, color]) => k.box(0.42, h, 0.42, color, x, 0, -2.6));
        [[-2.4, -2.6, 1.4, 0.5], [3.1, 0.35, 0.8, 0.22], [0.4, 0.2, 0.9, 0.16]].forEach(([x, z, r, h]) => hill(k, x, z, r, h, '#e2ba78'));
        palm(k, -2.3, -1, 1, 0.14);
        palm(k, 3.3, -0.1, 0.95, -0.12);
        // Dromadaire
        k.at({ x: 1.15, z: 0.85, ry: 0.4, s: 0.9 }, () => {
            const fur = '#c48f4f';
            k.ball([0.36, 0.2, 0.18], fur, 0, 0.62, 0, 11);
            k.ball([0.16, 0.2, 0.13], fur, -0.03, 0.82, 0, 9);
            k.box(0.24, 0.05, 0.4, '#c8344a', -0.03, 0.88, 0);
            [[-0.24, -0.09], [-0.24, 0.09], [0.24, -0.09], [0.24, 0.09]].forEach(([x, z]) => k.cyl(0.04, 0.03, 0.55, fur, x, 0, z, 7));
            k.beam([0.3, 0.6, 0], [0.5, 0.62, 0], 0.13, fur, 8);
            k.beam([0.48, 0.58, 0], [0.6, 1.02, 0], 0.11, fur, 8);
            k.ball([0.15, 0.075, 0.075], fur, 0.68, 1.05, 0, 9);
        });
    },

    // Atomium et cornet de frites
    BE(k) {
        const steel = '#c9d6df';
        const tube = '#93a5b2';
        k.at({ x: 0.95, y: 1.98, z: -1.25 }, () => {
            // Cube posé sur une pointe, vu un peu de côté
            const half = 0.8;
            const tilt = new THREE.Matrix4().makeRotationY(0.45)
                .multiply(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 1, 1).normalize(), new THREE.Vector3(0, 1, 0))));
            const corners = [];
            [-1, 1].forEach(x => [-1, 1].forEach(y => [-1, 1].forEach(z => corners.push(new THREE.Vector3(x, y, z)))));
            const spot = corner => corner.clone().multiplyScalar(half).applyMatrix4(tilt).toArray();
            corners.forEach((a, i) => {
                k.beam([0, 0, 0], spot(a), 0.12, tube, 10);
                corners.slice(i + 1).forEach((b) => {
                    if (a.distanceTo(b) < 2.1) k.beam(spot(a), spot(b), 0.12, tube, 10);
                });
            });
            const sphere = (x, y) => (Math.abs(Math.sin(y * 7)) < 0.16 ? '#7d8f9d' : steel);
            [[0, 0, 0], ...corners.map(spot)].forEach(([x, y, z]) => k.ball(0.36, sphere, x, y, z, 20));
            // Béquilles
            [-1, 1].forEach(side => k.beam([side * 1, -0.45, 0.35], [side * 1.25, -1.98, 0.55], 0.07, tube, 7));
            k.cyl(0.5, 0.6, 0.28, '#dfe5e8', 0, -1.98, 0, 20);
        });
        // Cornet de frites
        k.at({ x: 2.5, z: 0.85, s: 1.1 }, () => {
            k.at({ y: 0.42 }, () => k.lathe([[0, -0.42], [0.24, 0.12]], (x, y, z) => (Math.floor(((Math.atan2(z, x) + Math.PI) / TAU) * 14) % 2 ? '#d8392b' : '#ffffff'), 0, 0, 0, 28));
            const rand = random(3);
            for (let i = 0; i < 20; i++) {
                const a = rand() * TAU;
                const r = rand() * 0.17;
                k.at({ x: Math.cos(a) * r, y: 0.36, z: Math.sin(a) * r, rz: -Math.cos(a) * r * 1.6, rx: Math.sin(a) * r * 1.6 }, () => k.box(0.055, 0.3 + rand() * 0.2, 0.055, rand() > 0.4 ? '#ffd257' : '#f2b83a'));
            }
            k.ball([0.13, 0.08, 0.13], '#fff6dc', 0.02, 0.8, 0.05, 10);
        });
        [[-2.3, -1.4], [-3, -2.1], [3.2, -0.7], [3.1, -2], [-1.2, -2.5]].forEach(([x, z], i) => tree(k, x, z, 0.9 + (i % 2) * 0.2));
    },

    // Allée des baobabs
    MG(k) {
        k.box(1.1, 0.03, 7.2, '#b5663a', 0.95, 0, -0.1);
        const baobab = (x, z, s, seed) => k.at({ x, z, s }, () => {
            const rand = random(seed);
            const bark = '#a8765a';
            k.lathe([[0.42, 0], [0.36, 0.15], [0.37, 1.1], [0.33, 1.9], [0.2, 2.25], [0, 2.3]], (px, y) => (Math.sin(y * 13 + px * 4) > 0.75 ? '#94644b' : bark), 0, 0, 0, 14);
            for (let i = 0; i < 9; i++) {
                const a = (i / 9) * TAU + rand() * 0.4;
                const r = 0.45 + rand() * 0.4;
                const y = 2.5 + rand() * 0.3;
                const [bx, bz] = [Math.cos(a) * r, Math.sin(a) * r];
                k.beam([Math.cos(a) * 0.12, 2.12, Math.sin(a) * 0.12], [bx, y, bz], 0.085, bark, 6);
                k.ball([0.25, 0.09, 0.22], i % 2 ? '#6d9a45' : '#5c8a3c', bx * 1.1, y + 0.05, bz * 1.1, 7);
            }
        });
        baobab(0.05, -0.6, 1.2, 3);
        baobab(2.15, -0.35, 1.32, 9);
        baobab(-0.05, -2.2, 0.95, 21);
        baobab(1.85, -2.4, 0.98, 33);
        baobab(3.2, -1.7, 1.08, 5);
        baobab(-2.2, -2.2, 1, 14);
        // Lémurien
        k.at({ x: 0.6, z: 1, s: 0.95 }, () => {
            const grey = '#9b9ea3';
            k.ball([0.14, 0.2, 0.13], grey, 0, 0.2, 0, 10);
            k.ball([0.12, 0.11, 0.11], '#f4f4f2', 0, 0.46, 0.02, 10);
            [-0.05, 0.05].forEach((x) => {
                k.ball(0.045, '#23262a', x, 0.48, 0.1, 8);
                k.ball(0.02, '#ff9d2e', x, 0.48, 0.14, 6);
                k.ball(0.045, grey, x * 2, 0.57, 0, 7);
            });
            k.ball(0.03, '#23262a', 0, 0.43, 0.13, 6);
            for (let i = 0; i < 9; i++) k.ball(0.055, i % 2 ? '#23262a' : '#f4f4f2', 0.13 + Math.sin(i * 0.36) * 0.15, 0.1 + i * 0.085, -0.08, 7);
        });
        const rand = random(17);
        for (let i = 0; i < 26; i++) {
            const x = -3 + rand() * 6.4;
            const z = -2.8 + rand() * 3.4;
            if (Math.abs(x - 0.95) < 0.7 || (x < 0 && z > 0)) continue;
            k.cone(0.06, 0.2 + rand() * 0.12, '#8a9a45', x, 0, z, 4);
        }
    }
};

export function buildLandmark(id) {
    const kit = new Kit();
    LANDMARKS[id]?.(kit);
    return kit.build();
}

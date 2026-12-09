// Mouvements du Rubik's cube, sans dépendance au rendu.
//
// Un mouvement est { axis: 'x' | 'y' | 'z', layer: -1 | 1, dir: ±1 } : quart de tour de la couche
// extérieure layer autour de l'axe (dir = +1 : sens direct, vu depuis le bout positif de l'axe).
// Seules les couches extérieures tournent : les centres des faces ne bougent jamais.

export const AXES = ['x', 'y', 'z'];

const pick = (array) => array[Math.floor(Math.random() * array.length)];

export function randomMoves(count, previousAxis = null) {
    const moves = [];
    let last = previousAxis;
    for (let i = 0; i < count; i++) {
        const axis = pick(AXES.filter(a => a !== last));
        moves.push({ axis, layer: pick([-1, 1]), dir: pick([-1, 1]) });
        last = axis;
    }
    return moves;
}

export function inverseMoves(moves) {
    return moves.slice().reverse().map(m => ({ axis: m.axis, layer: m.layer, dir: -m.dir }));
}

// ---------- Mélange qui garde une face résolue ----------

// Notation des cubeurs, cube tenu avec la face à garder en dessous (D) ; sens horaire vu de la face
const NOTATION = {
    U: { axis: 'y', layer: 1, dir: -1 },
    D: { axis: 'y', layer: -1, dir: 1 },
    R: { axis: 'x', layer: 1, dir: -1 },
    L: { axis: 'x', layer: -1, dir: 1 },
    F: { axis: 'z', layer: 1, dir: -1 },
    B: { axis: 'z', layer: -1, dir: 1 }
};

function parse(text) {
    return text.trim().split(/\s+/).flatMap((token) => {
        const base = NOTATION[token[0]];
        const dir = token.includes("'") ? -base.dir : base.dir;
        const move = { axis: base.axis, layer: base.layer, dir };
        return token.includes('2') ? [move, { ...move }] : [move];
    });
}

// Algorithmes qui mélangent les deux couches du haut sans toucher à la couche du bas (D)
const KEEP_BOTTOM = [
    'U', "U'", 'U2',
    "R U R' U R U2 R'",                      // Sune
    "R U2 R' U' R U' R'",                    // Anti-Sune
    "U R U' R' U' F' U F",                   // insertion d'une arête à droite
    "U' L' U L U F U' F'",                   // insertion d'une arête à gauche
    "R U R' U' R' F R2 U' R' U' R U R' F'",  // T-perm
    "F R U R' U' F'"                         // retourne des arêtes du haut
].map(parse);

// Les 24 rotations du cube : matrices de permutation signées de déterminant +1
const ROTATIONS = (() => {
    const perms = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
    const result = [];
    perms.forEach((perm) => {
        for (let signs = 0; signs < 8; signs++) {
            const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
            perm.forEach((col, row) => { m[row][col] = (signs >> row) & 1 ? -1 : 1; });
            const det = m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1])
                - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0])
                + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
            if (det === 1) result.push(m);
        }
    });
    return result;
})();

// Le même mouvement, cube tourné par la rotation m
function rotateMove(move, m) {
    const k = AXES.indexOf(move.axis);
    const row = [0, 1, 2].find(i => m[i][k] !== 0);
    const s = m[row][k];
    return { axis: AXES[row], layer: s * move.layer, dir: s * move.dir };
}

// Suite de mouvements qui mélange le cube en gardant intacte la couche de la face de normale n
// (ses 9 vignettes, donc aussi la rangée qui la borde sur les 4 faces voisines)
export function keepFaceScramble(n, steps = 14) {
    // Rotations qui amènent le dessous (0, -1, 0) sur n : 4 possibles, une par étape au hasard
    const toFace = ROTATIONS.filter(m => [0, 1, 2].every(i => -m[i][1] === n[i]));
    const moves = [];
    for (let i = 0; i < steps; i++) {
        const m = pick(toFace);
        pick(KEEP_BOTTOM).forEach(move => moves.push(rotateMove(move, m)));
    }
    return moves;
}

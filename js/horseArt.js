// Dessins de La course à élimination : le cheval et son cavalier (SVG animé par poseHorse),
// et les tribunes de l'hippodrome.
//
// Le cheval est dessiné vers la droite dans un repère de 160 × 126 (10 = une unité --u) :
// le sol est en y = 126, le bout du nez en x = 155. Les couleurs viennent de --coat, --shade,
// --mane (robe), --silk (casaque) et --skin (main).

// Robes : poil, ombre, crinière
export const COATS = [
    ['#a5653a', '#7d4826', '#33201a'],     // bai
    ['#c9793a', '#a05a26', '#e2a766'],     // alezan
    ['#6d4630', '#4e301f', '#241712'],     // bai brun
    ['#dcb272', '#b98d4e', '#fbf0d8'],     // palomino
    ['#b9bcc4', '#8e929d', '#5d616c'],     // gris
    ['#4a4350', '#322d38', '#1b181f'],     // noir
    ['#f1ece2', '#cbc3b4', '#d9cdb8']      // blanc
];

// Pattes : hanche ou épaule (x), décalage dans la foulée
const LEGS = [
    { name: 'far-hind', x: 50, offset: 0 },
    { name: 'far-front', x: 96, offset: 0.5 },
    { name: 'near-hind', x: 43, offset: 0.13 },
    { name: 'near-front', x: 102, offset: 0.63 }
];
const HIP_Y = 84;
const KNEE_Y = 103;

function leg({ name, x }) {
    const hind = name.endsWith('hind');
    const top = hind ? 9 : 7.5;
    return `
        <g data-leg="${name}" class="${name.startsWith('far') ? 'hr-far' : 'hr-coat'}">
            <g data-shin>
                <path d="M${x - 4.4} ${KNEE_Y - 2}H${x + 4.4}L${x + 3.4} 120H${x - 3.4}Z"/>
                <path class="hr-hoof" d="M${x - 3.8} 118.5H${x + 3.8}L${x + 6} 126H${x - 4.4}Z"/>
            </g>
            <path d="M${x - top} ${HIP_Y - 10}H${x + top}L${x + 4.6} ${KNEE_Y + 1}A4.6 4.6 0 0 1 ${x - 4.6} ${KNEE_Y + 1}Z"/>
        </g>`;
}

export function horseSvg(number) {
    const [farHind, farFront, nearHind, nearFront] = LEGS.map(leg);
    return `
    <svg class="hr-horse-svg" viewBox="0 0 160 126" aria-hidden="true">
        ${farHind}${farFront}
        <g data-tail><path class="hr-mane" d="M34 58C17 54 7 72 10 100C16 97 17 92 20 89C20 94 19 97 19 101C27 95 28 82 38 73Z"/></g>
        <path class="hr-coat" d="M30 68C31 54 46 50 60 54C76 58 92 51 106 52C117 58 116 78 108 88C96 97 72 93 58 95C40 97 27 88 30 68Z"/>
        ${nearHind}${nearFront}
        <g data-neck>
            <path class="hr-coat" d="M86 62C97 50 102 34 112 22L131 36C125 48 122 64 113 82C100 88 86 78 86 62Z"/>
            <path class="hr-coat" d="M119 17L124 3L128 17Z"/>
            <path class="hr-coat" d="M110 24C113 13 125 11 132 17L152 35C158 41 155 51 147 51.5C138 52 131 47 125 44C115 43 108 35 110 24Z"/>
            <path class="hr-shade" d="M141 32C146 36 158 40 154 47C151 53 143 52 137 49.5C137 43 138 37 141 32Z"/>
            <path class="hr-coat" d="M113 17L114 1L122 14Z"/>
            <path class="hr-mane" d="M121 10C107 9 95 26 84 55C89 58 92 53 94 54C95 48 99 48 100 44C101 38 105 38 106 33C108 27 112 28 113 23C118 24 121 19 121 10Z"/>
            <ellipse cx="128" cy="26" rx="4.4" ry="4.8" fill="#fff"/>
            <circle cx="129.6" cy="26.6" r="2.4" fill="#1d1620" stroke="none"/>
            <path class="hr-lid" d="M123.4 24.5C125 20.4 130 20 132.6 23.4Z"/>
            <circle cx="150" cy="41.5" r="1.4" fill="#1d1620" stroke="none"/>
            <path d="M152 47.5C147 48.5 143 47.5 140.5 45" fill="none"/>
            <path class="hr-strap" d="M137.5 30L134 47.5M118 38C124 34 130 33 137 35"/>
        </g>
        <path d="M50 55C62 60 74 60 85 56L82 79C72 82 62 82 53 79Z" fill="#fff"/>
        <text x="60.5" y="76" class="hr-number">${number}</text>
        <g class="hr-rider">
        <path class="hr-strap" d="M136 44C124 56 114 52 103 48"/>
        <path class="hr-breeches" d="M65 53L84 63"/>
        <path class="hr-boot" d="M84 63L77 81L84 83"/>
        <path class="hr-silk" d="M55 53C54 40 64 29 77 28C89 28 92 36 88 43L77 57C71 62 56 62 55 53Z"/>
        <path class="hr-sleeve-line" d="M79 37L89 49L101 47"/>
        <path class="hr-sleeve" d="M79 37L89 49L101 47"/>
        <circle class="hr-hand" cx="103" cy="47" r="3.6"/>
        </g>
    </svg>`;
}

// Le cavalier tombé de cheval, assis face à nous, qui fait un petit coucou. Même échelle que le
// cheval ; le sol est en y = 0, le menton en y = -43. La tête se glisse entre les deux dessins.
export function fallenSvg() {
    const box = 'viewBox="-45 -95 90 97" aria-hidden="true"';
    const legSvg = side => `
        <g transform="scale(${side} 1)">
            <path class="hr-limb-line" d="M8 -10L23 -11"/>
            <path class="hr-breeches" d="M8 -10L23 -11"/>
            <path d="M20 -16.5C25 -18 31 -17 34 -14L33 -1H21C18 -5 18 -12 20 -16.5Z" fill="#221a1e"/>
            <ellipse cx="29.5" cy="-9" rx="6.6" ry="9.4" transform="rotate(12 29.5 -9)" fill="#4b3a38"/>
            <path d="M24.6 -5.6L35 -3.4" fill="none"/>
        </g>`;
    return {
        body: `
        <svg class="hr-horse-svg" ${box}>
            <path class="hr-silk" d="M-15 -7C-19 -26 -14 -44 0 -44C14 -44 19 -26 15 -7C8 -3 -8 -3 -15 -7Z"/>
            ${legSvg(1)}${legSvg(-1)}
            <path class="hr-sleeve-line" d="M-13 -35L-23 -25L-14 -16"/>
            <path class="hr-sleeve" d="M-13 -35L-23 -25L-14 -16"/>
            <circle class="hr-hand" cx="-12.5" cy="-14.5" r="4"/>
        </svg>`,
        front: `
        <svg class="hr-horse-svg" ${box}>
            <g class="hr-blush" stroke="none"><ellipse cx="-9.5" cy="-56" rx="4.6" ry="3"/><ellipse cx="9.5" cy="-56" rx="4.6" ry="3"/></g>
            <path class="hr-sweat" d="M-28 -84C-32 -77 -32.5 -73.5 -28 -73C-23.5 -73.5 -24 -77 -28 -84Z"/>
            <path class="hr-sleeve-line" d="M13 -35L27 -25"/>
            <g class="hr-wave">
                <path class="hr-sleeve-line" d="M27 -25L32.5 -41"/>
                <path class="hr-fingers-line" d="M32 -50L27.5 -53M33 -52L31.5 -60M35 -52L36 -60.5M37 -51L40.5 -58"/>
                <circle class="hr-hand" cx="34.5" cy="-48.5" r="5"/>
                <path class="hr-fingers" d="M32 -50L27.5 -53M33 -52L31.5 -60M35 -52L36 -60.5M37 -51L40.5 -58"/>
                <path class="hr-sleeve" d="M27 -25L32.5 -41"/>
            </g>
            <path class="hr-sleeve" d="M13 -35L27 -25"/>
        </svg>`
    };
}

// Retrouve les parties mobiles d'un cheval
export function horseParts(node) {
    return {
        neck: node.querySelector('[data-neck]'),
        tail: node.querySelector('[data-tail]'),
        legs: LEGS.map((leg) => {
            const upper = node.querySelector(`[data-leg="${leg.name}"]`);
            return { ...leg, upper, shin: upper.querySelector('[data-shin]') };
        })
    };
}

// Place les pattes, l'encolure et la queue. `phase` : foulées parcourues ; `run` : de 0 (arrêt)
// à 1 (galop) ; `idle` : temps qui passe (s), pour les petits mouvements à l'arrêt.
export function poseHorse(parts, phase, run, idle, down = 0) {
    const turn = Math.PI * 2;
    parts.legs.forEach(({ name, x, offset, upper, shin }) => {
        const a = turn * (phase + offset);
        // La patte revient vers l'avant pliée, puis pousse vers l'arrière tendue
        // Étalé : pattes avant devant, pattes arrière derrière
        const splayed = (name.endsWith('hind') ? 80 : -80) + (name.startsWith('far') ? 7 : 0);
        const swing = (Math.cos(a) * 36 - 5) * run * (1 - down) + splayed * down;
        const bend = (Math.max(0, Math.sin(a)) * 78 + 5) * run * (1 - down);
        upper.setAttribute('transform', `rotate(${swing.toFixed(1)} ${x} ${HIP_Y})`);
        shin.setAttribute('transform', `rotate(${bend.toFixed(1)} ${x} ${KNEE_Y})`);
    });
    const nod = Math.sin(turn * phase + 2.4) * 6 * run + Math.sin(idle * 1.3) * 2.5 * (1 - run) + 6 * run + 20 * down;
    parts.neck.setAttribute('transform', `rotate(${nod.toFixed(1)} 100 68)`);
    const tail = 30 * run + Math.sin(turn * phase) * 7 * run + Math.sin(idle * 2.1) * 7 * (1 - run);
    parts.tail.setAttribute('transform', `rotate(${tail.toFixed(1)} 34 62)`);
}

// Tribunes, arbres et panneau, en une image répétée le long de la piste (1400 × 240)
export const STANDS_RATIO = 1400 / 240;

export function standsImage() {
    const shirts = ['#e8384f', '#ffd43b', '#4dabf7', '#ffffff', '#69db7c', '#ffa94d', '#da77f2', '#38d9a9'];
    const skins = ['#f3c9a5', '#e0a57c', '#a9714b', '#7a4c30', '#ffdcc0'];
    const any = array => array[Math.floor(Math.random() * array.length)];

    let crowd = '';
    for (let row = 0; row < 5; row++) {
        const y = 100 + row * 25;
        crowd += `<path d="M60 ${y + 14}H790V${y + 25}H60Z" fill="${row % 2 ? '#8a94a8' : '#9aa4b8'}"/>`;
        for (let x = 74 + (row % 2) * 9; x < 780; x += 18.5) {
            if (Math.random() < 0.1) continue;
            const cx = (x + Math.random() * 5).toFixed(1);
            const cy = y + Math.random() * 4;
            crowd += `<path d="M${cx} ${cy + 4}m-7 12v-5a7 7 0 0 1 14 0v5z" fill="${any(shirts)}"/><circle cx="${cx}" cy="${cy.toFixed(1)}" r="5.4" fill="${any(skins)}"/>`;
        }
    }
    let flags = '';
    for (let i = 0; i < 19; i++) {
        flags += `<path d="M${52 + i * 39.5} 62h26l-13 17z" fill="${shirts[i % shirts.length]}"/>`;
    }
    const tree = (x, r, color) => `
        <path d="M${x - 5} 240V${240 - r * 1.5}h10V240z" fill="#6b4a2f"/>
        <circle cx="${x}" cy="${240 - r * 1.9}" r="${r}" fill="${color}"/>
        <circle cx="${x - r * 0.65}" cy="${240 - r * 1.35}" r="${r * 0.7}" fill="${color}"/>
        <circle cx="${x + r * 0.65}" cy="${240 - r * 1.4}" r="${r * 0.72}" fill="${color}"/>`;

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="240" viewBox="0 0 1400 240">
        <path d="M60 52H790V240H60Z" fill="#5c667c"/>
        ${crowd}
        <path d="M60 225H790V240H60Z" fill="#f4f1ea"/>
        <g fill="#f4f1ea"><path d="M70 50h9v190h-9zM246 50h9v190h-9zM422 50h9v190h-9zM598 50h9v190h-9zM770 50h9v190h-9z"/></g>
        <path d="M30 62L58 24H792L820 62Z" fill="#c8283c"/>
        <path d="M30 62H820V68H30Z" fill="#8f1a2a"/>
        ${flags}
        ${tree(890, 40, '#3f8f45')}${tree(955, 52, '#347d3c')}
        <path d="M1032 120h8v120h-8zM1210 120h8v120h-8z" fill="#5b4632"/>
        <rect x="1010" y="66" width="230" height="86" rx="8" fill="#1f3d2b" stroke="#f4f1ea" stroke-width="5"/>
        <text x="1125" y="102" fill="#ffd43b" font-family="Arial, sans-serif" font-weight="900" font-size="25" text-anchor="middle">HIPPODROME</text>
        <text x="1125" y="134" fill="#fff" font-family="Arial, sans-serif" font-weight="900" font-size="25" text-anchor="middle">DU DAILY</text>
        ${tree(1272, 46, '#3f8f45')}${tree(1346, 34, '#4a9c4e')}
    </svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

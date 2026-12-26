// Drapeaux des pays du mode Le tour du monde, dessinés sur un canvas (les émojis drapeaux ne
// s'affichent pas sous Windows). Les armoiries sont simplifiées.

const W = 192;
const H = 128;
const TAU = Math.PI * 2;

const rect = (ctx, color, x, y, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
};
const disc = (ctx, color, x, y, r) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
};
const poly = (ctx, color, points) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.fill();
};
const star = (ctx, color, x, y, r, points = 5, inner = 0.4, turn = 0) => {
    poly(ctx, color, Array.from({ length: points * 2 }, (_, i) => {
        const a = turn - Math.PI / 2 + (i * Math.PI) / points;
        const k = i % 2 ? r * inner : r;
        return [x + Math.cos(a) * k, y + Math.sin(a) * k];
    }));
};
const columns = (...colors) => ctx => colors.forEach((color, i) => rect(ctx, color, (i * W) / colors.length, 0, W / colors.length + 1, H));
const rows = (...colors) => ctx => colors.forEach((color, i) => rect(ctx, color, 0, (i * H) / colors.length, W, H / colors.length + 1));

function unionJack(ctx, w, h) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    rect(ctx, '#012169', 0, 0, w, h);
    const line = (color, width, points) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(...points[0]);
        ctx.lineTo(...points[1]);
        ctx.stroke();
    };
    const diagonals = [[[0, 0], [w, h]], [[w, 0], [0, h]]];
    diagonals.forEach(points => line('#fff', h * 0.2, points));
    diagonals.forEach(points => line('#c8102e', h * 0.08, points));
    rect(ctx, '#fff', w / 2 - h * 0.17, 0, h * 0.34, h);
    rect(ctx, '#fff', 0, h / 2 - h * 0.17, w, h * 0.34);
    rect(ctx, '#c8102e', w / 2 - h * 0.1, 0, h * 0.2, h);
    rect(ctx, '#c8102e', 0, h / 2 - h * 0.1, w, h * 0.2);
    ctx.restore();
}

const FLAGS = {
    FR: columns('#0055a4', '#ffffff', '#ef4135'),
    IT: columns('#009246', '#ffffff', '#ce2b37'),
    BE: columns('#1a1a1a', '#fdda24', '#ef3340'),
    DE: rows('#1a1a1a', '#dd0000', '#ffce00'),
    NL: rows('#ae1c28', '#ffffff', '#21468b'),
    RU: rows('#ffffff', '#0039a6', '#d52b1e'),
    GB: ctx => unionJack(ctx, W, H),
    JP(ctx) {
        rect(ctx, '#ffffff', 0, 0, W, H);
        disc(ctx, '#bc002d', W / 2, H / 2, H * 0.3);
    },
    KR(ctx) {
        rect(ctx, '#ffffff', 0, 0, W, H);
        ctx.save();
        ctx.translate(W / 2, H / 2);
        ctx.rotate(Math.atan2(2, 3));
        const r = H / 4;
        disc(ctx, '#0047a0', 0, 0, r);
        ctx.fillStyle = '#cd2e3a';
        ctx.beginPath();
        ctx.arc(0, 0, r, Math.PI, 0);
        ctx.fill();
        disc(ctx, '#cd2e3a', -r / 2, 0, r / 2);
        disc(ctx, '#0047a0', r / 2, 0, r / 2);
        ctx.restore();
        // Trigrammes : ciel, eau, feu, terre (1 : trait plein)
        [[-1, -1, '111'], [1, -1, '010'], [-1, 1, '101'], [1, 1, '000']].forEach(([sx, sy, bars]) => {
            ctx.save();
            ctx.translate(W / 2 + sx * 62, H / 2 + sy * 41);
            ctx.rotate(Math.atan2(sy * 41, sx * 62));
            [...bars].forEach((bar, i) => {
                const x = (i - 1) * 8 - 2.6;
                rect(ctx, '#111', x, -16, 5.3, 32);
                if (bar === '0') rect(ctx, '#fff', x - 1, -1.6, 8, 3.2);
            });
            ctx.restore();
        });
    },
    EG(ctx) {
        rows('#ce1126', '#ffffff', '#1a1a1a')(ctx);
        // Aigle
        const gold = '#c09300';
        poly(ctx, gold, [[96, 48], [101, 54], [112, 50], [110, 74], [101, 72], [103, 81], [89, 81], [91, 72], [82, 74], [80, 50], [91, 54]]);
        disc(ctx, gold, 96, 49, 4);
    },
    US(ctx) {
        for (let i = 0; i < 13; i++) rect(ctx, i % 2 ? '#ffffff' : '#b31942', 0, (i * H) / 13, W, H / 13 + 1);
        rect(ctx, '#0a3161', 0, 0, W * 0.42, (H * 7) / 13);
        for (let row = 0; row < 5; row++) {
            for (let i = 0; i < 6 - (row % 2); i++) star(ctx, '#ffffff', 8 + i * 13 + (row % 2) * 6.5, 9 + row * 13, 4.6);
        }
    },
    IN(ctx) {
        rows('#ff9933', '#ffffff', '#138808')(ctx);
        ctx.strokeStyle = '#000080';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(W / 2, H / 2, 17, 0, TAU);
        ctx.stroke();
        ctx.lineWidth = 1;
        for (let i = 0; i < 24; i++) {
            ctx.beginPath();
            ctx.moveTo(W / 2, H / 2);
            ctx.lineTo(W / 2 + Math.cos((i / 24) * TAU) * 17, H / 2 + Math.sin((i / 24) * TAU) * 17);
            ctx.stroke();
        }
    },
    CN(ctx) {
        rect(ctx, '#ee1c25', 0, 0, W, H);
        star(ctx, '#ffff00', 32, 34, 20);
        [[64, 13], [77, 26], [77, 45], [64, 58]].forEach(([x, y]) => star(ctx, '#ffff00', x, y, 7, 5, 0.4, Math.atan2(34 - y, 32 - x) + Math.PI / 2));
    },
    BR(ctx) {
        rect(ctx, '#009c3b', 0, 0, W, H);
        poly(ctx, '#ffdf00', [[W / 2, 11], [W - 14, H / 2], [W / 2, H - 11], [14, H / 2]]);
        disc(ctx, '#002776', W / 2, H / 2, 30);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 5;
        ctx.save();
        ctx.beginPath();
        ctx.arc(W / 2, H / 2, 30, 0, TAU);
        ctx.clip();
        ctx.beginPath();
        ctx.arc(W / 2 - 14, H / 2 + 62, 66, -Math.PI * 0.75, -Math.PI * 0.2);
        ctx.stroke();
        ctx.restore();
        [[84, 72], [96, 80], [108, 76], [90, 86], [104, 88], [114, 66]].forEach(([x, y]) => star(ctx, '#ffffff', x, y, 3));
    },
    AU(ctx) {
        rect(ctx, '#012169', 0, 0, W, H);
        unionJack(ctx, W / 2, H / 2);
        star(ctx, '#ffffff', W / 4, H * 0.76, 15, 7, 0.45);
        [[144, 22], [144, 106], [122, 58], [166, 50]].forEach(([x, y]) => star(ctx, '#ffffff', x, y, 9, 7, 0.45));
        star(ctx, '#ffffff', 154, 70, 5);
    },
    GR(ctx) {
        for (let i = 0; i < 9; i++) rect(ctx, i % 2 ? '#ffffff' : '#0d5eaf', 0, (i * H) / 9, W, H / 9 + 1);
        const side = (H * 5) / 9;
        rect(ctx, '#0d5eaf', 0, 0, side, side);
        rect(ctx, '#ffffff', side * 0.4, 0, side * 0.2, side);
        rect(ctx, '#ffffff', 0, side * 0.4, side, side * 0.2);
    },
    MX(ctx) {
        columns('#006847', '#ffffff', '#ce1126')(ctx);
        ctx.strokeStyle = '#4b7a2b';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(W / 2, 64, 19, 0.15, Math.PI - 0.15);
        ctx.stroke();
        poly(ctx, '#7a4b22', [[96, 44], [103, 50], [114, 52], [108, 64], [100, 74], [90, 76], [84, 64], [88, 52]]);
        disc(ctx, '#7a4b22', 92, 47, 5);
        poly(ctx, '#e0a526', [[87, 46], [80, 50], [88, 51]]);
    },
    CL(ctx) {
        rows('#ffffff', '#d52b1e')(ctx);
        rect(ctx, '#0039a6', 0, 0, H / 2, H / 2);
        star(ctx, '#ffffff', H / 4, H / 4, 17);
    },
    ES(ctx) {
        rect(ctx, '#aa151b', 0, 0, W, H);
        rect(ctx, '#f1bf00', 0, H / 4, W, H / 2);
        rect(ctx, '#aa151b', 48, 52, 24, 20);
        disc(ctx, '#aa151b', 60, 72, 12);
        rect(ctx, '#f7d85a', 52, 56, 7, 7);
        rect(ctx, '#ffffff', 61, 56, 7, 7);
        rect(ctx, '#aa151b', 50, 44, 20, 6);
        [40, 76].forEach(x => rect(ctx, '#e8e4da', x, 48, 4, 34));
    },
    KE(ctx) {
        rows('#1a1a1a', '#bb0000', '#006600')(ctx);
        [H / 3, (2 * H) / 3].forEach(y => rect(ctx, '#ffffff', 0, y - 3.5, W, 7));
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        [[78, 114], [114, 78]].forEach(([a, b]) => {
            ctx.beginPath();
            ctx.moveTo(a, 18);
            ctx.lineTo(b, 110);
            ctx.stroke();
        });
        ctx.fillStyle = '#bb0000';
        ctx.beginPath();
        ctx.ellipse(W / 2, H / 2, 18, 40, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#1a1a1a';
        [-1, 1].forEach((side) => {
            ctx.beginPath();
            ctx.ellipse(W / 2 + side * 18, H / 2, 9, 24, 0, 0, TAU);
            ctx.save();
            ctx.clip();
            ctx.beginPath();
            ctx.ellipse(W / 2, H / 2, 18, 40, 0, 0, TAU);
            ctx.fill();
            ctx.restore();
        });
        disc(ctx, '#ffffff', W / 2, H / 2, 6);
    },
    CA(ctx) {
        rect(ctx, '#ffffff', 0, 0, W, H);
        rect(ctx, '#d80621', 0, 0, W / 4, H);
        rect(ctx, '#d80621', (W * 3) / 4, 0, W / 4, H);
        // Feuille d'érable (moitié droite, reflétée)
        const half = [[0, -42], [8, -27], [17, -31], [13, -9], [24, -20], [27, -13], [40, -15], [36, -3], [41, 1], [22, 16], [25, 23], [3, 20], [3, 40]];
        poly(ctx, '#d80621', [...half, ...half.map(([x, y]) => [-x, y]).reverse()].map(([x, y]) => [W / 2 + x, H / 2 + y]));
    },
    TR(ctx) {
        rect(ctx, '#e30a17', 0, 0, W, H);
        disc(ctx, '#ffffff', 68, H / 2, 32);
        disc(ctx, '#e30a17', 76, H / 2, 25.6);
        star(ctx, '#ffffff', 112, H / 2, 16, 5, 0.38, -Math.PI / 2);
    },
    AE(ctx) {
        rows('#00732f', '#ffffff', '#1a1a1a')(ctx);
        rect(ctx, '#ff0000', 0, 0, W / 4, H);
    },
    MG(ctx) {
        rect(ctx, '#fc3d32', 0, 0, W, H / 2);
        rect(ctx, '#007e3a', 0, H / 2, W, H / 2);
        rect(ctx, '#ffffff', 0, 0, W / 3, H);
    }
};

export function flagCanvas(id) {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    FLAGS[id]?.(ctx);
    return canvas;
}

// Le chat du mode Le chat sur la table : un squelette simple (croupe, poitrail, tête, pattes, queue)
// dessiné en SVG. On lui donne une pose, une direction, un endroit à regarder, une chose à toucher,
// et update(dt) fait la transition en douceur. Il marche tout seul quand on change sa position.
//
// Repère du chat : unités (u), origine au sol sous son ventre, x vers l'avant, y vers le bas.
// La tête reste toujours de face : un chat qui prépare un mauvais coup vous regarde.
// Le dessin est réparti sur deux calques : `back` derrière les tasses, `front` devant (la patte
// qui pousse, et la tête quand il se penche au bord de la table).

const FUR = '#f39a4c';
const FUR_FAR = '#d87d34';
const STRIPE = '#cf6b26';
const CREAM = '#ffecd6';
const INK = '#4b2717';
const LINE = 4.4;            // épaisseur du contour (deux côtés)

const LEG = 20;
const TAIL = 15;
const STRIDE = 20;           // demi-amplitude d'un pas (u)
const STANCE = 0.6;          // part du cycle où la patte est au sol

// hx hy hr : croupe ; cx cy cr : poitrail ; px py : tête ; tilt : inclinaison de la tête (°)
// bn bf : pattes arrière (proche, éloignée) ; fn ff : pattes avant ; t… : queue (Bézier)
const POSES = {
    stand: {
        hx: -40, hy: -72, hr: 29, cx: 32, cy: -76, cr: 27, px: 58, py: -116, tilt: 0,
        bn: -46, bf: -32, fn: 36, ff: 26, haunch: 0,
        t1x: -100, t1y: -78, t2x: -78, t2y: -134, t3x: -108, t3y: -150
    },
    sniff: {
        hx: -42, hy: -76, hr: 29, cx: 30, cy: -66, cr: 27, px: 58, py: -84, tilt: 5,
        bn: -46, bf: -32, fn: 34, ff: 24, haunch: 0,
        t1x: -96, t1y: -90, t2x: -86, t2y: -140, t3x: -112, t3y: -158
    },
    sit: {
        hx: -20, hy: -34, hr: 35, cx: 10, cy: -80, cr: 26, px: 24, py: -126, tilt: 0,
        bn: 14, bf: 22, fn: 32, ff: 22, haunch: 1,
        t1x: -92, t1y: 4, t2x: -84, t2y: -44, t3x: -112, t3y: -42
    },
    doze: {
        hx: -20, hy: -34, hr: 35, cx: 12, cy: -72, cr: 27, px: 26, py: -98, tilt: 15,
        bn: 14, bf: 22, fn: 32, ff: 22, haunch: 1,
        t1x: -92, t1y: 4, t2x: -84, t2y: -6, t3x: -112, t3y: -6
    },
    sleep: {
        hx: -30, hy: -34, hr: 34, cx: 22, cy: -32, cr: 28, px: 46, py: -56, tilt: 9,
        bn: 2, bf: 6, fn: 56, ff: 40, haunch: 1,
        t1x: -92, t1y: 2, t2x: -96, t2y: -12, t3x: -122, t3y: -6
    },
    stretch: {
        hx: -38, hy: -86, hr: 29, cx: 32, cy: -36, cr: 26, px: 60, py: -56, tilt: -6,
        bn: -46, bf: -34, fn: 80, ff: 68, haunch: 0,
        t1x: -86, t1y: -124, t2x: -62, t2y: -156, t3x: -90, t3y: -176
    },
    // Penché au bord de la table : la hauteur de la tête dépend du bord (rig.edge)
    peek: {
        hx: -46, hy: -78, hr: 29, cx: 12, cy: -48, cr: 27, px: 44, py: -10, tilt: 0,
        bn: -50, bf: -36, fn: 98, ff: 20, haunch: 0,
        t1x: -98, t1y: -98, t2x: -80, t2y: -146, t3x: -108, t3y: -164
    }
};

// lid : paupières (0 ouvertes, 1 fermées) ; slant : paupières en biais (°) ; pupil : dilatation ;
// mouth : bouche ouverte ; ears : oreilles en arrière (°)
const MOODS = {
    calm: { lid: 0.1, slant: 0, pupil: 0.45, mouth: 0, ears: 0 },
    curious: { lid: 0, slant: 0, pupil: 1, mouth: 0, ears: -5 },
    stare: { lid: 0.42, slant: 9, pupil: 0.18, mouth: 0, ears: 4 },
    innocent: { lid: 0.12, slant: -10, pupil: 0.7, mouth: 0, ears: 10 },
    drowsy: { lid: 0.72, slant: -5, pupil: 0.4, mouth: 0, ears: 14 },
    asleep: { lid: 1, slant: 0, pupil: 0.4, mouth: 0, ears: 16 },
    shock: { lid: 0, slant: 0, pupil: 0.1, mouth: 0.9, ears: 26 },
    yawn: { lid: 1, slant: 0, pupil: 0.4, mouth: 1.25, ears: 22 }
};

const HEAD = `
    <defs><clipPath id="ct-eye-clip"><ellipse rx="12" ry="12.5"/></clipPath></defs>
    <g class="ct-ear" data-side="-1"><path d="M-12 -28 L-34 -61 Q-39 -66 -41 -58 L-45 -4 Z" fill="${FUR}" stroke="${INK}" stroke-width="${LINE}" stroke-linejoin="round"/><path d="M-22 -32 L-35 -51 L-39 -20 Z" fill="#f7b3a4"/></g>
    <g class="ct-ear" data-side="1"><path d="M12 -28 L34 -61 Q39 -66 41 -58 L45 -4 Z" fill="${FUR}" stroke="${INK}" stroke-width="${LINE}" stroke-linejoin="round"/><path d="M22 -32 L35 -51 L39 -20 Z" fill="#f7b3a4"/></g>
    <path d="M0 -33 C14 -33 22 -32 30 -26 C42 -16 47 -2 46 8 C44 25 26 33 0 33 C-26 33 -44 25 -46 8 C-47 -2 -42 -16 -30 -26 C-22 -32 -14 -33 0 -33 Z" fill="${FUR}" stroke="${INK}" stroke-width="${LINE}"/>
    <path d="M0 -29 V-17 M-10 -28 L-8 -19 M10 -28 L8 -19 M-42 3 L-34 4 M-41 13 L-33 12 M42 3 L34 4 M41 13 L33 12" fill="none" stroke="${STRIPE}" stroke-width="5" stroke-linecap="round"/>
    <path d="M0 6 C14 4 23 12 21 20 C19 29 8 31 0 31 C-8 31 -19 29 -21 20 C-23 12 -14 4 0 6 Z" fill="${CREAM}"/>
    <g class="ct-maw" transform="translate(0 18) scale(1 0)"><path d="M-9 0 Q0 3 9 0 Q10 13 0 14 Q-10 13 -9 0 Z" fill="#7c2432" stroke="${INK}" stroke-width="2"/><path d="M-5 9 Q0 5 5 9 Q4 13 0 13 Q-4 13 -5 9 Z" fill="#f28c94"/></g>
    <path d="M0 14 V17.5 M0 17.5 Q-5 23 -11 19 M0 17.5 Q5 23 11 19" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M-5.5 8.5 Q0 6 5.5 8.5 Q4 13 0 14.5 Q-4 13 -5.5 8.5 Z" fill="#e0707c" stroke="${INK}" stroke-width="1.4"/>
    <path d="M-26 15 L-60 9 M-26 19 L-61 20 M-25 23 L-57 31 M26 15 L60 9 M26 19 L61 20 M25 23 L57 31" fill="none" stroke="#fff6ea" stroke-width="1.7" stroke-linecap="round" opacity=".9"/>
    ${[-1, 1].map(side => `
    <g class="ct-eye" transform="translate(${side * 19} -4)">
        <g class="ct-eye-open" clip-path="url(#ct-eye-clip)">
            <rect x="-14" y="-14" width="28" height="28" fill="#d6e36a"/>
            <ellipse class="ct-pupil" rx="6" ry="9.5" fill="#1d120c"/>
            <circle class="ct-glint" r="2.8" fill="#fff"/>
            <g class="ct-lid"><rect x="-22" y="-34" width="44" height="34" fill="${FUR}"/><path d="M-22 0 H22" stroke="${INK}" stroke-width="3"/></g>
        </g>
        <ellipse class="ct-eye-line" rx="12" ry="12.5" fill="none" stroke="${INK}" stroke-width="2.4"/>
        <path class="ct-eye-shut" d="M-11 1 Q0 9 11 1" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
    </g>`).join('')}`;

const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const f = (value) => value.toFixed(1);

function svg(tag, attributes = {}, parent = null) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.entries(attributes).forEach(([name, value]) => node.setAttribute(name, value));
    parent?.appendChild(node);
    return node;
}

export class CatRig {
    constructor(back, front) {
        // Position au sol (px) et échelle
        this.x = 0;
        this.y = 0;
        this.scale = 1;
        this.edge = 30;            // bord de la table, sous les pieds du chat (u)
        this.dir = 1;              // sens de la marche
        this.pose = 'sit';
        this.mood = 'calm';
        this.gaze = null;          // () => { x, y } en px ; null : il vous fixe
        this.reach = null;         // () => { x, y } en px : ce que touche la patte avant
        this.armFront = false;     // patte devant les tasses
        this.headFront = false;    // tête devant les tasses

        this.now = { ...POSES.sit };
        this.face = { ...MOODS.calm };
        this.paw = { x: POSES.sit.fn, y: 0 };
        this.look = { x: 0, y: 0 };
        this.turn = 1;
        this.phase = 0;
        this.walk = 0;             // 0 à l'arrêt, 1 en marche
        this.lastX = null;
        this.time = 0;
        this.nextBlink = 2;
        this.blink = 0;
        this.twitch = 0;

        this.build(back, front);
    }

    build(back, front) {
        this.roots = [svg('g', {}, back), svg('g', {}, front)];
        this.shadow = svg('ellipse', { cy: 2, ry: 9, fill: '#2a1408', opacity: 0.25 }, this.roots[0]);
        this.flips = this.roots.map(root => svg('g', {}, root));
        const body = this.flips[0];
        const stroke = (width, color, extra = {}) => svg('path', {
            fill: 'none', stroke: color, 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...extra
        }, body);
        const paw = (parent, color) => svg('ellipse', { rx: 12.5, ry: 8, fill: color, stroke: INK, 'stroke-width': LINE / 2 }, parent);

        this.tail = [stroke(TAIL + LINE, INK), stroke(TAIL, FUR), stroke(TAIL, STRIPE, { 'stroke-dasharray': '7 13', 'stroke-dashoffset': '-16', 'stroke-linecap': 'butt' })];
        this.farHind = [stroke(LEG + LINE, INK), stroke(LEG, FUR_FAR), paw(body, '#f3d8bb')];
        this.farFore = [stroke(LEG - 2 + LINE, INK), stroke(LEG - 2, FUR_FAR), paw(body, '#f3d8bb')];
        // Contours d'abord, remplissages ensuite : le corps, le cou et la cuisse ne font qu'un
        const inkBody = svg('path', { fill: INK, stroke: INK, 'stroke-width': LINE, 'stroke-linejoin': 'round' }, body);
        const inkNeck = stroke(40 + LINE, INK);
        const inkHind = stroke(LEG + LINE, INK);
        const furBody = svg('path', { fill: FUR }, body);
        const furNeck = stroke(40, FUR);
        const furHind = stroke(LEG, FUR);
        this.body = [inkBody, furBody];
        this.neck = [inkNeck, furNeck];
        this.bib = svg('ellipse', { fill: CREAM }, body);
        this.stripes = stroke(6.5, STRIPE);
        this.haunch = stroke(2.6, INK, { opacity: 0 });
        this.nearHind = [inkHind, furHind, paw(body, CREAM)];

        this.arm = svg('g', {}, body);
        this.armParts = [
            svg('path', { fill: 'none', stroke: INK, 'stroke-width': LEG - 1 + LINE, 'stroke-linecap': 'butt' }, this.arm),
            svg('path', { fill: 'none', stroke: FUR, 'stroke-width': LEG - 1, 'stroke-linecap': 'round' }, this.arm)
        ];
        this.armPaw = svg('g', {}, this.arm);
        paw(this.armPaw, CREAM);
        svg('path', { d: 'M-4 2 V6.5 M4 2 V6.5', stroke: INK, 'stroke-width': 1.6, 'stroke-linecap': 'round' }, this.armPaw);

        this.headSlots = this.roots.map(root => svg('g', {}, root));
        this.head = svg('g', {}, this.headSlots[0]);
        this.head.innerHTML = HEAD;
        const all = selector => [...this.head.querySelectorAll(selector)];
        this.ears = all('.ct-ear');
        this.pupils = all('.ct-pupil');
        this.glints = all('.ct-glint');
        this.lids = all('.ct-lid');
        this.openEyes = all('.ct-eye-open, .ct-eye-line');
        this.shutEyes = all('.ct-eye-shut');
        this.maw = this.head.querySelector('.ct-maw');
    }

    // Prend tout de suite la pose demandée (remise au repos)
    snap() {
        Object.assign(this.now, POSES[this.pose]);
        Object.assign(this.face, MOODS[this.mood]);
        this.turn = this.dir;
        this.paw = { x: this.now.fn, y: 0 };
        this.lastX = null;
        this.walk = 0;
    }

    twitchEar() {
        this.twitch = 1;
    }

    // Point du chat (u) → position dans la scène (px)
    toScene(x, y) {
        return { x: this.x + x * this.turn * this.scale, y: this.y + y * this.scale };
    }

    headPosition() {
        return this.toScene(this.now.px, this.now.py);
    }

    update(dt) {
        this.time += dt;
        const ease = (speed) => 1 - Math.exp(-speed * dt);
        const target = POSES[this.pose];
        const now = this.now;
        const k = ease(this.pose === 'peek' ? 7 : 10);
        Object.keys(target).forEach((key) => {
            const goal = key === 'py' && this.pose === 'peek' ? this.edge - 12 : target[key];
            now[key] = lerp(now[key], goal, k);
        });
        const mood = MOODS[this.mood];
        const mk = ease(this.mood === 'drowsy' ? 2.5 : 12);
        Object.keys(mood).forEach((key) => { this.face[key] = lerp(this.face[key], mood[key], mk); });
        this.turn = lerp(this.turn, this.dir, ease(13));

        // Marche : les pas suivent la distance parcourue, les pattes ne glissent pas
        const moved = this.lastX === null ? 0 : (this.x - this.lastX) / this.scale;
        this.lastX = this.x;
        this.phase = (this.phase + (moved * this.dir * STANCE) / (2 * STRIDE) + 1000) % 1;
        this.walk = lerp(this.walk, Math.abs(moved) > 8 * dt ? 1 : 0, ease(12));

        this.updateGaze(ease);
        this.updateBlink(dt);
        this.draw(ease);
    }

    updateGaze(ease) {
        let x = 0;
        let y = 0;
        if (this.gaze) {
            const at = this.gaze();
            const head = this.headPosition();
            const reach = 90 * this.scale;
            x = clamp((at.x - head.x) / reach, -1, 1);
            y = clamp((at.y - head.y) / reach, -1, 1);
        }
        const k = ease(14);
        this.look.x = lerp(this.look.x, x, k);
        this.look.y = lerp(this.look.y, y, k);
    }

    updateBlink(dt) {
        this.twitch = Math.max(0, this.twitch - dt * 2.2);
        this.blink = Math.max(0, this.blink - dt * 6);
        if (this.time < this.nextBlink) return;
        // Il ne cligne pas des yeux quand il vous fixe
        if (this.mood !== 'stare') this.blink = 1;
        this.nextBlink = this.time + 1.8 + Math.random() * 3.5;
    }

    // Position d'une patte pendant la marche, selon son décalage dans le cycle
    step(offset) {
        const p = (this.phase + offset) % 1;
        if (p < STANCE) return { x: (STRIDE - (p / STANCE) * 2 * STRIDE) * this.walk, y: 0 };
        const q = (p - STANCE) / (1 - STANCE);
        const e = q * q * (3 - 2 * q);
        return { x: (-STRIDE + 2 * STRIDE * e) * this.walk, y: -Math.sin(Math.PI * q) * 13 * this.walk };
    }

    draw(ease) {
        const n = this.now;
        const breath = Math.sin(this.time * (this.mood === 'asleep' ? 1.7 : 2.6));
        const bob = Math.sin(this.phase * Math.PI * 4) * 2 * this.walk;
        const hip = { x: n.hx, y: n.hy + bob, r: n.hr + breath * 0.5 };
        const chest = { x: n.cx, y: n.cy - bob * 0.7 - breath * 0.6, r: n.cr + breath * 0.7 };

        const turn = Math.abs(this.turn) < 0.12 ? 0.12 * (Math.sign(this.turn) || 1) : this.turn;
        const place = `translate(${f(this.x)} ${f(this.y)}) scale(${this.scale.toFixed(4)})`;
        this.roots.forEach(root => root.setAttribute('transform', place));
        this.flips.forEach(flip => flip.setAttribute('transform', `scale(${turn.toFixed(3)} 1)`));
        this.shadow.setAttribute('cx', f(((n.hx + n.cx) / 2) * turn));
        this.shadow.setAttribute('rx', f(Math.abs(n.cx - n.hx) / 2 + 42));

        // Pattes : allure de marche, chacune décalée d'un quart de cycle
        const hindNear = this.step(0);
        const hindFar = this.step(0.5);
        const foreFar = this.step(0.75);
        const foreNear = this.step(0.25);
        this.drawLeg(this.farHind, hip.x + 8, hip.y + 4, n.bf + hindFar.x, hindFar.y, -7);
        this.drawLeg(this.farFore, chest.x - 4, chest.y + 6, n.ff + foreFar.x, foreFar.y, -5);
        this.drawLeg(this.nearHind, hip.x - 2, hip.y + 6, n.bn + hindNear.x, hindNear.y, -9);
        this.drawArm(chest, foreNear, turn, ease);
        this.drawBody(hip, chest, n);
        this.drawTail(hip, n);
        this.drawHead(n, bob, breath, turn);
    }

    drawLeg([ink, fur, paw], ax, ay, x, y, bend) {
        const fy = y - 8;
        const d = `M${f(ax)} ${f(ay)} Q${f((ax + x) / 2 + bend)} ${f((ay + fy) / 2)} ${f(x)} ${f(fy)}`;
        ink.setAttribute('d', d);
        fur.setAttribute('d', d);
        paw.setAttribute('cx', f(x + 5));
        paw.setAttribute('cy', f(y - 7));
    }

    // Patte avant proche : au sol, ou tendue vers ce qu'elle touche
    drawArm(chest, step, turn, ease) {
        let goal = { x: this.now.fn + step.x, y: step.y };
        let k = this.walk > 0.05 ? 1 : ease(14);
        if (this.reach) {
            const at = this.reach();
            goal = { x: (at.x - this.x) / this.scale / turn, y: (at.y - this.y) / this.scale };
            k = ease(17);
        } else if (this.pose === 'peek') {
            goal = { x: this.now.fn, y: this.edge + 5 };
        }
        this.paw.x = lerp(this.paw.x, goal.x, k);
        this.paw.y = lerp(this.paw.y, goal.y, k);
        this.placeIn(this.arm, this.flips[this.armFront ? 1 : 0]);

        const ax = chest.x + 6;
        const ay = chest.y + 8;
        const x = this.paw.x;
        const y = this.paw.y - 8;
        // Le coude ressort d'autant plus que la patte est repliée
        const slack = clamp(1 - Math.hypot(x - ax, y - ay) / 74, 0, 1);
        const qx = (ax + x) / 2 - 5 - slack * 10;
        const qy = (ay + y) / 2 + slack * 26;
        this.armParts[1].setAttribute('d', `M${f(ax)} ${f(ay)} Q${f(qx)} ${f(qy)} ${f(x)} ${f(y)}`);
        // Le contour commence plus bas que l'épaule : la patte se fond dans le poitrail
        const cut = 0.4;
        const sx = lerp(lerp(ax, qx, cut), lerp(qx, x, cut), cut);
        const sy = lerp(lerp(ay, qy, cut), lerp(qy, y, cut), cut);
        this.armParts[0].setAttribute('d', `M${f(sx)} ${f(sy)} Q${f(lerp(qx, x, cut))} ${f(lerp(qy, y, cut))} ${f(x)} ${f(y)}`);
        this.armPaw.setAttribute('transform', `translate(${f(x + 4)} ${f(y + 1)})`);
    }

    // Corps : l'enveloppe des deux cercles de la croupe et du poitrail, le dos légèrement creusé
    drawBody(hip, chest, n) {
        const dx = chest.x - hip.x;
        const dy = chest.y - hip.y;
        const distance = Math.max(Math.hypot(dx, dy), Math.abs(hip.r - chest.r) + 1);
        const axis = Math.atan2(dy, dx);
        const spread = Math.acos(clamp((hip.r - chest.r) / distance, -1, 1));
        const on = (circle, angle) => ({ x: circle.x + circle.r * Math.cos(angle), y: circle.y + circle.r * Math.sin(angle) });
        const a = on(hip, axis - spread);
        const b = on(chest, axis - spread);
        const c = on(chest, axis + spread);
        const e = on(hip, axis + spread);
        const back = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + 3 };
        const belly = { x: (c.x + e.x) / 2, y: (c.y + e.y) / 2 + 5 };
        const d = `M${f(a.x)} ${f(a.y)} Q${f(back.x)} ${f(back.y)} ${f(b.x)} ${f(b.y)}`
            + ` A${f(chest.r)} ${f(chest.r)} 0 ${spread > Math.PI / 2 ? 1 : 0} 1 ${f(c.x)} ${f(c.y)}`
            + ` Q${f(belly.x)} ${f(belly.y)} ${f(e.x)} ${f(e.y)}`
            + ` A${f(hip.r)} ${f(hip.r)} 0 ${spread < Math.PI / 2 ? 1 : 0} 1 ${f(a.x)} ${f(a.y)} Z`;
        this.body.forEach(path => path.setAttribute('d', d));

        const neck = `M${f(chest.x)} ${f(chest.y)} L${f(n.px - 4)} ${f(n.py + 6)}`;
        this.neck.forEach(path => path.setAttribute('d', neck));
        this.bib.setAttribute('cx', f(chest.x + chest.r * 0.42));
        this.bib.setAttribute('cy', f(chest.y + chest.r * 0.2));
        this.bib.setAttribute('rx', f(chest.r * 0.42));
        this.bib.setAttribute('ry', f(chest.r * 0.62));

        // Rayures : perpendiculaires au dos
        const normal = axis - spread + Math.PI;
        const stripes = [0.02, 0.27, 0.52, 0.77].map((t, i) => {
            const u = 1 - t;
            const x = u * u * a.x + 2 * u * t * back.x + t * t * b.x;
            const y = u * u * a.y + 2 * u * t * back.y + t * t * b.y;
            const point = (depth, shift) => `${f(x + Math.cos(normal) * depth + shift)} ${f(y + Math.sin(normal) * depth)}`;
            return `M${point(4, 0)} Q${point(12, -3)} ${point(i % 2 ? 24 : 18, -1)}`;
        });
        this.stripes.setAttribute('d', stripes.join(' '));

        // Cuisse repliée quand il est assis ou couché
        const from = on({ ...hip, r: hip.r * 0.8 }, -1.25);
        const to = on({ ...hip, r: hip.r * 0.8 }, 0.75);
        this.haunch.setAttribute('d', `M${f(from.x)} ${f(from.y)} A${f(hip.r * 0.8)} ${f(hip.r * 0.8)} 0 0 1 ${f(to.x)} ${f(to.y)}`);
        this.haunch.setAttribute('opacity', (n.haunch * 0.55).toFixed(2));
    }

    drawTail(hip, n) {
        const lazy = this.mood === 'asleep';
        const sway = Math.sin(this.time * (this.mood === 'stare' ? 5 : 2.2)) * (lazy ? 2 : 9);
        const lag = Math.sin(this.time * (this.mood === 'stare' ? 5 : 2.2) - 1) * (lazy ? 1 : 6);
        const d = `M${f(hip.x - hip.r * 0.7)} ${f(hip.y - hip.r * 0.1)}`
            + ` C${f(n.t1x)} ${f(n.t1y)} ${f(n.t2x + lag)} ${f(n.t2y)} ${f(n.t3x + sway)} ${f(n.t3y - Math.abs(sway) * 0.3)}`;
        this.tail.forEach(path => path.setAttribute('d', d));
    }

    drawHead(n, bob, breath, turn) {
        // Patte devant les tasses : la tête passe devant aussi, pour que l'épaule reste sous le menton
        this.placeIn(this.head, this.headSlots[this.headFront || this.armFront ? 1 : 0]);
        const x = n.px * turn + this.look.x * 3;
        const y = n.py + bob * 0.6 - breath * 0.7 + this.look.y * 2;
        this.head.setAttribute('transform', `translate(${f(x)} ${f(y)}) rotate(${f(n.tilt * turn + this.look.x * 4)})`);

        const { slant, pupil, mouth, ears } = this.face;
        const lid = Math.max(this.face.lid, Math.sin(Math.min(1, this.blink) * Math.PI));
        const shut = lid > 0.9;
        this.openEyes.forEach((node) => { node.style.display = shut ? 'none' : ''; });
        this.shutEyes.forEach((node) => { node.style.display = shut ? '' : 'none'; });
        const px = this.look.x * 5;
        const py = this.look.y * 4.5;
        this.pupils.forEach((node) => {
            node.setAttribute('cx', f(px));
            node.setAttribute('cy', f(py));
            node.setAttribute('rx', f(2.6 + pupil * 6));
        });
        this.glints.forEach((node) => {
            node.setAttribute('cx', f(px - 3));
            node.setAttribute('cy', f(py - 4.5));
        });
        this.lids.forEach((node, i) => {
            node.setAttribute('transform', `translate(0 ${f(-13.5 + lid * 26)}) rotate(${f(i ? -slant : slant)})`);
        });
        this.maw.setAttribute('transform', `translate(0 18) scale(${f(0.8 + Math.min(mouth, 1) * 0.3)} ${mouth.toFixed(2)})`);
        const flick = Math.sin(this.twitch * Math.PI * 4) * this.twitch * 16;
        this.ears.forEach((node, i) => {
            const side = i ? 1 : -1;
            node.setAttribute('transform', `rotate(${f(side * ears + (i ? flick : 0))} ${side * 30} -22)`);
        });
    }

    placeIn(node, parent) {
        if (node.parentNode !== parent) parent.appendChild(node);
    }
}

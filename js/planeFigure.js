// Personnages du mode Le tour du monde : la tête des participants (détourée sur leur photo), et le
// petit voyageur éjecté de l'avion, avec son parachute. Il mesure environ 1,35 unité de haut.

import { Kit } from './planeKit.js';
import { ovalCanvas, stickerCanvas } from './bowlingScene.js';
import { cropFace, loadImage } from './faceCrop.js';
import { cutoutHead } from './headCutout.js';

const COLORS = ['#e8590c', '#1c7ed6', '#2f9e44', '#9c36b5', '#d6336c', '#0c8599', '#f08c00', '#4263eb', '#66a80f', '#e03131'];
const PANTS = ['#2b3a55', '#5a4a34', '#33373d', '#1f3d5a', '#6b4a8a'];
const HEAD_H = 0.68;          // du sommet du crâne au menton
const HEAD_MAX_W = 0.78;
const CHIN_Y = 0.67;

function hash(text) {
    let h = 0;
    for (const c of String(text)) h = (h * 31 + c.charCodeAt(0)) | 0;
    return Math.abs(h);
}

export function hasPhoto(url) {
    return !!url && url !== 'null' && url !== window.location.href;
}

export function canvasTexture(canvas) {
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
}

// Tête d'une personne : ses initiales, puis sa photo en ovale, puis sa tête détourée dès qu'elle est
// prête. `shape` : canvas de la tête ; `chin` : hauteur du menton (0 à 1). onChange() à chaque étape.
export class HeadArt {
    constructor(name, url) {
        this.name = name;
        this.url = hasPhoto(url) ? url : null;
        this.color = COLORS[hash(name) % COLORS.length];
        this.listeners = new Set();
        this.shape = ovalCanvas(null, name, this.color);
        this.chin = 1;
        if (this.url) this.load().catch(error => console.warn('Tête du voyageur incomplète :', error));
    }

    async load() {
        let cut = false;
        const cutting = cutoutHead(this.url).then((head) => {
            if (!head) return;
            cut = true;
            this.set(head.canvas, head.chin);
        });
        const image = await loadImage(this.url);
        if (image && !cut) this.set(ovalCanvas(image, this.name, this.color), 1);
        const crop = await cropFace(this.url);
        if (crop && !cut) {
            const face = await loadImage(crop.src);
            if (face && !cut) this.set(ovalCanvas(face, this.name, this.color), 1);
        }
        await cutting;
    }

    set(shape, chin) {
        this.shape = shape;
        this.chin = chin;
        this.listeners.forEach(listener => listener());
    }
}

// Tête en 3D : une plaque découpée, un peu bombée. L'origine est au menton ; elle fait `size` de haut.
export class HeadMesh {
    constructor(art, size = HEAD_H, maxWidth = HEAD_MAX_W) {
        this.art = art;
        this.size = size;
        this.maxWidth = maxWidth;
        const geometry = new THREE.PlaneGeometry(1, 1, 14, 1);
        const position = geometry.attributes.position;
        for (let i = 0; i < position.count; i++) position.setZ(i, -0.45 * position.getX(i) ** 2);
        this.material = new THREE.MeshBasicMaterial({ alphaTest: 0.4, side: THREE.DoubleSide, color: 0xf8f8f8, fog: false });
        this.mesh = new THREE.Mesh(geometry, this.material);
        this.mesh.castShadow = true;
        this.group = new THREE.Group();
        this.group.add(this.mesh);
        this.update = () => this.paint();
        art.listeners.add(this.update);
        this.paint();
    }

    paint() {
        const { shape, chin } = this.art;
        const { canvas, pad } = stickerCanvas(shape);
        this.material.map?.dispose();
        this.material.map = canvasTexture(canvas);
        this.material.needsUpdate = true;
        const scale = Math.min(this.size / (shape.height * chin), this.maxWidth / shape.width);
        this.top = shape.height * chin * scale;
        this.width = shape.width * scale;
        this.mesh.scale.set(canvas.width * scale, canvas.height * scale, this.size * 0.5);
        this.mesh.position.y = (pad + shape.height * chin) * scale - (canvas.height * scale) / 2;
        this.onPaint?.();
    }

    dispose() {
        this.art.listeners.delete(this.update);
        this.material.map?.dispose();
        this.material.dispose();
        this.mesh.geometry.dispose();
        this.group.removeFromParent();
    }
}

export class Traveller {
    constructor(participant, art) {
        this.participant = participant;
        this.group = new THREE.Group();
        const h = hash(participant.id || participant.name);
        const shirt = art.color;
        const pants = PANTS[h % PANTS.length];

        // `body` : ce qui bouge avec les pirouettes, autour du ventre
        this.pivot = new THREE.Group();
        this.pivot.position.y = 0.6;
        this.body = new THREE.Group();
        this.body.position.y = -0.6;
        this.pivot.add(this.body);
        this.group.add(this.pivot);

        const torso = new Kit();
        torso.add(new THREE.CapsuleGeometry(0.17, 0.2, 6, 16), shirt, { y: 0.47 });
        torso.box(0.3, 0.34, 0.16, '#c97b3a', 0, 0.36, -0.2);
        torso.box(0.32, 0.05, 0.17, '#8a4f22', 0, 0.55, -0.2);
        [-0.1, 0.1].forEach(x => torso.box(0.05, 0.3, 0.03, '#8a4f22', x, 0.36, 0.155));
        torso.cyl(0.07, 0.09, 0.1, '#e8b48c', 0, 0.62, 0, 12);
        this.body.add(torso.build());

        const limb = (color, length, radius, tip, tipColor) => {
            const kit = new Kit();
            kit.add(new THREE.CapsuleGeometry(radius, length, 5, 12), color, { y: -length / 2 });
            tip(kit, tipColor);
            const pivot = new THREE.Group();
            pivot.add(kit.build());
            this.body.add(pivot);
            return pivot;
        };
        this.arms = [-1, 1].map((side) => {
            const arm = limb(shirt, 0.24, 0.058, kit => kit.ball(0.068, '#ffe3c8', 0, -0.32, 0, 12));
            arm.position.set(side * 0.18, 0.6, 0);
            return arm;
        });
        this.legs = [-1, 1].map((side) => {
            const leg = limb(pants, 0.17, 0.075, kit => kit.ball([0.085, 0.06, 0.13], '#f4f4f4', 0, -0.25, 0.04, 12));
            leg.position.set(side * 0.09, 0.31, 0);
            return leg;
        });

        this.head = new HeadMesh(art);
        this.head.group.position.set(0, CHIN_Y, 0.06);
        this.body.add(this.head.group);

        this.buildChute(shirt);
        this.setChute(0);
    }

    buildChute(color) {
        const kit = new Kit();
        const gores = (x, y, z) => (Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 10) % 2 ? color : '#ffffff');
        kit.at({ y: 1.15, s: [1, 0.72, 1] }, () => {
            kit.add(new THREE.SphereGeometry(1, 40, 10, 0, Math.PI * 2, 0, Math.PI / 2), gores);
        });
        for (let i = 0; i < 8; i++) {
            const a = ((i + 0.5) / 8) * Math.PI * 2;
            kit.beam([Math.cos(a) * 0.16 * Math.sign(1), 0, Math.sin(a) * 0.08], [Math.cos(a) * 0.98, 1.16, Math.sin(a) * 0.98], 0.014, '#e8e8e8', 3);
        }
        this.chute = kit.build();
        this.chute.position.y = 0.7;
        this.group.add(this.chute);
    }

    // Parachute : 0 rangé, 1 ouvert
    setChute(open, collapse = 0) {
        this.chute.visible = open > 0.01 && collapse < 0.99;
        this.chute.scale.set(open * (1 - collapse * 0.4), Math.max(0.01, open * (1 - collapse)), open * (1 - collapse * 0.4));
        this.chute.rotation.z = collapse * 0.9;
        this.chute.position.x = -collapse * 0.8;
    }

    // Chute libre : il gesticule en tournant (`angle`)
    tumble(time, angle) {
        this.pivot.rotation.set(0, Math.sin(time * 3) * 0.25, angle);
        this.arms.forEach((arm, i) => { arm.rotation.z = (i ? 1 : -1) * (2.1 + Math.sin(time * 19 + i * 2) * 0.55); });
        this.legs.forEach((leg, i) => {
            leg.rotation.z = (i ? 1 : -1) * 0.35;
            leg.rotation.x = Math.sin(time * 16 + i * Math.PI) * 0.75;
        });
    }

    // Sous le parachute, il se tient aux suspentes
    glide(time) {
        this.pivot.rotation.set(0, 0, 0);
        this.group.rotation.z = Math.sin(time * 2.6) * 0.1;
        this.arms.forEach((arm, i) => { arm.rotation.z = (i ? 1 : -1) * 2.75; });
        this.legs.forEach((leg, i) => {
            leg.rotation.z = 0;
            leg.rotation.x = Math.sin(time * 3 + i * 1.3) * 0.25;
        });
    }

    // Au sol : il saute un peu et fait coucou
    stand(time, energy = 1) {
        this.group.rotation.z = 0;
        this.pivot.rotation.set(0, 0, 0);
        const hop = Math.abs(Math.sin(time * 4.2)) * 0.1 * energy;
        this.pivot.position.y = 0.6 + hop;
        this.arms[0].rotation.z = -0.35 - 0.1 * Math.sin(time * 4.2);
        this.arms[1].rotation.z = 2.55 + Math.sin(time * 9) * 0.38;
        this.legs.forEach((leg) => { leg.rotation.set(0, 0, 0); });
        this.body.rotation.z = Math.sin(time * 4.2) * 0.04;
    }

    dispose() {
        this.head.dispose();
        this.group.traverse((node) => {
            node.geometry?.dispose();
            node.material?.dispose();
        });
        this.group.removeFromParent();
    }
}

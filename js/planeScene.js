// Décor 3D du mode Le tour du monde : la planète et ses monuments, l'avion et ses hublots, le ciel.
// Le déroulé du tirage est dans plane.js, qui place tout à chaque image.
//
// Repère : le centre de la Terre est à l'origine, son rayon est R. L'endroit survolé est toujours en
// haut (0, R, 0), le nord vers -z : c'est la planète qui tourne (setPlace), jamais l'avion.
// setDescent(0) : vue de l'espace, derrière l'avion ; setDescent(1) : au sol, devant le monument.

import { Kit } from './planeKit.js';
import { COUNTRIES, getCountry } from './planeCountries.js';
import { buildLandmark } from './planeLandmarks.js';
import { flagCanvas } from './planeFlags.js';
import { paintGlobe, paintRegion } from './planeMap.js';
import { HeadMesh, canvasTexture } from './planeFigure.js';

export const R = 100;
const RAD = Math.PI / 180;
const FOV = 45;
const PLANE_DISTANCE = 24;
const PLANE_LENGTH = 19;
const SITE_BOOST = 2;              // taille des monuments vus de l'avion
const GROUND_R = 4;
const REGION_SPAN = 13;            // degrés de latitude de part et d'autre du pays visé
const SITE_LIFT = 0.07;            // au-dessus de la carte détaillée, elle-même au-dessus du globe
const SPACE = ['#050818', '#14235a'];
export const LANDING = { x: -1.5, z: 1.6 };

const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (value, from = 0, to = 1) => {
    const t = clamp((value - from) / (to - from));
    return t * t * (3 - 2 * t);
};

function onSphere(lat, lon, radius = 1) {
    return new THREE.Vector3(
        Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.sin(lat * RAD), -Math.cos(lat * RAD) * Math.sin(lon * RAD)
    ).multiplyScalar(radius);
}

// Repère local d'un point du globe : x vers l'est, y vers le ciel, z vers le sud
function localBasis(lat, lon) {
    const up = onSphere(lat, lon);
    const east = new THREE.Vector3(-Math.sin(lon * RAD), 0, -Math.cos(lon * RAD));
    const south = new THREE.Vector3().crossVectors(east, up);
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(east, up, south));
}

export class PlaneScene {
    constructor(container) {
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.canvas = this.renderer.domElement;
        this.canvas.className = 'pl-canvas';
        container.prepend(this.canvas);

        this.scene = new THREE.Scene();
        this.scene.fog = new THREE.Fog(0xffffff, 400, 1000);
        this.camera = new THREE.PerspectiveCamera(FOV, 1, 1, 1400);
        this.scene.add(this.camera);
        this.descent = 0;
        this.target = null;            // pays visé
        this.seats = [];               // { key, mesh, art, … } : les hublots
        this.puffs = [];
        this.skyColors = ['#4f93dc', '#d9ecfb'];

        this.setupLights();
        this.buildSky();
        this.buildGlobe();
        this.buildSites();
        this.buildClouds();
        this.buildPlane();
        this.resize();
        this.setPlace(40, 0);
        this.setDescent(0);
    }

    // ---------- Construction ----------

    setupLights() {
        this.scene.add(new THREE.HemisphereLight(0xf2f7ff, 0x8d8a78, 0.62));
        const sun = new THREE.DirectionalLight(0xfff3dc, 0.82);
        sun.position.set(-7, R + 11, 10);
        sun.target.position.set(0, R, 0);
        sun.castShadow = true;
        sun.shadow.mapSize.set(2048, 2048);
        Object.assign(sun.shadow.camera, { left: -6.5, right: 6.5, top: 6.5, bottom: -6, near: 1, far: 34 });
        sun.shadow.bias = -0.0006;
        sun.shadow.normalBias = 0.02;
        this.scene.add(sun, sun.target);
    }

    buildSky() {
        this.skyMaterial = new THREE.ShaderMaterial({
            side: THREE.BackSide,
            depthWrite: false,
            uniforms: { top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() } },
            vertexShader: 'varying vec3 dir; void main() { dir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
            fragmentShader: `uniform vec3 top; uniform vec3 bottom; varying vec3 dir;
                void main() {
                    gl_FragColor = vec4(mix(bottom, top, smoothstep(-0.02, 0.5, normalize(dir).y)), 1.0);
                    #include <colorspace_fragment>
                }`
        });
        this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), this.skyMaterial);
        this.sky.renderOrder = -10;

        const stars = [];
        const colors = [];
        for (let i = 0; i < 1400; i++) {
            const direction = new THREE.Vector3().randomDirection().multiplyScalar(800);
            stars.push(...direction);
            const light = 0.35 + Math.random() ** 3 * 0.65;
            colors.push(light, light, light * (0.85 + Math.random() * 0.15));
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(stars, 3));
        geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        this.stars = new THREE.Points(geometry, new THREE.PointsMaterial({ size: 2.4, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, fog: false }));
        this.stars.renderOrder = -9;
        this.scene.add(this.sky, this.stars);

        // Halo bleu de l'atmosphère
        const outer = 1.1;
        this.haloMaterial = new THREE.ShaderMaterial({
            side: THREE.BackSide,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            uniforms: { strength: { value: 1 }, edge: { value: Math.sqrt(1 - 1 / outer ** 2) } },
            vertexShader: `varying vec3 n; varying vec3 v;
                void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); n = normalize(normalMatrix * normal); v = normalize(p.xyz); gl_Position = projectionMatrix * p; }`,
            fragmentShader: `uniform float strength; uniform float edge; varying vec3 n; varying vec3 v;
                void main() { float d = clamp(abs(dot(normalize(n), normalize(v))) / edge, 0.0, 1.0); gl_FragColor = vec4(vec3(0.35, 0.68, 1.0) * pow(d, 3.2) * 0.85 * strength, 1.0); }`
        });
        this.halo = new THREE.Mesh(new THREE.SphereGeometry(R * outer, 96, 64), this.haloMaterial);
        this.scene.add(this.halo);
    }

    buildGlobe() {
        this.globe = new THREE.Group();
        this.scene.add(this.globe);
        const width = Math.min(4096, this.renderer.capabilities.maxTextureSize);
        const texture = canvasTexture(paintGlobe(width));
        texture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
        const earth = new THREE.Mesh(
            new THREE.SphereGeometry(R, 256, 128),
            new THREE.MeshStandardMaterial({ map: texture, roughness: 0.85, metalness: 0 })
        );
        this.globe.add(earth);

        // Carte détaillée des environs du pays visé, repeinte à chaque tirage
        this.regionCanvas = document.createElement('canvas');
        this.regionCanvas.width = this.regionCanvas.height = 2048;
        this.regionTexture = canvasTexture(this.regionCanvas);
        this.regionTexture.anisotropy = texture.anisotropy;
        this.region = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({
            map: this.regionTexture, roughness: 0.85, metalness: 0, transparent: true, depthWrite: false
        }));
        this.region.visible = false;
        this.region.renderOrder = 1;
        this.globe.add(this.region);
    }

    buildSites() {
        this.sites = new Map();
        COUNTRIES.forEach((country) => {
            const group = new THREE.Group();
            group.position.copy(onSphere(country.lat, country.lon, R + SITE_LIFT));
            group.quaternion.copy(localBasis(country.lat, country.lon));
            group.add(buildLandmark(country.id));

            // Terrain : un disque un peu irrégulier, qui n'apparaît que de près
            const shape = new THREE.CircleGeometry(GROUND_R, 72);
            shape.rotateX(-Math.PI / 2);
            const position = shape.attributes.position;
            for (let i = 1; i < position.count; i++) {
                const angle = Math.atan2(position.getZ(i), position.getX(i));
                const wave = 1 + 0.05 * Math.sin(angle * 5 + country.lon) + 0.03 * Math.sin(angle * 9 + country.lat);
                position.setXYZ(i, position.getX(i) * wave, -(GROUND_R ** 2) / (2 * R), position.getZ(i) * wave);
            }
            shape.computeVertexNormals();
            const ground = new THREE.Mesh(shape, new THREE.MeshStandardMaterial({ color: country.ground, roughness: 0.95, transparent: true }));
            ground.receiveShadow = true;
            group.add(ground);

            const flag = this.buildFlag(country.id);
            group.add(flag.group);
            this.globe.add(group);
            this.sites.set(country.id, { country, group, ground, flag, up: onSphere(country.lat, country.lon), near: 0 });
        });
    }

    buildFlag(id) {
        const kit = new Kit();
        kit.cyl(0.025, 0.035, 2.5, '#f1f1ee', 0, 0, 0, 9);
        kit.ball(0.06, '#e8c050', 0, 2.52, 0, 10);
        const group = new THREE.Group();
        group.position.set(-3, 0, -0.35);
        group.add(kit.build());
        const cloth = new THREE.PlaneGeometry(1.35, 0.9, 16, 4);
        cloth.translate(0.7, 2.02, 0);
        const mesh = new THREE.Mesh(cloth, new THREE.MeshStandardMaterial({ map: canvasTexture(flagCanvas(id)), roughness: 0.9, side: THREE.DoubleSide }));
        mesh.castShadow = true;
        group.add(mesh);
        return { group, cloth };
    }

    buildClouds() {
        const puff = new THREE.SphereGeometry(1, 12, 9);
        const cloudMaterial = () => new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x9fb4cc, emissiveIntensity: 0.32, roughness: 1, transparent: true, fog: false });
        const matrix = new THREE.Matrix4();
        const fill = (count, place) => {
            const mesh = new THREE.InstancedMesh(puff, cloudMaterial(), count * 5);
            for (let i = 0; i < count; i++) {
                const { origin, rotation, size } = place(i);
                for (let j = 0; j < 5; j++) {
                    const offset = new THREE.Vector3((j - 2) * 0.85 + (Math.random() - 0.5) * 0.3, Math.random() * 0.35, (Math.random() - 0.5) * 0.7).multiplyScalar(size).applyQuaternion(rotation);
                    const s = size * (1.05 - Math.abs(j - 2) * 0.26) * (0.85 + Math.random() * 0.3);
                    matrix.compose(offset.add(origin), rotation, new THREE.Vector3(s, s * 0.62, s * 0.8));
                    mesh.setMatrixAt(i * 5 + j, matrix);
                }
            }
            return mesh;
        };
        // Autour du globe
        this.clouds = fill(95, () => {
            const lat = Math.asin(Math.random() * 1.8 - 0.9) / RAD;
            const lon = Math.random() * 360;
            return { origin: onSphere(lat, lon, R + 7 + Math.random() * 3), rotation: localBasis(lat, lon), size: 1.3 + Math.random() * 1.5 };
        });
        this.globe.add(this.clouds);
        // Sur le trajet de la chute : la caméra passe entre eux
        const flat = new THREE.Quaternion();
        this.fallClouds = fill(16, (i) => {
            const side = i % 2 ? 1 : -1;
            const height = 5 + (i / 16) * 32;
            return { origin: new THREE.Vector3(side * (height * 0.42 + 2 + Math.random() * 4), R + height, 6 - height * 0.12 - Math.random() * 6), rotation: flat, size: 0.7 + height * 0.035 };
        });
        this.fallClouds.visible = false;
        this.scene.add(this.fallClouds);
    }

    buildPlane() {
        const red = '#e23b3b';
        const gold = '#ffc83d';
        const white = '#fbfbf8';
        const kit = new Kit();
        // Fuselage, le nez vers +x
        kit.at({ rz: -Math.PI / 2 }, () => {
            const profile = [[0, -9.5], [0.42, -9.2], [0.8, -8.4], [1.25, -7.2], [1.7, -5.9], [2.02, -4.5], [2.15, -3], [2.15, 4.6], [1.98, 5.8], [1.62, 6.9], [1.05, 7.8], [0.5, 8.25], [0, 8.4]];
            kit.lathe(profile, (x, y, z) => {
                const angle = Math.atan2(-x, Math.abs(z)) / RAD;    // au-dessus (90°) ou au-dessous (-90°)
                if (y > 7.7) return red;
                return angle < -41 ? red : angle < -34 ? gold : white;
            }, 0, 0, 0, 104);
        });
        // Ailes et empennages, à plat
        const wing = (points, y, color, thick = 0.26) => [1, -1].forEach((side) => {
            kit.at({ y, rx: Math.PI / 2 }, () => kit.slab(points.map(([x, z]) => [x, z * side]), thick, color));
        });
        wing([[-1.6, 1.3], [2, 1.3], [0.1, 7.4], [-1.7, 7.4]], -1.25, white);
        wing([[-1.72, 7], [0.24, 7], [0.02, 7.9], [-1.75, 7.9]], -1.25, red, 0.3);
        wing([[-9.1, 0.4], [-6.9, 0.8], [-8.2, 3.5], [-9.3, 3.5]], 0.55, white, 0.2);
        wing([[-9.31, 3.1], [-7.98, 3.1], [-8.25, 3.7], [-9.32, 3.7]], 0.55, red, 0.24);
        kit.slab([[-9.3, 0.6], [-5.6, 1.7], [-7.6, 4.9], [-9.7, 4.9]], 0.28, red);
        kit.slab([[-8.75, 2.55], [-6.4, 2.95], [-6.75, 3.5], [-9, 3.2]], 0.32, gold);
        kit.slab([[-9.05, 3.5], [-6.85, 3.75], [-7.1, 4.12], [-9.2, 3.92]], 0.32, white);
        // Moteurs à hélice
        [1, -1].forEach((side) => {
            kit.at({ x: 1.05, y: -1.7, z: side * 4.3, rz: -Math.PI / 2 }, () => {
                kit.lathe([[0, -1.9], [0.42, -1.6], [0.72, -0.7], [0.78, 0.6], [0.66, 1.05], [0, 1.08]], (x, y) => (y > 0.5 ? gold : red), 0, 0, 0, 24);
                kit.lathe([[0.26, 1.05], [0.2, 1.4], [0, 1.6]], '#3a4250', 0, 0, 0, 14);
            });
        });
        // Poste de pilotage ouvert
        kit.ball([1.3, 0.5, 1.12], '#27303e', 4.95, 1.95, 0, 20);
        kit.ball([0.75, 0.75, 0.72], '#1f3a68', 4.8, 2.3, 0, 18);
        [-0.42, 0.42].forEach(z => kit.ball([0.26, 0.1, 0.22], gold, 4.8, 2.9, z, 10));
        kit.slab([[-0.14, 0], [0.14, 0], [0.09, -0.62], [0, -0.76], [-0.09, -0.62]], 0.06, '#d8392b', 4.8, 2.96, 0.72);
        this.plane = new THREE.Group();
        this.planeBody = new THREE.Group();
        this.plane.add(this.planeBody);
        this.planeBody.add(kit.build(false));

        const glass = new THREE.Mesh(
            new THREE.SphereGeometry(1.35, 20, 12, Math.PI * 0.62, Math.PI * 0.76, 0.35, 1.2),
            new THREE.MeshStandardMaterial({ color: 0xbfe4ff, transparent: true, opacity: 0.45, roughness: 0.15, side: THREE.DoubleSide, depthWrite: false })
        );
        glass.scale.set(0.9, 1, 0.95);
        glass.position.set(5.15, 1.9, 0);
        this.planeBody.add(glass);

        this.propellers = [1, -1].map((side) => {
            const blades = new Kit();
            for (let i = 0; i < 3; i++) blades.at({ rx: (i / 3) * Math.PI * 2 }, () => blades.box(0.07, 1.45, 0.24, '#3a4250', 0, 0.12, 0));
            const group = new THREE.Group();
            group.add(blades.build(false));
            const disc = new THREE.Mesh(new THREE.CircleGeometry(1.55, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false, fog: false }));
            disc.rotation.y = Math.PI / 2;
            group.add(disc);
            group.position.set(2.45, -1.7, side * 4.3);
            this.planeBody.add(group);
            return group;
        });

        // Casquette du commandant, posée sur sa tête
        const cap = new Kit();
        cap.cyl(0.98, 1, 0.34, '#1f3a68', 0, 0, 0, 28);
        cap.cyl(1.22, 1, 0.3, '#ffffff', 0, 0.34, 0, 28);
        cap.ball([1.22, 0.16, 1.22], '#ffffff', 0, 0.64, 0, 24);
        cap.cyl(1.02, 1.02, 0.08, gold, 0, 0.27, 0, 28);
        cap.at({ y: 0.02, z: 0.72, rx: 0.28 }, () => cap.ball([0.82, 0.07, 0.62], '#161d2b', 0, 0, 0, 20));
        cap.ball([0.2, 0.17, 0.08], gold, 0, 0.5, 1.12, 10);
        this.cap = cap.build(false);
        this.pilotSeat = new THREE.Group();
        this.pilotSeat.position.set(4.8, 2.75, 0.25);
        this.planeBody.add(this.pilotSeat);

        // Anneau lumineux du hublot que la sélection montre du doigt
        this.ring = new THREE.Mesh(
            new THREE.TorusGeometry(0.5, 0.055, 12, 40),
            new THREE.MeshBasicMaterial({ color: 0xffd21f, fog: false })
        );
        this.ring.visible = false;
        this.planeBody.add(this.ring);
        this.scene.add(this.plane);
    }

    // ---------- Pilote et passagers ----------

    setPilot(art) {
        this.pilotHead?.dispose();
        this.pilotHead = new HeadMesh(art, 2.1, 2.2);
        this.pilotHead.group.add(this.cap);
        this.pilotHead.onPaint = () => {
            // La casquette suit la taille de la tête et couvre le haut du front
            const width = this.pilotHead.width * 0.5;
            this.cap.scale.set(width, width * 0.8, width * 0.55);
            this.cap.position.set(0, this.pilotHead.top * 0.8, -0.05);
        };
        this.pilotHead.onPaint();
        this.pilotSeat.add(this.pilotHead.group);
    }

    // passengers : [{ key, name, art }]. Chacun garde son hublot jusqu'au tour suivant ; ceux qui ne
    // sont plus à bord laissent un siège vide. `fresh` : tout le monde se rassoit.
    setPassengers(passengers, fresh = false) {
        const known = new Set(this.seats.map(seat => seat.key));
        if (fresh || passengers.some(({ key }) => !known.has(key))) {
            this.clearSeats();
            this.layoutSeats(passengers.length);
            passengers.forEach((passenger, i) => { this.seats[i].key = passenger.key; });
        }
        const aboard = new Map(passengers.map(passenger => [passenger.key, passenger]));
        this.seats.forEach(seat => this.fillSeat(seat, aboard.get(seat.key) || null));
    }

    clearSeats() {
        this.seats.forEach((seat) => {
            seat.art?.listeners.delete(seat.repaint);
            seat.texture.dispose();
            seat.mesh.geometry.dispose();
            seat.mesh.material.dispose();
            seat.mesh.removeFromParent();
        });
        this.seats = [];
    }

    // Les hublots les plus grands possible, sur un à trois rangs
    layoutSeats(count) {
        if (!count) return;
        const length = 9.1;
        const best = [[1, 2.05, [0.35]], [2, 1.62, [1.05, -0.6]], [3, 1.12, [1.38, 0.25, -0.88]]]
            .map(([rows, max, heights]) => ({ rows, heights, size: Math.min(max, (length / Math.ceil(count / rows)) * 0.94) }))
            .sort((a, b) => b.size - a.size)[0];
        const { rows, heights, size } = best;
        let index = 0;
        for (let row = 0; row < rows; row++) {
            const n = Math.floor(count / rows) + (row < count % rows ? 1 : 0);
            const pitch = Math.min(length / Math.ceil(count / rows), size * 1.35);
            for (let i = 0; i < n; i++, index++) {
                const canvas = document.createElement('canvas');
                canvas.width = canvas.height = 256;
                const texture = canvasTexture(canvas);
                const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: texture, transparent: true, alphaTest: 0.05, fog: false }));
                const y = heights[row];
                mesh.position.set(-0.75 - (i - (n - 1) / 2) * -pitch, y, Math.sqrt(2.15 ** 2 - y ** 2) + 0.1 + size * 0.02);
                mesh.rotation.x = -Math.asin(y / 2.15) * 0.85;
                this.planeBody.add(mesh);
                const seat = { key: null, mesh, canvas, texture, size, art: undefined, name: '' };
                seat.repaint = () => this.paintSeat(seat);
                this.seats.push(seat);
            }
        }
    }

    fillSeat(seat, passenger) {
        const art = passenger?.art ?? null;
        const name = passenger?.name ?? '';
        if (seat.art === art && seat.name === name) return;
        seat.art?.listeners.delete(seat.repaint);
        seat.art = art;
        seat.name = name;
        art?.listeners.add(seat.repaint);
        this.paintSeat(seat);
    }

    paintSeat({ canvas, texture, art, name }) {
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, 256, 256);
        ctx.save();
        ctx.beginPath();
        ctx.arc(128, 122, 106, 0, Math.PI * 2);
        ctx.fillStyle = art ? '#bfe3f7' : '#22314a';
        ctx.fill();
        ctx.clip();
        // Dossier du siège
        ctx.fillStyle = art ? '#e2574c' : '#31456a';
        ctx.beginPath();
        ctx.roundRect(58, art ? 96 : 84, 140, 200, 34);
        ctx.fill();
        if (art) {
            const { shape, chin } = art;
            const scale = Math.min(178 / (shape.height * chin), 184 / shape.width);
            ctx.drawImage(shape, 128 - (shape.width * scale) / 2, 28, shape.width * scale, shape.height * scale);
        } else {
            ctx.fillStyle = 'rgba(255, 255, 255, .13)';
            ctx.beginPath();
            ctx.moveTo(40, 20);
            ctx.lineTo(110, 10);
            ctx.lineTo(50, 230);
            ctx.lineTo(0, 200);
            ctx.fill();
        }
        ctx.restore();
        ctx.lineWidth = 15;
        ctx.strokeStyle = art ? '#8d9bb0' : '#a9b4c4';
        ctx.beginPath();
        ctx.arc(128, 122, 108, 0, Math.PI * 2);
        ctx.stroke();
        if (art) {
            // Étiquette du passager
            let size = 42;
            const setFont = () => { ctx.font = `800 ${size}px Inter, Arial, sans-serif`; };
            setFont();
            while (ctx.measureText(name).width > 212 && size > 22) {
                size -= 2;
                setFont();
            }
            let label = name;
            while (ctx.measureText(label).width > 212 && label.length > 2) label = `${label.replace(/…$/, '').slice(0, -1)}…`;
            const width = ctx.measureText(label).width + 28;
            ctx.fillStyle = '#ffffff';
            ctx.strokeStyle = '#8d9bb0';
            ctx.lineWidth = 5;
            ctx.beginPath();
            ctx.roundRect(128 - width / 2, 196, width, 54, 27);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#1c2636';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, 128, 225);
        }
        texture.needsUpdate = true;
    }

    seatOf(key) {
        return this.seats.find(seat => seat.key === key) || null;
    }

    highlight(key) {
        const seat = key === null ? null : this.seatOf(key);
        this.ring.visible = !!seat;
        if (!seat) return;
        this.ring.position.copy(seat.mesh.position);
        this.ring.rotation.copy(seat.mesh.rotation);
        this.ring.scale.set(seat.size * 0.95, seat.size * 0.95, 0.05); // aplati, pour ne pas dépasser devant
        this.ring.translateY(seat.size * 0.024);
        this.ring.translateZ(-0.01); // derrière le hublot, dont l'étiquette reste lisible
    }

    // ---------- Mise en place, à chaque image ----------

    resize() {
        const width = window.innerWidth;
        const height = window.innerHeight;
        this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
        this.renderer.setSize(width, height);
        this.camera.aspect = width / height;
        this.halfTan = Math.tan((FOV / 2) * RAD);
        // Écran étroit : l'avion rétrécit, et la caméra recule devant le monument
        const visible = 2 * PLANE_DISTANCE * this.halfTan * this.camera.aspect;
        this.planeScale = Math.min(1, (visible * 0.86) / PLANE_LENGTH);
        this.back = Math.max(1, 1.42 / this.camera.aspect);
        this.setDescent(this.descent);
    }

    // Endroit survolé
    setPlace(lat, lon) {
        this.lat = lat;
        this.lon = lon;
        this.globe.quaternion.copy(localBasis(lat, lon)).invert();
    }

    // Prépare l'arrivée dans un pays : carte détaillée, couleurs du ciel
    setTarget(id) {
        const country = getCountry(id);
        this.target = id;
        if (!country) {
            this.region.visible = false;
            return;
        }
        this.skyColors = country.sky;
        const spanLon = REGION_SPAN / Math.cos(country.lat * RAD);
        const area = { west: country.lon - spanLon, east: country.lon + spanLon, south: country.lat - REGION_SPAN, north: country.lat + REGION_SPAN };
        paintRegion(this.regionCanvas, area, id);
        this.regionTexture.needsUpdate = true;
        const grid = new THREE.PlaneGeometry(1, 1, 64, 64);
        const { position, normal, uv } = grid.attributes;
        for (let i = 0; i < position.count; i++) {
            const point = onSphere(lerp(area.south, area.north, uv.getY(i)), lerp(area.west, area.east, uv.getX(i)));
            normal.setXYZ(i, point.x, point.y, point.z);
            point.multiplyScalar(R + 0.03);
            position.setXYZ(i, point.x, point.y, point.z);
        }
        this.region.geometry.dispose();
        this.region.geometry = grid;
        const up = onSphere(country.lat, country.lon);
        this.sites.forEach((site) => { site.near = site.up.angleTo(up) / RAD < 16 ? 1 : 0; });
    }

    // De l'espace (0) jusqu'au sol (1)
    setDescent(s) {
        this.descent = s;
        const eye = 1.3;
        const altitude = 50 * Math.pow(eye / 50, s);
        const z = lerp(7.3 * this.back, 27, clamp((altitude - eye) / (50 - eye)));
        const camera = this.camera;
        camera.position.set(0, R + altitude, z);
        const land = smooth(s, 0.45, 1);
        const pitch = -Math.atan2(altitude - 1.22 * land, z) + 17 * RAD * (1 - smooth(s, 0, 0.55));
        camera.rotation.set(pitch, 0, 0);
        camera.near = lerp(1.5, 0.2, smooth(s, 0.2, 0.6));
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();

        // Le ciel passe de l'espace aux couleurs du pays
        const day = smooth(s, 0.42, 0.86);
        const { top, bottom } = this.skyMaterial.uniforms;
        top.value.set(SPACE[0]).lerp(new THREE.Color(this.skyColors[0]), day);
        bottom.value.set(SPACE[1]).lerp(new THREE.Color(this.skyColors[1]), day);
        this.sky.position.copy(camera.position);
        this.stars.position.copy(camera.position);
        this.stars.material.opacity = 1 - day;
        this.stars.visible = day < 1;
        this.haloMaterial.uniforms.strength.value = 1 - smooth(s, 0.15, 0.45);
        this.halo.visible = s < 0.45;
        const fog = smooth(s, 0.55, 0.95);
        this.scene.fog.color.copy(bottom.value);
        this.scene.fog.near = 400 * Math.pow(9 * this.back / 400, fog);
        this.scene.fog.far = 1000 * Math.pow(27 * this.back / 1000, fog);

        this.clouds.material.opacity = 1 - smooth(s, 0.12, 0.4);
        this.clouds.visible = s < 0.4;
        this.fallClouds.material.opacity = 0.92 * smooth(s, 0.02, 0.16) * (1 - smooth(s, 0.62, 0.8));
        this.fallClouds.visible = s > 0.02 && s < 0.8;

        this.region.visible = !!this.target && s > 0;
        this.region.material.opacity = smooth(s, 0, 0.14);
        this.sites.forEach((site) => {
            const isTarget = site.country.id === this.target;
            const hidden = isTarget ? 0 : Math.max(site.near * smooth(s, 0.05, 0.25), smooth(s, 0.4, 0.55));
            const size = lerp(SITE_BOOST, 1, smooth(s, 0, 0.6)) * (1 - hidden);
            site.group.visible = size > 0.01;
            site.group.scale.setScalar(Math.max(0.01, size));
            const ground = isTarget ? smooth(s, 0.5, 0.8) : 0;
            site.ground.visible = ground > 0;
            site.ground.material.opacity = ground;
        });
    }

    // shift : avance de l'avion par rapport à sa place (unités, vers la droite de l'écran)
    setPlane(time, shift = 0, shake = 0, jolt = 0) {
        // Placé dans le champ de la caméra de croisière, et non de celle qui descend
        const direction = (-41.5 + Math.sin(time * 0.9) * 0.35) * RAD;
        this.plane.position.set(
            shift + (Math.random() - 0.5) * shake - 0.2,
            R + 50 + Math.sin(direction) * PLANE_DISTANCE + (Math.random() - 0.5) * shake,
            27 - Math.cos(direction) * PLANE_DISTANCE
        );
        this.plane.rotation.set(-45 * RAD, 0, 0);
        this.planeBody.rotation.set(0.2 + Math.sin(time * 0.7) * 0.03 + jolt * 0.22, -0.1, Math.sin(time * 1.1) * 0.022 + 0.03 + clamp(shift / 40, -0.1, 0.25));
        this.plane.scale.setScalar(this.planeScale);
        this.plane.visible = Math.abs(shift) < 70 && this.descent < 0.75;
        this.propellers.forEach((propeller) => { propeller.rotation.x = time * 31; });
        this.pilotHead?.group.rotation.set(0, 0, Math.sin(time * 2.3) * 0.05);
        this.ring.material.color.setHex(Math.sin(time * 22) > 0 ? 0xffd21f : 0xff5a1f);
        this.plane.updateMatrixWorld(true);
    }

    // Drapeau du pays visé, dans le vent
    waveFlag(time) {
        const flag = this.sites.get(this.target)?.flag;
        if (!flag || this.descent < 0.4) return;
        const { position } = flag.cloth.attributes;
        for (let i = 0; i < position.count; i++) {
            const x = position.getX(i);
            position.setZ(i, Math.sin(x * 4.6 - time * 6) * 0.1 * Math.min(1, x));
        }
        position.needsUpdate = true;
        flag.cloth.computeVertexNormals();
    }

    // Petits nuages de fumée ou de poussière
    puff(origin, size, color, count = 10, spread = 1) {
        for (let i = 0; i < count; i++) {
            const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 9, 7), new THREE.MeshStandardMaterial({ color, transparent: true, roughness: 1, fog: false }));
            mesh.position.copy(origin);
            const angle = (i / count) * Math.PI * 2 + Math.random();
            this.scene.add(mesh);
            this.puffs.push({
                mesh, age: 0, life: 0.55 + Math.random() * 0.35, size: size * (0.6 + Math.random() * 0.6),
                speed: new THREE.Vector3(Math.cos(angle) * spread, 0.35 * spread + Math.random() * 0.4 * spread, Math.sin(angle) * spread * 0.7).multiplyScalar(size * 4)
            });
        }
    }

    stepPuffs(dt) {
        this.puffs = this.puffs.filter((puff) => {
            puff.age += dt;
            const t = puff.age / puff.life;
            if (t >= 1) {
                this.dropPuff(puff);
                return false;
            }
            puff.mesh.position.addScaledVector(puff.speed, dt * (1 - t));
            puff.mesh.scale.setScalar(puff.size * (0.4 + t));
            puff.mesh.material.opacity = 0.9 * (1 - t);
            return true;
        });
    }

    dropPuff({ mesh }) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
        mesh.material.dispose();
    }

    clearPuffs() {
        this.puffs.forEach(puff => this.dropPuff(puff));
        this.puffs = [];
    }

    // Point de l'écran (px) où se trouve un point du monde
    project(point) {
        const p = point.clone().project(this.camera);
        return { x: (p.x * 0.5 + 0.5) * window.innerWidth, y: (0.5 - p.y * 0.5) * window.innerHeight };
    }

    render() {
        this.renderer.render(this.scene, this.camera);
    }

    dispose() {
        this.clearPuffs();
        this.clearSeats();
        this.pilotHead?.dispose();
        this.scene.traverse((node) => {
            node.geometry?.dispose();
            if (node.material) {
                node.material.map?.dispose();
                node.material.dispose();
            }
        });
        this.renderer.dispose();
        this.canvas.remove();
    }
}

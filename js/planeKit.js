// Petit atelier de modélisation du mode Le tour du monde : on y ajoute des formes simples de toutes
// les couleurs, et build() en fait un seul maillage (un seul appel de dessin par monument).
//
// Les formes « posées » (box, cyl, cone…) ont leur base à la hauteur y ; at() déplace, tourne et
// agrandit tout ce qui est ajouté dans sa fonction.

const material = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, side: THREE.DoubleSide });

export class Kit {
    constructor() {
        this.positions = [];
        this.normals = [];
        this.colors = [];
        this.matrix = new THREE.Matrix4();
    }

    // Exécute `fn` dans un repère déplacé
    at({ x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1 }, fn) {
        const before = this.matrix;
        const scale = Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s);
        const local = new THREE.Matrix4().compose(
            new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), scale
        );
        this.matrix = before.clone().multiply(local);
        fn();
        this.matrix = before;
    }

    // `color` : une couleur, ou une fonction (x, y, z) → couleur, appelée pour chaque triangle de la
    // forme d'origine (rayures, neige…). `flat` : facettes visibles.
    add(source, color, { x = 0, y = 0, z = 0, flat = false } = {}) {
        const geometry = source.index ? source.toNonIndexed() : source;
        if (flat) geometry.computeVertexNormals();
        const position = geometry.attributes.position;
        const normal = geometry.attributes.normal;
        const matrix = this.matrix.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z));
        const normalMatrix = new THREE.Matrix3().getNormalMatrix(matrix);
        const point = new THREE.Vector3();
        const tint = new THREE.Color();
        const paint = typeof color === 'function';
        if (!paint) tint.set(color);
        for (let i = 0; i < position.count; i++) {
            if (paint && i % 3 === 0) {
                const mean = axis => (position[axis](i) + position[axis](i + 1) + position[axis](i + 2)) / 3;
                tint.set(color(mean('getX'), mean('getY'), mean('getZ')));
            }
            point.fromBufferAttribute(position, i).applyMatrix4(matrix);
            this.positions.push(point.x, point.y, point.z);
            point.fromBufferAttribute(normal, i).applyMatrix3(normalMatrix).normalize();
            this.normals.push(point.x, point.y, point.z);
            this.colors.push(tint.r, tint.g, tint.b);
        }
        if (geometry !== source) geometry.dispose();
        source.dispose();
    }

    box(w, h, d, color, x = 0, y = 0, z = 0) {
        this.add(new THREE.BoxGeometry(w, h, d), color, { x, y: y + h / 2, z });
    }

    // Tronc de cône : rayon du haut, du bas. Peu de côtés : facettes plates.
    cyl(top, bottom, h, color, x = 0, y = 0, z = 0, sides = 16) {
        this.add(new THREE.CylinderGeometry(top, bottom, h, sides), color, { x, y: y + h / 2, z, flat: sides <= 8 });
    }

    cone(r, h, color, x = 0, y = 0, z = 0, sides = 16) {
        this.cyl(0, r, h, color, x, y, z, sides);
    }

    // Pyramide à base carrée, faces parallèles aux axes
    pyramid(w, d, h, color, x = 0, y = 0, z = 0) {
        this.at({ x, y, z, s: [w / Math.SQRT2, 1, d / Math.SQRT2] }, () => {
            const geometry = new THREE.CylinderGeometry(0, 1, h, 4, 1);
            geometry.rotateY(Math.PI / 4);
            this.add(geometry, color, { y: h / 2, flat: true });
        });
    }

    // Boule (x, y, z : son centre), ou ellipsoïde avec un rayon [x, y, z]
    ball(r, color, x = 0, y = 0, z = 0, detail = 12) {
        this.at({ x, y, z, s: r }, () => {
            this.add(new THREE.SphereGeometry(1, detail, Math.max(5, Math.round(detail * 0.7))), color, { flat: detail <= 8 });
        });
    }

    // Demi-boule posée
    dome(r, color, x = 0, y = 0, z = 0, squash = 1) {
        this.at({ x, y, z, s: [r, r * squash, r] }, () => {
            this.add(new THREE.SphereGeometry(1, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), color);
        });
    }

    // Forme tournée autour de son axe : profil [[rayon, hauteur], …]
    lathe(profile, color, x = 0, y = 0, z = 0, sides = 20) {
        this.add(new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), sides), color, { x, y, z, flat: sides <= 8 });
    }

    // Silhouette [[x, y], …] épaissie, centrée en profondeur
    slab(points, depth, color, x = 0, y = 0, z = 0) {
        const shape = new THREE.Shape(points.map(([px, py]) => new THREE.Vector2(px, py)));
        this.add(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }), color, { x, y, z: z - depth / 2 });
    }

    // Porte ou fenêtre en arc, plaquée sur une façade (x : son milieu ; y : son pied)
    arch(w, h, color, x = 0, y = 0, z = 0, depth = 0.04) {
        const points = [[-w / 2, 0], [w / 2, 0]];
        for (let i = 0; i <= 8; i++) {
            const a = (i / 8) * Math.PI;
            points.push([Math.cos(a) * w / 2, h - w / 2 + Math.sin(a) * w / 2]);
        }
        this.slab(points, depth, color, x, y, z);
    }

    // Poutre entre deux points
    beam(from, to, size, color, sides = 4) {
        const a = new THREE.Vector3(...from);
        const b = new THREE.Vector3(...to);
        const direction = b.clone().sub(a);
        const length = direction.length();
        const before = this.matrix;
        const local = new THREE.Matrix4().compose(
            a.add(b).multiplyScalar(0.5),
            new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize()),
            new THREE.Vector3(1, 1, 1)
        );
        this.matrix = before.clone().multiply(local);
        this.add(new THREE.CylinderGeometry(size / 2, size / 2, length, sides), color, { flat: sides <= 8 });
        this.matrix = before;
    }

    // Toit asiatique : pans incurvés, coins relevés, faîtage de demi-longueur `ridge`
    pagodaRoof(w, d, h, ridge, color, x = 0, y = 0, z = 0) {
        const RINGS = 5;
        const SIDE = 8;
        const rim = [];
        [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]].forEach(([ax, az, bx, bz]) => {
            for (let i = 0; i < SIDE; i++) {
                const t = i / SIDE;
                rim.push([ax + (bx - ax) * t, az + (bz - az) * t]);
            }
        });
        const at = (ring, i) => {
            const t = ring / RINGS;
            const [px, pz] = rim[i % rim.length];
            const corner = Math.pow(Math.abs(px * pz), 4);
            const rx = Math.max(-ridge, Math.min(ridge, px * w / 2));
            return [
                (px * w / 2) * (1 - t) + rx * t,
                h * Math.pow(t, 1.6) + h * 0.32 * corner * (1 - t) * (1 - t),
                (pz * d / 2) * (1 - t)
            ];
        };
        const vertices = [];
        for (let ring = 0; ring < RINGS; ring++) {
            for (let i = 0; i < rim.length; i++) {
                const [a, b, c, e] = [at(ring, i), at(ring, i + 1), at(ring + 1, i + 1), at(ring + 1, i)];
                vertices.push(...a, ...b, ...c, ...a, ...c, ...e);
            }
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
        geometry.computeVertexNormals();
        this.add(geometry, color, { x, y, z });
        if (ridge) this.box(ridge * 2 + 0.06, h * 0.12, 0.07, color, x, y + h * 0.97, z);
    }

    build(shadows = true) {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
        geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
        geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
        const mesh = new THREE.Mesh(geometry, material());
        mesh.castShadow = mesh.receiveShadow = shadows;
        return mesh;
    }
}

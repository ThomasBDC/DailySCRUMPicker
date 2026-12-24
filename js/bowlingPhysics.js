// Physique du Bowling humain : la boule suit une trajectoire imposée, les quilles touchées
// deviennent des solides (gravité, rebonds, chocs entre elles). Une quille « gardée » ne peut pas
// être renversée : elle encaisse les chocs en vacillant. C'est ce qui garantit que l'élu,
// tiré au hasard avant le lancer, reste le dernier debout.

export const LANE_W = 5;              // largeur de la piste
export const GUTTER_W = 0.7;          // largeur d'une gouttière
export const DECK_END = -5.3;         // au-delà (z plus petit), les quilles tombent dans la fosse
export const BALL_R = 0.55;
export const SIGN_BOTTOM = 3.25;      // bas du fronton, au-dessus des quilles

const KICKBACK_X = LANE_W / 2 + GUTTER_W;  // parois de part et d'autre des quilles
const KICKBACK_Z = 1.2;
const PIT_FLOOR = -1.5;
const PIT_BACK = -7.4;
const GUTTER_FLOOR = -0.28;
const GRAVITY = 13;
const STEP = 1 / 120;                 // s
const MAX_CATCH_UP = 25;              // s, rattrapage maximal (onglet en arrière-plan)

// Une quille est approchée par trois boules (pieds, ventre, tête), pour une échelle de 1
const SPHERES = [
    { y: 0.2, r: 0.2 },
    { y: 0.72, r: 0.31 },
    { y: 1.62, r: 0.34 }
];
export const PIN_R = 0.31;            // rayon du ventre
const COM_Y = 0.8;                    // centre de gravité
const INERTIA = 0.3;                  // moment d'inertie pour une masse de 1
const MAX_KICK = 0.3;                 // rad, vacillement maximal d'une quille gardée

const UP = new THREE.Vector3(0, 1, 0);
const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpC = new THREE.Vector3();
const tmpN = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();

export class PinBody {
    constructor() {
        this.scale = 1;
        this.home = new THREE.Vector3();        // place sur la piste
        this.com = new THREE.Vector3();         // centre de gravité
        this.q = new THREE.Quaternion();
        this.v = new THREE.Vector3();
        this.w = new THREE.Vector3();
        this.centers = SPHERES.map(() => new THREE.Vector3());
        this.placeAt(0, 0, 1);
    }

    // Repose la quille debout, immobile
    placeAt(x, z, scale) {
        this.scale = scale;
        this.home.set(x, 0, z);
        this.com.set(x, COM_Y * scale, z);
        this.q.identity();
        this.v.set(0, 0, 0);
        this.w.set(0, 0, 0);
        this.falling = false;    // solide libre
        this.guarded = false;    // ne peut pas être renversée
        this.kick = 0;           // amplitude du vacillement (rad)
        this.grounded = false;
        this.updateCenters();
    }

    updateCenters() {
        SPHERES.forEach((sphere, i) => {
            this.centers[i].set(0, (sphere.y - COM_Y) * this.scale, 0).applyQuaternion(this.q).add(this.com);
        });
    }

    // Position de la base de la quille, pour l'affichage
    basePosition(target) {
        return target.set(0, -COM_Y * this.scale, 0).applyQuaternion(this.q).add(this.com);
    }

    // Bascule dans la direction (dx, dz), sans choc, depuis l'inclinaison `tilt` du vacillement
    topple(dx, dz, tilt = null, speed = 2) {
        const length = Math.hypot(dx, dz) || 1;
        this.falling = true;
        this.guarded = false;
        if (tilt) this.q.copy(tilt);
        tmpA.set(dz / length, 0, -dx / length);
        this.com.set(0, COM_Y * this.scale, 0).applyQuaternion(this.q).add(this.home);
        this.w.copy(tmpA).multiplyScalar(speed);
        this.v.set(dx / length, 0, dz / length).multiplyScalar(speed * COM_Y * this.scale);
        this.updateCenters();
    }

    // Impulsion (par unité de masse) appliquée au point `rel`, relatif au centre de gravité
    applyImpulse(impulse, rel) {
        this.v.add(impulse);
        this.w.add(tmpC.crossVectors(rel, impulse).multiplyScalar(1 / (INERTIA * this.scale * this.scale)));
    }

    // Vitesse du point `rel` de la quille
    pointVelocity(rel, target) {
        return target.crossVectors(this.w, rel).add(this.v);
    }

    // Masse effective inverse au point `rel` dans la direction n
    inverseMass(rel, n) {
        return 1 + tmpC.crossVectors(rel, n).lengthSq() / (INERTIA * this.scale * this.scale);
    }
}

export class BowlingWorld {
    constructor() {
        this.bodies = [];
        this.ball = { pos: new THREE.Vector3(), v: new THREE.Vector3(), active: false };
        this.sweepZ = null;              // position de la barre de balayage
        this.time = 0;                   // temps simulé depuis reset()
        this.rest = 0;
        this.beforeStep = null;          // appelé avant chaque pas : place la boule, déclenche les chutes
        this.onHit = null;               // (force de 0 à 1, touchée par la boule ?)
    }

    reset() {
        this.time = 0;
        this.rest = 0;
        this.sweepZ = null;
        this.ball.active = false;
    }

    advance(dt) {
        this.rest = Math.min(this.rest + dt, MAX_CATCH_UP);
        while (this.rest >= STEP) {
            this.rest -= STEP;
            this.time += STEP;
            this.beforeStep?.(this.time, STEP);
            this.step(STEP);
        }
    }

    step(dt) {
        const falling = this.bodies.filter(body => body.falling);
        falling.forEach((body) => {
            body.v.y -= GRAVITY * dt;
            body.com.addScaledVector(body.v, dt);
            const speed = body.w.length();
            if (speed > 1e-4) {
                tmpQ.setFromAxisAngle(tmpA.copy(body.w).divideScalar(speed), speed * dt);
                body.q.premultiply(tmpQ).normalize();
            }
            // Au sol, le roulement s'éteint vite
            body.w.multiplyScalar(Math.exp(-(body.grounded ? 3 : 0.4) * dt));
            if (body.grounded) {
                body.v.x *= Math.exp(-1.6 * dt);
                body.v.z *= Math.exp(-1.6 * dt);
            }
            body.updateCenters();
            this.collideRoom(body);
        });
        if (this.ball.active) this.bodies.forEach(body => this.collideBall(body));
        falling.forEach((body, i) => {
            this.bodies.forEach((other) => {
                if (other === body || (other.falling && falling.indexOf(other) < i)) return;
                this.collidePins(body, other);
            });
        });
    }

    floorAt(x, z) {
        if (z < DECK_END) return PIT_FLOOR;
        return Math.abs(x) > LANE_W / 2 && Math.abs(x) < KICKBACK_X ? GUTTER_FLOOR : 0;
    }

    // Sol, parois, fosse et barre de balayage
    collideRoom(body) {
        body.grounded = false;
        SPHERES.forEach((sphere, i) => {
            const center = body.centers[i];
            const r = sphere.r * body.scale;
            const depth = this.floorAt(center.x, center.z) + r - center.y;
            // Une quille qui sort de la fosse par le dessous du bord n'est pas remontée d'un coup
            if (depth > 0 && depth < 0.8) {
                body.grounded = true;
                this.bounce(body, center, r, tmpN.copy(UP), depth, 0.28, 0.45);
            }
            if (center.z < KICKBACK_Z && Math.abs(center.x) > KICKBACK_X - r) {
                const side = Math.sign(center.x);
                this.bounce(body, center, r, tmpN.set(-side, 0, 0), Math.abs(center.x) - (KICKBACK_X - r), 0.45, 0.2);
            }
            // Devant de la fosse, sous le bord de la piste
            if (center.y < -0.4 && center.z > DECK_END - r) {
                this.bounce(body, center, r, tmpN.set(0, 0, -1), Math.min(0.1, center.z - DECK_END + r), 0.1, 0.3);
            }
            if (center.z < PIT_BACK + r) {
                this.bounce(body, center, r, tmpN.set(0, 0, 1), PIT_BACK + r - center.z, 0.1, 0.3);
            }
        });
        // Rien ne traverse le fronton
        const ceiling = SIGN_BOTTOM - 0.5;
        if (body.com.y > ceiling && body.com.z < 1.2) {
            body.com.y = ceiling;
            body.v.y = Math.min(0, body.v.y);
        }
        if (this.sweepZ !== null) {
            const front = Math.max(...body.centers.map((center, i) => center.z + SPHERES[i].r * body.scale));
            if (front > this.sweepZ && this.sweepZ > DECK_END - 1) {
                body.com.z -= front - this.sweepZ;
                body.v.z = Math.min(body.v.z, -5);
            }
        }
        body.updateCenters();
    }

    // Rebond d'une boule de la quille contre un obstacle fixe de normale n
    bounce(body, center, r, n, depth, restitution, friction) {
        const rel = tmpA.copy(center).sub(body.com).addScaledVector(n, -r);
        const velocity = body.pointVelocity(rel, tmpB);
        const normalSpeed = velocity.dot(n);
        if (normalSpeed < 0) {
            const bounceRatio = normalSpeed < -0.8 ? restitution : 0;
            const push = (-(1 + bounceRatio) * normalSpeed) / body.inverseMass(rel, n);
            const slide = velocity.addScaledVector(n, -normalSpeed);
            const slideSpeed = slide.length();
            const impulse = new THREE.Vector3().copy(n).multiplyScalar(push);
            if (slideSpeed > 1e-4) {
                slide.divideScalar(slideSpeed);
                const grip = Math.min(friction * push, slideSpeed / body.inverseMass(rel, slide));
                impulse.addScaledVector(slide, -grip);
            }
            body.applyImpulse(impulse, rel);
            if (normalSpeed < -2.2) this.onHit?.(Math.min(1, -normalSpeed / 9) * 0.6, false);
        }
        body.com.addScaledVector(n, depth * 0.6);
        center.addScaledVector(n, depth * 0.6);
    }

    collideBall(body) {
        if (body.guarded) return;
        const { pos, v } = this.ball;
        SPHERES.forEach((sphere, i) => {
            const center = body.centers[i];
            const reach = BALL_R + sphere.r * body.scale;
            tmpN.copy(center).sub(pos);
            const distance = tmpN.length();
            if (distance >= reach || distance < 1e-4) return;
            tmpN.divideScalar(distance);
            const wasStanding = !body.falling;
            body.falling = true;
            const rel = tmpA.copy(center).sub(body.com).addScaledVector(tmpN, -sphere.r * body.scale);
            const approach = body.pointVelocity(rel, tmpB).sub(v).dot(tmpN);
            if (approach < 0) {
                const push = (-1.35 * approach) / body.inverseMass(rel, tmpN);
                body.applyImpulse(new THREE.Vector3().copy(tmpN).multiplyScalar(push), rel);
                if (wasStanding) {
                    // Un peu de désordre : deux quilles ne partent jamais pareil
                    body.w.x += (Math.random() - 0.5) * 5;
                    body.w.y += (Math.random() - 0.5) * 8;
                    body.w.z += (Math.random() - 0.5) * 5;
                    body.v.y += 0.6 + Math.random() * 1.6;
                }
                this.onHit?.(Math.min(1, -approach / 8), wasStanding);
            }
            body.com.addScaledVector(tmpN, reach - distance);
            body.updateCenters();
        });
    }

    collidePins(body, other) {
        if (body.com.distanceToSquared(other.com) > 4 * body.scale * body.scale) return;
        for (let i = 0; i < SPHERES.length; i++) {
            for (let j = 0; j < SPHERES.length; j++) {
                const reach = (SPHERES[i].r + SPHERES[j].r) * body.scale;
                tmpN.copy(body.centers[i]).sub(other.centers[j]);
                const distance = tmpN.length();
                if (distance >= reach || distance < 1e-4) continue;
                tmpN.divideScalar(distance);
                this.collidePair(body, i, other, j, tmpN, reach - distance);
            }
        }
    }

    // Choc entre deux quilles, n allant de `other` vers `body`
    collidePair(body, i, other, j, n, depth) {
        const relBody = tmpA.copy(body.centers[i]).sub(body.com).addScaledVector(n, -SPHERES[i].r * body.scale).clone();
        const relOther = tmpB.copy(other.centers[j]).sub(other.com).addScaledVector(n, SPHERES[j].r * other.scale).clone();
        const velocity = body.pointVelocity(relBody, new THREE.Vector3());
        if (other.falling) velocity.sub(other.pointVelocity(relOther, tmpB));
        const approach = velocity.dot(n);
        const speed = -approach;
        if (!other.falling && !other.guarded && speed > 0.9) other.falling = true;
        const mobile = other.falling;
        if (approach < 0) {
            const inverse = body.inverseMass(relBody, n) + (mobile ? other.inverseMass(relOther, n) : 0);
            const impulse = n.clone().multiplyScalar((-1.4 * approach) / inverse);
            body.applyImpulse(impulse, relBody);
            if (mobile) other.applyImpulse(impulse.negate(), relOther);
            else other.kick = Math.min(MAX_KICK, other.kick + speed * 0.03);
            if (speed > 1) this.onHit?.(Math.min(1, speed / 9) * 0.8, false);
        }
        const share = mobile ? 0.5 : 1;
        body.com.addScaledVector(n, depth * share * 0.8);
        body.updateCenters();
        if (mobile) {
            other.com.addScaledVector(n, -depth * share * 0.8);
            other.updateCenters();
        }
    }
}

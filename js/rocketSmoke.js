// Fumée et étincelles du Lancement de fusées, dessinées sur un canvas par-dessus les fusées.

const MAX_PARTICLES = 700;
const COLORS = {
    steam: [255, 244, 232],     // réacteur en marche
    soot: [46, 42, 54],         // moteur qui tousse
    spark: [255, 176, 60]
};

// Bouffée floue, dessinée une fois pour toutes par couleur
function puffSprite([r, g, b]) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    gradient.addColorStop(0, `rgba(${r}, ${g}, ${b}, 1)`);
    gradient.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, .7)`);
    gradient.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
    return canvas;
}

export class RocketSmoke {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.sprites = Object.fromEntries(Object.entries(COLORS).map(([kind, color]) => [kind, puffSprite(color)]));
        this.particles = [];
        this.dirty = false;
    }

    resize(width, height) {
        this.canvas.width = width;
        this.canvas.height = height;
    }

    clear() {
        this.particles = [];
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }

    // `size` : rayon de départ (px). Près du sol, la fumée s'étale sur les côtés.
    puff(kind, x, y, size, { spread = 1, rise = 0, alpha = 0.7, life = 1.1 } = {}) {
        if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
        this.particles.push({
            kind, alpha, x: x + (Math.random() - 0.5) * size, y,
            vx: (Math.random() - 0.5) * size * 9 * spread,
            vy: -rise * size * (0.6 + Math.random() * 0.8),
            size: size * (0.7 + Math.random() * 0.6),
            age: 0, life: life * (0.7 + Math.random() * 0.6)
        });
    }

    // Avance et redessine
    step(dt) {
        const { ctx } = this;
        if (!this.particles.length && !this.dirty) return;
        ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.particles = this.particles.filter((p) => {
            p.age += dt;
            return p.age < p.life;
        });
        this.dirty = this.particles.length > 0;
        const drag = Math.exp(-2.2 * dt);
        this.particles.forEach((p) => {
            p.vx *= drag;
            p.vy = p.vy * drag - p.size * 0.5 * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            const t = p.age / p.life;
            const radius = p.size * (p.kind === 'spark' ? 1 - t * 0.6 : 1 + t * 2.2);
            ctx.globalAlpha = p.alpha * (1 - t) * Math.min(1, p.age * 14);
            ctx.drawImage(this.sprites[p.kind], p.x - radius, p.y - radius, radius * 2, radius * 2);
        });
        ctx.globalAlpha = 1;
    }
}

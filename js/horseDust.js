// Mottes d'herbe et poussière soulevées par les sabots, dessinées sur un canvas.

const MAX_PARTICLES = 420;
const CLODS = ['#5b8f2e', '#48761f', '#7a5a34'];

// Nuage de poussière flou, dessiné une fois pour toutes
function dustSprite() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 48;
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createRadialGradient(24, 24, 1, 24, 24, 24);
    gradient.addColorStop(0, 'rgba(240, 230, 200, 1)');
    gradient.addColorStop(1, 'rgba(240, 230, 200, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 48, 48);
    return canvas;
}

export class HorseDust {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.sprite = dustSprite();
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

    // Un sabot frappe le sol en (x, y) ; `size` : rayon de départ (px)
    kick(x, y, size) {
        if (this.particles.length >= MAX_PARTICLES) return;
        const clod = Math.random() < 0.4;
        this.particles.push({
            x, y, clod,
            color: CLODS[Math.floor(Math.random() * CLODS.length)],
            vx: -size * (1 + Math.random() * 7),
            vy: -size * (clod ? 10 + Math.random() * 14 : 1 + Math.random() * 3),
            size: size * (clod ? 0.22 + Math.random() * 0.2 : 0.6 + Math.random() * 0.5),
            gravity: clod ? size * 55 : 0,
            age: 0,
            life: 0.4 + Math.random() * 0.35
        });
    }

    // Avance et redessine ; `scroll` : défilement du sol depuis l'image précédente (px)
    step(dt, scroll) {
        const { ctx } = this;
        if (!this.particles.length && !this.dirty) return;
        ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.particles = this.particles.filter((p) => {
            p.age += dt;
            return p.age < p.life;
        });
        this.dirty = this.particles.length > 0;
        this.particles.forEach((p) => {
            p.vy += p.gravity * dt;
            p.x += p.vx * dt - scroll;
            p.y += p.vy * dt;
            const t = p.age / p.life;
            if (!p.clod) {
                const radius = p.size * (1.3 + t * 2.4);
                ctx.globalAlpha = 0.6 * (1 - t);
                ctx.drawImage(this.sprite, p.x - radius, p.y - radius, radius * 2, radius * 2);
                return;
            }
            ctx.globalAlpha = 1 - t * t;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
        });
        ctx.globalAlpha = 1;
    }
}

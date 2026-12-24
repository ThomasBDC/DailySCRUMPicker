// Écran d'attente du Bowling humain, pendant que la salle 3D se construit et que les têtes sont
// détourées : une boule renverse des quilles en boucle, et une feuille de score fait office de
// barre de progression (un strike tous les 10 %).
// L'animation n'utilise que des transformations CSS (styles/bowling.css) : elle continue même
// quand la construction de la salle fige la page.

const FRAMES = 10;
const FADE_TIME = 450;      // ms, comme la transition de .bw-loader
const TALK_GAP = 2600;      // ms, entre deux phrases d'attente

const STEPS = {
    start: 'On cire la piste…',
    room: "On allume l'enseigne…",
    lights: 'On enfile les chaussures de location…',
    ready: 'Piste ouverte !'
};
const TALK = [
    'On habille les quilles…',
    'On cherche une boule à la bonne taille…',
    'On désinfecte les chaussures…',
    'On négocie avec les quilles…',
    'On remonte les barrières pour les débutants…'
];

const PIN = `
    <svg viewBox="0 0 40 100" aria-hidden="true">
        <path d="M20 2c8 0 12 6 12 13 0 8-5 12-5 20 0 9 10 17 10 36 0 12-4 21-7 27H10C7 92 3 83 3 71c0-19 10-27 10-36 0-8-5-12-5-20C8 8 12 2 20 2z" fill="#fff9ea" stroke="#5c1f12" stroke-width="2.5"/>
        <path d="M13.5 33h13M12.5 39h15" stroke="#c4302b" stroke-width="4"/>
        <circle cx="15.5" cy="14" r="1.9" fill="#3a1a10"/><circle cx="24.5" cy="14" r="1.9" fill="#3a1a10"/>
        <ellipse cx="20" cy="21" rx="2.6" ry="3" fill="#3a1a10"/>
    </svg>`;

export class BowlingLoader {
    constructor(container, title) {
        this.skippable = false;
        this.filled = 0;
        this.root = document.createElement('div');
        this.root.className = 'bw-loader';
        this.root.innerHTML = `
            <div class="bw-load-sign"></div>
            <div class="bw-load-lane" aria-hidden="true">
                <div class="bw-load-ball"><i></i></div>
                ${[1, 2, 3].map(n => `<div class="bw-load-pin bw-load-pin-${n}">${PIN}</div>`).join('')}
            </div>
            <div class="bw-load-score" role="progressbar" aria-label="Préparation de la piste" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
                ${Array.from({ length: FRAMES }, (_, i) => `<div><small>${i + 1}</small><b>X</b></div>`).join('')}
            </div>
            <div class="bw-load-text"></div>
            <div class="bw-load-skip">Cliquez pour commencer sans attendre</div>`;
        this.sign = this.root.querySelector('.bw-load-sign');
        this.setTitle(title);
        this.score = this.root.querySelector('.bw-load-score');
        this.text = this.root.querySelector('.bw-load-text');
        this.text.textContent = STEPS.start;
        container.appendChild(this.root);
    }

    setTitle(title) {
        this.sign.textContent = title;
    }

    // Étape franchie : texte et progression (0 à 1)
    setStep(step, progress) {
        this.text.textContent = STEPS[step];
        this.setProgress(progress);
    }

    // Têtes détourées, sur le total ; une phrase d'attente change de temps en temps
    setHeads(done, total, progress) {
        this.headsStart ??= performance.now();
        const index = Math.floor((performance.now() - this.headsStart) / TALK_GAP) % TALK.length;
        const text = total ? `${TALK[index]} (${done}/${total})` : TALK[index];
        if (this.text.textContent !== text) this.text.textContent = text;
        this.setProgress(progress);
    }

    // La feuille de score ne revient jamais en arrière
    setProgress(progress) {
        const filled = Math.floor(progress * FRAMES + 1e-6);
        if (filled <= this.filled) return;
        this.filled = filled;
        [...this.score.children].forEach((frame, i) => frame.classList.toggle('is-strike', i < filled));
        this.score.setAttribute('aria-valuenow', String(filled * 10));
    }

    offerSkip() {
        this.skippable = true;
        this.root.classList.add('is-skippable');
    }

    fail() {
        this.root.classList.add('is-failed');
        this.text.textContent = "Impossible d'ouvrir la piste : rechargez la page ou choisissez un autre mode.";
    }

    // S'efface en fondu
    close() {
        this.root.classList.add('is-closing');
        setTimeout(() => this.root.remove(), FADE_TIME);
    }
}

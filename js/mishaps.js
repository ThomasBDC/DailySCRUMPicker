// Ratés des modes de jeu : une canette qui se coince, une pince qui lâche sa prise, un chat qui change
// d'avis… C'est drôle une fois ou deux, lassant ensuite : chaque mode en limite le nombre par partie
// (une partie = tous les tirages, jusqu'à ce que tout le monde soit passé). Le maximum est réglable
// dans le panneau de configuration, et exporté via SETTINGS dans settings.js.

import { panelElement } from './configWindow.js';
import { isExpress } from './express.js';

// Probabilité d'un raté à chaque tirage : environ un par partie à huit, et souvent aucun
const MISHAP_CHANCE = 0.12;

export const MISHAPS_MAX_DEFAULT = 2;
export const MISHAPS_MAX_MIN = 1;    // pour n'en avoir aucun, chaque mode a son interrupteur
export const MISHAPS_MAX_MAX = 10;

export const CLAW_TRICKS_MAX_KEY = 'dsp_claw_tricks_max';
export const CAT_TRICKS_MAX_KEY = 'dsp_cat_tricks_max';
export const VENDING_JAMS_MAX_KEY = 'dsp_vending_jams_max';

// Numéro de la partie en cours (voir resetRound dans participants.js)
let round = 0;
window.addEventListener('roundStarted', () => { round++; });

// Valide un maximum importé : null pour la valeur par défaut, erreur s'il est invalide.
// Une valeur hors limites est ramenée dans [MIN, MAX].
export function parseMishapsMax(value) {
    if (value === null) return null;
    const max = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
    if (typeof max !== 'number' || !Number.isFinite(max)) throw new Error('Nombre maximum de ratés par partie invalide');
    const clamped = Math.min(MISHAPS_MAX_MAX, Math.max(MISHAPS_MAX_MIN, Math.round(max)));
    return clamped === MISHAPS_MAX_DEFAULT ? null : clamped;
}

function loadMax(key) {
    try {
        const raw = localStorage.getItem(key);
        if (raw !== null) return parseMishapsMax(raw) ?? MISHAPS_MAX_DEFAULT;
    } catch (_) {
        // Valeur illisible : maximum par défaut
    }
    return MISHAPS_MAX_DEFAULT;
}

// Seul un maximum différent de la valeur par défaut est stocké
function saveMax(key, max) {
    try {
        if (max === MISHAPS_MAX_DEFAULT) localStorage.removeItem(key);
        else localStorage.setItem(key, String(max));
    } catch (error) {
        console.warn('Erreur lors de la sauvegarde du nombre maximum de ratés :', error);
    }
}

// Compte les ratés d'un mode pendant la partie
export class MishapQuota {
    constructor(storageKey) {
        this.storageKey = storageKey;
        this.max = loadMax(storageKey);
        this.count = 0;
        this.round = round;
    }

    // Ratés déjà faits dans cette partie
    done() {
        if (this.round !== round) {
            this.round = round;
            this.count = 0;
        }
        return this.count;
    }

    // Tire au sort s'il y a un raté pendant ce tirage : c'est rare, jamais au-delà du maximum,
    // et jamais en mode Express
    roll() {
        return !isExpress() && this.done() < this.max && Math.random() < MISHAP_CHANCE;
    }

    // À appeler quand un raté a vraiment lieu
    record() {
        this.count = this.done() + 1;
    }

    // Curseur « maximum par partie » (`id`, sa valeur dans `id`-value), affiché avec l'interrupteur des ratés
    bindInput(id, switchInput) {
        const input = panelElement(id);
        const output = panelElement(`${id}-value`);
        if (!input) return;
        const show = () => { if (output) output.textContent = `${this.max} par partie`; };
        input.min = String(MISHAPS_MAX_MIN);
        input.max = String(MISHAPS_MAX_MAX);
        input.step = '1';
        input.value = String(this.max);
        show();
        input.addEventListener('input', () => {
            this.max = Number(input.value);
            saveMax(this.storageKey, this.max);
            show();
        });
        if (!switchInput) return;
        const row = input.closest('.setting-range');
        const toggle = () => { row.hidden = !switchInput.checked; };
        switchInput.addEventListener('change', toggle);
        toggle();
    }
}

// Réglages du mode Le distributeur de boissons, sauvegardés dans le localStorage
// (et exportés via SETTINGS dans settings.js).

// Durée du tirage, de la pièce jusqu'à la chute de la canette dans le compartiment (secondes),
// sans compter le temps passé à secouer la machine si la canette se coince
export const VENDING_DURATION_KEY = 'dsp_vending_duration';
export const VENDING_DURATION_DEFAULT = 5;
export const VENDING_DURATION_MIN = 1;
export const VENDING_DURATION_MAX = 15;
export const VENDING_DURATION_STEP = 1;

// Canettes coincées (il faut parfois secouer la machine), activées par défaut : seul « off » est stocké
export const VENDING_JAMS_KEY = 'dsp_vending_jams';

// Bruitages (pièce, tremblements, chute, pschitt), activés par défaut : seul « off » est stocké
export const VENDING_SOUND_KEY = 'dsp_vending_sound';

// Valide une durée importée : null pour la valeur par défaut, erreur si elle est invalide.
// Une valeur hors limites est ramenée dans [MIN, MAX], au pas du curseur.
export function parseVendingDuration(value) {
    if (value === null) return null;
    const seconds = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
    if (typeof seconds !== 'number' || !Number.isFinite(seconds)) throw new Error('Durée du tirage du distributeur de boissons invalide');
    const stepped = Math.round(seconds / VENDING_DURATION_STEP) * VENDING_DURATION_STEP;
    const clamped = Math.min(VENDING_DURATION_MAX, Math.max(VENDING_DURATION_MIN, stepped));
    return clamped === VENDING_DURATION_DEFAULT ? null : clamped;
}

export function loadVendingDuration() {
    try {
        const raw = localStorage.getItem(VENDING_DURATION_KEY);
        if (raw !== null) return parseVendingDuration(raw) ?? VENDING_DURATION_DEFAULT;
    } catch (_) {
        // Valeur illisible : durée par défaut
    }
    return VENDING_DURATION_DEFAULT;
}

// Seule une durée différente de la valeur par défaut est stockée
export function saveVendingDuration(seconds) {
    try {
        if (seconds === VENDING_DURATION_DEFAULT) localStorage.removeItem(VENDING_DURATION_KEY);
        else localStorage.setItem(VENDING_DURATION_KEY, String(seconds));
    } catch (error) {
        console.warn('Erreur lors de la sauvegarde de la durée du tirage du distributeur :', error);
    }
}

// Interrupteur activé par défaut : seul « off » est stocké
function loadSwitch(key) {
    try {
        return localStorage.getItem(key) !== 'off';
    } catch (_) {
        return true;
    }
}

function saveSwitch(key, enabled) {
    try {
        if (enabled) localStorage.removeItem(key);
        else localStorage.setItem(key, 'off');
    } catch (error) {
        console.warn('Impossible de sauvegarder le réglage du distributeur de boissons :', error);
    }
}

export const loadVendingJams = () => loadSwitch(VENDING_JAMS_KEY);
export const saveVendingJams = enabled => saveSwitch(VENDING_JAMS_KEY, enabled);
export const loadVendingSound = () => loadSwitch(VENDING_SOUND_KEY);
export const saveVendingSound = enabled => saveSwitch(VENDING_SOUND_KEY, enabled);

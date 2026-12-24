// Réglages du mode La pince infernale, sauvegardés dans le localStorage
// (et exportés via SETTINGS dans settings.js).

// Durée du tirage, du départ de la pince jusqu'à ce qu'elle lâche l'élu dans la zone des gagnants (secondes)
export const CLAW_DURATION_KEY = 'dsp_claw_duration';
export const CLAW_DURATION_DEFAULT = 4;
export const CLAW_DURATION_MIN = 1;
export const CLAW_DURATION_MAX = 15;
export const CLAW_DURATION_STEP = 1;

// Fausses prises (la pince lâche parfois une figurine avant d'attraper l'élu),
// activées par défaut : seul « off » est stocké
export const CLAW_TRICKS_KEY = 'dsp_claw_tricks';

// Bruitages (pièce, moteur, pince, chute), activés par défaut : seul « off » est stocké
export const CLAW_SOUND_KEY = 'dsp_claw_sound';

// Valide une durée importée : null pour la valeur par défaut, erreur si elle est invalide.
// Une valeur hors limites est ramenée dans [MIN, MAX], au pas du curseur.
export function parseClawDuration(value) {
    if (value === null) return null;
    const seconds = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
    if (typeof seconds !== 'number' || !Number.isFinite(seconds)) throw new Error('Durée du tirage de la pince infernale invalide');
    const stepped = Math.round(seconds / CLAW_DURATION_STEP) * CLAW_DURATION_STEP;
    const clamped = Math.min(CLAW_DURATION_MAX, Math.max(CLAW_DURATION_MIN, stepped));
    return clamped === CLAW_DURATION_DEFAULT ? null : clamped;
}

export function loadClawDuration() {
    try {
        const raw = localStorage.getItem(CLAW_DURATION_KEY);
        if (raw !== null) return parseClawDuration(raw) ?? CLAW_DURATION_DEFAULT;
    } catch (_) {
        // Valeur illisible : durée par défaut
    }
    return CLAW_DURATION_DEFAULT;
}

// Seule une durée différente de la valeur par défaut est stockée
export function saveClawDuration(seconds) {
    try {
        if (seconds === CLAW_DURATION_DEFAULT) localStorage.removeItem(CLAW_DURATION_KEY);
        else localStorage.setItem(CLAW_DURATION_KEY, String(seconds));
    } catch (error) {
        console.warn('Erreur lors de la sauvegarde de la durée du tirage de la pince :', error);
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
        console.warn('Impossible de sauvegarder le réglage de la pince infernale :', error);
    }
}

export const loadClawTricks = () => loadSwitch(CLAW_TRICKS_KEY);
export const saveClawTricks = enabled => saveSwitch(CLAW_TRICKS_KEY, enabled);
export const loadClawSound = () => loadSwitch(CLAW_SOUND_KEY);
export const saveClawSound = enabled => saveSwitch(CLAW_SOUND_KEY, enabled);

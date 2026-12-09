// Réglages du mode Rubik's cube, sauvegardés dans le localStorage
// (et exportés via SETTINGS dans settings.js).

// Durée de la résolution du cube, avant que la face de l'élu se tourne vers l'écran (secondes)
export const SOLVE_DURATION_KEY = 'dsp_rubik_duration';
export const SOLVE_DURATION_DEFAULT = 6;
export const SOLVE_DURATION_MIN = 3;
export const SOLVE_DURATION_MAX = 20;
export const SOLVE_DURATION_STEP = 1;

// Bruitages (clac des faces qui tournent), activés par défaut : seul « off » est stocké
export const RUBIK_SOUND_KEY = 'dsp_rubik_sound';

// Valide une durée importée : null pour la valeur par défaut, erreur si elle est invalide.
// Une valeur hors limites est ramenée dans [MIN, MAX], au pas du curseur.
export function parseSolveDuration(value) {
    if (value === null) return null;
    const seconds = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
    if (typeof seconds !== 'number' || !Number.isFinite(seconds)) throw new Error("Durée de résolution du Rubik's cube invalide");
    const stepped = Math.round(seconds / SOLVE_DURATION_STEP) * SOLVE_DURATION_STEP;
    const clamped = Math.min(SOLVE_DURATION_MAX, Math.max(SOLVE_DURATION_MIN, stepped));
    return clamped === SOLVE_DURATION_DEFAULT ? null : clamped;
}

export function loadSolveDuration() {
    try {
        const raw = localStorage.getItem(SOLVE_DURATION_KEY);
        if (raw !== null) return parseSolveDuration(raw) ?? SOLVE_DURATION_DEFAULT;
    } catch (_) {
        // Valeur illisible : durée par défaut
    }
    return SOLVE_DURATION_DEFAULT;
}

// Seule une durée différente de la valeur par défaut est stockée
export function saveSolveDuration(seconds) {
    try {
        if (seconds === SOLVE_DURATION_DEFAULT) localStorage.removeItem(SOLVE_DURATION_KEY);
        else localStorage.setItem(SOLVE_DURATION_KEY, String(seconds));
    } catch (error) {
        console.warn('Erreur lors de la sauvegarde de la durée de résolution :', error);
    }
}

export function loadRubikSound() {
    try {
        return localStorage.getItem(RUBIK_SOUND_KEY) !== 'off';
    } catch (_) {
        return true;
    }
}

export function saveRubikSound(enabled) {
    try {
        if (enabled) localStorage.removeItem(RUBIK_SOUND_KEY);
        else localStorage.setItem(RUBIK_SOUND_KEY, 'off');
    } catch (error) {
        console.warn('Impossible de sauvegarder le réglage des bruitages :', error);
    }
}

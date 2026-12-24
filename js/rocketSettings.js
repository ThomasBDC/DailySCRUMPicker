// Réglages du mode Le lancement de fusées, sauvegardés dans le localStorage
// (et exportés via SETTINGS dans settings.js).

// Durée du tirage, du clic (compte à rebours compris) à la révélation de la fusée en panne (secondes)
export const ROCKET_DURATION_KEY = 'dsp_rocket_duration';
export const ROCKET_DURATION_DEFAULT = 8;
export const ROCKET_DURATION_MIN = 1;
export const ROCKET_DURATION_MAX = 20;
export const ROCKET_DURATION_STEP = 1;

// Bruitages (compte à rebours, décollages, moteur qui tousse), activés par défaut : seul « off » est stocké
export const ROCKET_SOUND_KEY = 'dsp_rocket_sound';

// Compte à rebours avant les décollages, activé par défaut : seul « off » est stocké
export const ROCKET_COUNTDOWN_KEY = 'dsp_rocket_countdown';

// Valide une durée importée : null pour la valeur par défaut, erreur si elle est invalide.
// Une valeur hors limites est ramenée dans [MIN, MAX], au pas du curseur.
export function parseRocketDuration(value) {
    if (value === null) return null;
    const seconds = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
    if (typeof seconds !== 'number' || !Number.isFinite(seconds)) throw new Error('Durée du tirage du lancement de fusées invalide');
    const stepped = Math.round(seconds / ROCKET_DURATION_STEP) * ROCKET_DURATION_STEP;
    const clamped = Math.min(ROCKET_DURATION_MAX, Math.max(ROCKET_DURATION_MIN, stepped));
    return clamped === ROCKET_DURATION_DEFAULT ? null : clamped;
}

export function loadRocketDuration() {
    try {
        const raw = localStorage.getItem(ROCKET_DURATION_KEY);
        if (raw !== null) return parseRocketDuration(raw) ?? ROCKET_DURATION_DEFAULT;
    } catch (_) {
        // Valeur illisible : durée par défaut
    }
    return ROCKET_DURATION_DEFAULT;
}

// Seule une durée différente de la valeur par défaut est stockée
export function saveRocketDuration(seconds) {
    try {
        if (seconds === ROCKET_DURATION_DEFAULT) localStorage.removeItem(ROCKET_DURATION_KEY);
        else localStorage.setItem(ROCKET_DURATION_KEY, String(seconds));
    } catch (error) {
        console.warn('Erreur lors de la sauvegarde de la durée du lancement de fusées :', error);
    }
}

export function loadRocketCountdown() {
    try {
        return localStorage.getItem(ROCKET_COUNTDOWN_KEY) !== 'off';
    } catch (_) {
        return true;
    }
}

export function saveRocketCountdown(enabled) {
    try {
        if (enabled) localStorage.removeItem(ROCKET_COUNTDOWN_KEY);
        else localStorage.setItem(ROCKET_COUNTDOWN_KEY, 'off');
    } catch (error) {
        console.warn('Impossible de sauvegarder le réglage du compte à rebours des fusées :', error);
    }
}

export function loadRocketSound() {
    try {
        return localStorage.getItem(ROCKET_SOUND_KEY) !== 'off';
    } catch (_) {
        return true;
    }
}

export function saveRocketSound(enabled) {
    try {
        if (enabled) localStorage.removeItem(ROCKET_SOUND_KEY);
        else localStorage.setItem(ROCKET_SOUND_KEY, 'off');
    } catch (error) {
        console.warn('Impossible de sauvegarder le réglage des bruitages des fusées :', error);
    }
}

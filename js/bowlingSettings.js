// Réglages du mode Bowling humain, sauvegardés dans le localStorage
// (et exportés via SETTINGS dans settings.js).

// Durée de l'animation, du clic jusqu'à la révélation de la dernière quille debout (secondes)
export const BOWLING_DURATION_KEY = 'dsp_bowling_duration';
export const BOWLING_DURATION_DEFAULT = 7;
export const BOWLING_DURATION_MIN = 3;
export const BOWLING_DURATION_MAX = 20;
export const BOWLING_DURATION_STEP = 1;

// Image collée sur la boule (data URL) ; sans image, la boule est en résine marbrée
export const BOWLING_BALL_IMAGE_KEY = 'dsp_bowling_ball_image';

// Bruitages (roulement, quilles, machine, jingle), activés par défaut : seul « off » est stocké
export const BOWLING_SOUND_KEY = 'dsp_bowling_sound';

// Valide une durée importée : null pour la valeur par défaut, erreur si elle est invalide.
// Une valeur hors limites est ramenée dans [MIN, MAX], au pas du curseur.
export function parseBowlingDuration(value) {
    if (value === null) return null;
    const seconds = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
    if (typeof seconds !== 'number' || !Number.isFinite(seconds)) throw new Error("Durée de l'animation du bowling humain invalide");
    const stepped = Math.round(seconds / BOWLING_DURATION_STEP) * BOWLING_DURATION_STEP;
    const clamped = Math.min(BOWLING_DURATION_MAX, Math.max(BOWLING_DURATION_MIN, stepped));
    return clamped === BOWLING_DURATION_DEFAULT ? null : clamped;
}

export function loadBowlingDuration() {
    try {
        const raw = localStorage.getItem(BOWLING_DURATION_KEY);
        if (raw !== null) return parseBowlingDuration(raw) ?? BOWLING_DURATION_DEFAULT;
    } catch (_) {
        // Valeur illisible : durée par défaut
    }
    return BOWLING_DURATION_DEFAULT;
}

// Seule une durée différente de la valeur par défaut est stockée
export function saveBowlingDuration(seconds) {
    try {
        if (seconds === BOWLING_DURATION_DEFAULT) localStorage.removeItem(BOWLING_DURATION_KEY);
        else localStorage.setItem(BOWLING_DURATION_KEY, String(seconds));
    } catch (error) {
        console.warn("Erreur lors de la sauvegarde de la durée de l'animation du bowling :", error);
    }
}

export function loadBallImage() {
    try {
        return localStorage.getItem(BOWLING_BALL_IMAGE_KEY);
    } catch (_) {
        return null;
    }
}

export function saveBallImage(dataUrl) {
    try {
        if (dataUrl) localStorage.setItem(BOWLING_BALL_IMAGE_KEY, dataUrl);
        else localStorage.removeItem(BOWLING_BALL_IMAGE_KEY);
    } catch (error) {
        // Stockage plein : l'image reste valable pour la session
        console.warn("Impossible de sauvegarder l'image de la boule :", error);
    }
}

export function loadBowlingSound() {
    try {
        return localStorage.getItem(BOWLING_SOUND_KEY) !== 'off';
    } catch (_) {
        return true;
    }
}

export function saveBowlingSound(enabled) {
    try {
        if (enabled) localStorage.removeItem(BOWLING_SOUND_KEY);
        else localStorage.setItem(BOWLING_SOUND_KEY, 'off');
    } catch (error) {
        console.warn('Impossible de sauvegarder le réglage des bruitages du bowling :', error);
    }
}

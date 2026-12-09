// Réglages du mode Parade d'identification, sauvegardés dans le localStorage
// (et exportés via SETTINGS dans settings.js).

// Bruitages (projecteur, pas, appareil photo), activés par défaut : seul « off » est stocké
export const LINEUP_SOUND_KEY = 'dsp_lineup_sound';

export function loadLineupSound() {
    try {
        return localStorage.getItem(LINEUP_SOUND_KEY) !== 'off';
    } catch (_) {
        return true;
    }
}

export function saveLineupSound(enabled) {
    try {
        if (enabled) localStorage.removeItem(LINEUP_SOUND_KEY);
        else localStorage.setItem(LINEUP_SOUND_KEY, 'off');
    } catch (error) {
        console.warn('Impossible de sauvegarder le réglage des bruitages :', error);
    }
}

// Nombre maximum de suspects par rang : au-delà, ils se répartissent sur plusieurs rangs
export const ROW_SIZE_KEY = 'dsp_lineup_row_size';
export const ROW_SIZE_DEFAULT = 10;
export const ROW_SIZE_MIN = 3;
export const ROW_SIZE_MAX = 20;

// Valide un nombre importé : null pour la valeur par défaut, erreur s'il est invalide.
// Un nombre hors limites est ramené dans [MIN, MAX].
export function parseRowSize(value) {
    if (value === null) return null;
    const count = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
    if (typeof count !== 'number' || !Number.isFinite(count)) throw new Error("Nombre de suspects par rang de la parade d'identification invalide");
    const clamped = Math.min(ROW_SIZE_MAX, Math.max(ROW_SIZE_MIN, Math.round(count)));
    return clamped === ROW_SIZE_DEFAULT ? null : clamped;
}

export function loadRowSize() {
    try {
        const raw = localStorage.getItem(ROW_SIZE_KEY);
        if (raw !== null) return parseRowSize(raw) ?? ROW_SIZE_DEFAULT;
    } catch (_) {
        // Valeur illisible : nombre par défaut
    }
    return ROW_SIZE_DEFAULT;
}

// Seul un nombre différent de la valeur par défaut est stocké
export function saveRowSize(count) {
    try {
        if (count === ROW_SIZE_DEFAULT) localStorage.removeItem(ROW_SIZE_KEY);
        else localStorage.setItem(ROW_SIZE_KEY, String(count));
    } catch (error) {
        console.warn('Erreur lors de la sauvegarde du nombre de suspects par rang :', error);
    }
}

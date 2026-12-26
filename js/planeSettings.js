// Réglages du mode Le tour du monde, sauvegardés dans le localStorage
// (et exportés via SETTINGS dans settings.js). Le pays choisi pour une personne est, lui,
// sauvegardé avec les participants (`country`, voir participants.js).

// Durée du tirage, du clic à l'atterrissage de l'élu (secondes)
export const PLANE_DURATION_KEY = 'dsp_plane_duration';
export const PLANE_DURATION_DEFAULT = 9;
export const PLANE_DURATION_MIN = 1;
export const PLANE_DURATION_MAX = 20;
export const PLANE_DURATION_STEP = 1;

// Pilote de l'avion : son nom, et sa photo (data URL ; ses initiales sans photo)
export const PLANE_PILOT_NAME_KEY = 'dsp_plane_pilot_name';
export const PLANE_PILOT_NAME_DEFAULT = 'Clém';
export const PLANE_PILOT_NAME_MAX_LENGTH = 24;
export const PLANE_PILOT_PHOTO_KEY = 'dsp_plane_pilot_photo';

// Bruitages, activés par défaut : seul « off » est stocké
export const PLANE_SOUND_KEY = 'dsp_plane_sound';

// Valide une durée importée : null pour la valeur par défaut, erreur si elle est invalide.
// Une valeur hors limites est ramenée dans [MIN, MAX], au pas du curseur.
export function parsePlaneDuration(value) {
    if (value === null) return null;
    const seconds = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
    if (typeof seconds !== 'number' || !Number.isFinite(seconds)) throw new Error('Durée du tirage du tour du monde invalide');
    const stepped = Math.round(seconds / PLANE_DURATION_STEP) * PLANE_DURATION_STEP;
    const clamped = Math.min(PLANE_DURATION_MAX, Math.max(PLANE_DURATION_MIN, stepped));
    return clamped === PLANE_DURATION_DEFAULT ? null : clamped;
}

export function loadPlaneDuration() {
    try {
        const raw = localStorage.getItem(PLANE_DURATION_KEY);
        if (raw !== null) return parsePlaneDuration(raw) ?? PLANE_DURATION_DEFAULT;
    } catch (_) {
        // Valeur illisible : durée par défaut
    }
    return PLANE_DURATION_DEFAULT;
}

// Seule une durée différente de la valeur par défaut est stockée
export function savePlaneDuration(seconds) {
    try {
        if (seconds === PLANE_DURATION_DEFAULT) localStorage.removeItem(PLANE_DURATION_KEY);
        else localStorage.setItem(PLANE_DURATION_KEY, String(seconds));
    } catch (error) {
        console.warn('Erreur lors de la sauvegarde de la durée du tour du monde :', error);
    }
}

// Valide un nom : null pour le nom par défaut (vide ou identique), erreur s'il est invalide
export function parsePilotName(value) {
    if (value === null) return null;
    if (typeof value !== 'string') throw new Error('Nom du pilote du tour du monde invalide');
    const name = value.trim().slice(0, PLANE_PILOT_NAME_MAX_LENGTH).trim();
    return name && name !== PLANE_PILOT_NAME_DEFAULT ? name : null;
}

export function loadPilotName() {
    try {
        return parsePilotName(localStorage.getItem(PLANE_PILOT_NAME_KEY)) ?? PLANE_PILOT_NAME_DEFAULT;
    } catch (_) {
        return PLANE_PILOT_NAME_DEFAULT;
    }
}

// Seul un nom différent de celui par défaut est stocké. Renvoie le nom à afficher.
export function savePilotName(text) {
    const name = parsePilotName(text);
    try {
        if (name === null) localStorage.removeItem(PLANE_PILOT_NAME_KEY);
        else localStorage.setItem(PLANE_PILOT_NAME_KEY, name);
    } catch (error) {
        console.warn('Impossible de sauvegarder le nom du pilote :', error);
    }
    return name ?? PLANE_PILOT_NAME_DEFAULT;
}

export function loadPilotPhoto() {
    try {
        return localStorage.getItem(PLANE_PILOT_PHOTO_KEY);
    } catch (_) {
        return null;
    }
}

// Renvoie false si la photo n'a pas pu être sauvegardée (stockage plein) : elle reste
// valable pour la session
export function savePilotPhoto(dataUrl) {
    try {
        if (dataUrl) localStorage.setItem(PLANE_PILOT_PHOTO_KEY, dataUrl);
        else localStorage.removeItem(PLANE_PILOT_PHOTO_KEY);
        return true;
    } catch (error) {
        console.warn('Impossible de sauvegarder la photo du pilote :', error);
        return false;
    }
}

export function loadPlaneSound() {
    try {
        return localStorage.getItem(PLANE_SOUND_KEY) !== 'off';
    } catch (_) {
        return true;
    }
}

export function savePlaneSound(enabled) {
    try {
        if (enabled) localStorage.removeItem(PLANE_SOUND_KEY);
        else localStorage.setItem(PLANE_SOUND_KEY, 'off');
    } catch (error) {
        console.warn('Impossible de sauvegarder le réglage des bruitages du tour du monde :', error);
    }
}

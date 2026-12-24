// Réglages du mode La course à élimination, sauvegardés dans le localStorage
// (et exportés via SETTINGS dans settings.js).

import { PHRASES } from './horsePhrases.js';
import { loadPhrases, parsePhrases, savePhrases } from './phrases.js';

// Durée du tirage, du clic à l'arrivée du premier cheval (secondes)
export const HORSE_DURATION_KEY = 'dsp_horse_duration';
export const HORSE_DURATION_DEFAULT = 10;
export const HORSE_DURATION_MIN = 1;
export const HORSE_DURATION_MAX = 25;
export const HORSE_DURATION_STEP = 1;

// Bulles de dialogue des chevaux, activées par défaut : seul « off » est stocké
export const HORSE_TALK_KEY = 'dsp_horse_talk';

// Phrases des chevaux : { moment: [phrases] }, seuls les moments modifiés sont stockés (JSON)
export const HORSE_PHRASES_KEY = 'dsp_horse_phrases';

// Bruitages (cloche, galop, hennissements), activés par défaut : seul « off » est stocké
export const HORSE_SOUND_KEY = 'dsp_horse_sound';

// Valide une durée importée : null pour la valeur par défaut, erreur si elle est invalide.
// Une valeur hors limites est ramenée dans [MIN, MAX], au pas du curseur.
export function parseHorseDuration(value) {
    if (value === null) return null;
    const seconds = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
    if (typeof seconds !== 'number' || !Number.isFinite(seconds)) throw new Error('Durée de la course à élimination invalide');
    const stepped = Math.round(seconds / HORSE_DURATION_STEP) * HORSE_DURATION_STEP;
    const clamped = Math.min(HORSE_DURATION_MAX, Math.max(HORSE_DURATION_MIN, stepped));
    return clamped === HORSE_DURATION_DEFAULT ? null : clamped;
}

export function loadHorseDuration() {
    try {
        const raw = localStorage.getItem(HORSE_DURATION_KEY);
        if (raw !== null) return parseHorseDuration(raw) ?? HORSE_DURATION_DEFAULT;
    } catch (_) {
        // Valeur illisible : durée par défaut
    }
    return HORSE_DURATION_DEFAULT;
}

// Seule une durée différente de la valeur par défaut est stockée
export function saveHorseDuration(seconds) {
    try {
        if (seconds === HORSE_DURATION_DEFAULT) localStorage.removeItem(HORSE_DURATION_KEY);
        else localStorage.setItem(HORSE_DURATION_KEY, String(seconds));
    } catch (error) {
        console.warn('Erreur lors de la sauvegarde de la durée de la course :', error);
    }
}

export function loadHorseTalk() {
    try {
        return localStorage.getItem(HORSE_TALK_KEY) !== 'off';
    } catch (_) {
        return true;
    }
}

export function saveHorseTalk(enabled) {
    try {
        if (enabled) localStorage.removeItem(HORSE_TALK_KEY);
        else localStorage.setItem(HORSE_TALK_KEY, 'off');
    } catch (error) {
        console.warn('Impossible de sauvegarder le réglage des bulles des chevaux :', error);
    }
}

export function loadHorseSound() {
    try {
        return localStorage.getItem(HORSE_SOUND_KEY) !== 'off';
    } catch (_) {
        return true;
    }
}

export function saveHorseSound(enabled) {
    try {
        if (enabled) localStorage.removeItem(HORSE_SOUND_KEY);
        else localStorage.setItem(HORSE_SOUND_KEY, 'off');
    } catch (error) {
        console.warn('Impossible de sauvegarder le réglage des bruitages de la course :', error);
    }
}

// Phrases des chevaux (voir phrases.js)
export const parseHorsePhrases = value => parsePhrases(value, PHRASES, 'Phrases des chevaux');
export const loadHorsePhrases = () => loadPhrases(HORSE_PHRASES_KEY, PHRASES);
export const saveHorsePhrases = phrases => savePhrases(HORSE_PHRASES_KEY, phrases, PHRASES);

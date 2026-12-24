// Réglages du mode La course à élimination, sauvegardés dans le localStorage
// (et exportés via SETTINGS dans settings.js).

import { PHRASES } from './horsePhrases.js';

// Durée du tirage, du clic à l'arrivée du premier cheval (secondes)
export const HORSE_DURATION_KEY = 'dsp_horse_duration';
export const HORSE_DURATION_DEFAULT = 10;
export const HORSE_DURATION_MIN = 2;
export const HORSE_DURATION_MAX = 25;
export const HORSE_DURATION_STEP = 1;

// Bulles de dialogue des chevaux, activées par défaut : seul « off » est stocké
export const HORSE_TALK_KEY = 'dsp_horse_talk';

// Phrases des chevaux : { moment: [phrases] }, seuls les moments modifiés sont stockés (JSON)
export const HORSE_PHRASES_KEY = 'dsp_horse_phrases';
export const PHRASE_MAX_LENGTH = 90;
export const PHRASE_MAX_COUNT = 60;      // par moment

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

// Valide des phrases importées : null si ce sont toutes celles d'origine, erreur si elles sont invalides
export function parseHorsePhrases(value) {
    if (value === null) return null;
    if (typeof value !== 'object' || Array.isArray(value)) throw new Error('Phrases des chevaux invalides');
    const changed = {};
    Object.keys(PHRASES).forEach((mood) => {
        const list = value[mood];
        if (list === undefined) return;
        if (!Array.isArray(list) || list.some(phrase => typeof phrase !== 'string')) throw new Error('Phrases des chevaux invalides');
        const clean = list.map(phrase => phrase.trim().slice(0, PHRASE_MAX_LENGTH)).filter(Boolean).slice(0, PHRASE_MAX_COUNT);
        if (JSON.stringify(clean) !== JSON.stringify(PHRASES[mood])) changed[mood] = clean;
    });
    return Object.keys(changed).length ? changed : null;
}

// Toutes les listes : celles de l'utilisateur, ou celles d'origine
export function loadHorsePhrases() {
    let changed = null;
    try {
        const raw = localStorage.getItem(HORSE_PHRASES_KEY);
        if (raw !== null) changed = parseHorsePhrases(JSON.parse(raw));
    } catch (_) {
        // Valeur illisible : phrases d'origine
    }
    return Object.fromEntries(Object.keys(PHRASES).map(mood => [mood, [...(changed?.[mood] ?? PHRASES[mood])]]));
}

export function saveHorsePhrases(phrases) {
    try {
        const changed = parseHorsePhrases(phrases);
        if (changed) localStorage.setItem(HORSE_PHRASES_KEY, JSON.stringify(changed));
        else localStorage.removeItem(HORSE_PHRASES_KEY);
    } catch (error) {
        console.warn('Impossible de sauvegarder les phrases des chevaux :', error);
    }
}

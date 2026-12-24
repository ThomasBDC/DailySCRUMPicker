// Réglages du mode Le chat sur la table, sauvegardés dans le localStorage
// (et exportés via SETTINGS dans settings.js).

import { CAT_PHRASES } from './catPhrases.js';
import { loadPhrases, parsePhrases, savePhrases } from './phrases.js';

// Durée du tirage, du clic jusqu'à la chute de la tasse (secondes), sans compter les siestes du chat
export const CAT_DURATION_KEY = 'dsp_cat_duration';
export const CAT_DURATION_DEFAULT = 10;
export const CAT_DURATION_MIN = 1;
export const CAT_DURATION_MAX = 30;
export const CAT_DURATION_STEP = 1;

// Caprices du chat (il fait semblant de pousser, change d'avis, s'endort), activés par défaut :
// seul « off » est stocké
export const CAT_TRICKS_KEY = 'dsp_cat_tricks';

// Bruitages (miaulements, ronflements, porcelaine), activés par défaut : seul « off » est stocké
export const CAT_SOUND_KEY = 'dsp_cat_sound';

// Ce qui se dit : { moment: [phrases] }, seuls les moments modifiés sont stockés (JSON)
export const CAT_PHRASES_KEY = 'dsp_cat_phrases';

// Météo derrière la fenêtre
export const CAT_WEATHER_KEY = 'dsp_cat_weather';
export const WEATHERS = {
    sun: 'Grand soleil',
    clouds: 'Nuages',
    rain: 'Pluie',
    storm: 'Orage',
    snow: 'Neige',
    fog: 'Brouillard',
    night: 'Nuit étoilée'
};
export const CAT_WEATHER_DEFAULT = 'sun';

// Photos encadrées au mur : tableau de data URL (JSON), rien n'est stocké sans photo
export const CAT_FRAMES_KEY = 'dsp_cat_frames';
export const CAT_FRAMES_MAX = 3;

// Valide une durée importée : null pour la valeur par défaut, erreur si elle est invalide.
// Une valeur hors limites est ramenée dans [MIN, MAX], au pas du curseur.
export function parseCatDuration(value) {
    if (value === null) return null;
    const seconds = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
    if (typeof seconds !== 'number' || !Number.isFinite(seconds)) throw new Error('Durée du tirage du chat sur la table invalide');
    const stepped = Math.round(seconds / CAT_DURATION_STEP) * CAT_DURATION_STEP;
    const clamped = Math.min(CAT_DURATION_MAX, Math.max(CAT_DURATION_MIN, stepped));
    return clamped === CAT_DURATION_DEFAULT ? null : clamped;
}

export function loadCatDuration() {
    try {
        const raw = localStorage.getItem(CAT_DURATION_KEY);
        if (raw !== null) return parseCatDuration(raw) ?? CAT_DURATION_DEFAULT;
    } catch (_) {
        // Valeur illisible : durée par défaut
    }
    return CAT_DURATION_DEFAULT;
}

// Seule une durée différente de la valeur par défaut est stockée
export function saveCatDuration(seconds) {
    try {
        if (seconds === CAT_DURATION_DEFAULT) localStorage.removeItem(CAT_DURATION_KEY);
        else localStorage.setItem(CAT_DURATION_KEY, String(seconds));
    } catch (_) {
        // Stockage indisponible : le réglage reste valable pour la session
    }
}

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
    } catch (_) {
        // Stockage indisponible : le réglage reste valable pour la session
    }
}

export const loadCatTricks = () => loadSwitch(CAT_TRICKS_KEY);
export const saveCatTricks = (enabled) => saveSwitch(CAT_TRICKS_KEY, enabled);
export const loadCatSound = () => loadSwitch(CAT_SOUND_KEY);
export const saveCatSound = (enabled) => saveSwitch(CAT_SOUND_KEY, enabled);

export const parseCatPhrases = value => parsePhrases(value, CAT_PHRASES, 'Phrases du chat');
export const loadCatPhrases = () => loadPhrases(CAT_PHRASES_KEY, CAT_PHRASES);
export const saveCatPhrases = phrases => savePhrases(CAT_PHRASES_KEY, phrases, CAT_PHRASES);

// Valide une météo importée : null pour celle par défaut, erreur si elle est inconnue
export function parseCatWeather(value) {
    if (value === null) return null;
    if (typeof value !== 'string' || !Object.hasOwn(WEATHERS, value)) throw new Error(`Météo du chat sur la table inconnue : ${value}`);
    return value === CAT_WEATHER_DEFAULT ? null : value;
}

export function loadCatWeather() {
    try {
        return parseCatWeather(localStorage.getItem(CAT_WEATHER_KEY)) ?? CAT_WEATHER_DEFAULT;
    } catch (_) {
        return CAT_WEATHER_DEFAULT;
    }
}

export function saveCatWeather(weather) {
    try {
        if (weather === CAT_WEATHER_DEFAULT) localStorage.removeItem(CAT_WEATHER_KEY);
        else localStorage.setItem(CAT_WEATHER_KEY, weather);
    } catch (_) {
        // Stockage indisponible : le réglage reste valable pour la session
    }
}

export function loadCatFrames() {
    try {
        const photos = JSON.parse(localStorage.getItem(CAT_FRAMES_KEY) || '[]');
        return Array.isArray(photos) ? photos.filter(photo => typeof photo === 'string' && photo).slice(0, CAT_FRAMES_MAX) : [];
    } catch (_) {
        return [];
    }
}

// Renvoie false si les photos n'ont pas pu être sauvegardées (stockage plein) : elles ne valent
// alors que pour la session, et l'ancienne sélection reste enregistrée
export function saveCatFrames(photos) {
    try {
        if (photos.length) localStorage.setItem(CAT_FRAMES_KEY, JSON.stringify(photos));
        else localStorage.removeItem(CAT_FRAMES_KEY);
        return true;
    } catch (error) {
        console.warn('Impossible de sauvegarder les photos encadrées :', error);
        return false;
    }
}

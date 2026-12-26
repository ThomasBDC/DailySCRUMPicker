// Export / import de toute la configuration de l'application dans un fichier JSON.
//
// SETTINGS est la liste de référence des paramètres sauvegardés (localStorage ou IndexedDB).
// Tout nouveau paramètre persistant doit y être ajouté : il est alors automatiquement
// inclus dans l'export et restauré par l'import (voir CLAUDE.md).

import { WHEEL_DEFAULTS, WHEEL_SETTINGS_KEY, HUB_IMAGE_KEY } from './wheel.js';
import { UNSPLASH_KEY_STORAGE, parseUnsplashKey } from './unsplash.js';
import { MUSIC_STORAGE_KEY, parseMusicSettings } from './music.js';
import { exportSounds, parseSounds, replaceSounds } from './soundStore.js';
import { PACK_SOUND_KEY } from './packSounds.js';
import { SEARCH_DURATION_KEY, parseSearchDuration, DECOR_KEY, parseDecor } from './ovniSettings.js';
import { GAME_DURATION_KEY, TAPTAUP_SOUND_KEY, parseGameDuration } from './taptaupSettings.js';
import { SOLVE_DURATION_KEY, RUBIK_SOUND_KEY, parseSolveDuration } from './rubikSettings.js';
import { LINEUP_SOUND_KEY, ROW_SIZE_KEY, parseRowSize } from './lineupSettings.js';
import { CLAW_DURATION_KEY, CLAW_TRICKS_KEY, CLAW_SOUND_KEY, parseClawDuration } from './clawSettings.js';
import { BOWLING_TITLE_KEY, BOWLING_DURATION_KEY, BOWLING_BALL_IMAGE_KEY, BOWLING_SOUND_KEY, parseBowlingTitle, parseBowlingDuration } from './bowlingSettings.js';
import { VENDING_DURATION_KEY, VENDING_JAMS_KEY, VENDING_SOUND_KEY, parseVendingDuration } from './vendingSettings.js';
import { ROCKET_COUNTDOWN_KEY, ROCKET_DURATION_KEY, ROCKET_SOUND_KEY, parseRocketDuration } from './rocketSettings.js';
import { HORSE_DURATION_KEY, HORSE_PHRASES_KEY, HORSE_SOUND_KEY, HORSE_TALK_KEY, parseHorseDuration, parseHorsePhrases } from './horseSettings.js';
import {
    CAT_DURATION_KEY, CAT_FRAMES_KEY, CAT_FRAMES_MAX, CAT_PHRASES_KEY, CAT_SOUND_KEY, CAT_TRICKS_KEY, CAT_WEATHER_KEY,
    parseCatDuration, parseCatPhrases, parseCatWeather
} from './catSettings.js';
import {
    PLANE_DURATION_KEY, PLANE_PILOT_NAME_KEY, PLANE_PILOT_PHOTO_KEY, PLANE_SOUND_KEY, parsePilotName, parsePlaneDuration
} from './planeSettings.js';
import { cleanCountry } from './planeCountries.js';
import { CAT_TRICKS_MAX_KEY, CLAW_TRICKS_MAX_KEY, VENDING_JAMS_MAX_KEY, parseMishapsMax } from './mishaps.js';
import { cleanAttacks } from './participants.js';
import { panelWindow } from './configWindow.js';

export const PICKER_TYPES = ['3d', 'wheel', 'taptaup', 'pack', 'rubik', 'lineup', 'claw', 'bowling', 'vending', 'rocket', 'horse', 'cat', 'plane'];

const APP_ID = 'DailySCRUMPicker';
const EXPORT_VERSION = 2;

// Chaque paramètre : nom dans le fichier exporté, clé localStorage, et fonctions
// de conversion. `parse` valide une valeur importée et renvoie null pour la valeur par
// défaut (la clé est alors supprimée) ; elle lève une erreur si la valeur est invalide.
// Un paramètre stocké ailleurs que dans le localStorage (IndexedDB…) remplace `storageKey`
// par `load()` / `store(value)`, asynchrones ; `store(null)` revient à la valeur par défaut.
export const SETTINGS = [
    {
        name: 'participants',
        storageKey: 'dsp_participants_v2',
        read: raw => JSON.parse(raw),
        write: value => JSON.stringify(value),
        parse: parseParticipants
    },
    {
        name: 'pickerType',
        storageKey: 'dsp_picker_type',
        parse: value => {
            if (value === null) return null;
            if (!PICKER_TYPES.includes(value)) throw new Error(`Mode de jeu inconnu : ${value}`);
            return value;
        }
    },
    {
        // Durée de la course avant que l'OVNI choisisse, en secondes
        name: 'ovniSearchDuration',
        storageKey: SEARCH_DURATION_KEY,
        read: raw => Number(raw),
        write: value => String(value),
        parse: parseSearchDuration
    },
    {
        // Décor de la scène de l'enlèvement OVNI (Fall Guys par défaut, ou nuit)
        name: 'ovniDecor',
        storageKey: DECOR_KEY,
        parse: parseDecor
    },
    {
        // Durée de la partie de Tap Taupe avant que le marteau choisisse, en secondes
        name: 'taptaupDuration',
        storageKey: GAME_DURATION_KEY,
        read: raw => Number(raw),
        write: value => String(value),
        parse: parseGameDuration
    },
    {
        // Bruitages du Tap Taupe, activés par défaut : seul « off » est stocké
        name: 'taptaupSound',
        storageKey: TAPTAUP_SOUND_KEY,
        read: raw => raw !== 'off',
        write: value => (value ? 'on' : 'off'),
        parse: value => {
            if (value === null) return null;
            if (typeof value !== 'boolean') throw new Error('Réglage des bruitages du Tap Taupe invalide');
            return value ? null : false;
        }
    },
    {
        // Durée de la résolution du Rubik's cube avant que la face de l'élu apparaisse, en secondes
        name: 'rubikDuration',
        storageKey: SOLVE_DURATION_KEY,
        read: raw => Number(raw),
        write: value => String(value),
        parse: parseSolveDuration
    },
    {
        // Bruitages du Rubik's cube, activés par défaut : seul « off » est stocké
        name: 'rubikSound',
        storageKey: RUBIK_SOUND_KEY,
        read: raw => raw !== 'off',
        write: value => (value ? 'on' : 'off'),
        parse: value => {
            if (value === null) return null;
            if (typeof value !== 'boolean') throw new Error("Réglage des bruitages du Rubik's cube invalide");
            return value ? null : false;
        }
    },
    {
        // Nombre maximum de suspects par rang de la parade d'identification
        name: 'lineupRowSize',
        storageKey: ROW_SIZE_KEY,
        read: raw => Number(raw),
        write: value => String(value),
        parse: parseRowSize
    },
    {
        // Bruitages de la parade d'identification, activés par défaut : seul « off » est stocké
        name: 'lineupSound',
        storageKey: LINEUP_SOUND_KEY,
        read: raw => raw !== 'off',
        write: value => (value ? 'on' : 'off'),
        parse: value => {
            if (value === null) return null;
            if (typeof value !== 'boolean') throw new Error("Réglage des bruitages de la parade d'identification invalide");
            return value ? null : false;
        }
    },
    {
        // Durée du tirage de la pince infernale, de son départ au lâcher de l'élu, en secondes
        name: 'clawDuration',
        storageKey: CLAW_DURATION_KEY,
        read: raw => Number(raw),
        write: value => String(value),
        parse: parseClawDuration
    },
    {
        // Fausses prises de la pince infernale, activées par défaut : seul « off » est stocké
        name: 'clawTricks',
        storageKey: CLAW_TRICKS_KEY,
        read: raw => raw !== 'off',
        write: value => (value ? 'on' : 'off'),
        parse: value => {
            if (value === null) return null;
            if (typeof value !== 'boolean') throw new Error('Réglage des fausses prises de la pince infernale invalide');
            return value ? null : false;
        }
    },
    {
        // Nombre maximum de fausses prises de la pince infernale par partie
        name: 'clawTricksMax',
        storageKey: CLAW_TRICKS_MAX_KEY,
        read: raw => Number(raw),
        write: value => String(value),
        parse: parseMishapsMax
    },
    {
        // Bruitages de la pince infernale, activés par défaut : seul « off » est stocké
        name: 'clawSound',
        storageKey: CLAW_SOUND_KEY,
        read: raw => raw !== 'off',
        write: value => (value ? 'on' : 'off'),
        parse: value => {
            if (value === null) return null;
            if (typeof value !== 'boolean') throw new Error('Réglage des bruitages de la pince infernale invalide');
            return value ? null : false;
        }
    },
    {
        // Titre de l'enseigne du bowling humain (« Bowling humain » sans réglage)
        name: 'bowlingTitle',
        storageKey: BOWLING_TITLE_KEY,
        parse: parseBowlingTitle
    },
    {
        // Durée du bowling humain, du lancer à la révélation de la dernière quille debout, en secondes
        name: 'bowlingDuration',
        storageKey: BOWLING_DURATION_KEY,
        read: raw => Number(raw),
        write: value => String(value),
        parse: parseBowlingDuration
    },
    {
        // Image collée sur la boule de bowling (boule marbrée sans image)
        name: 'bowlingBallImage',
        storageKey: BOWLING_BALL_IMAGE_KEY,
        parse: value => {
            if (value === null) return null;
            if (!isImageUrl(value)) throw new Error('Image de la boule de bowling invalide');
            return value;
        }
    },
    {
        // Bruitages du bowling humain, activés par défaut : seul « off » est stocké
        name: 'bowlingSound',
        storageKey: BOWLING_SOUND_KEY,
        read: raw => raw !== 'off',
        write: value => (value ? 'on' : 'off'),
        parse: value => {
            if (value === null) return null;
            if (typeof value !== 'boolean') throw new Error('Réglage des bruitages du bowling humain invalide');
            return value ? null : false;
        }
    },
    {
        // Durée du distributeur de boissons, de la pièce à la chute de la canette, en secondes
        name: 'vendingDuration',
        storageKey: VENDING_DURATION_KEY,
        read: raw => Number(raw),
        write: value => String(value),
        parse: parseVendingDuration
    },
    {
        // Canettes coincées du distributeur de boissons, activées par défaut : seul « off » est stocké
        name: 'vendingJams',
        storageKey: VENDING_JAMS_KEY,
        read: raw => raw !== 'off',
        write: value => (value ? 'on' : 'off'),
        parse: value => {
            if (value === null) return null;
            if (typeof value !== 'boolean') throw new Error('Réglage des canettes coincées du distributeur de boissons invalide');
            return value ? null : false;
        }
    },
    {
        // Nombre maximum de canettes coincées du distributeur de boissons par partie
        name: 'vendingJamsMax',
        storageKey: VENDING_JAMS_MAX_KEY,
        read: raw => Number(raw),
        write: value => String(value),
        parse: parseMishapsMax
    },
    {
        // Bruitages du distributeur de boissons, activés par défaut : seul « off » est stocké
        name: 'vendingSound',
        storageKey: VENDING_SOUND_KEY,
        read: raw => raw !== 'off',
        write: value => (value ? 'on' : 'off'),
        parse: value => {
            if (value === null) return null;
            if (typeof value !== 'boolean') throw new Error('Réglage des bruitages du distributeur de boissons invalide');
            return value ? null : false;
        }
    },
    {
        // Durée du lancement de fusées, du clic (compte à rebours compris) à la panne, en secondes
        name: 'rocketDuration',
        storageKey: ROCKET_DURATION_KEY,
        read: raw => Number(raw),
        write: value => String(value),
        parse: parseRocketDuration
    },
    {
        // Compte à rebours du lancement de fusées, activé par défaut : seul « off » est stocké
        name: 'rocketCountdown',
        storageKey: ROCKET_COUNTDOWN_KEY,
        read: raw => raw !== 'off',
        write: value => (value ? 'on' : 'off'),
        parse: value => {
            if (value === null) return null;
            if (typeof value !== 'boolean') throw new Error('Réglage du compte à rebours du lancement de fusées invalide');
            return value ? null : false;
        }
    },
    {
        // Bruitages du lancement de fusées, activés par défaut : seul « off » est stocké
        name: 'rocketSound',
        storageKey: ROCKET_SOUND_KEY,
        read: raw => raw !== 'off',
        write: value => (value ? 'on' : 'off'),
        parse: value => {
            if (value === null) return null;
            if (typeof value !== 'boolean') throw new Error('Réglage des bruitages du lancement de fusées invalide');
            return value ? null : false;
        }
    },
    {
        // Durée de la course à élimination, du clic à l'arrivée du premier cheval, en secondes
        name: 'horseDuration',
        storageKey: HORSE_DURATION_KEY,
        read: raw => Number(raw),
        write: value => String(value),
        parse: parseHorseDuration
    },
    {
        // Bulles de dialogue des chevaux, activées par défaut : seul « off » est stocké
        name: 'horseTalk',
        storageKey: HORSE_TALK_KEY,
        read: raw => raw !== 'off',
        write: value => (value ? 'on' : 'off'),
        parse: value => {
            if (value === null) return null;
            if (typeof value !== 'boolean') throw new Error('Réglage des bulles des chevaux invalide');
            return value ? null : false;
        }
    },
    {
        // Phrases des chevaux : { moment: [phrases] }, seuls les moments modifiés sont stockés
        name: 'horsePhrases',
        storageKey: HORSE_PHRASES_KEY,
        read: raw => JSON.parse(raw),
        write: value => JSON.stringify(value),
        parse: parseHorsePhrases
    },
    {
        // Bruitages de la course à élimination, activés par défaut : seul « off » est stocké
        name: 'horseSound',
        storageKey: HORSE_SOUND_KEY,
        read: raw => raw !== 'off',
        write: value => (value ? 'on' : 'off'),
        parse: value => {
            if (value === null) return null;
            if (typeof value !== 'boolean') throw new Error('Réglage des bruitages de la course à élimination invalide');
            return value ? null : false;
        }
    },
    {
        // Durée du tirage du chat sur la table, du clic à la chute de la tasse, en secondes
        name: 'catDuration',
        storageKey: CAT_DURATION_KEY,
        read: raw => Number(raw),
        write: value => String(value),
        parse: parseCatDuration
    },
    {
        // Caprices du chat (feintes et siestes), activés par défaut : seul « off » est stocké
        name: 'catTricks',
        storageKey: CAT_TRICKS_KEY,
        read: raw => raw !== 'off',
        write: value => (value ? 'on' : 'off'),
        parse: value => {
            if (value === null) return null;
            if (typeof value !== 'boolean') throw new Error('Réglage des caprices du chat invalide');
            return value ? null : false;
        }
    },
    {
        // Nombre maximum de caprices du chat (feintes et siestes) par partie
        name: 'catTricksMax',
        storageKey: CAT_TRICKS_MAX_KEY,
        read: raw => Number(raw),
        write: value => String(value),
        parse: parseMishapsMax
    },
    {
        // Ce qui se dit dans le chat sur la table : { moment: [phrases] }, seuls les moments modifiés sont stockés
        name: 'catPhrases',
        storageKey: CAT_PHRASES_KEY,
        read: raw => JSON.parse(raw),
        write: value => JSON.stringify(value),
        parse: parseCatPhrases
    },
    {
        // Météo derrière la fenêtre du chat sur la table (grand soleil par défaut)
        name: 'catWeather',
        storageKey: CAT_WEATHER_KEY,
        parse: parseCatWeather
    },
    {
        // Photos encadrées au mur du chat sur la table (trois au plus)
        name: 'catFrames',
        storageKey: CAT_FRAMES_KEY,
        read: raw => JSON.parse(raw),
        write: value => JSON.stringify(value),
        parse: value => {
            if (value === null) return null;
            if (!Array.isArray(value) || !value.every(isImageUrl)) throw new Error('Photos encadrées du chat sur la table invalides');
            return value.length ? value.slice(0, CAT_FRAMES_MAX) : null;
        }
    },
    {
        // Bruitages du chat sur la table, activés par défaut : seul « off » est stocké
        name: 'catSound',
        storageKey: CAT_SOUND_KEY,
        read: raw => raw !== 'off',
        write: value => (value ? 'on' : 'off'),
        parse: value => {
            if (value === null) return null;
            if (typeof value !== 'boolean') throw new Error('Réglage des bruitages du chat sur la table invalide');
            return value ? null : false;
        }
    },
    {
        // Durée du tirage du tour du monde, du clic à l'atterrissage de l'élu, en secondes.
        // Les pays choisis à l'avance sont dans `participants` (country).
        name: 'planeDuration',
        storageKey: PLANE_DURATION_KEY,
        read: raw => Number(raw),
        write: value => String(value),
        parse: parsePlaneDuration
    },
    {
        // Nom du pilote de l'avion du tour du monde (« Clém » sans réglage)
        name: 'planePilotName',
        storageKey: PLANE_PILOT_NAME_KEY,
        parse: parsePilotName
    },
    {
        // Photo du pilote de l'avion du tour du monde (ses initiales sans photo)
        name: 'planePilotPhoto',
        storageKey: PLANE_PILOT_PHOTO_KEY,
        parse: value => {
            if (value === null) return null;
            if (!isImageUrl(value)) throw new Error('Photo du pilote du tour du monde invalide');
            return value;
        }
    },
    {
        // Bruitages du tour du monde, activés par défaut : seul « off » est stocké
        name: 'planeSound',
        storageKey: PLANE_SOUND_KEY,
        read: raw => raw !== 'off',
        write: value => (value ? 'on' : 'off'),
        parse: value => {
            if (value === null) return null;
            if (typeof value !== 'boolean') throw new Error('Réglage des bruitages du tour du monde invalide');
            return value ? null : false;
        }
    },
    {
        name: 'packLabel',
        storageKey: 'dsp_pack_label',
        parse: value => {
            if (value === null) return null;
            if (typeof value !== 'string') throw new Error('Libellé du paquet invalide');
            return value.trim().slice(0, 40) || null;
        }
    },
    {
        name: 'packImage',
        storageKey: 'dsp_pack_image',
        parse: value => {
            if (value === null) return null;
            if (!isImageUrl(value)) throw new Error('Image du paquet invalide');
            return value;
        }
    },
    {
        // Bruitages du pack opening, activés par défaut : seul « off » est stocké
        name: 'packSound',
        storageKey: PACK_SOUND_KEY,
        read: raw => raw !== 'off',
        write: value => (value ? 'on' : 'off'),
        parse: value => {
            if (value === null) return null;
            if (typeof value !== 'boolean') throw new Error('Réglage des bruitages du paquet invalide');
            return value ? null : false;
        }
    },
    {
        name: 'wheelSettings',
        storageKey: WHEEL_SETTINGS_KEY,
        read: raw => JSON.parse(raw),
        write: value => JSON.stringify(value),
        parse: parseWheelSettings
    },
    {
        // Image au centre de la roue (PC en data URL, ou photo Unsplash avec son auteur)
        name: 'wheelHubImage',
        storageKey: HUB_IMAGE_KEY,
        read: raw => JSON.parse(raw),
        write: value => JSON.stringify(value),
        parse: parseHubImage
    },
    {
        name: 'unsplashAccessKey',
        storageKey: UNSPLASH_KEY_STORAGE,
        parse: parseUnsplashKey
    },
    {
        name: 'music',
        storageKey: MUSIC_STORAGE_KEY,
        read: raw => JSON.parse(raw),
        write: value => JSON.stringify(value),
        parse: parseMusicSettings
    },
    {
        // Sons ajoutés par l'utilisateur, exportés en data URL
        name: 'customSounds',
        load: exportSounds,
        store: replaceSounds,
        parse: parseSounds
    }
];

function parseWheelSettings(value) {
    if (value === null) return null;
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Réglages de la roue invalides');
    // Seules les options connues, du bon type, sont gardées ; les autres prennent leur valeur par défaut
    const settings = {};
    Object.keys(WHEEL_DEFAULTS).forEach((key) => {
        if (typeof value[key] === typeof WHEEL_DEFAULTS[key]) settings[key] = value[key];
    });
    return settings;
}

function parseHubImage(value) {
    if (value === null) return null;
    // Une simple URL d'image est aussi acceptée
    if (typeof value === 'string') value = { src: value };
    if (!value || typeof value !== 'object' || !isImageUrl(value.src)) throw new Error('Image du centre de la roue invalide');
    const credit = value.credit;
    const validCredit = credit && typeof credit === 'object'
        && typeof credit.name === 'string' && credit.name.trim()
        && typeof credit.url === 'string' && /^https:\/\//i.test(credit.url);
    return {
        src: value.src,
        credit: validCredit ? { name: credit.name.trim().slice(0, 80), url: credit.url } : null
    };
}

function isImageUrl(value) {
    return typeof value === 'string' && /^(data:image\/|https?:\/\/)/i.test(value);
}

function parseParticipants(items) {
    if (!Array.isArray(items)) throw new Error('Aucune liste de participants trouvée');

    const participants = items
        .map((item, idx) => {
            // Un simple nom est aussi accepté
            if (typeof item === 'string') item = { name: item };
            if (!item || typeof item !== 'object') return null;
            const name = typeof item.name === 'string' && item.name.trim()
                ? item.name.trim()
                : `Participant ${idx + 1}`;
            const faceUrl = isImageUrl(item.faceUrl) ? item.faceUrl : null;
            // Attaques de la carte du pack opening (absentes des fichiers plus anciens)
            const attacks = cleanAttacks(item.attacks);
            // Pays où il atterrit dans le tour du monde (absent : au hasard)
            const country = cleanCountry(item.country);
            return { name, faceUrl, display: item.display !== false, ...(attacks && { attacks }), ...(country && { country }) };
        })
        .filter(Boolean);

    if (participants.length === 0) throw new Error('La liste de participants est vide');
    return participants;
}

async function readSetting(setting) {
    if (setting.load) {
        try {
            return await setting.load();
        } catch (error) {
            console.warn(`Paramètre ${setting.name} illisible :`, error);
            return null;
        }
    }
    try {
        const raw = localStorage.getItem(setting.storageKey);
        if (raw === null) return null;
        return setting.read ? setting.read(raw) : raw;
    } catch (_) {
        return null;
    }
}

export async function exportSettings() {
    const settings = {};
    for (const setting of SETTINGS) {
        settings[setting.name] = await readSetting(setting);
    }

    const data = {
        app: APP_ID,
        version: EXPORT_VERSION,
        exportedAt: new Date().toISOString(),
        settings
    };

    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    // Le lien est cliqué dans la fenêtre du panneau, qui peut être détachée
    const doc = panelWindow().document;
    const link = doc.createElement('a');
    link.href = url;
    link.download = `daily-scrum-picker-${new Date().toISOString().slice(0, 10)}.json`;
    doc.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}

// Renvoie { nom: valeur } pour les paramètres présents dans le fichier.
// Un paramètre absent du fichier n'est pas modifié à l'import.
function parseImport(data) {
    // Anciens formats : tableau de participants, ou { participants: [...] } (version 1)
    if (Array.isArray(data)) return { participants: parseParticipants(data) };
    if (!data || typeof data !== 'object') throw new Error('Fichier vide');
    const source = data.settings && typeof data.settings === 'object' ? data.settings : data;

    const values = {};
    SETTINGS.forEach(setting => {
        if (Object.prototype.hasOwnProperty.call(source, setting.name)) {
            values[setting.name] = setting.parse(source[setting.name]);
        }
    });
    if (Object.keys(values).length === 0) throw new Error('Aucun paramètre reconnu');
    return values;
}

async function writeSettings(values) {
    // En cas d'échec (stockage plein), on remet les valeurs précédentes du localStorage
    const local = SETTINGS.filter(setting => setting.storageKey);
    const previous = local.map(setting => [setting.storageKey, localStorage.getItem(setting.storageKey)]);
    try {
        // Les paramètres stockés ailleurs d'abord : ce sont les plus susceptibles d'échouer
        for (const setting of SETTINGS) {
            if (setting.store && setting.name in values) await setting.store(values[setting.name]);
        }
        local.forEach(setting => {
            if (!(setting.name in values)) return;
            const value = values[setting.name];
            if (value === null) localStorage.removeItem(setting.storageKey);
            else localStorage.setItem(setting.storageKey, setting.write ? setting.write(value) : value);
        });
    } catch (error) {
        previous.forEach(([key, raw]) => {
            try {
                if (raw === null) localStorage.removeItem(key);
                else localStorage.setItem(key, raw);
            } catch (_) {}
        });
        throw error;
    }
}

export async function importSettings(file) {
    let values;
    try {
        values = parseImport(JSON.parse(await file.text()));
    } catch (error) {
        console.error("Erreur lors de l'import de la configuration :", error);
        panelWindow().alert(`Fichier invalide : impossible d'importer la configuration.\n${error.message}`);
        return;
    }

    if (!panelWindow().confirm('Importer cette configuration ? Les réglages actuels seront remplacés et la page rechargée.')) {
        return;
    }

    try {
        await writeSettings(values);
    } catch (error) {
        console.error("Erreur lors de l'enregistrement de la configuration :", error);
        panelWindow().alert("Impossible d'enregistrer la configuration importée (stockage du navigateur plein ?).");
        return;
    }

    // Recharger applique tous les réglages comme au démarrage
    window.location.reload();
}

export function setupSettingsTransfer() {
    const importInput = document.getElementById('import-settings-input');
    document.getElementById('export-settings').addEventListener('click', () => {
        exportSettings().catch((error) => {
            console.error("Erreur lors de l'export de la configuration :", error);
            panelWindow().alert("Impossible d'exporter la configuration.");
        });
    });
    document.getElementById('import-settings').addEventListener('click', () => importInput.click());
    importInput.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        // Réinitialiser pour pouvoir réimporter le même fichier
        e.target.value = '';
        if (file) importSettings(file);
    });
}

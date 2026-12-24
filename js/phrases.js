// Listes de phrases modifiables par l'utilisateur (chevaux, chat…) : validation et sauvegarde.
// Une collection : { moment: [phrases] }. Seuls les moments modifiés sont stockés (JSON) ; l'éditeur
// du panneau de configuration est dans phrasesEditor.js.

export const PHRASE_MAX_LENGTH = 90;
export const PHRASE_MAX_COUNT = 60;      // par moment

// Valide des phrases importées : null si ce sont toutes celles d'origine, erreur (« `label` invalides »)
// si elles sont invalides. Les moments inconnus sont ignorés.
export function parsePhrases(value, defaults, label) {
    if (value === null) return null;
    if (typeof value !== 'object' || Array.isArray(value)) throw new Error(`${label} invalides`);
    const changed = {};
    Object.keys(defaults).forEach((mood) => {
        const list = value[mood];
        if (list === undefined) return;
        if (!Array.isArray(list) || list.some(phrase => typeof phrase !== 'string')) throw new Error(`${label} invalides`);
        const clean = list.map(phrase => phrase.trim().slice(0, PHRASE_MAX_LENGTH)).filter(Boolean).slice(0, PHRASE_MAX_COUNT);
        if (JSON.stringify(clean) !== JSON.stringify(defaults[mood])) changed[mood] = clean;
    });
    return Object.keys(changed).length ? changed : null;
}

// Toutes les listes : celles de l'utilisateur, ou celles d'origine
export function loadPhrases(key, defaults) {
    let changed = null;
    try {
        const raw = localStorage.getItem(key);
        if (raw !== null) changed = parsePhrases(JSON.parse(raw), defaults, 'Phrases');
    } catch (_) {
        // Valeur illisible : phrases d'origine
    }
    return Object.fromEntries(Object.keys(defaults).map(mood => [mood, [...(changed?.[mood] ?? defaults[mood])]]));
}

export function savePhrases(key, phrases, defaults) {
    try {
        const changed = parsePhrases(phrases, defaults, 'Phrases');
        if (changed) localStorage.setItem(key, JSON.stringify(changed));
        else localStorage.removeItem(key);
    } catch (error) {
        console.warn('Impossible de sauvegarder les phrases :', error);
    }
}

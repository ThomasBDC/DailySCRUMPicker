// Ce qui se dit dans Le chat sur la table, selon le moment : phrases d'origine, modifiables dans le
// panneau de configuration (phrasesEditor.js).
// « {nom} » est remplacé par le nom écrit sur la tasse devant laquelle se trouve le chat.

// Moments, dans l'ordre du menu
export const CAT_MOODS = {
    look: 'Il renifle une tasse',
    tap: 'Il tapote une tasse',
    stare: 'Il vous fixe avant de pousser',
    fake: 'Il change d’avis',
    fall: 'La tasse est cassée',
    nap: 'Il se couche',
    sleepy: 'Dérangé pendant sa sieste',
    awake: 'Réveillé en sursaut',
    calls: 'Vous l’appelez pour le réveiller',
    loud: 'Vous l’appelez, dernier essai',
    slogan: 'Sous le nom de l’élu'
};

export const CAT_PHRASES = {
    look: [
        'Mmh…',
        'Celle-ci ?',
        'Trop tiède.',
        'Du déca ? Non.',
        'Pas mûre.',
        'Je la garde pour demain.',
        'Mouais.',
        'Bien trop facile.',
        '{nom} ? Connais pas.'
    ],
    tap: [
        'Tic. Tic.',
        'Ça bouge, ça ?',
        'Solide…',
        'Intéressant.',
        'Et si…',
        '{nom} y tient beaucoup ?'
    ],
    stare: ['…'],
    fake: [
        'Non, finalement.',
        'Je rigole.',
        'Tu y as cru, hein ?',
        'Quoi ? Je fais rien.',
        'Flemme.',
        'C’était un test.',
        'De rien, {nom}.'
    ],
    fall: [
        'Oups.',
        'Elle est tombée toute seule.',
        'Elle m’avait mal regardé.',
        'La gravité. Fascinant.',
        'C’était déjà cassé.',
        'Suivante.',
        '{nom} n’avait qu’à la tenir.'
    ],
    nap: ['Je m’allonge deux secondes…'],
    sleepy: [
        'Mrrr… 5 minutes…',
        'Zzz… thon… zzz…',
        'Laisse-moi, je suis en réunion…'
    ],
    awake: [
        'Hein ?! Quoi ?!',
        'Je dormais pas !',
        'J’en étais où, moi…'
    ],
    calls: ['Psst !', 'Minou ?', 'Hé ho !'],
    loud: ['DEBOUT !'],
    slogan: [
        'La parole est à vous, le temps de sortir la balayette',
        'Le chat décline toute responsabilité',
        'Un café renversé, un daily commencé',
        'Aucun remords détecté',
        'C’était pourtant votre tasse préférée',
        'La serpillière est dans le placard'
    ]
};

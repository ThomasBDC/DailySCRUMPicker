// Mode Express, pour les jours pressés : tous les tirages durent peu de temps et se passent sans raté.
// Il s'active depuis la barre de réglages rapides (quickBar.js). Il ne touche pas aux réglages du
// panneau (ils reviennent tels quels quand on le coupe) et n'est pas sauvegardé : la page se rouvre
// toujours en mode normal.

// Durée d'un tirage (s), sauf si celle du mode est déjà plus courte
export const EXPRESS_TIME = 2;
// Modes sans réglage de durée (parade d'identification) : leurs animations sont accélérées d'autant
export const EXPRESS_PACE = 0.5;

let active = false;

export const isExpress = () => active;

// Émet « expressChanged » sur window
export function setExpress(on) {
    if (on === active) return;
    active = on;
    window.dispatchEvent(new CustomEvent('expressChanged'));
}

// Durée du tirage (s) à utiliser à la place de celle qui est réglée
export const drawTime = seconds => (active ? Math.min(seconds, EXPRESS_TIME) : seconds);

// Ce que disent les chevaux de La course à élimination, selon le moment : phrases d'origine,
// modifiables dans le panneau de configuration (horsePhrasesEditor.js).
// « {nom} » est remplacé par le nom du cavalier.

// Moments, dans l'ordre du menu
export const MOODS = {
    start: 'Au départ',
    race: 'Pendant la course',
    lead: 'En tête',
    last: 'En dernière position',
    solo: 'Seul en piste',
    win: 'Sur la photo du vainqueur',
    fall: 'Après la chute du dernier',
    back: 'En repartant'
};

export const PHRASES = {
    // Sur la ligne de départ
    start: [
        'T’es trop lourd !',
        'Encore celui-là… c’est sûr, on va pas gagner',
        'Mon mal au dos revient…',
        'On m’avait promis une carotte',
        'J’ai pas signé pour ça',
        '{nom}, t’as pris combien de croissants ?',
        'On est obligés de courir tous les matins ?',
        'Je préfère le télétravail',
        'Quelqu’un a vu mes fers ?',
        'Je suis pas du matin',
        'Ça pourrait être un mail, cette course',
        'Attends, j’ai pas fini mon foin',
        'Doucement avec les étriers…'
    ],
    // En pleine course
    race: [
        'T’es trop lourd !',
        'Mon mal au dos revient…',
        'Arrête de tirer sur les rênes !',
        'J’ai un point de côté',
        'C’est encore loin ?',
        'Ça compte dans la vélocité ?',
        'Je demande une pause café',
        'Mes genoux ! Mes quatre genoux !',
        'Qui a estimé ce ticket ?',
        'J’ai marché dans un truc…',
        'Tagada, tagada… pff',
        '{nom}, rentre le ventre !',
        'Pousse-toi, j’ai une démo !',
        'Je cours en mode dégradé',
        'Poussez pas derrière !',
        'C’est pas dans mon périmètre',
        'Aïe, la crinière !',
        'Et toi, tu fais quoi à part tenir les rênes ?'
    ],
    lead: [
        'Je suis premier ?! Oh non…',
        'Mince, je vais trop vite',
        'C’est moi le pur-sang ici',
        'Quelqu’un peut me doubler, s’il vous plaît ?',
        'Prépare ton discours, {nom} !',
        'Admirez cette croupe'
    ],
    last: [
        'Encore celui-là… c’est sûr, on va pas gagner',
        'Partez devant, je vous rejoins',
        'Je me réserve pour le prochain sprint',
        'On a dit « agile », pas « rapide »',
        'C’est la faute de {nom}',
        'Je profite du paysage',
        'Un poney me double, là…'
    ],
    // Le dernier participant court seul
    solo: [
        'Je cours contre qui, au juste ?',
        'Je crois qu’on va gagner, {nom}',
        'Même tout seul, je suis fatigué',
        'Pas de pression…',
        'Mon mal au dos revient…'
    ],
    // Retour vers la ligne de départ
    back: [
        'Quoi, encore une course ?!',
        'On y était presque !',
        'C’était un tour de chauffe',
        'Je demande la VAR',
        'Mon mal au dos revient…',
        'Il a triché, il a quatre jambes !',
        'Tu vois, {nom}, t’es trop lourd'
    ],
    win: [
        'Descends maintenant, t’es trop lourd !',
        'À toi de parler, moi je broute',
        'Et ma carotte ?',
        'J’ai fait tout le boulot',
        'Mon ostéo va être content…',
        'Fais court, j’ai foin à midi',
        'Alors, qui c’est qu’on allait pas gagner ?'
    ],
    // Le dernier cheval s'est étalé sur la ligne
    fall: [
        'Je l’avais dit : trop lourd !',
        'Mon dos… cette fois, c’est fini',
        'Personne n’a filmé, j’espère ?',
        'C’est {nom} qui a freiné !',
        'Je fais juste une petite sieste',
        'On avait dit : pas de mise en prod le matin',
        'Et là, on a gagné ou pas ?'
    ]
};

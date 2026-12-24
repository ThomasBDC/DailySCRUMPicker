---
name: add-game-mode
description: Ajoute un nouveau mode de jeu (un nouvel écran de tirage au sort) à DailySCRUMPicker. À utiliser dès que l'utilisateur demande un nouveau mode, une nouvelle animation de tirage ou un nouvel écran de sélection (ex. « ajoute un mode machine à sous », « un mode course de chevaux »).
---

# Ajouter un mode de jeu

Un mode de jeu est une classe `XxxPicker` autonome (DOM + CSS, ou canvas) branchée dans `Game` (`js/main.js`). Les modes de référence les plus récents et les plus propres sont **`js/lineup.js`** (Parade d'identification) et **`js/rubik.js`** (Rubik's cube) : lis l'un des deux en entier avant d'écrire le nouveau, et calque la structure. Pour voir d'un coup tout ce qu'un ajout de mode touche : `git show eb7108b --stat` puis `git show eb7108b -- index.html js/main.js js/music.js js/settings.js` (ce commit est antérieur à la barre de réglages rapides : voir le point 5 du §4, obligatoire).

Dans ce qui suit, `xxx` est l'identifiant du mode (minuscules, sans espace, ex. `lineup`) et `XxxPicker` le nom de la classe.

## 1. Questions à poser (et seulement celles-là)

Ne demande que ce qui est propre au nouveau mode :

- le concept visuel : décor, comment les participants sont représentés, comment l'élu est désigné puis révélé ;
- les réglages propres au mode qu'il faut proposer (durée, nombre, décor…), s'il y en a ;
- l'icône (un emoji) et le texte de la carte du mode, si l'utilisateur a une préférence.

**Ne pose aucune question sur la logique de tour** : elle est identique dans tous les modes (voir §3). **Ni sur la barre de réglages rapides** : le nouveau mode y a toujours ses pastilles (§4, point 5). Pour tout le reste, choisis la valeur par défaut évidente et dis-le.

## 2. Fichiers à créer

| Fichier | Contenu |
|---|---|
| `js/xxx.js` | `export class XxxPicker` (contrat au §3) |
| `js/xxxSettings.js` | clés `localStorage` + `load…` / `save…` / `parse…` des réglages du mode (modèle : `js/lineupSettings.js`) |
| `styles/xxx.css` | styles du mode, toutes les classes préfixées (ex. `.xxx-picker`, `.xx-…`) pour ne pas déborder sur les autres modes |

Des fichiers annexes sont possibles si le mode est gros (ex. `rubikMoves.js`, `faceCrop.js`, `taptaupSounds.js`).

## 3. Contrat de la classe `XxxPicker`

```js
export class XxxPicker {
    constructor(container, audioManager = null) // container = document.body
    setParticipants(participants)               // appelé à chaque changement de la liste
    show()
    hide()                                      // appelle reset() puis masque
    reset()                                     // bouton « relancer » / changement de mode
    dispose()                                   // retire DOM et écouteurs
}
```

Logique commune à **tous** les modes (à recopier depuis `lineup.js`, pas à réinventer) :

- **Participants à tirer** : `participants.filter(p => p.display !== false)`. Un participant déjà passé ou absent a `display === false`. Identifier un participant par `p.id || p.name`.
- **Déclenchement** : clic gauche sur l'écran du mode, ou Espace / Entrée au clavier. Ignorer le clavier si le mode est masqué, si la cible est un `input/textarea/select/button`, ou si le panneau de configuration est ouvert (`document.getElementById('setup-form')?.classList.contains('active')`).
- **Tirage** : choisir l'élu au hasard parmi les participants restants, puis l'animer.
- **Révélation** : appeler `announcePick(chosen.id)` (de `js/participants.js`) au moment où l'élu est révélé. Le gestionnaire le marque comme passé et renvoie la liste mise à jour via `setParticipants`.
- **Après la révélation** : un clic retire l'élu de l'écran, puis on passe au suivant.
- **Fin de tour** : quand plus personne ne reste, afficher « Tout le monde est passé ! » ; le clic suivant appelle `announceRoundReset()`, qui remet tout le monde dans la liste.
- **Liste vide** : afficher un message invitant à ajouter des participants.
- **Changements pendant un tirage** : si l'élu n'est plus dans la liste reçue (supprimé, marqué absent), annuler le tirage et revenir au repos. Voir `setParticipants` dans `lineup.js` pour les cas à gérer selon l'état.
- **Annulation propre** : un compteur `this.run` incrémenté à chaque annulation, des minuteries regroupées (`later` / `wait` / `clearTimers`) pour que `reset()` et `hide()` stoppent net toute animation en cours.
- **Machine à états** explicite (`empty | idle | searching | reveal | done`…), et une méthode `refresh()` qui met à jour l'indication en bas d'écran (« N participants à passer · Cliquez pour lancer », « Cliquez pour continuer », « Cliquez pour un nouveau tour ») et le curseur cliquable.
- **Musiques** (onglet Musiques) : `this.audio?.playSelectionMusic('xxx')` au début du suspense si le mode en a un, `this.audio?.playPickSound('xxx')` à la révélation, `stopSelectionMusic()` / `stopPickSound()` à l'annulation et quand on passe au suivant.
- **Bruitages propres au mode** (facultatif) : synthétisés en Web Audio, désactivables par un réglage, et coupés quand `audioManager.isMuted`.
- **Ratés** (facultatif : objet coincé, prise lâchée, hésitation…) : toujours limités par partie avec `MishapQuota` (`js/mishaps.js`) : `roll()` tire au sort s'il y a un raté pendant ce tirage (rare, et jamais au-delà du maximum), `record()` quand il a lieu, `bindInput()` pour le curseur du maximum (2 par défaut) à côté de l'interrupteur qui les désactive. Modèle : `jamQuota` dans `vending.js`.
- **Durée du tirage** : toujours passer la durée réglée par `drawTime()` (`js/express.js`) au moment du tirage, pour que le mode Express la raccourcisse. Sans durée réglable, accélérer les animations avec `EXPRESS_PACE` (modèle : `pace` dans `lineup.js`).
- **Réglages** : les champs du panneau sont lus avec `panelElement(id)` (de `js/configWindow.js`), jamais `document.getElementById`, car le panneau peut être ouvert dans une autre fenêtre.
- Tous les textes visibles sont en **français**.

## 4. Branchements dans le code existant

1. **`index.html`**
   - `<link rel="stylesheet" href="styles/xxx.css">` avant `styles/music.css` ;
   - une carte de mode dans la liste `name="picker-type"` (après la dernière) :
     ```html
     <label class="mode-card">
         <input type="radio" name="picker-type" value="xxx">
         <span class="mode-icon">🎲</span>
         <span class="mode-text"><strong>Nom du mode</strong><small>Une phrase qui décrit le tirage</small></span>
     </label>
     ```
   - un bloc `<div id="xxx-settings" class="wheel-settings" hidden>` avec un `<h3 class="section-title">`, les réglages du mode (`setting-range`, `switch-row`…), et au moins l'interrupteur Musiques `<input type="checkbox" class="switch" data-music-mode="xxx">` si le mode joue des musiques. Recopier le bloc `lineup-settings`.

2. **`js/main.js`** : chercher chaque occurrence de `lineup` et ajouter l'équivalent pour `xxx` :
   - l'import de `XxxPicker` et `this.xxx = null` dans le constructeur ;
   - la création au démarrage si `this.currentPicker === 'xxx'` (masquer le canvas 3D) ;
   - le relais de `participantsUpdated` vers `this.xxx.setParticipants` ;
   - dans le changement de mode : `this.xxx.hide()` quand on quitte le mode, et la branche `type === 'xxx'` (masquer scène 3D et roue, créer ou `show()`, puis `setParticipants`) ;
   - l'affichage du bloc `xxx-settings` seulement quand le mode est actif ;
   - les branches de `createPersons`, du reset (`this.xxx.reset()`) et de la mise à jour des participants ;
   - si le mode a un état de repos qui n'est pas dans `RESTING_STATES`, l'y ajouter ; si le tirage suivant part tout seul quand on renvoie l'élu, ajouter le mode à `CHAINED_MODES` (sinon la barre de réglages rapides ne revient jamais en cours de partie).

3. **`js/music.js`** (si le mode joue des musiques) : ajouter `'xxx'` à `MUSIC_MODES` et `xxx: true` à `MUSIC_DEFAULTS.enabled`.

4. **`js/settings.js`** (règle obligatoire du `CLAUDE.md`) :
   - ajouter `'xxx'` à `PICKER_TYPES` (sinon le mode n'est ni relu au démarrage ni importable) ;
   - importer les clés et `parse…` de `js/xxxSettings.js` ;
   - ajouter une entrée dans `SETTINGS` pour **chaque** réglage sauvegardé du mode (`name` préfixé par `xxx`, `storageKey`, `read` / `write` si ce n'est pas une chaîne, `parse`). Modèles : `lineupRowSize` (nombre borné) et `lineupSound` (booléen activé par défaut, seul « off » est stocké).

5. **`js/quickBar.js`** (règle obligatoire du `CLAUDE.md`) : la barre de réglages affichée à l'écran entre deux tirages. Sans cette étape, le mode n'y a que le choix du jeu et Express.
   - ajouter l'entrée `xxx` à `CHIPS`, avec les 3 à 6 réglages qu'on change le plus souvent (durée, ambiance, ratés, musiques, bruitages). Chaque pastille pilote un champ du panneau (`field`) : rien de plus à sauvegarder. Modèle : l'entrée `cat` ;
   - donner un `help` à chaque durée et à chaque liste : ce que le réglage change, affiché dans l'infobulle. Un interrupteur reprend sinon sa description du panneau ;
   - mettre `mishap: true` sur l'interrupteur des ratés, que le mode Express coupe ;
   - si Express fait autre chose que raccourcir la durée, l'expliquer dans `EXPRESS_HELP` ;
   - ajouter la classe de l'indication du bas (`.xx-hint`) à la règle « Place laissée par les modes » de `styles/quickbar.css` ;
   - facultatif : un élément du décor peut servir de raccourci avec `decorSpot()` (modèle : la fenêtre dans `catWall.js`). En garder peu, car un clic ailleurs lance le tirage.

## 5. Vérifications avant de terminer

Ouvrir le mode dans un navigateur et contrôler :

- un tour complet, du premier tirage à « Tout le monde est passé ! », puis un nouveau tour ;
- la barre de réglages rapides : toutes les pastilles sont là, chaque infobulle explique son réglage, et un changement se voit aussi dans le panneau (et inversement) ;
- la barre disparaît dès le clic qui lance le tirage, et revient avant le suivant (au repos, ou pendant que l'élu est affiché si les tirages s'enchaînent) ;
- la barre ne cache ni l'élu, ni son nom, ni l'indication du bas, y compris sur un écran étroit ;
- le mode Express : tirage de 2 s au plus, sans raté, et les réglages d'origine reviennent quand on le coupe ;
- un export puis un import restaurent les réglages du mode.

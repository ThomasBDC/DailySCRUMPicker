# DailySCRUMPicker

Application web statique (HTML/CSS/JS en modules ES, sans build) qui tire au sort l'ordre de passage du daily scrum. Point d'entrée : `index.html` → `js/main.js`.

## Règle obligatoire : paramètres et export/import

Toute la configuration est exportable dans un fichier JSON et réimportable (boutons « Exporter » / « Importer » du panneau de configuration). La liste des paramètres concernés est le tableau `SETTINGS` de `js/settings.js`.

**Dès que tu ajoutes (ou renommes, ou supprimes) un paramètre sauvegardé** — participants, mode de jeu, réglage de la roue, du pack opening, d'un nouveau mode, etc., c'est-à-dire toute valeur écrite dans le `localStorage` (ou ailleurs) pour être conservée entre deux visites — **tu dois mettre à jour `SETTINGS` dans `js/settings.js` dans la même modification** :

- `name` : nom lisible dans le fichier exporté ;
- `storageKey` : la clé `localStorage` utilisée par le code qui lit/écrit le réglage (garder les deux identiques) ;
- `read` / `write` si la valeur n'est pas une simple chaîne (ex. JSON) ;
- `parse` : valide la valeur importée, renvoie `null` pour revenir à la valeur par défaut, lève une erreur si elle est invalide.
- si la valeur n'est pas dans le `localStorage` (ex. les sons personnels, dans IndexedDB via `js/soundStore.js`) : remplacer `storageKey` par `load()` / `store(value)` asynchrones.

L'import écrit les valeurs dans le `localStorage` puis recharge la page : le réglage doit donc être relu au démarrage. Un paramètre absent d'un fichier importé (fichier plus ancien) n'est pas modifié. Si le format d'un paramètre change, garder la compatibilité avec les anciens fichiers dans `parse`.

Avant de terminer, vérifier qu'un export puis un import restaurent bien le nouveau paramètre.

## Règle obligatoire : barre de réglages rapides à l'écran

Entre deux tirages, une barre en bas de l'écran (`js/quickBar.js`, `styles/quickbar.css`) permet de régler la partie en quelques clics, sans ouvrir le panneau de configuration. Ses pastilles sont décrites, mode par mode, dans le tableau `CHIPS` de `js/quickBar.js`.

**Dès que tu ajoutes, renommes, supprimes ou modifies un réglage d'un mode de jeu, ou un mode de jeu, tu dois mettre à jour la barre dans la même modification** :

- **`CHIPS`** : ajouter la pastille si le réglage se change d'une partie à l'autre (durée, ambiance, ratés, musiques, bruitages…). Les réglages longs (textes, listes de phrases, images) restent dans le panneau. Viser 3 à 6 pastilles par mode. Si tu n'ajoutes pas un réglage à la barre, dis-le à l'utilisateur et explique pourquoi.
- **`field`** : le sélecteur du champ du panneau que la pastille pilote. Si l'`id` ou les valeurs du champ changent, mettre à jour `field` et `icons` : une pastille dont le champ est introuvable disparaît sans erreur.
- **Infobulle** : toujours expliquer ce que le réglage change, avec `help` (obligatoire pour une durée ou une liste ; un interrupteur reprend sinon son `<small>` du panneau).
- **Mode Express** (`js/express.js`) : la durée d'un tirage passe par `drawTime()`, et un raté par `MishapQuota` avec `mishap: true` sur sa pastille.
- **Verrouillage** : la barre doit disparaître pendant le tirage et revenir avant le suivant. Si les états d'un mode changent, vérifier `RESTING_STATES` et `CHAINED_MODES` dans `js/main.js`.
- **Place à l'écran** : la barre ne doit rien cacher d'important, et l'indication en bas de l'écran doit rester lisible au-dessus d'elle (dernière partie de `styles/quickbar.css`).

La barre ne sauvegarde rien elle-même : elle modifie les champs du panneau. Un nouveau réglage doit donc exister d'abord dans le panneau, et dans `SETTINGS`.

Avant de terminer, vérifier à l'écran que la pastille et le panneau restent synchronisés dans les deux sens, que l'infobulle est juste, et que la barre disparaît puis revient.

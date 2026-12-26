// Barre de réglages rapides, en bas de l'écran : l'essentiel des réglages du mode en cours, sans ouvrir
// le panneau de configuration. C'est une télécommande : chaque pastille pilote le champ correspondant du
// panneau, qui reste seul à appliquer et à sauvegarder le réglage (rien à ajouter à SETTINGS ici).
// Elle disparaît pendant chaque tirage (voir Game.isResting dans main.js). Au repos, <body> porte la
// classe « is-tunable », qui rend aussi cliquables les éléments du décor (decorSpot).

import { panelElement } from './configWindow.js';
import { formatSeconds } from './ovniSettings.js';
import { drawTime, isExpress, setExpress, EXPRESS_TIME } from './express.js';

const DURATION = (id, help) => ({ kind: 'range', field: `#${id}`, icon: '⏱️', name: 'Durée', help, format: formatSeconds, duration: true });
const MUSIC = mode => ({ kind: 'switch', field: `[data-music-mode="${mode}"]`, icon: '🎵', name: 'Musiques', compact: true });
const SOUND = field => ({ kind: 'switch', field, icon: '🔔', name: 'Bruitages', compact: true });

// Pastilles de chaque mode. `field` : le champ du panneau ; `icons` : icône de chaque valeur d'une liste ;
// `mishap` : raté, coupé par le mode Express ; `compact` : l'icône seule ; `help` : ce que le réglage change,
// dans l'infobulle (pour un interrupteur, c'est par défaut la description affichée dans le panneau).
const CHIPS = {
    '3d': [
        DURATION('ovni-search-duration', "Temps de course avant que l'OVNI choisisse quelqu'un."),
        { kind: 'select', field: '#ovni-decor', name: 'Décor', help: 'Le terrain : plateforme colorée façon Fall Guys, ou nuit sobre.', icons: { fallguys: '🍬', night: '🌙' } },
        MUSIC('3d')
    ],
    wheel: [
        DURATION('wheel-duration', "Temps que met la roue à s'arrêter."),
        { kind: 'select', field: '[data-setting="palette"]', icon: '🎨', name: 'Couleurs', help: 'La palette des parts de la roue.' },
        { kind: 'select', field: '[data-setting="pointer"]', name: 'Pointeur', help: "L'endroit où la flèche désigne l'élu.", icons: { right: '👈', top: '👇' } },
        { kind: 'switch', field: '[data-setting="confetti"]', icon: '🎉', name: 'Confettis', compact: true },
        MUSIC('wheel'),
        SOUND('[data-setting="sound"]')
    ],
    taptaup: [DURATION('taptaup-duration', "Temps de jeu avant le coup de marteau qui désigne l'élu."), MUSIC('taptaup'), SOUND('#taptaup-sound-input')],
    pack: [SOUND('#pack-sound-input')],
    rubik: [DURATION('rubik-duration', "Temps que met le cube à reconstituer la face de l'élu."), MUSIC('rubik'), SOUND('#rubik-sound-input')],
    lineup: [
        { kind: 'range', field: '#lineup-row-size', icon: '👥', name: 'Suspects par rang', help: 'Nombre maximum de personnes côte à côte ; les autres forment un autre rang.', format: n => `${n} par rang` },
        MUSIC('lineup'),
        SOUND('#lineup-sound-input')
    ],
    claw: [
        DURATION('claw-duration', "Du départ de la pince au moment où elle lâche l'élu chez les gagnants."),
        { kind: 'switch', field: '#claw-tricks-input', icon: '🙈', name: 'Fausses prises', mishap: true },
        MUSIC('claw'),
        SOUND('#claw-sound-input')
    ],
    bowling: [DURATION('bowling-duration', "Du lancer de la boule à la dernière quille debout. Plus c'est long, plus il y a de suspense."), MUSIC('bowling'), SOUND('#bowling-sound-input')],
    vending: [
        DURATION('vending-duration', "De la pièce à la chute de la canette, sans compter les secousses si elle se coince."),
        { kind: 'switch', field: '#vending-jams-input', icon: '🥫', name: 'Canettes coincées', mishap: true, help: 'De temps en temps, la canette reste bloquée et il faut secouer la machine.' },
        MUSIC('vending'),
        SOUND('#vending-sound-input')
    ],
    rocket: [
        DURATION('rocket-duration', "Du clic à la panne de la dernière fusée, compte à rebours compris."),
        { kind: 'switch', field: '#rocket-countdown-input', icon: '🔢', name: 'Compte à rebours', help: 'Un décompte avant le décollage. Sans lui, les fusées partent dès le clic.' },
        MUSIC('rocket'),
        SOUND('#rocket-sound-input')
    ],
    horse: [
        DURATION('horse-duration', "Du clic à l'arrivée du premier cheval."),
        { kind: 'switch', field: '#horse-talk-input', icon: '💬', name: 'Chevaux bavards' },
        MUSIC('horse'),
        SOUND('#horse-sound-input')
    ],
    cat: [
        DURATION('cat-duration', "Du clic à la chute de la tasse, sans compter les siestes du chat."),
        {
            kind: 'select', field: '#cat-weather', name: 'Météo', help: 'Le temps qu\'il fait derrière la fenêtre.',
            icons: { sun: '☀️', clouds: '☁️', rain: '🌧️', storm: '⛈️', snow: '❄️', fog: '🌫️', night: '🌙' }
        },
        { kind: 'switch', field: '#cat-tricks-input', icon: '😼', name: 'Caprices', mishap: true, help: "Il fait parfois semblant de pousser une tasse, ou s'endort en plein tirage." },
        MUSIC('cat'),
        SOUND('#cat-sound-input')
    ],
    plane: [
        DURATION('plane-duration', "Du clic à l'atterrissage de l'élu devant le monument du pays."),
        MUSIC('plane'),
        SOUND('#plane-sound-input')
    ]
};

// Ce que fait le mode Express, quand ce n'est pas raccourcir la durée du tirage
const EXPRESS_HELP = {
    pack: "L'ordre de passage s'affiche d'un coup, sans retourner les cartes une à une.",
    lineup: 'Les animations vont deux fois plus vite.'
};

const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
};

const panel = () => panelElement('setup-form');

// Change un champ du panneau comme si on l'avait fait à la main : son code l'applique et le sauvegarde
export function setField(field, value) {
    if (!field) return;
    if (field.type === 'checkbox' || field.type === 'radio') field.checked = value;
    else field.value = String(value);
    ['input', 'change'].forEach(type => field.dispatchEvent(new Event(type, { bubbles: true })));
}

// Passe une liste à sa valeur suivante, en boucle
export function nextOption(select) {
    if (!select?.options.length) return;
    setField(select, select.options[(select.selectedIndex + 1) % select.options.length].value);
}

const isTunable = () => document.body.classList.contains('is-tunable');

// ---------- Infobulle ----------

const TIP_TOP_MIN = 110; // px

let tip = null;
let tipTarget = null;   // élément dont l'infobulle est affichée

// `content` : un texte, ou { title, help, action } (le réglage, ce qu'il change, ce que fait le clic)
function showTip(target, content) {
    if (!tip) {
        tip = el('div', 'quick-tip');
        document.body.appendChild(tip);
    }
    if (typeof content === 'string') {
        tip.replaceChildren(content);
    } else {
        const { title, help, action } = content;
        tip.replaceChildren(...[el('strong', '', title), help && el('span', '', help), action && el('small', '', action)].filter(Boolean));
    }
    tip.classList.toggle('is-rich', typeof content !== 'string');
    tipTarget = target;
    tip.classList.add('visible');
    const box = target.getBoundingClientRect();
    const half = tip.offsetWidth / 2 + 8;
    const height = tip.offsetHeight;
    tip.style.left = `${Math.min(window.innerWidth - half, Math.max(half, box.left + box.width / 2))}px`;
    // Au-dessus de l'élément. S'il est en haut de l'écran : en dessous pour un bouton, dedans pour le décor.
    let bottom = box.top - 8;
    if (box.top < TIP_TOP_MIN) bottom = typeof content === 'string' ? box.top + height + 14 : box.bottom + height + 10;
    tip.style.top = `${Math.max(height + 8, bottom)}px`;
}

function hideTip() {
    tip?.classList.remove('visible');
    tipTarget = null;
}

// Infobulle d'un bouton de la barre, au survol et au clavier. `content()` est relu à chaque affichage ;
// null : pas d'infobulle.
function attachTip(node, content) {
    const show = () => {
        const current = content();
        if (current) showTip(node, current);
    };
    node.addEventListener('pointerenter', show);
    node.addEventListener('pointerleave', hideTip);
    node.addEventListener('focus', () => { if (node.matches(':focus-visible')) show(); });
    node.addEventListener('blur', hideTip);
}

// ---------- Éléments du décor cliquables ----------

// Un clic sur `target` règle quelque chose au lieu de lancer le tirage, tant que la barre est là.
// `text()` : l'infobulle ; `action()` : le réglage à changer.
export function decorSpot(target, { text, action }) {
    target.classList.add('quick-spot');
    const enter = () => { if (isTunable()) showTip(target, text()); };
    target.addEventListener('pointerenter', enter);
    target.addEventListener('pointerleave', hideTip);
    target.addEventListener('click', (e) => {
        if (!isTunable()) return;
        e.stopPropagation();
        action();
        // L'élément a pu disparaître (photo remplacée)
        if (target.isConnected) enter();
        else hideTip();
    });
}

// ---------- Barre ----------

export class QuickBar {
    // isRoundActive() : des participants sont déjà passés (changer de mode recommence la partie)
    constructor({ isRoundActive }) {
        this.isRoundActive = isRoundActive;
        this.mode = null;
        this.chips = [];        // { spec, node } des pastilles du mode en cours
        this.menuOwner = null;  // pastille dont le menu est ouvert
        this.tips = new WeakMap(); // pastille → contenu de son infobulle

        this.root = el('div', 'quick-bar');
        this.root.setAttribute('role', 'toolbar');
        this.root.setAttribute('aria-label', 'Réglages rapides');
        this.row = el('div', 'quick-row');
        this.menu = el('div', 'quick-menu');
        this.menu.hidden = true;
        this.root.append(this.menu, this.row);
        // Un clic à côté d'un menu ouvert le ferme, sans lancer le tirage
        this.backdrop = el('div', 'quick-backdrop');
        this.backdrop.hidden = true;
        this.backdrop.addEventListener('click', () => this.closeMenu());
        document.body.append(this.backdrop, this.root);

        this.root.addEventListener('click', (e) => {
            // Après un clic à la souris, Espace et Entrée doivent lancer le tirage, pas recliquer
            if (e.detail > 0 && this.menu.hidden) document.activeElement?.blur();
        });
        this.root.addEventListener('keydown', (e) => {
            if (e.key !== 'Escape' || this.menu.hidden) return;
            const owner = this.menuOwner;
            this.closeMenu();
            owner?.focus();
        });

        // Un réglage changé dans le panneau se voit aussitôt dans la barre. « click » : boutons du
        // panneau qui rétablissent des réglages sans passer par les champs.
        const refresh = () => this.refresh();
        const form = panel();
        ['input', 'change'].forEach(type => form.addEventListener(type, refresh));
        form.addEventListener('click', () => setTimeout(refresh));
        window.addEventListener('expressChanged', refresh);
        window.addEventListener('resize', () => this.closeMenu());
    }

    // Affiche les pastilles d'un mode de jeu. À appeler une fois le mode créé : c'est lui qui remplit
    // les champs du panneau.
    setMode(mode) {
        this.mode = mode;
        this.closeMenu();

        this.modeChip = this.chip('quick-mode');
        this.modeChip.addEventListener('click', () => this.toggleMenu(this.modeChip, () => this.modeMenu()));

        this.chips = (CHIPS[mode] || []).map((spec) => {
            const node = this.chip(`is-${spec.kind}${spec.compact ? ' is-compact' : ''}`);
            node.addEventListener('click', () => this.press(spec, node));
            return { spec, node };
        });

        this.expressChip = this.chip('quick-express');
        this.expressChip.addEventListener('click', () => setExpress(!isExpress()));

        this.row.replaceChildren(this.modeChip, el('i', 'quick-sep'), ...this.chips.map(chip => chip.node), el('i', 'quick-sep'), this.expressChip);
        this.refresh();
    }

    // Montre la barre entre deux tirages. `presenting` : l'élu est encore à l'écran. La barre se range
    // alors en haut à droite, et le décor n'est pas cliquable : un clic n'importe où passe au suivant.
    setResting(resting, presenting = false) {
        if (resting === this.resting && presenting === this.presenting) return;
        this.resting = resting;
        this.presenting = presenting;
        this.closeMenu();
        hideTip();
        document.body.classList.toggle('is-tunable', resting && !presenting);
        this.root.classList.toggle('visible', resting);
        // En se cachant, la barre reste où elle est
        if (resting) this.root.classList.toggle('is-top', presenting);
        else if (this.root.contains(document.activeElement)) document.activeElement.blur();
    }

    button(className) {
        const node = el('button', className);
        node.type = 'button';
        return node;
    }

    // Pastille de la barre : son infobulle est mise à jour par paint()
    chip(className) {
        const node = this.button(`quick-chip ${className}`);
        // Pas par-dessus un menu ouvert
        attachTip(node, () => (this.menuOwner ? null : this.tips.get(node)));
        return node;
    }

    field(spec) {
        return panel().querySelector(spec.field);
    }

    press(spec, node) {
        const field = this.field(spec);
        // Réglage imposé par le mode Express
        if (!field || node.getAttribute('aria-disabled') === 'true') return;
        if (spec.kind === 'switch') setField(field, !field.checked);
        else if (spec.kind === 'range') this.toggleMenu(node, () => this.rangeMenu(spec, field));
        // Deux valeurs : un clic suffit. Au-delà, un menu évite de les faire toutes défiler.
        else if (field.options.length <= 2) nextOption(field);
        else this.toggleMenu(node, () => this.optionsMenu(spec, field));
    }

    // ---------- État des pastilles ----------

    refresh() {
        if (!this.mode) return;
        const card = this.modeCards().find(({ input }) => input.value === this.mode);
        if (card) this.paint(this.modeChip, card.icon, card.name, { title: `Mode de jeu : ${card.name}`, help: card.help, action: 'Cliquez pour changer de jeu' });

        const express = isExpress();
        this.chips.forEach(({ spec, node }) => {
            const field = this.field(spec);
            node.hidden = !field;
            if (!field) return;
            // Le mode Express décide à la place de ces réglages (la pastille reste survolable, pour l'expliquer)
            const forced = express && !!(spec.duration || spec.mishap);
            node.setAttribute('aria-disabled', String(forced));
            const tipFor = (value, action) => ({
                title: `${spec.name} : ${value}`,
                help: spec.help ?? this.fieldHelp(field),
                action: forced ? 'Imposé par le mode Express' : action
            });
            if (spec.kind === 'switch') {
                const on = field.checked && !(express && spec.mishap);
                this.paint(node, spec.icon, spec.compact ? '' : spec.name, tipFor(on ? 'oui' : 'non', on ? 'Cliquez pour couper' : 'Cliquez pour activer'));
                node.classList.toggle('is-off', !on);
                node.setAttribute('aria-pressed', String(on));
            } else if (spec.kind === 'range') {
                const value = Number(field.value);
                const label = spec.format(spec.duration ? drawTime(value) : value);
                this.paint(node, spec.icon, label, tipFor(label, 'Cliquez pour régler'));
            } else {
                const label = field.selectedOptions[0]?.textContent ?? '';
                this.paint(node, spec.icons?.[field.value] ?? spec.icon, label, tipFor(label, 'Cliquez pour changer'));
            }
        });

        this.paint(this.expressChip, '⚡', 'Express', {
            title: `Mode Express : ${express ? 'oui' : 'non'}`,
            help: `Pour les jours pressés. ${EXPRESS_HELP[this.mode] ?? `Tirages de ${formatSeconds(EXPRESS_TIME)} maximum, sans raté.`}`,
            action: express ? 'Cliquez pour retrouver vos réglages' : 'Cliquez pour activer'
        });
        this.expressChip.setAttribute('aria-pressed', String(express));
    }

    // Description d'un interrupteur dans le panneau
    fieldHelp(field) {
        return field.closest('.switch-row')?.querySelector('small')?.textContent.replace(' (onglet Musiques)', '');
    }

    paint(node, icon, label, tipContent) {
        const parts = [el('span', 'quick-icon', icon)];
        parts[0].setAttribute('aria-hidden', 'true');
        if (label) parts.push(el('span', 'quick-label', label));
        node.replaceChildren(...parts);
        this.tips.set(node, tipContent);
        node.setAttribute('aria-label', tipContent.title);
        node.setAttribute('aria-description', tipContent.help ?? '');
        // Réglage changé pendant qu'on le survole
        if (tipTarget === node) showTip(node, tipContent);
    }

    // ---------- Menus ----------

    toggleMenu(owner, build) {
        const same = this.menuOwner === owner;
        this.closeMenu();
        if (same) return;
        this.menuOwner = owner;
        hideTip();
        owner.classList.add('is-open');
        owner.setAttribute('aria-expanded', 'true');
        this.menu.replaceChildren(...build());
        this.menu.hidden = false;
        this.backdrop.hidden = false;
        // Centré sur sa pastille, sans sortir de l'écran
        const bar = this.root.getBoundingClientRect();
        const chip = owner.getBoundingClientRect();
        const half = this.menu.offsetWidth / 2;
        const center = Math.min(window.innerWidth - half - 12, Math.max(half + 12, chip.left + chip.width / 2));
        this.menu.style.left = `${center - bar.left}px`;
        this.menu.querySelector('[aria-checked="true"], input')?.focus({ preventScroll: true });
    }

    closeMenu() {
        if (!this.menuOwner) return;
        this.menuOwner.classList.remove('is-open');
        this.menuOwner.removeAttribute('aria-expanded');
        this.menuOwner = null;
        hideTip();
        this.menu.hidden = true;
        this.menu.replaceChildren();
        this.backdrop.hidden = true;
    }

    // Les modes de jeu, repris des cartes du panneau
    modeCards() {
        return [...panel().querySelectorAll('.mode-card')].map(card => ({
            input: card.querySelector('input'),
            icon: card.querySelector('.mode-icon').textContent,
            name: card.querySelector('strong').textContent,
            help: card.querySelector('small').textContent
        }));
    }

    choice(icon, name, checked, choose) {
        const node = this.button('quick-choice');
        node.setAttribute('role', 'radio');
        node.setAttribute('aria-checked', String(checked));
        node.append(el('span', 'quick-icon', icon), el('span', '', name));
        node.addEventListener('click', () => {
            this.closeMenu();
            if (!checked) choose();
        });
        return node;
    }

    modeMenu() {
        const grid = el('div', 'quick-choices is-modes');
        const about = el('p', 'quick-about', this.modeCards().find(({ input }) => input.value === this.mode)?.help);
        grid.append(...this.modeCards().map(({ input, icon, name, help }) => {
            const node = this.choice(icon, name, input.value === this.mode, () => setField(input, true));
            // La description s'affiche sous la grille : une infobulle cacherait les modes voisins
            ['pointerenter', 'focus'].forEach(type => node.addEventListener(type, () => { about.textContent = help; }));
            return node;
        }));
        if (!this.isRoundActive()) return [grid, about];
        return [grid, about, el('p', 'quick-note', 'Changer de mode recommence la partie : tout le monde sera de nouveau à passer.')];
    }

    optionsMenu(spec, field) {
        const list = el('div', 'quick-choices');
        list.append(...[...field.options].map(option =>
            this.choice(spec.icons?.[option.value] ?? spec.icon, option.textContent, option.selected, () => setField(field, option.value))));
        return [list];
    }

    rangeMenu(spec, field) {
        const head = el('div', 'quick-range-head');
        const output = el('output', '', spec.format(Number(field.value)));
        head.append(el('span', '', spec.name), output);
        const input = el('input', 'range-field');
        Object.assign(input, { type: 'range', min: field.min, max: field.max, step: field.step });
        input.value = field.value;
        input.setAttribute('aria-label', spec.name);
        input.addEventListener('input', () => {
            setField(field, input.value);
            output.textContent = spec.format(Number(field.value));
        });
        return [head, input];
    }
}

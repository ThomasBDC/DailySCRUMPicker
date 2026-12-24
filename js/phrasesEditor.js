// Éditeur d'une collection de phrases (chevaux, chat…) dans le panneau de configuration : un moment
// à la fois, une ligne par phrase (modifiable ou supprimable), et un champ pour en ajouter.

import { panelElement, panelWindow } from './configWindow.js';
import { PHRASE_MAX_COUNT, PHRASE_MAX_LENGTH } from './phrases.js';

const TRASH = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/></svg>';

// `prefix` : début des identifiants des champs du panneau (ex. « horse » pour #horse-phrases-list) ;
// `moods` : nom de chaque moment ; `defaults` : phrases d'origine ;
// `phrases` : { moment: [phrases] }, modifié sur place et passé à `save` à chaque changement
export function setupPhrasesEditor({ prefix, moods, defaults, phrases, save: store }) {
    const select = panelElement(`${prefix}-phrases-mood`);
    const list = panelElement(`${prefix}-phrases-list`);
    const input = panelElement(`${prefix}-phrase-new`);
    const add = panelElement(`${prefix}-phrase-add`);
    const reset = panelElement(`${prefix}-phrases-reset`);
    if (!select || !list || !input || !add || !reset) return;
    input.maxLength = PHRASE_MAX_LENGTH;

    const mood = () => select.value;
    const rows = () => [...list.querySelectorAll('input')];

    // Les nombres du menu et le bouton « Rétablir » suivent les listes
    function refresh() {
        [...select.options].forEach((option) => {
            option.textContent = `${moods[option.value]} (${phrases[option.value].length})`;
        });
        reset.hidden = JSON.stringify(phrases[mood()]) === JSON.stringify(defaults[mood()]);
        add.disabled = phrases[mood()].length >= PHRASE_MAX_COUNT;
    }

    function save() {
        phrases[mood()] = rows().map(row => row.value.trim()).filter(Boolean);
        store(phrases);
        refresh();
    }

    function addRow(phrase) {
        const row = document.createElement('div');
        row.className = 'phrase-row';
        row.innerHTML = `<input type="text" class="text-field" aria-label="Phrase"><button type="button" class="icon-button" title="Supprimer" aria-label="Supprimer">${TRASH}</button>`;
        const field = row.querySelector('input');
        field.maxLength = PHRASE_MAX_LENGTH;
        field.value = phrase;
        field.title = phrase;
        field.addEventListener('input', () => {
            field.title = field.value;
            save();
        });
        // Une phrase vidée est supprimée quand on quitte le champ
        field.addEventListener('blur', () => {
            if (!field.value.trim()) row.remove();
        });
        field.addEventListener('keydown', (e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            field.blur();
        });
        row.querySelector('button').addEventListener('click', () => {
            row.remove();
            save();
        });
        list.appendChild(row);
        return row;
    }

    function show() {
        list.replaceChildren();
        phrases[mood()].forEach(addRow);
        list.scrollTop = 0;
        refresh();
    }

    function addPhrase() {
        const phrase = input.value.trim();
        if (!phrase || add.disabled) return;
        addRow(phrase).scrollIntoView({ block: 'nearest' });
        input.value = '';
        input.focus();
        save();
    }

    select.replaceChildren(...Object.keys(moods).map(key => new Option(moods[key], key)));
    select.addEventListener('change', show);
    add.addEventListener('click', addPhrase);
    input.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        addPhrase();
    });
    reset.addEventListener('click', () => {
        if (!panelWindow().confirm(`Rétablir les phrases d'origine pour « ${moods[mood()]} » ? Vos modifications de cette liste seront perdues.`)) return;
        phrases[mood()] = [...defaults[mood()]];
        store(phrases);
        show();
    });
    show();
}

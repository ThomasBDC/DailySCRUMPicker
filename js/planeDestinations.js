// Réglage « Destinations » du mode Le tour du monde : le pays où chaque participant atterrit (au
// hasard par défaut). Le choix est sauvegardé avec les participants (donc inclus dans l'export).

import { COUNTRIES } from './planeCountries.js';
import { panelElement } from './configWindow.js';

export class PlaneDestinations {
    constructor(participantManager) {
        this.participantManager = participantManager;
        this.list = panelElement('plane-destinations');
        this.empty = panelElement('plane-destinations-empty');
        if (!this.list) return;
        this.list.addEventListener('change', (e) => {
            const row = e.target.closest('.plane-destination');
            if (row) this.participantManager.setCountry(row.dataset.id, e.target.value);
        });
        // La liste des participants a changé (nom, photo, ajout, suppression)
        window.addEventListener('participantsEdited', () => this.render());
        this.render();
    }

    // Les lignes déjà là sont mises à jour sur place : une liste ouverte ne se referme pas
    render() {
        const participants = this.participantManager.getDestinations();
        const rows = new Map([...this.list.children].map(row => [row.dataset.id, row]));
        participants.forEach(({ id, name, country, avatar }, i) => {
            const row = rows.get(id) || this.createRow(id);
            rows.delete(id);
            const label = row.querySelector('.plane-destination-name');
            if (label.textContent !== name) {
                label.textContent = name;
                row.querySelector('select').setAttribute('aria-label', `Destination de ${name}`);
            }
            const face = row.querySelector('.plane-destination-face');
            face.replaceChildren(...[...avatar.childNodes].map(node => node.cloneNode(true)));
            face.style.setProperty('--avatar-hue', avatar.style.getPropertyValue('--avatar-hue') || '0');
            const select = row.querySelector('select');
            if (select.value !== (country || '')) select.value = country || '';
            if (this.list.children[i] !== row) this.list.insertBefore(row, this.list.children[i] || null);
        });
        rows.forEach(row => row.remove());
        this.empty.hidden = participants.length > 0;
    }

    createRow(id) {
        const doc = this.list.ownerDocument;
        const node = (tag, className) => Object.assign(doc.createElement(tag), { className });
        const row = node('li', 'plane-destination');
        row.dataset.id = id;
        const select = node('select', 'text-field select-field');
        const option = (value, text) => Object.assign(doc.createElement('option'), { value, textContent: text });
        select.append(option('', '🎲 Au hasard'), ...COUNTRIES.map(country => option(country.id, country.name)));
        row.append(node('span', 'plane-destination-face'), node('span', 'plane-destination-name'), select);
        return row;
    }
}

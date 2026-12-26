// Pays desservis par le mode Le tour du monde. Le monument de chacun est construit par
// planeLandmarks.js, son drapeau par planeFlags.js, et sa forme sur la carte vient de planeWorld.js.
//
// id : code ISO du pays (sauvegardé avec les participants : ne pas le changer) ; to : « vers où » ;
// lat, lon : place du monument sur le globe ; sky : couleurs du ciel [haut, horizon] ; ground : couleur du sol.

export const COUNTRIES = [
    { id: 'DE', name: 'Allemagne', to: 'en Allemagne', lat: 51.6, lon: 11.5, sky: ['#4f93dc', '#d9ecfb'], ground: '#7dbb5e' },
    { id: 'GB', name: 'Angleterre', to: 'en Angleterre', lat: 52.6, lon: -1.6, sky: ['#7f9fbd', '#dfe7ec'], ground: '#6fae5c' },
    { id: 'AU', name: 'Australie', to: 'en Australie', lat: -31.5, lon: 146.5, sky: ['#2f8fe6', '#c9efff'], ground: '#d9a765' },
    { id: 'BE', name: 'Belgique', to: 'en Belgique', lat: 50.6, lon: 4.7, sky: ['#7ea9cf', '#e6eef2'], ground: '#79b55f' },
    { id: 'BR', name: 'Brésil', to: 'au Brésil', lat: -17, lon: -46, sky: ['#2a93d8', '#ffe9b8'], ground: '#5cb14f' },
    { id: 'CA', name: 'Canada', to: 'au Canada', lat: 50.5, lon: -86, sky: ['#5fa0dc', '#ffe3c2'], ground: '#8aab55' },
    { id: 'CL', name: 'Chili', to: 'au Chili', lat: -33.5, lon: -70.8, sky: ['#4d7fc9', '#ffd3a1'], ground: '#8fae58' },
    { id: 'CN', name: 'Chine', to: 'en Chine', lat: 38, lon: 111, sky: ['#6fa9cf', '#f6e7c4'], ground: '#74a85a' },
    { id: 'KR', name: 'Corée du Sud', to: 'en Corée du Sud', lat: 36.5, lon: 127.9, sky: ['#5aa5e6', '#ffe6ea'], ground: '#cfc3a4' },
    { id: 'EG', name: 'Égypte', to: 'en Égypte', lat: 27.2, lon: 30, sky: ['#3f9be0', '#ffe2a6'], ground: '#e6c27c' },
    { id: 'AE', name: 'Émirats arabes unis', to: 'aux Émirats arabes unis', lat: 23.9, lon: 54.3, sky: ['#4b9ad8', '#ffdcae'], ground: '#ecca8e' },
    { id: 'ES', name: 'Espagne', to: 'en Espagne', lat: 40, lon: -3.6, sky: ['#3f97e4', '#ffe7bd'], ground: '#d8b878' },
    { id: 'US', name: 'États-Unis', to: 'aux États-Unis', lat: 39.5, lon: -90, sky: ['#4a94e0', '#ffe0cc'], ground: '#77b464' },
    { id: 'FR', name: 'France', to: 'en France', lat: 46.7, lon: 2.4, sky: ['#5aa6ec', '#ffe4d6'], ground: '#78bd5f' },
    { id: 'GR', name: 'Grèce', to: 'en Grèce', lat: 39.2, lon: 22.4, sky: ['#2288e0', '#c8ecff'], ground: '#cfc08c' },
    { id: 'IN', name: 'Inde', to: 'en Inde', lat: 22.5, lon: 78.7, sky: ['#6f9fd8', '#ffd9b3'], ground: '#8dbb5d' },
    { id: 'IT', name: 'Italie', to: 'en Italie', lat: 42.9, lon: 12.4, sky: ['#3f9ae8', '#ffeccb'], ground: '#80bd5c' },
    { id: 'JP', name: 'Japon', to: 'au Japon', lat: 36, lon: 138, sky: ['#6db0ea', '#ffdbe4'], ground: '#86bd68' },
    { id: 'KE', name: 'Kenya', to: 'au Kenya', lat: 0.3, lon: 37.8, sky: ['#e8813c', '#ffd98a'], ground: '#d6ac54' },
    { id: 'MG', name: 'Madagascar', to: 'à Madagascar', lat: -19.2, lon: 46.7, sky: ['#d9683f', '#ffc98a'], ground: '#c9824c' },
    { id: 'MX', name: 'Mexique', to: 'au Mexique', lat: 23, lon: -102, sky: ['#2c9ae0', '#ffe9b0'], ground: '#cbb35f' },
    { id: 'NL', name: 'Pays-Bas', to: 'aux Pays-Bas', lat: 52.5, lon: 5.7, sky: ['#6fb0e6', '#eaf5fa'], ground: '#74ba5a' },
    { id: 'RU', name: 'Russie', to: 'en Russie', lat: 55.8, lon: 39, sky: ['#6b93c9', '#e6ecf7'], ground: '#eef3f8' },
    { id: 'TR', name: 'Turquie', to: 'en Turquie', lat: 39, lon: 34.6, sky: ['#5d8fd8', '#ffcfa6'], ground: '#ddb981' }
];

const BY_ID = new Map(COUNTRIES.map(country => [country.id, country]));

export function getCountry(id) {
    return BY_ID.get(id) || null;
}

// Code de pays valide, ou undefined (destination tirée au hasard)
export function cleanCountry(value) {
    return typeof value === 'string' && BY_ID.has(value) ? value : undefined;
}

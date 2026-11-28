// Configuración del sitio web de Arkana.
// API_URL es el API Gateway desplegado en Azure Container Apps.
// Solo al probar en un equipo local se puede apuntar a otro servidor con ?api=http://localhost:3000
const CLOUD_API = 'https://ca-arkana-api.blackbeach-bd3c60dc.eastus2.azurecontainerapps.io';

const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
const override = isLocal ? new URLSearchParams(location.search).get('api') : null;

export const API_URL = (override || CLOUD_API).replace(/\/+$/, '');

export const REPOS = {
  org: 'https://github.com/ProyectoArkana',
  mobile: 'https://github.com/ProyectoArkana/ArkanaMobile',
  backend: 'https://github.com/ProyectoArkana/arkana-backend',
  web: 'https://github.com/ProyectoArkana/arkana-web',
};

// Identidad visual migrada del prototipo en Godot (ark_ui.gd y card_data.gd)
export const ELEMENTS = {
  FUEGO: { label: 'Fuego', color: '#FF7333' },
  AGUA: { label: 'Agua', color: '#59B3FF' },
  AIRE: { label: 'Aire', color: '#73FFBF' },
  TIERRA: { label: 'Tierra', color: '#CC994D' },
  PLANTA: { label: 'Planta', color: '#80E659' },
};

// Ciclo de ventajas del motor de combate: cada elemento hace x2 al siguiente
export const ELEMENT_CYCLE = ['AGUA', 'FUEGO', 'PLANTA', 'TIERRA', 'AIRE'];

export const RARITIES = [
  { label: 'Común', color: '#A8B8CC' },
  { label: 'Rara', color: '#4DA6FF' },
  { label: 'Épica', color: '#BD6BFF' },
  { label: 'Legendaria', color: '#FFCC4D' },
];

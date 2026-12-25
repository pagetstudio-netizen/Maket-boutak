export const colors = {
  green: '#B9F36A',
  black: '#19352B',
  white: '#FFFFFF',
  warmWhite: '#F7F3E8',
  surface: '#F4F5F7',
  offlineAction: '#157A2C',
  muted: '#718078',
  canvas: '#F7F9FB',
  line: '#E6E2D7',
  forest: '#19352B',
  softGreen: '#EAF4D9',
};
export const settingsPalette = {
  canvas: '#F5F6F8',
  accent: '#157A2C',
  divider: '#E9EBEE',
  cardBorder: '#ECEEF1',
  section: '#737B85',
  disabled: '#C8CDD2',
  danger: '#B42318',
};
const defaultColors = { ...colors };
export const remoteVisual = {
  homeTagline: '',
  homeHeroUrl: null,
  notificationImageUrl: null,
};
export function applyRemoteTheme(theme) {
  const sourceColors = theme?.enabled === true ? theme.colors : defaultColors;
  let changed = false;
  for (const key of Object.keys(defaultColors)) {
    const next = typeof sourceColors?.[key] === 'string' ? sourceColors[key] : defaultColors[key];
    if (colors[key] !== next) changed = true;
    colors[key] = next;
  }
  const nextVisual = {
    homeTagline: theme?.enabled === true ? String(theme.texts?.homeTagline || '') : '',
    homeHeroUrl: theme?.enabled === true ? theme.images?.homeHeroUrl || null : null,
    notificationImageUrl: theme?.enabled === true ? theme.images?.notificationImageUrl || null : null,
  };
  for (const key of Object.keys(nextVisual)) {
    if (remoteVisual[key] !== nextVisual[key]) changed = true;
    remoteVisual[key] = nextVisual[key];
  }
  return changed;
}
export const shadowless = { borderRadius: 18 };

// Couleurs d'accent (en plus du vert, noir et blanc) : badges, promotions, fonds pastel.
export const accent = { gold: '#F2BD53', coral: '#E87967', blue: '#7DABB4', violet: '#A899C8', orange: '#E9955D', aiGreen: '#21FF79' };
export const tints = ['#EAF4D9', '#F8EBCB', '#F9E3DC', '#E2EEF0', '#EEE8F3', '#F8E8D8'];
export const catTint = {
  Mode: '#EEE8F3',
  Pagnes: '#F8E8D8',
  Électronique: '#E2EEF0',
  Alimentation: '#EAF4D9',
  Beauté: '#F9E3DC',
  Maison: '#F8EBCB',
  'Produits digitaux': '#E8F1ED',
  Immobilier: '#E4EEFA',
  'Maisons & villas': '#F8EBCB',
  'Terrains & parcelles': '#EAF4D9',
};

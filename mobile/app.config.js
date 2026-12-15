/**
 * Ergänzt app.json beim Bauen (README, Abschnitt 11):
 * EXPO_BASE_URL setzt den Unterpfad der Web-Version, z. B. /dmz-moodle für GitHub Pages.
 */
module.exports = ({ config }) => {
  const baseUrl = (process.env.EXPO_BASE_URL || '').trim();
  return {
    ...config,
    experiments: { ...(config.experiments || {}), ...(baseUrl ? { baseUrl } : {}) },
  };
};

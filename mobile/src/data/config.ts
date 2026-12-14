/**
 * Betriebsart der App (README, Abschnitt 6 „Backend-Anbindung“).
 * EXPO_PUBLIC_API_URL wird beim Bauen fest eingesetzt. Mit URL spricht die App mit dem Backend.
 * Ohne URL startet die Vorschau: ein kleiner Testserver läuft direkt in der App, damit die
 * Oberfläche ohne Azure angesehen werden kann (Web-Vorschau, Vorschau-APK). Die App selbst
 * kennt keinen Sonderweg; nur der Netzwerkzugriff wird umgeleitet.
 */
const raw = (process.env.EXPO_PUBLIC_API_URL ?? '').trim();

export const API_URL: string = raw || 'https://vorschau.dmz-moodle.invalid';
export const isPreview = raw === '';

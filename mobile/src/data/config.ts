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

/**
 * Baustand, beim Bauen gesetzt (EXPO_PUBLIC_BUILD, z. B. „251ff9b · 14.12.2026 20:30“). Wird im Profil
 * und in der Seitenleiste angezeigt, damit klar ist, welcher Stand gerade läuft.
 */
export const BUILD: string = (process.env.EXPO_PUBLIC_BUILD ?? '').trim() || 'lokaler Build';

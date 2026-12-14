import { Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';

/**
 * Externe Adresse oder Datei öffnen: im Browser in einem neuen Tab (ohne Zugriff auf die App),
 * in der App im System-Browser-Fenster. Nur http(s) und Adressen aus dem Vorschau-Speicher.
 */
export async function openUrl(url: string): Promise<void> {
  if (!/^(https?:|blob:)/i.test(url)) throw new Error('Diese Adresse kann nicht geöffnet werden.');
  if (Platform.OS === 'web') {
    window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }
  await WebBrowser.openBrowserAsync(url);
}

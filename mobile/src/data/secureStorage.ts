import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

/**
 * Ablage für Geheimnisse wie das Anmelde-Token (README, Abschnitt 8): auf dem Gerät im
 * Android Keystore bzw. iOS-Schlüsselbund (expo-secure-store), im Web-Build nur AsyncStorage.
 * Fehler beim Lesen gelten als "nichts gespeichert" (dann neu anmelden).
 */
const native = Platform.OS === 'android' || Platform.OS === 'ios';

export async function getSecret(key: string): Promise<string | null> {
  try {
    return native ? await SecureStore.getItemAsync(key) : await AsyncStorage.getItem(key);
  } catch {
    return null;
  }
}

export async function setSecret(key: string, value: string): Promise<void> {
  if (native) await SecureStore.setItemAsync(key, value);
  else await AsyncStorage.setItem(key, value);
}

export async function deleteSecret(key: string): Promise<void> {
  try {
    if (native) await SecureStore.deleteItemAsync(key);
    else await AsyncStorage.removeItem(key);
  } catch {
    // Nichts zu löschen.
  }
}

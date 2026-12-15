import React, { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { useGlobalSearchParams, usePathname } from 'expo-router';
import { Text } from '../components/ui/text';
import { isPreview } from '../data/config';

const web = Platform.OS === 'web' && typeof window !== 'undefined';

/**
 * Nur Web-Vorschau (Claude-Artifact): Dort zeigt die Adresszeile des Browsers die Artifact-Adresse,
 * nicht die der App. Darum steht die aktuelle Adresse klein in der Seitenleiste, und der Tab merkt
 * sie sich, damit Neuladen auf derselben Seite bleibt (scripts/web-artifact.mjs liest sie beim Start).
 */
export function PreviewAddress() {
  const pathname = usePathname();
  const params = useGlobalSearchParams();
  const [address, setAddress] = useState(pathname);
  useEffect(() => {
    if (!web) return;
    // Der Router schreibt die Adresse erst nach dem Rendern.
    const timer = setTimeout(() => {
      const value = window.location.pathname + window.location.search;
      setAddress(value);
      try {
        window.sessionStorage.setItem('dmz-moodle.pfad', value);
      } catch {
        // Ohne sessionStorage startet die Vorschau nach dem Neuladen auf der Übersicht.
      }
    }, 120);
    return () => clearTimeout(timer);
  }, [pathname, params]);
  if (!isPreview || !web) return null;
  return (
    <Text size="2xs" selectable className="text-typography-400" numberOfLines={2} accessibilityLabel={`Adresse ${address}`}>
      Adresse: {address}
    </Text>
  );
}

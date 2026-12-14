import React from 'react';
import { Link } from 'expo-router';
import { MapPinOff } from 'lucide-react-native';
import { EmptyState } from '../components/Layout';
import { Center } from '../components/ui/center';
import { Text } from '../components/ui/text';

export default function NotFound() {
  return (
    <Center className="flex-1 bg-background-50 p-6">
      <EmptyState
        icon={MapPinOff}
        title="Seite nicht gefunden"
        text="Diese Adresse gibt es nicht (mehr)."
        action={
          <Link href="/" accessibilityRole="link">
            <Text bold className="text-primary-500 underline text-center">Zur Startseite</Text>
          </Link>
        }
      />
    </Center>
  );
}

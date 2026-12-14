import React from 'react';
import { View } from 'react-native';
import { Heading } from './ui/heading';
import { Text } from './ui/text';
import { VStack } from './ui/vstack';
import { HStack } from './ui/hstack';
import { openUrl } from '../data/openUrl';
import { parseMarkdown, type Inline } from '../domain/markdown';

/**
 * Zeigt Markdown aus Lernmaterial mit den Schriften und Farben des Designsystems.
 * Links öffnen in einem neuen Fenster; HTML wird nie ausgeführt (siehe domain/markdown).
 */
export function Markdown({ source }: { source: string }) {
  const blocks = parseMarkdown(source);
  return (
    <VStack className="gap-2.5">
      {blocks.map((b, i) => {
        switch (b.type) {
          case 'heading':
            return (
              <Heading key={i} size={b.level === 1 ? 'lg' : b.level === 2 ? 'md' : 'sm'} accessibilityRole="header" className="text-typography-900 mt-1">
                <Spans content={b.content} />
              </Heading>
            );
          case 'paragraph':
            return (
              <Text key={i} className="text-typography-700 leading-6">
                <Spans content={b.content} />
              </Text>
            );
          case 'quote':
            return (
              <View key={i} className="border-l-4 border-tertiary-400 pl-3 py-1">
                <Text className="text-typography-600 italic leading-6">
                  <Spans content={b.content} />
                </Text>
              </View>
            );
          case 'list':
            return (
              <VStack key={i} className="gap-1" accessibilityRole="list">
                {b.items.map((item, n) => (
                  <HStack key={n} className="gap-2 items-start">
                    <Text className="text-typography-500 min-w-5">{b.ordered ? `${n + 1}.` : '•'}</Text>
                    <Text className="flex-1 text-typography-700 leading-6">
                      <Spans content={item} />
                    </Text>
                  </HStack>
                ))}
              </VStack>
            );
          case 'code':
            return (
              <View key={i} className="rounded-xl bg-secondary-100 p-3">
                <Text size="sm" className="text-typography-800 font-mono">{b.text}</Text>
              </View>
            );
          case 'rule':
            return <View key={i} className="h-px bg-outline-200 my-1" />;
        }
      })}
    </VStack>
  );
}

function Spans({ content }: { content: Inline[] }) {
  return (
    <>
      {content.map((s, i) =>
        s.href ? (
          <Text key={i} accessibilityRole="link" onPress={() => void openUrl(s.href!)} className="text-info-600 underline">
            {s.text}
          </Text>
        ) : (
          <Text key={i} className={`${s.bold ? 'font-bold text-typography-900' : ''} ${s.italic ? 'italic' : ''} ${s.code ? 'font-mono bg-secondary-100' : ''}`}>
            {s.text}
          </Text>
        ),
      )}
    </>
  );
}

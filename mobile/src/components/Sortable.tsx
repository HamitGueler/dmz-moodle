import React, { useEffect, useRef, useState } from 'react';
import { Animated, PanResponder, Platform, View } from 'react-native';
import { GripVertical } from 'lucide-react-native';
import { Icon } from './ui/icon';
import { useIsWide } from '../theme/useLayout';

/**
 * Sortierbare Liste mit Griff (README, Abschnitt 3 „Sortieren“): Am Griff ziehen verschiebt einen
 * Eintrag; beim Loslassen meldet onMove die neue Reihenfolge. Ohne Maus oder Finger: Griff fokussieren
 * und Pfeil hoch/runter drücken (Web) oder die Screenreader-Aktionen „nach oben“/„nach unten“ nutzen.
 * Nur der Griff startet das Ziehen, damit Scrollen und Tippen im Eintrag normal bleiben.
 */
export function SortableList<T extends { id: string }>({
  items,
  renderItem,
  onMove,
  disabled,
  label,
  gap = 8,
}: {
  items: T[];
  renderItem: (item: T, index: number, handle: React.ReactNode) => React.ReactNode;
  onMove: (ids: string[]) => void;
  disabled?: boolean;
  /** Name eines Eintrags für Screenreader, z. B. Titel des Abschnitts. */
  label: (item: T) => string;
  gap?: number;
}) {
  const heights = useRef<Record<string, number>>({});
  const [drag, setDrag] = useState<{ id: string; from: number; to: number; height: number } | null>(null);
  const [offset] = useState(() => new Animated.Value(0));

  const move = (from: number, to: number) => {
    if (from === to || to < 0 || to >= items.length) return;
    const ids = items.map((i) => i.id);
    const [moved] = ids.splice(from, 1);
    ids.splice(to, 0, moved!);
    onMove(ids);
  };

  // Ziel-Index aus der Verschiebung: so viele Nachbarn überspringen, wie ihre halbe Höhe überschritten ist.
  const targetFor = (from: number, dy: number) => {
    let to = from;
    let rest = dy;
    if (dy > 0) {
      for (let i = from + 1; i < items.length; i++) {
        const h = (heights.current[items[i]!.id] ?? 0) + gap;
        if (rest < h / 2) break;
        rest -= h;
        to = i;
      }
    } else {
      for (let i = from - 1; i >= 0; i--) {
        const h = (heights.current[items[i]!.id] ?? 0) + gap;
        if (-rest < h / 2) break;
        rest += h;
        to = i;
      }
    }
    return to;
  };

  return (
    <View style={{ gap }}>
      {items.map((item, index) => {
        const dragging = drag?.id === item.id;
        // Nachbarn rücken während des Ziehens um die Höhe des gezogenen Eintrags.
        let shift = 0;
        if (drag && !dragging) {
          const h = drag.height + gap;
          if (drag.from < drag.to && index > drag.from && index <= drag.to) shift = -h;
          if (drag.from > drag.to && index < drag.from && index >= drag.to) shift = h;
        }
        const handle = (
          <Handle
            key="handle"
            name={label(item)}
            disabled={disabled}
            canUp={index > 0}
            canDown={index < items.length - 1}
            onStep={(delta) => move(index, index + delta)}
            onStart={() => {
              offset.setValue(0);
              setDrag({ id: item.id, from: index, to: index, height: heights.current[item.id] ?? 0 });
            }}
            onDrag={(dy) => {
              offset.setValue(dy);
              const to = targetFor(index, dy);
              setDrag((d) => (d && d.to !== to ? { ...d, to } : d));
            }}
            onEnd={(dy) => {
              const to = targetFor(index, dy);
              setDrag(null);
              offset.setValue(0);
              move(index, to);
            }}
          />
        );
        return (
          <Animated.View
            key={item.id}
            onLayout={(e) => (heights.current[item.id] = e.nativeEvent.layout.height)}
            style={[
              dragging ? { transform: [{ translateY: offset }], zIndex: 10, opacity: 0.95 } : shift ? { transform: [{ translateY: shift }] } : null,
              dragging && Platform.OS === 'web' ? ({ cursor: 'grabbing' } as object) : null,
            ]}
          >
            {renderItem(item, index, handle)}
          </Animated.View>
        );
      })}
    </View>
  );
}

function Handle({
  name,
  disabled,
  canUp,
  canDown,
  onStep,
  onStart,
  onDrag,
  onEnd,
}: {
  name: string;
  disabled?: boolean;
  canUp: boolean;
  canDown: boolean;
  onStep: (delta: number) => void;
  onStart: () => void;
  onDrag: (dy: number) => void;
  onEnd: (dy: number) => void;
}) {
  const wide = useIsWide();
  // Aktuelle Rückrufe und „gesperrt“ für den einmal angelegten PanResponder.
  const cb = useRef({ onStart, onDrag, onEnd, disabled });
  useEffect(() => {
    cb.current = { onStart, onDrag, onEnd, disabled };
  });
  // Die Rückrufe lesen cb erst während einer Geste, nie beim Rendern; ein neuer PanResponder mitten
  // in der Geste würde das Ziehen abbrechen.
  // eslint-disable-next-line react-hooks/refs
  const [responder] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => !cb.current.disabled,
      onMoveShouldSetPanResponder: () => !cb.current.disabled,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => cb.current.onStart(),
      onPanResponderMove: (_e, g) => cb.current.onDrag(g.dy),
      onPanResponderRelease: (_e, g) => cb.current.onEnd(g.dy),
      onPanResponderTerminate: (_e, g) => cb.current.onEnd(g.dy),
    }),
  );
  const size = wide ? 32 : 48;
  return (
    <View
      {...responder.panHandlers}
      accessible
      focusable={!disabled}
      accessibilityRole="adjustable"
      accessibilityLabel={`${name} verschieben`}
      accessibilityHint="Ziehen oder mit Pfeil hoch und runter verschieben"
      accessibilityActions={[
        ...(canUp ? [{ name: 'decrement', label: 'nach oben' }] : []),
        ...(canDown ? [{ name: 'increment', label: 'nach unten' }] : []),
      ]}
      onAccessibilityAction={(e) => onStep(e.nativeEvent.actionName === 'decrement' ? -1 : 1)}
      // Web: Tastatur als Alternative zum Ziehen.
      {...(Platform.OS === 'web'
        ? {
            tabIndex: disabled ? -1 : 0,
            onKeyDown: (e: { key: string; preventDefault: () => void }) => {
              if (e.key === 'ArrowUp' && canUp) {
                e.preventDefault();
                onStep(-1);
              }
              if (e.key === 'ArrowDown' && canDown) {
                e.preventDefault();
                onStep(1);
              }
            },
          }
        : {})}
      style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center', borderRadius: 8, opacity: disabled ? 0.3 : 1 }, Platform.OS === 'web' ? ({ cursor: disabled ? 'default' : 'grab', touchAction: 'none', userSelect: 'none' } as object) : null]}
    >
      <Icon as={GripVertical} size="sm" className="text-typography-400" />
    </View>
  );
}

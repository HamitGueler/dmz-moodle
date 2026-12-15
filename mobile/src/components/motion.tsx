import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, StyleProp, ViewStyle } from 'react-native';
import { motion } from '../theme';

/**
 * Gemeinsame Bewegungs-Bausteine (nur RN-Core `Animated`, keine native Zusatzbibliothek).
 * Respektiert die System-Einstellung "Bewegung reduzieren": dann gibt es keine
 * Skalierung und kein Einblenden, Inhalte erscheinen sofort.
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => mounted && setReduced(v))
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);
  return reduced;
}

/** Federndes Press-Feedback: liefert Transform-Stil und Handler für onPressIn/onPressOut. */
export function usePressScale(kind: keyof typeof motion.pressScale) {
  const [scale] = useState(() => new Animated.Value(1));
  const reduced = useReducedMotion();
  const to = (toValue: number, cfg: { speed: number; bounciness: number }) => {
    if (reduced) return;
    Animated.spring(scale, { toValue, useNativeDriver: true, ...cfg }).start();
  };
  return {
    style: { transform: [{ scale }] },
    onPressIn: () => to(motion.pressScale[kind], motion.pressIn),
    onPressOut: () => to(1, motion.pressOut),
  };
}

/**
 * Blendet Inhalte beim ersten Erscheinen weich ein (Opazität + kurzer Weg nach oben).
 * `index` staffelt Listeneinträge; ab `motion.maxStaggerItems` kommt keine Verzögerung
 * mehr dazu, damit lange Listen nicht spürbar nachlaufen.
 */
export function FadeIn({ children, index = 0, style }: { children: React.ReactNode; index?: number; style?: StyleProp<ViewStyle> }) {
  const [progress] = useState(() => new Animated.Value(0));
  const reduced = useReducedMotion();
  useEffect(() => {
    if (reduced) {
      progress.setValue(1);
      return;
    }
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: motion.duration.normal,
      delay: Math.min(index, motion.maxStaggerItems) * motion.stagger,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [progress, index, reduced]);
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [motion.enterOffset, 0] });
  return <Animated.View style={[style, { opacity: progress, transform: [{ translateY }] }]}>{children}</Animated.View>;
}

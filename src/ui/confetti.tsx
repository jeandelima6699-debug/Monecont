import { useEffect, useMemo } from 'react';
import { Animated, Easing, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { create } from 'zustand';

import { C } from './theme';

/**
 * Confetes verdes que pulam do pé da tela e caem girando.
 * Dispare com `fireConfetti()` (ex.: quando entra dinheiro).
 */

const useConfetti = create<{ seq: number }>(() => ({ seq: 0 }));

export function fireConfetti() {
  useConfetti.setState((s) => ({ seq: s.seq + 1 }));
}

const COLORS = [C.gold, C.mint, '#A7F3D0', '#2FB57C', '#E8FFF4'];
const PIECES = 42;
const DURATION = 2200;
const native = Platform.OS !== 'web';

interface Piece {
  x: number;
  peak: number;
  drift: number;
  size: number;
  color: string;
  round: boolean;
  spin: number;
  delay: number;
}

function makePieces(width: number): Piece[] {
  return Array.from({ length: PIECES }, (_, i) => ({
    x: width / 2 + (Math.random() - 0.5) * width * 0.5,
    peak: 0.45 + Math.random() * 0.4, // fração da altura da tela
    drift: (Math.random() - 0.5) * width * 0.9,
    size: 7 + Math.random() * 7,
    color: COLORS[i % COLORS.length],
    round: Math.random() < 0.35,
    spin: (Math.random() < 0.5 ? -1 : 1) * (360 + Math.random() * 720),
    delay: Math.random() * 180,
  }));
}

export function Confetti() {
  const seq = useConfetti((s) => s.seq);
  const { width, height } = useWindowDimensions();
  const burst = useMemo(() => {
    if (!seq) return null;
    const pieces = makePieces(width);
    return { pieces, values: pieces.map(() => new Animated.Value(0)) };
  }, [seq, width]);

  useEffect(() => {
    if (!burst) return;
    Animated.parallel(
      burst.values.map((v, i) =>
        Animated.timing(v, { toValue: 1, duration: DURATION, delay: burst.pieces[i].delay, easing: Easing.linear, useNativeDriver: native }),
      ),
    ).start();
  }, [burst]);

  if (!burst) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {burst.pieces.map((p, i) => {
        const v = burst.values[i];
        // Sobe rápido até o pico (35% do tempo) e cai devagar, abrindo para os lados.
        const translateY = v.interpolate({
          inputRange: [0, 0.35, 1],
          outputRange: [0, -height * p.peak, height * 0.15],
          easing: Easing.out(Easing.quad),
        });
        const translateX = v.interpolate({ inputRange: [0, 1], outputRange: [0, p.drift] });
        const rotate = v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.spin}deg`] });
        const opacity = v.interpolate({ inputRange: [0, 0.05, 0.8, 1], outputRange: [0, 1, 1, 0] });
        return (
          <Animated.View
            key={`${seq}-${i}`}
            style={{
              position: 'absolute',
              left: p.x,
              top: height - 40,
              width: p.size,
              height: p.round ? p.size : p.size * 0.45,
              borderRadius: p.round ? p.size / 2 : 2,
              backgroundColor: p.color,
              opacity,
              transform: [{ translateX }, { translateY }, { rotate }],
            }}
          />
        );
      })}
    </View>
  );
}

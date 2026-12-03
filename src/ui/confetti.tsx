import * as Haptics from 'expo-haptics';
import { useEffect, useMemo } from 'react';
import { Animated, Easing, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { create } from 'zustand';

import { webHaptic } from '@/lib/webHaptic';

import { C } from './theme';

/**
 * Confetes de papel: dois canhões nos cantos de baixo disparam para cima; cada papel sobe rápido,
 * perde força no ar, vira de lado e cai balançando, como confete de verdade.
 * O movimento é calculado por física (gravidade + resistência do ar) e virado em quadros-chave,
 * então anima no próprio sistema (useNativeDriver) sem pesar no celular.
 * Dispare com `fireConfetti()` (ex.: quando entra dinheiro). Vibra junto.
 */

const useConfetti = create<{ seq: number }>(() => ({ seq: 0 }));

export function fireConfetti() {
  useConfetti.setState((s) => ({ seq: s.seq + 1 }));
  celebrateHaptic();
}

/** Um "pá" forte no disparo e três batidinhas leves, como os papéis estourando. */
function celebrateHaptic() {
  if (Platform.OS === 'web') {
    webHaptic('celebrate');
    return;
  }
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
  [110, 200, 320].forEach((ms) => setTimeout(() => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light), ms));
}

const COLORS = [C.gold, C.gold, C.mint, '#A7F3D0', '#2FB57C', '#E8FFF4', '#6CB8FF'];
const PIECES = 64;
const DURATION = 4200; // ms
const STEPS = 40; // quadros-chave por papel
const native = Platform.OS !== 'web';

type Shape = 'paper' | 'dot' | 'strip';

interface Piece {
  left: number;
  top: number;
  w: number;
  h: number;
  radius: number;
  color: string;
  delay: number;
  input: number[];
  x: number[];
  y: number[];
  rot: string[];
  flip: number[];
  opacity: number[];
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** Velocidade inicial para o papel subir `h` px com resistência k e gravidade g (busca binária). */
function launchSpeed(h: number, k: number, g: number) {
  let lo = 0;
  let hi = 20000;
  for (let i = 0; i < 40; i++) {
    const v = (lo + hi) / 2;
    const top = v / k - (g / (k * k)) * Math.log(1 + (k * v) / g);
    if (top < h) lo = v;
    else hi = v;
  }
  return lo;
}

function makePiece(i: number, W: number, H: number): Piece {
  const fromLeft = i % 2 === 0;
  const r = Math.random();
  const shape: Shape = r < 0.62 ? 'paper' : r < 0.85 ? 'dot' : 'strip';
  const size = rnd(8, 13);
  const w = shape === 'paper' ? size : shape === 'dot' ? size * 0.75 : size * 0.38;
  const h = shape === 'paper' ? size * 0.55 : shape === 'dot' ? size * 0.75 : size * 1.9;

  // Física em px e segundos. Papel leve freia mais (k maior) e cai mais devagar.
  const k = shape === 'strip' ? rnd(3.2, 4) : rnd(2.4, 3.4);
  const g = H * 0.95;
  const apex = H * rnd(0.42, 0.88);
  const vy0 = launchSpeed(apex, k, g);
  const reach = W * rnd(0.12, 0.62); // até onde o papel avança para dentro da tela
  const vx0 = (fromLeft ? 1 : -1) * reach * k;
  const tApex = Math.log(1 + (k * vy0) / g) / k;

  // Balanço da queda (folha caindo) e giro.
  const swayAmp = rnd(10, 34) * (shape === 'strip' ? 0.6 : 1);
  const swayHz = rnd(0.7, 1.5);
  const swayPhase = rnd(0, Math.PI * 2);
  const spinStart = (Math.random() < 0.5 ? -1 : 1) * rnd(500, 1100); // graus/s no disparo
  const spinDrift = (Math.random() < 0.5 ? -1 : 1) * rnd(60, 220); // giro lento na queda
  const rot0 = rnd(0, 360);
  const flipHz = shape === 'dot' ? rnd(0.8, 1.6) : rnd(1.3, 3.2);
  const flipPhase = rnd(0, Math.PI * 2);

  const delay = rnd(0, 140);
  const T = (DURATION - delay) / 1000;
  const input: number[] = [];
  const x: number[] = [];
  const y: number[] = [];
  const rot: string[] = [];
  const flip: number[] = [];
  const opacity: number[] = [];
  for (let s = 0; s <= STEPS; s++) {
    const p = s / STEPS;
    const t = p * T;
    const decay = (1 - Math.exp(-k * t)) / k;
    // Movimento com resistência linear: x = v0·(1−e^(−kt))/k ; y = (v0 + g/k)·(1−e^(−kt))/k − g·t/k
    const fall = Math.min(1, Math.max(0, (t - tApex * 0.7) / 0.6)); // balanço entra quando começa a cair
    x.push(vx0 * decay + fall * swayAmp * Math.sin(2 * Math.PI * swayHz * t + swayPhase));
    y.push(-((vy0 + g / k) * decay - (g * t) / k));
    rot.push(`${rot0 + spinStart * ((1 - Math.exp(-2.2 * t)) / 2.2) + spinDrift * t}deg`);
    flip.push(Math.cos(2 * Math.PI * flipHz * t + flipPhase));
    opacity.push(p < 0.02 ? p / 0.02 : p > 0.82 ? Math.max(0, (1 - p) / 0.18) : 1);
    input.push(p);
  }

  return {
    left: fromLeft ? rnd(-6, W * 0.04) : W - rnd(-6, W * 0.04) - w,
    top: H + 8,
    w,
    h,
    radius: shape === 'dot' ? w / 2 : 1.5,
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
    delay,
    input,
    x,
    y,
    rot,
    flip,
    opacity,
  };
}

export function Confetti() {
  const seq = useConfetti((s) => s.seq);
  const { width, height } = useWindowDimensions();
  const burst = useMemo(() => {
    if (!seq) return null;
    const pieces = Array.from({ length: PIECES }, (_, i) => makePiece(i, width, height));
    return { pieces, values: pieces.map(() => new Animated.Value(0)) };
    // Só recalcula a cada disparo; girar a tela no meio não reinicia a festa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seq]);

  useEffect(() => {
    if (!burst) return;
    const anim = Animated.parallel(
      burst.values.map((v, i) =>
        Animated.timing(v, {
          toValue: 1,
          duration: DURATION - burst.pieces[i].delay,
          delay: burst.pieces[i].delay,
          easing: Easing.linear, // a física já está nos quadros-chave
          useNativeDriver: native,
        }),
      ),
    );
    anim.start();
    return () => anim.stop();
  }, [burst]);

  if (!burst) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {burst.pieces.map((p, i) => {
        const v = burst.values[i];
        const translateX = v.interpolate({ inputRange: p.input, outputRange: p.x });
        const translateY = v.interpolate({ inputRange: p.input, outputRange: p.y });
        const rotate = v.interpolate({ inputRange: p.input, outputRange: p.rot });
        const scaleY = v.interpolate({ inputRange: p.input, outputRange: p.flip });
        const opacity = v.interpolate({ inputRange: p.input, outputRange: p.opacity });
        return (
          <Animated.View
            key={`${seq}-${i}`}
            style={{
              position: 'absolute',
              left: p.left,
              top: p.top,
              width: p.w,
              height: p.h,
              borderRadius: p.radius,
              backgroundColor: p.color,
              opacity,
              transform: [{ translateX }, { translateY }, { rotate }, { scaleY }],
            }}
          />
        );
      })}
    </View>
  );
}

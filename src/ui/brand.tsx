import { useId } from 'react';
import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { T } from './components';
import { C } from './theme';

/**
 * Marca do Monecont: o M dentro de um selo hexagonal, o mesmo formato dos broches de conquista.
 * Fonte editável em assets/brand/monecont-mark.svg.
 */
export function LogoMark({ size = 40, tile = true }: { size?: number; tile?: boolean }) {
  const id = useId().replace(/:/g, '');
  // Pequeno, o traço engrossa para o M não sumir.
  const heavy = size < 48;
  return (
    <Svg width={size} height={size} viewBox="0 0 1024 1024">
      <Defs>
        <LinearGradient id={`bg${id}`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#103240" />
          <Stop offset="1" stopColor={C.bg} />
        </LinearGradient>
        <LinearGradient id={`em${id}`} x1="0" y1="1" x2="1" y2="0">
          <Stop offset="0" stopColor="#2BC487" />
          <Stop offset="1" stopColor={C.mint} />
        </LinearGradient>
      </Defs>
      {tile ? <Rect width="1024" height="1024" rx="232" fill={`url(#bg${id})`} stroke={C.line} strokeWidth={12} /> : null}
      <Path
        d="M512 180 L800 346 L800 678 L512 844 L224 678 L224 346 Z"
        transform={tile ? 'translate(512 512) scale(0.92) translate(-512 -512)' : undefined}
        fill="none"
        stroke={`url(#em${id})`}
        strokeWidth={heavy ? 66 : 56}
        strokeLinejoin="round"
      />
      <Path
        d="M378 646 L378 398 L512 534 L646 398 L646 646"
        transform={tile ? 'translate(512 512) scale(0.92) translate(-512 -512)' : undefined}
        fill="none"
        stroke={C.text}
        strokeWidth={heavy ? 96 : 82}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Selo + nome, para o menu lateral e a abertura. */
export function Logo({ size = 26 }: { size?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: Math.round(size * 0.4) }}>
      <LogoMark size={Math.round(size * 1.45)} />
      <T variant="title" style={{ fontSize: size, letterSpacing: -size * 0.024 }}>
        Mone
        <T variant="title" color={C.gold} style={{ fontSize: size }}>
          cont
        </T>
      </T>
    </View>
  );
}

import { useState } from 'react';
import { Pressable, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Line, Rect, Text as SvgText } from 'react-native-svg';

import { formatCompact, monthLabel, type MonthKey } from '@/core';
import { C, F } from './theme';

export function ScoreRing({ score, size = 84 }: { score: number; size?: number }) {
  const stroke = 9;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const filled = (Math.max(0, Math.min(1000, score)) / 1000) * circ;
  return (
    <Svg width={size} height={size} accessibilityLabel={`Índice ${score} de 1000`}>
      <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={C.track} strokeWidth={stroke} />
      <Circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={C.gold}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={`${filled} ${circ}`}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <SvgText x={size / 2} y={size / 2 + 6} textAnchor="middle" fill={C.text} fontFamily={F.monoBold} fontSize={size * 0.22}>
        {score}
      </SvgText>
    </Svg>
  );
}

/**
 * Barras de sobra prevista por mês: menta acima de zero, coral abaixo.
 * A escala é única para positivos e negativos, então o tamanho das barras é comparável.
 */
export function BalanceBars({
  data,
  height = 190,
  selected,
  onSelect,
}: {
  data: { month: MonthKey; balance: number }[];
  height?: number;
  selected?: MonthKey;
  onSelect?: (m: MonthKey) => void;
}) {
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  const max = Math.max(0, ...data.map((d) => d.balance));
  const min = Math.min(0, ...data.map((d) => d.balance));
  const padTop = 18;
  const padBottom = min < 0 ? 36 : 22;
  const plotH = height - padTop - padBottom;
  const range = max - min || 1;
  const y = (v: number) => padTop + ((max - v) / range) * plotH;
  const zero = y(0);
  const slot = width / Math.max(1, data.length);
  const barW = Math.min(30, slot * 0.6);

  return (
    <View onLayout={onLayout} style={{ width: '100%', height }}>
      {width > 0 && (
        <Svg width={width} height={height}>
          <Line x1={0} x2={width} y1={zero} y2={zero} stroke={C.lineStrong} strokeWidth={1} />
          {data.map((d, i) => {
            const x = i * slot + (slot - barW) / 2;
            const top = Math.min(y(d.balance), zero);
            const h = Math.max(2, Math.abs(y(d.balance) - zero));
            const neg = d.balance < 0;
            const isSel = selected === d.month;
            const labelY = neg ? top + h + 11 : top - 5;
            return (
              <SvgGroup key={d.month}>
                <Rect
                  x={x}
                  y={top}
                  width={barW}
                  height={h}
                  rx={5}
                  fill={neg ? C.coral : C.mint}
                  opacity={selected && !isSel ? 0.45 : 1}
                />
                <SvgText x={x + barW / 2} y={labelY} textAnchor="middle" fill={neg ? C.coral : C.text} fontFamily={F.mono} fontSize={9}>
                  {formatCompact(d.balance)}
                </SvgText>
                <SvgText x={x + barW / 2} y={height - 5} textAnchor="middle" fill={isSel ? C.gold : C.muted} fontFamily={F.body} fontSize={10}>
                  {monthLabel(d.month)}
                </SvgText>
              </SvgGroup>
            );
          })}
        </Svg>
      )}
      {/* Toque fica numa camada de Pressable por cima do gráfico: onPress em forma SVG
          não funciona na web, e a coluna inteira é um alvo de toque maior que a barra. */}
      {width > 0 &&
        onSelect &&
        data.map((d, i) => (
          <Pressable
            key={d.month}
            onPress={() => onSelect(d.month)}
            accessibilityRole="button"
            accessibilityLabel={`${monthLabel(d.month)}: ${formatCompact(d.balance)}`}
            accessibilityState={{ selected: selected === d.month }}
            style={{ position: 'absolute', left: i * slot, top: 0, width: slot, height }}
          />
        ))}
    </View>
  );
}

function SvgGroup({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

export interface DonutPart {
  key: string;
  value: number;
  color: string;
}

/**
 * Gráfico de pizza em rosca. Cada fatia é um arco do mesmo círculo, com um respiro entre elas.
 * A fatia escolhida fica mais grossa e as outras apagam.
 */
export function Donut({
  parts,
  size = 184,
  thickness = 22,
  selected,
  children,
}: {
  parts: DonutPart[];
  size?: number;
  thickness?: number;
  selected?: string | null;
  /** Conteúdo no miolo (total, ou a fatia escolhida). */
  children?: React.ReactNode;
}) {
  const r = (size - thickness - 8) / 2;
  const circ = 2 * Math.PI * r;
  const total = parts.reduce((a, p) => a + Math.max(0, p.value), 0);
  const gap = parts.length > 1 ? 3 : 0;
  let offset = 0;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={C.track} strokeWidth={thickness} />
        {total > 0 &&
          parts.map((p) => {
            const len = (Math.max(0, p.value) / total) * circ;
            const dash = Math.max(0.1, len - gap);
            const el = (
              <Circle
                key={p.key}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={p.color}
                strokeWidth={selected === p.key ? thickness + 8 : thickness}
                strokeDasharray={`${dash} ${circ - dash}`}
                strokeDashoffset={-offset}
                opacity={selected && selected !== p.key ? 0.3 : 1}
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
              />
            );
            offset += len;
            return el;
          })}
      </Svg>
      {children}
    </View>
  );
}

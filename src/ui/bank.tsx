import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { BANKS, type Bank } from '@/core';
import { C, F, tint } from '@/ui/theme';

/** Selo do banco: sigla com a cor do banco (sem logo, que é marca registrada). */
export function BankBadge({ bank, size = 32, fallback = 'wallet' }: { bank?: Bank; size?: number; fallback?: 'wallet' | 'card' }) {
  const color = bank?.color ?? (fallback === 'card' ? C.blue : C.mint);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.3,
        backgroundColor: color + '2E',
        borderWidth: 1,
        borderColor: color + '66',
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Text style={{ fontFamily: F.displaySemi, fontSize: size * 0.36, color }}>{bank?.short ?? (fallback === 'card' ? '▭' : '$')}</Text>
    </View>
  );
}

const MAIN = 8;

/** Escolha do banco: os mais usados à vista, o resto em "mais bancos". */
export function BankPicker({ value, onChange }: { value?: string; onChange: (id: string) => void }) {
  const selectedIndex = BANKS.findIndex((b) => b.id === value);
  const [all, setAll] = useState(selectedIndex >= MAIN && BANKS[selectedIndex]?.id !== 'outro');
  const list = all ? BANKS : [...BANKS.slice(0, MAIN), BANKS[BANKS.length - 1]];
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {list.map((b) => {
        const on = b.id === value;
        return (
          <Pressable
            key={b.id}
            onPress={() => onChange(b.id)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              paddingHorizontal: 12,
              paddingVertical: 8,
              borderRadius: 99,
              borderWidth: 1,
              borderColor: on ? C.gold : C.line,
              backgroundColor: on ? tint.gold : C.surface2,
            }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: b.color }} />
            <Text style={{ fontFamily: F.bodyMedium, fontSize: 13, color: on ? C.gold : C.text }}>{b.name}</Text>
          </Pressable>
        );
      })}
      {!all && (
        <Pressable onPress={() => setAll(true)} accessibilityRole="button" style={{ paddingHorizontal: 12, paddingVertical: 8 }}>
          <Text style={{ fontFamily: F.bodyMedium, fontSize: 13, color: C.gold }}>Mais bancos</Text>
        </Pressable>
      )}
    </View>
  );
}

import { View } from 'react-native';

import { useOverview } from '@/store/derived';
import { ScoreRing } from '@/ui/charts';
import { Bar, Card, Pill, Screen, Spread, T } from '@/ui/components';
import { C, S } from '@/ui/theme';

const LEAGUES = [
  { name: 'Fundação', range: '0–399', body: 'Organizar o básico: saber para onde o dinheiro vai e pagar em dia.' },
  { name: 'Construção', range: '400–649', body: 'Começar a sobrar todo mês e montar a reserva.' },
  { name: 'Crescimento', range: '650–849', body: 'Reserva sólida, cartão sob controle, dinheiro trabalhando.' },
  { name: 'Liberdade', range: '850–1000', body: 'Decisões por escolha, não por aperto.' },
];

export default function Indice() {
  const o = useOverview();
  return (
    <Screen title="Índice Monecont" back>
      <Card style={{ alignItems: 'center' }}>
        <ScoreRing score={o.score.total} size={120} />
        <Pill tone="gold">{o.score.league}</Pill>
        <T variant="small" style={{ textAlign: 'center' }}>
          Sua nota de saúde financeira. Ela sobe com comportamento real, não com quanto você ganha.
        </T>
      </Card>

      {o.score.components.map((c) => (
        <Card key={c.id}>
          <Spread>
            <T variant="bodyStrong">{c.label}</T>
            <T variant="money">{c.points}/{c.max}</T>
          </Spread>
          <Bar value={c.points / c.max} color={c.points / c.max > 0.66 ? C.mint : c.points / c.max > 0.33 ? C.amber : C.coral} />
          <T variant="small">{c.hint}</T>
        </Card>
      ))}

      <T variant="h3" style={{ marginTop: S.sm }}>Ligas</T>
      <Card>
        {LEAGUES.map((l, i) => (
          <View key={l.name} style={{ paddingVertical: 8, borderBottomWidth: i === LEAGUES.length - 1 ? 0 : 1, borderBottomColor: C.line, gap: 2 }}>
            <Spread>
              <T variant="bodyStrong" color={l.name === o.score.league ? C.gold : C.text}>{l.name}</T>
              <T variant="small">{l.range}</T>
            </Spread>
            <T variant="small">{l.body}</T>
          </View>
        ))}
      </Card>
    </Screen>
  );
}

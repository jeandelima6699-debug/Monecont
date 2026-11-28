import { View } from 'react-native';

import { Card, Pill, Row, Screen, Spread, T } from '@/ui/components';
import { Ionicons } from '@expo/vector-icons';
import { C, S } from '@/ui/theme';

const FREE = [
  'Contas, cartões e lançamentos sem limite',
  'Importar extrato OFX e CSV, sem duplicar',
  'Despesas fixas, contas a pagar e lembretes',
  'Parcelas e faturas futuras do cartão',
  'Linha do tempo de 12 meses',
  'Metas, Índice Monecont, missões e conquistas',
  'Conselhos do consultor e simulador “Posso comprar?”',
  'Backup dos seus dados',
];

const PRO = [
  'Chat com o consultor: pergunte qualquer coisa sobre o seu dinheiro',
  'Sua reserva rendendo bem? Comparação com o CDI todo dia',
  'Cartão ideal para milhas e pontos pelo seu custo de vida',
  'Conexão automática com o banco (Open Finance)',
  'Leitura de extrato e fatura em PDF',
  'Conta Monecont com sincronização entre aparelhos',
  'Finanças a dois e relatórios avançados',
];

function Item({ text, color }: { text: string; color: string }) {
  return (
    <Row gap={S.sm} style={{ alignItems: 'flex-start' }}>
      <Ionicons name="checkmark-circle" size={18} color={color} style={{ marginTop: 1 }} />
      <T style={{ flex: 1 }}>{text}</T>
    </Row>
  );
}

export default function Planos() {
  return (
    <Screen title="Planos" back>
      <T variant="muted">O essencial é grátis de verdade, para sempre. O Pro é para quem quer um consultor trabalhando junto todo dia.</T>

      <Card style={{ gap: S.md }}>
        <Spread>
          <T variant="h2">Grátis</T>
          <Pill tone="mint">Seu plano</Pill>
        </Spread>
        <Row gap={4} style={{ alignItems: 'baseline' }}>
          <T variant="title">R$ 0</T>
          <T variant="small">para sempre</T>
        </Row>
        <View style={{ gap: S.sm }}>
          {FREE.map((t) => (
            <Item key={t} text={t} color={C.mint} />
          ))}
        </View>
      </Card>

      <Card style={{ gap: S.md, borderWidth: 1, borderColor: C.gold }}>
        <Spread>
          <T variant="h2" color={C.gold}>Pro</T>
          <Pill tone="gold">Em breve</Pill>
        </Spread>
        <Row gap={4} style={{ alignItems: 'baseline' }}>
          <T variant="title">R$ 14,90</T>
          <T variant="small">por mês · ou R$ 119 por ano</T>
        </Row>
        <T variant="small">Tudo do Grátis, mais:</T>
        <View style={{ gap: S.sm }}>
          {PRO.map((t) => (
            <Item key={t} text={t} color={C.gold} />
          ))}
        </View>
        <Card variant="inner">
          <T variant="small">
            O Pro ainda está sendo construído. Quando abrir, ele aparece aqui. Nada é cobrado sem você escolher.
          </T>
        </Card>
      </Card>

      <T variant="small" style={{ textAlign: 'center' }}>
        O Monecont ajuda a planejar (quanto, quando, em que tipo de investimento). Ele não indica investimento específico.
      </T>
    </Screen>
  );
}

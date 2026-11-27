import { router } from 'expo-router';

import { categoryById, expectedIncome, fixedExpenses, formatBRL, monthOf, priceIncrease, type FinanceState } from '@/core';
import { useToday } from '@/store/derived';
import { useFinance } from '@/store/useFinance';
import { Bar, Button, Card, Empty, ListRow, Money, Pill, Row, Screen, SectionHeader, Spread, T, type IconName } from '@/ui/components';
import { C } from '@/ui/theme';

export default function Fixas() {
  const s = useFinance();
  const todayISO = useToday();
  const income = expectedIncome(s as FinanceState, monthOf(todayISO));
  const fixed = fixedExpenses(s as FinanceState);
  const expenses = s.recurrences.filter((r) => r.kind === 'despesa').sort((a, b) => a.amount - b.amount);
  const incomes = s.recurrences.filter((r) => r.kind === 'receita');
  const ratio = income > 0 ? fixed / income : 0;

  const row = (r: (typeof s.recurrences)[number], i: number, arr: typeof s.recurrences) => {
    const c = categoryById(s.categories, r.categoryId);
    const inc = priceIncrease(r, s.transactions);
    return (
      <ListRow
        key={r.id}
        last={i === arr.length - 1}
        icon={c.icon as IconName}
        iconColor={r.active ? c.color : C.faint}
        title={r.name}
        subtitle={
          <Row>
            <T variant="small">Dia {r.dayOfMonth}{r.variable ? ' · valor médio' : ''}{r.cardId ? ' · no cartão' : ''}</T>
            {!r.active && <Pill tone="coral">pausada</Pill>}
            {inc && <Pill tone="coral">{`+${Math.round(inc.pct * 100)}%`}</Pill>}
          </Row>
        }
        right={<Money value={r.amount} sign color={r.kind === 'receita' ? C.mint : C.text} />}
        onPress={() => router.push({ pathname: '/fixa-form', params: { id: r.id } })}
      />
    );
  };

  return (
    <Screen title="Fixas" subtitle="Despesas e receitas que se repetem" back>
      <Card>
        <Spread>
          <T variant="muted">Custo de vida fixo</T>
          <Money value={fixed} />
        </Spread>
        <Bar value={ratio} color={ratio > 0.6 ? C.coral : ratio > 0.45 ? C.gold : C.mint} />
        <T variant="small">
          {income > 0
            ? `${Math.round(ratio * 100)}% da renda já nasce comprometida. Abaixo de 50% é confortável.`
            : 'Cadastre sua renda para ver quanto ela está comprometida.'}
        </T>
        {expenses.some((r) => r.categoryId === 'assinaturas') && (
          <T variant="small">
            Assinaturas: {formatBRL(Math.abs(expenses.filter((r) => r.categoryId === 'assinaturas' && r.active).reduce((a, r) => a + r.amount, 0)))}/mês.
          </T>
        )}
      </Card>

      <SectionHeader title="Receitas fixas" />
      {incomes.length ? <Card>{incomes.map(row)}</Card> : <T variant="small">Nenhuma. Adicione seu salário para o app projetar os próximos meses.</T>}

      <SectionHeader title="Despesas fixas" />
      {expenses.length ? (
        <Card>{expenses.map(row)}</Card>
      ) : (
        <Empty icon="repeat" title="Nenhuma despesa fixa" body="Aluguel, internet, academia, assinaturas... Importe o extrato e o app encontra sozinho." />
      )}

      <Button label="Adicionar fixa" icon="add" onPress={() => router.push('/fixa-form')} />
      <Button label="Encontrar no extrato" icon="cloud-upload" variant="ghost" onPress={() => router.push('/importar')} />
    </Screen>
  );
}

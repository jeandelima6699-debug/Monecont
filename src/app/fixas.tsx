import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { categoryById, expectedIncome, fixedExpenses, formatBRL, monthOf, priceIncrease, type FinanceState } from '@/core';
import { useToday } from '@/store/derived';
import { useFinance } from '@/store/useFinance';
import { Bar, Button, Card, Chips, Empty, ListRow, Money, Pill, Row, Screen, SectionHeader, Spread, T, type IconName } from '@/ui/components';
import { C } from '@/ui/theme';

export default function Fixas() {
  const s = useFinance();
  const todayISO = useToday();
  const params = useLocalSearchParams<{ filtro?: string }>();
  const [view, setView] = useState<'todas' | 'assinaturas'>(params.filtro === 'assinaturas' ? 'assinaturas' : 'todas');
  const subs = s.recurrences.filter((r) => r.kind === 'despesa' && r.categoryId === 'assinaturas').sort((a, b) => a.amount - b.amount);
  const subsActive = subs.filter((r) => r.active);
  const subsMonth = Math.abs(subsActive.reduce((a, r) => a + r.amount, 0));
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
            <T variant="small">
              Dia {r.dayOfMonth}{r.variable ? ' · valor médio' : ''}{r.cardId ? ' · no cartão' : ''}
              {view === 'assinaturas' && r.active ? ` · ${formatBRL(Math.abs(r.amount) * 12)}/ano` : ''}
            </T>
            {!r.active && <Pill tone="coral">pausada</Pill>}
            {inc && <Pill tone="coral">{`+${Math.round(inc.pct * 100)}%`}</Pill>}
          </Row>
        }
        right={<Money value={r.amount} sign color={r.kind === 'receita' ? C.mint : C.text} />}
        onPress={() => router.push({ pathname: '/fixa-form', params: { id: r.id } })}
      />
    );
  };

  const chips = subs.length ? (
    <Chips
      options={[
        { value: 'todas', label: 'Todas' },
        { value: 'assinaturas', label: `Assinaturas (${subs.length})` },
      ]}
      value={view}
      onChange={setView}
    />
  ) : null;

  if (view === 'assinaturas') {
    return (
      <Screen title="Assinaturas" subtitle="Streaming, apps, clubes e serviços" back>
        {chips}
        <Card>
          <Spread>
            <T variant="muted">Por mês</T>
            <Money value={subsMonth} />
          </Spread>
          <Spread>
            <T variant="muted">Por ano</T>
            <Money value={subsMonth * 12} color={C.amber} />
          </Spread>
          <T variant="small">
            Pergunte de cada uma: usei nos últimos 30 dias? Se não, cancele no app ou site do serviço e depois toque nela aqui para pausar ou apagar.
          </T>
        </Card>
        {subs.length ? (
          <Card>{subs.map(row)}</Card>
        ) : (
          <Empty icon="tv" title="Nenhuma assinatura" body="Cadastre streaming, apps e clubes como despesa fixa na categoria Assinaturas." />
        )}
        <Button label="Adicionar assinatura" icon="add" onPress={() => router.push({ pathname: '/fixa-form', params: { categoria: 'assinaturas' } })} />
      </Screen>
    );
  }

  return (
    <Screen title="Fixas" subtitle="Despesas e receitas que se repetem" back>
      {chips}
      <Card>
        <Spread>
          <T variant="muted">Custo de vida fixo</T>
          <Money value={fixed} />
        </Spread>
        <Bar value={ratio} color={ratio > 0.6 ? C.coral : ratio > 0.45 ? C.amber : C.mint} />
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
        <Empty icon="repeat" title="Nenhuma despesa fixa" body="Aluguel, internet, academia, assinaturas... Cadastre uma vez e o app lembra todo mês." />
      )}

      <Button label="Adicionar fixa" icon="add" onPress={() => router.push('/fixa-form')} />
    </Screen>
  );
}

import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { formatBRL, formatDateBR, monthDiff, monthOf, monthYearLabel, projectGoal, type Goal, type ReserveWhere } from '@/core';
import { useRates } from '@/lib/useRates';
import { useFinance } from '@/store/useFinance';

import { Button, Chips, Field, Row, Spread, T } from './components';
import { C, R, S, tint } from './theme';

/**
 * "Quanto essa meta vai render": a pessoa diz onde o dinheiro está (classe e % do CDI) e escolhe
 * em quantos meses quer ver. Mostra o total, o rendimento e o IR. Só classes, nunca produto
 * (indicar produto exige registro na CVM).
 */

const WHERE: { value: ReserveWhere; label: string }[] = [
  { value: 'cdi', label: 'Rende % do CDI' },
  { value: 'isento', label: 'LCI/LCA (sem IR)' },
  { value: 'poupanca', label: 'Poupança' },
  { value: 'conta', label: 'Parado na conta' },
];
const WHERE_SHORT: Record<ReserveWhere, string> = {
  cdi: 'Pós-fixado',
  isento: 'LCI/LCA',
  poupanca: 'Poupança',
  conta: 'Parado na conta',
};
const PCT_CHIPS = [100, 105, 110, 115, 120];
const pctText = (x: number) => `${(x * 100).toFixed(1).replace('.', ',')}%`;

export function GoalGrowth({ goal, todayISO }: { goal: Goal; todayISO: string }) {
  const rates = useRates();
  const setWhere = useFinance((s) => s.setReserveWhere);
  const [editing, setEditing] = useState(false);
  const untilDeadline = goal.deadline ? monthDiff(monthOf(todayISO), goal.deadline) : 0;
  const [months, setMonths] = useState(untilDeadline > 0 ? Math.min(untilDeadline, 60) : 6);

  if (goal.kind === 'divida' || goal.saved + goal.monthlyContribution <= 0) return null;

  if (editing || !goal.reserveWhere) {
    if (!editing) {
      return (
        <Pressable onPress={() => setEditing(true)} accessibilityRole="button" style={{ backgroundColor: tint.blue, borderRadius: R.md, padding: S.md }}>
          <Row style={{ gap: S.sm }}>
            <Ionicons name="trending-up" size={18} color={C.blue} />
            <View style={{ flex: 1 }}>
              <T variant="bodyStrong">Quanto esse dinheiro vai render?</T>
              <T variant="small">Diga onde ele está guardado e veja o valor daqui a alguns meses.</T>
            </View>
            <Ionicons name="chevron-forward" size={18} color={C.muted} />
          </Row>
        </Pressable>
      );
    }
    return <WhereEditor goal={goal} onDone={(w, p) => (setWhere(goal.id, w, p), setEditing(false))} onCancel={() => setEditing(false)} />;
  }

  const p = projectGoal(goal, rates, todayISO, months);
  if (!p) return null;
  const pctLabel = goal.reserveWhere === 'cdi' || goal.reserveWhere === 'isento' ? ` · ${goal.reservePctCdi ?? 100}% do CDI` : '';
  const step = (d: number) => setMonths((m) => Math.max(1, Math.min(120, m + d)));

  return (
    <View style={{ backgroundColor: C.surface, borderRadius: R.md, padding: S.md, gap: S.sm }}>
      <Pressable onPress={() => setEditing(true)} hitSlop={6} accessibilityRole="button" accessibilityLabel="Mudar onde o dinheiro está">
        <Row style={{ gap: 6 }}>
          <Ionicons name="trending-up" size={14} color={C.blue} />
          <T variant="small" color={C.blue}>{`Rendendo em: ${WHERE_SHORT[goal.reserveWhere!]}${pctLabel}`}</T>
          <Ionicons name="create-outline" size={13} color={C.muted} />
        </Row>
      </Pressable>

      <Spread>
        <T variant="small">Daqui a</T>
        <Row style={{ gap: S.sm }}>
          <StepButton icon="remove" onPress={() => step(-1)} label="Um mês a menos" />
          <T variant="bodyStrong" style={{ minWidth: 74, textAlign: 'center' }}>
            {months === 1 ? '1 mês' : `${months} meses`}
          </T>
          <StepButton icon="add" onPress={() => step(1)} label="Um mês a mais" />
        </Row>
      </Spread>

      <View style={{ gap: 2 }}>
        <T variant="small">{`Em ${formatDateBR(p.date)} (${monthYearLabel(monthOf(p.date))}) a meta terá`}</T>
        <T variant="money" style={{ fontSize: 22, fontWeight: '700' }} color={C.mint}>
          {formatBRL(p.total)}
        </T>
      </View>
      <Spread>
        <T variant="small">Rendimento</T>
        <T variant="small" color={C.mint}>{`+ ${formatBRL(p.netGain)}`}</T>
      </Spread>
      {p.tax > 0 ? (
        <Spread>
          <T variant="small">Bruto {formatBRL(p.grossGain)} · IR se resgatar</T>
          <T variant="small">{`− ${formatBRL(p.tax)}`}</T>
        </Spread>
      ) : null}
      {p.invested > goal.saved ? (
        <Spread>
          <T variant="small">Inclui seus aportes de {formatBRL(goal.monthlyContribution)}/mês</T>
          <T variant="small">{formatBRL(p.invested - goal.saved)}</T>
        </Spread>
      ) : null}
      <T variant="small" color={C.faint}>
        {`Projeção com o CDI de hoje (${pctText(rates.cdiYear / 100)} ao ano, Banco Central${rates.live ? '' : ', última taxa guardada'}). Se o CDI mudar, o valor muda. Não conta o que já rendeu até hoje.`}
      </T>
    </View>
  );
}

function StepButton({ icon, onPress, label }: { icon: 'add' | 'remove'; onPress: () => void; label: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: C.bg, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' }}
    >
      <Ionicons name={icon} size={16} color={C.text} />
    </Pressable>
  );
}

function WhereEditor({ goal, onDone, onCancel }: { goal: Goal; onDone: (w: ReserveWhere, pct?: number) => void; onCancel: () => void }) {
  const [where, setWhere] = useState<ReserveWhere>(goal.reserveWhere ?? 'cdi');
  const [pct, setPct] = useState(String(goal.reservePctCdi ?? 100));
  const usesPct = where === 'cdi' || where === 'isento';
  const pctNum = Number(pct.replace(',', '.'));
  const valid = !usesPct || (Number.isFinite(pctNum) && pctNum > 0 && pctNum <= 300);
  return (
    <View style={{ backgroundColor: C.surface, borderRadius: R.md, padding: S.md, gap: S.sm }}>
      <T variant="bodyStrong">Onde esse dinheiro está guardado?</T>
      <Chips
        options={WHERE}
        value={where}
        onChange={(w) => {
          setWhere(w);
          if (w === 'isento' && pct === '100') setPct('90');
        }}
      />
      {usesPct ? (
        <>
          <Field
            label="Quanto rende do CDI (%)"
            value={pct}
            onChangeText={setPct}
            keyboardType="decimal-pad"
            placeholder="Ex.: 115"
            hint={where === 'cdi' ? 'CDB, Tesouro Selic, caixinhas e cofrinhos de banco costumam render um % do CDI. Veja no app do seu banco.' : 'LCI e LCA não pagam IR, mas costumam ter carência.'}
          />
          <Chips options={PCT_CHIPS.map((v) => ({ value: String(v), label: `${v}%` }))} value={pct} onChange={setPct} />
        </>
      ) : null}
      <Row>
        <Button label="Cancelar" variant="ghost" onPress={onCancel} style={{ flex: 1 }} />
        <Button label="Ver rendimento" onPress={() => onDone(where, usesPct ? pctNum : undefined)} disabled={!valid} style={{ flex: 1 }} />
      </Row>
    </View>
  );
}

import { router } from 'expo-router';
import { useState } from 'react';

import { formatDateBR, type FinanceState } from '@/core';
import { resolveConflict, useCloud } from '@/store/cloud';
import { useFinance } from '@/store/useFinance';
import { Button, Card, IconBadge, Row, Screen, T } from '@/ui/components';
import { C, S } from '@/ui/theme';

const count = (s: Pick<FinanceState, 'transactions' | 'accounts' | 'cards'>) =>
  `${s.transactions.length} lançamento(s), ${s.accounts.length} conta(s) e ${s.cards.length} cartão(ões)`;

/** Aparelho e conta tinham dados diferentes: a pessoa escolhe qual fica. */
export default function Sincronizar() {
  const conflict = useCloud((s) => s.conflict);
  const local = useFinance();
  const [busy, setBusy] = useState(false);

  if (!conflict) {
    router.replace('/');
    return null;
  }

  const choose = async (keep: 'conta' | 'aparelho') => {
    setBusy(true);
    await resolveConflict(keep);
    setBusy(false);
    router.replace('/');
  };

  return (
    <Screen title="Qual versão fica?">
      <T variant="muted">
        Este aparelho e a sua conta têm dados diferentes. Escolha qual vale daqui para frente. A outra versão é substituída.
      </T>

      <Card>
        <Row gap={S.sm}>
          <IconBadge icon="cloud-done" color={C.mint} />
          <T variant="h2">Da sua conta</T>
        </Row>
        <T variant="small">{count(conflict.remote)}</T>
        <T variant="small">Salvo em {formatDateBR(conflict.remoteUpdatedAt.slice(0, 10))}.</T>
        <Button label="Usar os dados da conta" disabled={busy} onPress={() => choose('conta')} />
      </Card>

      <Card>
        <Row gap={S.sm}>
          <IconBadge icon="phone-portrait" color={C.blue} />
          <T variant="h2">Deste aparelho</T>
        </Row>
        <T variant="small">{count(local)}</T>
        <Button label="Usar os dados deste aparelho" variant="ghost" disabled={busy} onPress={() => choose('aparelho')} />
      </Card>

      <T variant="small">Na dúvida, exporte um backup deste aparelho antes (Ajustes → Backup).</T>
    </Screen>
  );
}

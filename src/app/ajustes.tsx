import { router } from 'expo-router';
import { useState } from 'react';
import { Platform } from 'react-native';

import { backupFileName, formatDateBR, moneyOverview, parseBackup, serializeBackup, today, type BackupSummary, type FinanceState } from '@/core';
import { pickBackupText, saveBackupFile } from '@/lib/backupFile';
import { useCloud } from '@/store/cloud';
import { useFinance } from '@/store/useFinance';
import { AccountCard } from '@/ui/accountCard';
import { BankBadge } from '@/ui/bank';
import { Button, Card, Field, ListRow, Money, Pill, Screen, SectionHeader, T } from '@/ui/components';
import { C } from '@/ui/theme';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export default function Ajustes() {
  const s = useFinance();
  const [name, setName] = useState(s.profile.name);
  const [confirmReset, setConfirmReset] = useState(false);
  const inCloud = useCloud((c) => c.status === 'signedIn');
  const money = moneyOverview(s as FinanceState);
  const [pendingRestore, setPendingRestore] = useState<{ state: FinanceState; summary: BackupSummary } | null>(null);
  const [backupMsg, setBackupMsg] = useState<{ text: string; error?: boolean } | null>(null);

  const exportBackup = async () => {
    setBackupMsg(null);
    try {
      await saveBackupFile(backupFileName(today()), serializeBackup(s, new Date().toISOString()));
      setBackupMsg({ text: `Backup salvo: ${plural(s.transactions.length, 'lançamento', 'lançamentos')}. Guarde o arquivo num lugar seguro (Drive, e-mail).` });
    } catch (e) {
      setBackupMsg({ text: `Não deu para salvar o backup. ${e instanceof Error ? e.message : ''}`.trim(), error: true });
    }
  };

  const chooseBackup = async () => {
    setBackupMsg(null);
    try {
      const text = await pickBackupText();
      if (text === null) return;
      const res = parseBackup(text, today());
      if (!res.ok) setBackupMsg({ text: res.error, error: true });
      else setPendingRestore({ state: res.state, summary: res.summary });
    } catch (e) {
      setBackupMsg({ text: `Não deu para ler o arquivo. ${e instanceof Error ? e.message : ''}`.trim(), error: true });
    }
  };

  return (
    <Screen title="Ajustes" back>
      <Card>
        <Field label="Seu nome" value={name} onChangeText={setName} onBlur={() => useFinance.setState((st) => ({ profile: { ...st.profile, name: name.trim() } }))} />
      </Card>

      <AccountCard />

      <SectionHeader title="Seu plano" />
      <Card onPress={() => router.push('/planos')}>
        <ListRow
          last
          icon="ribbon"
          iconColor={C.gold}
          title="Monecont Grátis"
          subtitle="Conheça o Pro, que chega em breve"
          right={<Pill tone="mint">Ativo</Pill>}
        />
      </Card>

      <SectionHeader title="Contas" action="adicionar" onAction={() => router.push('/conta-bancaria')} />
      <Card>
        {money.lines.map((l, i) => (
          <ListRow
            key={l.account.id}
            last={i === money.lines.length - 1}
            leading={<BankBadge bank={l.bank} size={30} />}
            title={l.account.name}
            subtitle={l.bank && l.bank.name !== l.account.name ? l.bank.name : 'toque para editar'}
            right={<Money value={l.balance} />}
            onPress={() => router.push({ pathname: '/conta-bancaria', params: { id: l.account.id } })}
          />
        ))}
      </Card>

      <SectionHeader title="Atalhos" />
      <Card>
        <ListRow icon="card" iconColor={C.blue} title="Cartões" onPress={() => router.push('/cartoes')} />
        <ListRow icon="repeat" iconColor={C.gold} title="Despesas e receitas fixas" onPress={() => router.push('/fixas')} />
        <ListRow icon="calendar" iconColor={C.gold} title="Contas a pagar" onPress={() => router.push('/contas')} />
        <ListRow icon="cloud-upload" iconColor={C.mint} title="Importar extrato" onPress={() => router.push('/importar')} last />
      </Card>

      {s.imports.length > 0 && (
        <>
          <SectionHeader title="Importações" />
          <Card>
            {s.imports.slice(0, 8).map((i, k) => (
              <ListRow
                key={i.id}
                last={k === Math.min(s.imports.length, 8) - 1}
                icon="document-text"
                iconColor={C.muted}
                title={i.fileName}
                subtitle={`${formatDateBR(i.importedAt.slice(0, 10))} · ${i.added} novas, ${i.duplicates} repetidas`}
              />
            ))}
          </Card>
        </>
      )}

      <SectionHeader title="Seus dados" />
      <Card>
        <T variant="h3">Backup</T>
        <T variant="small">
          {inCloud
            ? 'Seus dados já ficam salvos na sua conta. O backup é uma cópia extra num arquivo, que você guarda onde quiser.'
            : `Tudo fica salvo só neste aparelho${Platform.OS === 'web' ? ' (neste navegador)' : ''}. Faça um backup de vez em quando e use-o para levar seus dados para outro aparelho.`}
        </T>
        {pendingRestore ? (
          <>
            <T color={C.coral}>
              {`Trocar os dados atuais por este backup${pendingRestore.summary.exportedAt ? ` de ${formatDateBR(pendingRestore.summary.exportedAt.slice(0, 10))}` : ''}? ` +
                `Ele tem ${plural(pendingRestore.summary.transactions, 'lançamento', 'lançamentos')}, ${plural(pendingRestore.summary.accounts, 'conta', 'contas')}, ` +
                `${plural(pendingRestore.summary.cards, 'cartão', 'cartões')} e ${plural(pendingRestore.summary.goals, 'meta', 'metas')}. ` +
                'Os dados de agora serão substituídos.'}
            </T>
            <Button
              label="Sim, restaurar backup"
              variant="danger"
              onPress={() => {
                s.restoreBackup(pendingRestore.state);
                setPendingRestore(null);
                setName(pendingRestore.state.profile.name);
                setBackupMsg({ text: 'Backup restaurado.' });
                router.replace(pendingRestore.state.profile.onboarded ? '/' : '/onboarding');
              }}
            />
            <Button label="Cancelar" variant="ghost" onPress={() => setPendingRestore(null)} />
          </>
        ) : (
          <>
            <Button label="Exportar backup" icon="download" onPress={exportBackup} />
            <Button label="Restaurar backup" icon="cloud-upload" variant="ghost" onPress={chooseBackup} />
          </>
        )}
        {backupMsg && <T variant="small" color={backupMsg.error ? C.coral : C.mint}>{backupMsg.text}</T>}
      </Card>
      <Card>
        {!inCloud && <T variant="small">Nenhum dado é enviado para servidores. Com a conta Monecont, tudo fica salvo e igual entre aparelhos.</T>}
        {confirmReset ? (
          <>
            <T color={C.coral}>
              {`Apagar todos os dados${inCloud ? ' (deste aparelho e da sua conta)' : ''} e recomeçar? Não dá para desfazer. Se quiser guardar uma cópia, exporte o backup antes.`}
            </T>
            <Button
              label="Sim, apagar tudo"
              variant="danger"
              onPress={() => {
                s.resetAll();
                setConfirmReset(false);
                router.replace('/onboarding');
              }}
            />
            <Button label="Cancelar" variant="ghost" onPress={() => setConfirmReset(false)} />
          </>
        ) : (
          <Button label="Apagar tudo e recomeçar" variant="danger" onPress={() => setConfirmReset(true)} />
        )}
      </Card>
      <T variant="small" style={{ textAlign: 'center' }}>Monecont · versão 0.2</T>
    </Screen>
  );
}

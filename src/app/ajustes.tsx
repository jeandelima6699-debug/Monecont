import { router } from 'expo-router';
import { useState } from 'react';
import { Platform } from 'react-native';

import { accountBalance, backupFileName, formatDateBR, parseBackup, serializeBackup, today, type BackupSummary, type FinanceState } from '@/core';
import { pickBackupText, saveBackupFile } from '@/lib/backupFile';
import { useFinance } from '@/store/useFinance';
import { Button, Card, Field, ListRow, Money, MoneyField, Screen, SectionHeader, T } from '@/ui/components';
import { C } from '@/ui/theme';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export default function Ajustes() {
  const s = useFinance();
  const [name, setName] = useState(s.profile.name);
  const [newAcc, setNewAcc] = useState('');
  const [newBal, setNewBal] = useState(0);
  const [confirm, setConfirm] = useState<'reset' | 'demo' | null>(null);
  const [formKey, setFormKey] = useState(0);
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

      <SectionHeader title="Contas" />
      <Card>
        {s.accounts.map((a, i) => (
          <ListRow key={a.id} last={i === s.accounts.length - 1} icon="wallet" iconColor={C.blue} title={a.name} subtitle="saldo calculado" right={<Money value={accountBalance(s as FinanceState, a.id)} />} />
        ))}
      </Card>
      <Card key={formKey}>
        <T variant="h3">Adicionar conta</T>
        <Field label="Nome" value={newAcc} onChangeText={setNewAcc} placeholder="Ex.: Poupança, Carteira, VR" />
        <MoneyField label="Saldo de hoje" value={newBal} onChange={setNewBal} />
        <Button
          label="Adicionar"
          variant="ghost"
          disabled={!newAcc.trim()}
          onPress={() => {
            s.upsertAccount({ name: newAcc.trim(), kind: 'corrente', initialBalance: newBal });
            setNewAcc('');
            setNewBal(0);
            setFormKey((k) => k + 1);
          }}
        />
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
          Tudo fica salvo só neste aparelho{Platform.OS === 'web' ? ' (neste navegador)' : ''}. Faça um backup de vez em quando e use-o para levar seus dados para outro aparelho.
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
        <T variant="small">
          Nenhum dado é enviado para servidores nesta versão. Sincronização automática entre aparelhos chega com a conta Monecont.
        </T>
        {confirm ? (
          <>
            <T color={C.coral}>
              {confirm === 'reset' ? 'Apagar todos os dados e recomeçar? Não dá para desfazer.' : 'Trocar seus dados pelos dados de exemplo? Os atuais serão apagados.'}
            </T>
            <Button
              label="Sim, continuar"
              variant="danger"
              onPress={() => {
                if (confirm === 'reset') s.resetAll();
                else s.loadDemo();
                setConfirm(null);
                router.replace(confirm === 'reset' ? '/onboarding' : '/');
              }}
            />
            <Button label="Cancelar" variant="ghost" onPress={() => setConfirm(null)} />
          </>
        ) : (
          <>
            <Button label="Carregar dados de exemplo" variant="ghost" onPress={() => setConfirm('demo')} />
            <Button label="Apagar tudo e recomeçar" variant="danger" onPress={() => setConfirm('reset')} />
          </>
        )}
      </Card>
      <T variant="small" style={{ textAlign: 'center' }}>Monecont · versão 0.1 (Fase 1)</T>
    </Screen>
  );
}

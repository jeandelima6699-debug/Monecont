import { router } from 'expo-router';
import { useState } from 'react';

import { accountBalance, formatDateBR, type FinanceState } from '@/core';
import { useFinance } from '@/store/useFinance';
import { Button, Card, Field, ListRow, Money, MoneyField, Screen, SectionHeader, T } from '@/ui/components';
import { C } from '@/ui/theme';

export default function Ajustes() {
  const s = useFinance();
  const [name, setName] = useState(s.profile.name);
  const [newAcc, setNewAcc] = useState('');
  const [newBal, setNewBal] = useState(0);
  const [confirm, setConfirm] = useState<'reset' | 'demo' | null>(null);
  const [formKey, setFormKey] = useState(0);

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
        <T variant="small">
          Tudo fica salvo neste aparelho. Nenhum dado é enviado para servidores nesta versão. Sincronização entre aparelhos chega com a conta Monecont.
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

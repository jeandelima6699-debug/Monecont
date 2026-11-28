import { router } from 'expo-router';
import { useState } from 'react';

import { formatDateBR } from '@/core';
import { authErrorMessage } from '@/lib/supabase';
import { deleteAccount, signOut, useCloud } from '@/store/cloud';

import { Button, Card, ListRow, Pill, SectionHeader, T } from './components';
import { C } from './theme';

/** "Sua conta" em Ajustes: e-mail, situação da sincronização, sair e excluir a conta. */
export function AccountCard() {
  const { status, email, sync, lastSavedAt } = useCloud();
  const [confirm, setConfirm] = useState<'sair' | 'excluir' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (status !== 'signedIn') return null;

  const syncText =
    sync === 'syncing'
      ? 'Salvando...'
      : sync === 'error'
        ? 'Sem conexão agora. Salvo neste aparelho; envia quando a internet voltar.'
        : lastSavedAt
          ? `Tudo salvo na conta · ${formatDateBR(lastSavedAt.slice(0, 10))} às ${new Date(lastSavedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
          : 'Tudo salvo na conta.';

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await action();
      router.replace('/onboarding');
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  };

  return (
    <>
      <SectionHeader title="Sua conta" />
      <Card>
        <ListRow
          last
          icon="person-circle"
          iconColor={C.mint}
          title={email ?? 'Conta Monecont'}
          subtitle={syncText}
          right={<Pill tone={sync === 'error' ? 'coral' : 'mint'}>{sync === 'error' ? 'offline' : 'sincronizado'}</Pill>}
        />
        {confirm === 'sair' && (
          <>
            <T>Sair da conta neste aparelho? Seus dados continuam salvos na conta e voltam quando você entrar de novo.</T>
            <Button label={busy ? 'Saindo...' : 'Sim, sair'} disabled={busy} onPress={() => run(signOut)} />
            <Button label="Cancelar" variant="ghost" onPress={() => setConfirm(null)} />
          </>
        )}
        {confirm === 'excluir' && (
          <>
            <T color={C.coral}>
              Excluir sua conta apaga o login e todos os seus dados dos nossos servidores e deste aparelho. Não dá para desfazer. Se quiser guardar uma
              cópia, exporte o backup antes.
            </T>
            <Button label={busy ? 'Excluindo...' : 'Sim, excluir minha conta'} variant="danger" disabled={busy} onPress={() => run(deleteAccount)} />
            <Button label="Cancelar" variant="ghost" onPress={() => setConfirm(null)} />
          </>
        )}
        {!confirm && (
          <>
            <Button label="Sair da conta" icon="log-out" variant="ghost" onPress={() => setConfirm('sair')} />
            <T variant="small" color={C.coral} style={{ textAlign: 'center' }} onPress={() => setConfirm('excluir')}>
              Excluir minha conta
            </T>
          </>
        )}
        {error ? <T variant="small" color={C.coral}>{error}</T> : null}
        <T variant="small" style={{ textAlign: 'center' }}>
          <T variant="small" color={C.gold} onPress={() => router.push('/termos')}>Termos de Uso</T>
          {'  ·  '}
          <T variant="small" color={C.gold} onPress={() => router.push('/privacidade')}>Privacidade</T>
        </T>
      </Card>
    </>
  );
}

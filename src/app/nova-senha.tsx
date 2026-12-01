import { router } from 'expo-router';
import { useState } from 'react';

import { passwordProblem } from '@/core';
import { authErrorMessage, supabase } from '@/lib/supabase';
import { useCloud } from '@/store/cloud';
import { Button, Card, Field, Screen, T } from '@/ui/components';
import { C } from '@/ui/theme';

/** Aberta pelo link de "esqueci a senha". */
export default function NovaSenha() {
  const signedIn = useCloud((s) => s.status === 'signedIn');
  const email = useCloud((s) => s.email ?? '');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const issue = passwordProblem(password, email);
  const ok = !issue && password === confirm;

  const save = async () => {
    if (!supabase || !ok) return;
    setBusy(true);
    setMsg('');
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return setMsg(authErrorMessage(error));
    useCloud.setState({ recovering: false });
    router.replace('/');
  };

  if (!signedIn) {
    return (
      <Screen title="Nova senha" back>
        <Card>
          <T>{'Este link expirou ou já foi usado. Peça um novo em "Esqueci a senha".'}</T>
        </Card>
        <Button label="Ir para entrar" onPress={() => router.replace({ pathname: '/entrar', params: { modo: 'entrar' } })} />
      </Screen>
    );
  }

  return (
    <Screen title="Nova senha">
      <Card>
        <Field label="Senha nova" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="new-password" hint={password && issue ? issue : 'Pelo menos 8 caracteres, com letras e números.'} />
        <Field label="Repita a senha" value={confirm} onChangeText={setConfirm} secureTextEntry autoCapitalize="none" autoComplete="new-password" onSubmitEditing={save} />
        {confirm.length > 0 && password !== confirm && <T variant="small" color={C.coral}>As senhas não são iguais.</T>}
      </Card>
      {msg ? <T variant="small" color={C.coral}>{msg}</T> : null}
      <Button label={busy ? 'Salvando...' : 'Salvar senha'} disabled={!ok || busy} onPress={save} />
    </Screen>
  );
}

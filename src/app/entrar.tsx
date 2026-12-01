import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { passwordProblem } from '@/core';
import { clearInvite, pendingInvite } from '@/lib/invite';
import { authErrorMessage, siteUrl, supabase } from '@/lib/supabase';
import { Button, Card, Chips, Field, IconBadge, Row, Screen, T } from '@/ui/components';
import { C, S } from '@/ui/theme';

type Mode = 'criar' | 'entrar' | 'esqueci';

const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.trim());

export default function Entrar() {
  const params = useLocalSearchParams<{ modo?: Mode }>();
  const [mode, setMode] = useState<Mode>(params.modo === 'entrar' ? 'entrar' : 'criar');
  const [invite, setInvite] = useState<string | null>(null);
  useEffect(() => {
    void pendingInvite().then(setInvite);
  }, []);
  const [fullName, setFullName] = useState('');
  const [nickname, setNickname] = useState('');
  const [nickTouched, setNickTouched] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);

  // Conta nova segue a regra forte; quem já tem conta entra com a senha que tem.
  const passwordIssue = mode === 'criar' ? passwordProblem(password, email) : null;
  const passwordOk = password.length >= (mode === 'criar' ? 8 : 6) && !passwordIssue;
  const fullNameOk = fullName.trim().split(/\s+/).length >= 2;
  // O apelido acompanha o primeiro nome até a pessoa mexer nele.
  const changeFullName = (v: string) => {
    setFullName(v);
    if (!nickTouched) setNickname(v.trim().split(/\s+/)[0] ?? '');
  };
  const canSubmit =
    !busy &&
    validEmail(email) &&
    (mode === 'esqueci' || (passwordOk && (mode === 'entrar' || (accepted && fullNameOk && nickname.trim().length > 0))));

  const submit = async () => {
    if (!supabase || !canSubmit) return;
    setBusy(true);
    setMsg(null);
    const mail = email.trim().toLowerCase();
    try {
      if (mode === 'criar') {
        const { data, error } = await supabase.auth.signUp({
          email: mail,
          password,
          options: {
            emailRedirectTo: siteUrl('/'),
            data: {
              full_name: fullName.trim().replace(/\s+/g, ' '),
              nickname: nickname.trim(),
              ...(invite ? { referred_by: invite } : {}),
            },
          },
        });
        if (error) throw error;
        if (invite) void clearInvite();
        // Com confirmação de e-mail ligada, a sessão só existe depois do link.
        if (!data.session) {
          setMsg({ ok: true, text: `Enviamos um link para ${mail}. Abra o e-mail, toque no link e depois entre aqui com a sua senha.` });
          setMode('entrar');
        } else {
          router.replace('/');
        }
      } else if (mode === 'entrar') {
        const { error } = await supabase.auth.signInWithPassword({ email: mail, password });
        if (error) throw error;
        router.replace('/');
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(mail, { redirectTo: siteUrl('/nova-senha') });
        if (error) throw error;
        setMsg({ ok: true, text: `Se existir uma conta com ${mail}, chega um link para criar uma senha nova. Veja também o spam.` });
      }
    } catch (e) {
      setMsg({ text: authErrorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  const title = mode === 'criar' ? 'Criar sua conta' : mode === 'entrar' ? 'Entrar' : 'Esqueci a senha';

  return (
    <Screen title={title} back>
      {mode !== 'esqueci' && (
        <Chips
          options={[
            { value: 'criar', label: 'Criar conta' },
            { value: 'entrar', label: 'Já tenho conta' },
          ]}
          value={mode}
          onChange={(m) => {
            setMode(m);
            setMsg(null);
          }}
        />
      )}

      {mode === 'criar' && invite ? (
        <Card variant="inner">
          <Row gap={S.sm}>
            <IconBadge icon="gift" color={C.gold} size={26} />
            <T variant="small" style={{ flex: 1 }}>Você chegou pelo convite de um amigo. Quando o Pro abrir, vocês dois ganham 1 mês grátis.</T>
          </Row>
        </Card>
      ) : null}

      {mode === 'criar' && (
        <Card>
          <Field
            label="Nome completo"
            value={fullName}
            onChangeText={changeFullName}
            placeholder="Ex.: Maria Souza Lima"
            autoCapitalize="words"
            autoComplete="name"
            textContentType="name"
            hint={fullName.trim() && !fullNameOk ? 'Escreva nome e sobrenome.' : undefined}
          />
          <Field
            label="Como quer ser chamado?"
            value={nickname}
            onChangeText={(v) => {
              setNickTouched(true);
              setNickname(v);
            }}
            placeholder="Ex.: Mari"
            autoCapitalize="words"
            hint="É assim que o app vai falar com você."
          />
        </Card>
      )}

      <Card>
        <Field
          label="E-mail"
          value={email}
          onChangeText={setEmail}
          placeholder="voce@email.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          autoCorrect={false}
          textContentType="emailAddress"
        />
        {mode !== 'esqueci' && (
          <Field
            label="Senha"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoComplete={mode === 'criar' ? 'new-password' : 'current-password'}
            textContentType={mode === 'criar' ? 'newPassword' : 'password'}
            hint={mode === 'criar' ? (password && passwordIssue ? passwordIssue : 'Pelo menos 8 caracteres, com letras e números.') : undefined}
            onSubmitEditing={submit}
          />
        )}
        {mode === 'esqueci' && <T variant="small">Mandamos um link para você criar uma senha nova.</T>}
      </Card>

      {mode === 'criar' && (
        <Card variant="inner" onPress={() => setAccepted(!accepted)}>
          <Row gap={S.sm} style={{ alignItems: 'flex-start' }}>
            <View
              style={{
                width: 22,
                height: 22,
                borderRadius: 6,
                borderWidth: 2,
                borderColor: accepted ? C.gold : C.faint,
                backgroundColor: accepted ? C.gold : 'transparent',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {accepted && <T variant="bodyStrong" color={C.goldInk}>✓</T>}
            </View>
            <T variant="small" style={{ flex: 1 }}>
              Li e aceito os{' '}
              <T variant="small" color={C.gold} onPress={() => router.push('/termos')}>Termos de Uso</T> e a{' '}
              <T variant="small" color={C.gold} onPress={() => router.push('/privacidade')}>Política de Privacidade</T>.
            </T>
          </Row>
        </Card>
      )}

      {msg && (
        <Card variant={msg.ok ? 'inner' : 'alert'}>
          <T variant="small" color={msg.ok ? C.mint : C.coral}>{msg.text}</T>
        </Card>
      )}

      <Button
        label={busy ? 'Aguarde...' : mode === 'criar' ? 'Criar conta grátis' : mode === 'entrar' ? 'Entrar' : 'Enviar link'}
        disabled={!canSubmit}
        onPress={submit}
      />

      {mode === 'entrar' && (
        <T variant="small" color={C.gold} style={{ textAlign: 'center' }} onPress={() => { setMode('esqueci'); setMsg(null); }}>
          Esqueci a senha
        </T>
      )}
      {mode === 'esqueci' && (
        <T variant="small" color={C.gold} style={{ textAlign: 'center' }} onPress={() => { setMode('entrar'); setMsg(null); }}>
          Voltar para entrar
        </T>
      )}

      <Card variant="inner">
        <Row gap={S.sm}>
          <IconBadge icon="lock-closed" color={C.mint} size={26} />
          <T variant="small" style={{ flex: 1 }}>
            Sua conta guarda seus dados com segurança e leva tudo para o celular e o computador. Só você acessa. Nada é vendido.
          </T>
        </Row>
      </Card>
    </Screen>
  );
}

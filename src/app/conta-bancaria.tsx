import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { accountBalance, bankById, guessBank, initialBalanceFor, type AccountKind, type FinanceState } from '@/core';
import { useFinance } from '@/store/useFinance';
import { BankPicker } from '@/ui/bank';
import { Button, Card, Chips, Field, MoneyField, Screen, T } from '@/ui/components';
import { C } from '@/ui/theme';

const KINDS: { value: AccountKind; label: string }[] = [
  { value: 'corrente', label: 'Conta corrente' },
  { value: 'poupanca', label: 'Poupança / reserva' },
  { value: 'carteira', label: 'Dinheiro vivo' },
  { value: 'beneficio', label: 'Vale (VR/VA)' },
];

/** Conta bancária ou carteira: criar, editar banco/apelido, corrigir o saldo de hoje e apagar. */
export default function ContaBancaria() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const s = useFinance();
  const acc = id ? s.accounts.find((a) => a.id === id) : undefined;
  const [bank, setBank] = useState(acc?.bank ?? (acc ? guessBank(acc.name)?.id : undefined));
  const [name, setName] = useState(acc?.name ?? '');
  const [kind, setKind] = useState<AccountKind>(acc?.kind ?? 'corrente');
  const [balance, setBalance] = useState(acc ? accountBalance(s as FinanceState, acc.id) : 0);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const used = acc ? s.transactions.filter((t) => t.accountId === acc.id).length : 0;

  const save = () => {
    const finalName = name.trim() || bankById(bank)?.name || 'Conta';
    const initialBalance = acc ? initialBalanceFor(s as FinanceState, acc.id, balance) : balance;
    s.upsertAccount({ id: acc?.id, name: finalName, kind, initialBalance, bank });
    router.back();
  };

  return (
    <Screen title={acc ? 'Editar conta' : 'Nova conta'} back>
      <Card>
        <T variant="label">Banco</T>
        <BankPicker value={bank} onChange={setBank} />
        <Field label="Apelido (opcional)" value={name} onChangeText={setName} placeholder={bankById(bank)?.name ?? 'Ex.: Conta corrente, Reserva'} />
        <T variant="label">Tipo</T>
        <Chips options={KINDS} value={kind} onChange={setKind} />
        <MoneyField label="Saldo de hoje" value={balance} onChange={setBalance} />
        {acc && <T variant="small">Corrigir o saldo não mexe nos lançamentos: o app ajusta o ponto de partida da conta.</T>}
      </Card>
      <Button label="Salvar" onPress={save} disabled={!bank && !name.trim()} />
      {acc &&
        s.accounts.length > 1 &&
        (confirmDelete ? (
          <Card variant="alert">
            <T>
              {used
                ? `Apagar esta conta? Os ${used} lançamentos dela continuam no extrato, mas deixam de contar no saldo.`
                : 'Apagar esta conta?'}
            </T>
            <Button
              label="Sim, apagar"
              variant="danger"
              onPress={() => {
                s.deleteAccount(acc.id);
                router.back();
              }}
            />
            <Button label="Cancelar" variant="ghost" onPress={() => setConfirmDelete(false)} />
          </Card>
        ) : (
          <Button label="Apagar conta" variant="danger" onPress={() => setConfirmDelete(true)} />
        ))}
      {acc && s.accounts.length === 1 && <T variant="small" color={C.faint}>Esta é sua única conta, por isso não dá para apagar.</T>}
    </Screen>
  );
}

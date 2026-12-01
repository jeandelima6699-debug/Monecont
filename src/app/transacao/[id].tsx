import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { balanceSince, formatBRL, formatDateBR, isBeforeBalance, monthLabel, transactionLinks } from '@/core';
import { useFinance } from '@/store/useFinance';
import { Button, Card, Chips, Empty, Field, Money, Screen, Spread, T, type IconName } from '@/ui/components';
import { C } from '@/ui/theme';

export default function EditTransaction() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useFinance();
  const t = s.transactions.find((x) => x.id === id);
  const [description, setDescription] = useState(t?.description ?? '');
  const [categoryId, setCategoryId] = useState(t?.categoryId ?? 'outros');
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!t) {
    return (
      <Screen title="Transação" back>
        <Empty icon="alert-circle" title="Transação não encontrada" body="Ela pode ter sido apagada." />
      </Screen>
    );
  }
  const links = transactionLinks(s, t.id);
  const owner = t.cardId ? s.cards.find((c) => c.id === t.cardId)?.name : s.accounts.find((a) => a.id === t.accountId)?.name;
  const payAcc = links.invoicePayment ? s.accounts.find((a) => a.id === links.invoicePayment!.payment.accountId)?.name : undefined;
  const remove = (withRecurrence: boolean, withInvoicePayment = false) => {
    s.deleteTransaction(t.id, { withRecurrence, withInvoicePayment });
    router.back();
  };
  const cats = s.categories.filter((c) => (t.amount > 0 ? c.group === 'renda' || c.group === 'movimentacao' : c.group !== 'renda'));

  return (
    <Screen title="Transação" back>
      <Card>
        <Spread>
          <T variant="small">{formatDateBR(t.date)}/{t.date.slice(0, 4)} · {t.source === 'manual' ? 'lançada à mão' : 'importada'}</T>
          <Money value={t.amount} sign color={t.amount > 0 ? C.mint : C.text} />
        </Spread>
        <Field label="Descrição" value={description} onChangeText={setDescription} />
      </Card>
      <T variant="label">Categoria</T>
      <Chips options={cats.map((c) => ({ value: c.id, label: c.name, icon: c.icon as IconName, color: c.color }))} value={categoryId} onChange={setCategoryId} />
      {categoryId !== t.categoryId && <T variant="small">O app vai lembrar dessa categoria para este estabelecimento.</T>}
      {t.accountId && isBeforeBalance(s, t.accountId, t.date) ? (
        <Card variant="inner">
          <T variant="small" color={C.text}>
            {`Este lançamento é de antes de ${formatDateBR(balanceSince(s, t.accountId) ?? t.date).slice(0, 5)}, dia em que você informou o saldo do ${owner ?? 'conta'}.`}
          </T>
          <Chips
            options={[
              { value: 'sim', label: 'Já estava no saldo' },
              { value: 'nao', label: t.amount < 0 ? 'Descontar do saldo' : 'Somar ao saldo' },
            ]}
            value={t.inOpeningBalance ? 'sim' : 'nao'}
            onChange={(v) => s.updateTransaction(t.id, { inOpeningBalance: v === 'sim' ? true : undefined })}
          />
        </Card>
      ) : null}
      <Button
        label="Salvar"
        onPress={() => {
          s.updateTransaction(t.id, { description: description.trim() || t.description, categoryId });
          router.back();
        }}
      />
      {confirmDelete ? (
        <Card variant="alert">
          <T variant="bodyStrong">Apagar este lançamento? Não dá para desfazer.</T>
          <T variant="small" color={C.text}>
            {t.cardId
              ? `${formatBRL(Math.abs(t.amount))} sai da fatura${owner ? ` do ${owner}` : ''}.`
              : t.inOpeningBalance
                ? `O saldo do ${owner ?? 'conta'} não muda: este lançamento já estava no saldo informado.`
                : `${formatBRL(Math.abs(t.amount))} ${t.amount < 0 ? 'volta para' : 'sai de'} ${owner ? `${owner}` : 'sua conta'}.`}
          </T>
          {links.recurrence ? (
            links.recurrence.onlyThis ? (
              <T variant="small" color={C.text}>
                {`Ele está ligado à ${links.recurrence.recurrence.kind === 'receita' ? 'receita' : 'despesa'} fixa “${links.recurrence.recurrence.name}” (${formatBRL(Math.abs(links.recurrence.recurrence.amount))} todo dia ${links.recurrence.recurrence.dayOfMonth}), que não tem outro lançamento. Se foi engano, apague a fixa junto: senão ela continua entrando na conta do seu livre para gastar.`}
              </T>
            ) : (
              <T variant="small" color={C.text}>
                {`É o pagamento de ${monthLabel(links.recurrence.month, true)} da fixa “${links.recurrence.recurrence.name}”. A fixa continua e volta para “a pagar” neste mês.`}
              </T>
            )
          ) : null}
          {links.bill ? <T variant="small" color={C.text}>{`A conta “${links.bill.name}” volta para “a pagar”.`}</T> : null}
          {links.invoice ? (
            <T variant="small" color={C.text}>{`A fatura de ${monthLabel(links.invoice.month, true)} do ${links.invoice.card.name} volta para “a pagar”.`}</T>
          ) : null}
          {links.invoicePayment ? (
            <T variant="small" color={C.text}>
              {`A fatura de ${monthLabel(links.invoicePayment.month, true)} do ${links.invoicePayment.card.name}, onde esta compra caiu, foi marcada como paga no app com ${formatBRL(Math.abs(links.invoicePayment.payment.amount))}${payAcc ? ` saindo do ${payAcc}` : ''}. Se a compra foi engano, apague o pagamento junto para o dinheiro voltar para a conta.`}
            </T>
          ) : null}
          {links.invoicePayment ? (
            <>
              <Button label="Apagar a compra e o pagamento" variant="danger" onPress={() => remove(false, true)} />
              <Button label="Apagar só a compra" variant="ghost" onPress={() => remove(false)} />
            </>
          ) : links.recurrence?.onlyThis ? (
            <>
              <Button label="Apagar o lançamento e a fixa" variant="danger" onPress={() => remove(true)} />
              <Button label="Apagar só o lançamento" variant="ghost" onPress={() => remove(false)} />
            </>
          ) : (
            <Button label="Sim, apagar" variant="danger" onPress={() => remove(false)} />
          )}
          <Button label="Cancelar" variant="ghost" onPress={() => setConfirmDelete(false)} />
        </Card>
      ) : (
        <Button label="Apagar lançamento" variant="danger" onPress={() => setConfirmDelete(true)} />
      )}
    </Screen>
  );
}

import { accountBalance } from './budget';
import { normalizeText } from './text';
import type { Account, Cents, FinanceState, ID } from './types';

/**
 * Bancos e carteiras mais usados no Brasil.
 * Só nome e cor: logos são marcas registradas e não entram no app.
 */
export interface Bank {
  id: string;
  name: string;
  /** Sigla curta para o selo (2 letras). */
  short: string;
  color: string;
  /** Palavras que identificam o banco no nome de uma conta ou cartão. */
  keys: string[];
}

export const BANKS: Bank[] = [
  { id: 'nubank', name: 'Nubank', short: 'Nu', color: '#9B4DE0', keys: ['nubank', 'nu pagamentos', 'roxinho'] },
  { id: 'itau', name: 'Itaú', short: 'It', color: '#EC7000', keys: ['itau', 'personnalite', 'iti'] },
  { id: 'bradesco', name: 'Bradesco', short: 'Br', color: '#E0284F', keys: ['bradesco', 'next'] },
  { id: 'bb', name: 'Banco do Brasil', short: 'BB', color: '#F5D92A', keys: ['banco do brasil', 'bb', 'ourocard'] },
  { id: 'caixa', name: 'Caixa', short: 'Cx', color: '#2E8BD6', keys: ['caixa', 'cef'] },
  { id: 'santander', name: 'Santander', short: 'Sa', color: '#F03A3A', keys: ['santander'] },
  { id: 'inter', name: 'Inter', short: 'In', color: '#FF8A1F', keys: ['inter'] },
  { id: 'c6', name: 'C6 Bank', short: 'C6', color: '#B8C0CC', keys: ['c6'] },
  { id: 'picpay', name: 'PicPay', short: 'Pp', color: '#21C25E', keys: ['picpay'] },
  { id: 'mercadopago', name: 'Mercado Pago', short: 'MP', color: '#2BB8F0', keys: ['mercado pago', 'mercadopago'] },
  { id: 'pagbank', name: 'PagBank', short: 'Pb', color: '#1BB99A', keys: ['pagbank', 'pagseguro'] },
  { id: 'btg', name: 'BTG Pactual', short: 'BT', color: '#5B8DEF', keys: ['btg'] },
  { id: 'xp', name: 'XP', short: 'XP', color: '#D4D4D4', keys: ['xp'] },
  { id: 'sicoob', name: 'Sicoob', short: 'Sc', color: '#00A091', keys: ['sicoob'] },
  { id: 'sicredi', name: 'Sicredi', short: 'Si', color: '#5DBB46', keys: ['sicredi'] },
  { id: 'banrisul', name: 'Banrisul', short: 'Bn', color: '#3B82D6', keys: ['banrisul'] },
  { id: 'neon', name: 'Neon', short: 'Ne', color: '#26D9F2', keys: ['neon'] },
  { id: 'outro', name: 'Outro', short: '··', color: '#8A9FBA', keys: [] },
];

export function bankById(id: string | undefined): Bank | undefined {
  return id ? BANKS.find((b) => b.id === id) : undefined;
}

/** Descobre o banco pelo nome que a pessoa deu à conta ou ao cartão ("Nubank", "Itaú Personnalité"). */
export function guessBank(name: string): Bank | undefined {
  const words = ` ${normalizeText(name)} `;
  return BANKS.find((b) => b.keys.some((k) => words.includes(` ${normalizeText(k)} `)));
}

export interface AccountLine {
  account: Account;
  bank?: Bank;
  balance: Cents;
}

export interface MoneyOverview {
  total: Cents;
  lines: AccountLine[];
}

/** "Seu dinheiro": saldo de cada conta com o banco, e o total. Maior saldo primeiro. */
export function moneyOverview(state: FinanceState): MoneyOverview {
  const lines = state.accounts
    .map((account) => ({ account, bank: bankById(account.bank) ?? guessBank(account.name), balance: accountBalance(state, account.id) }))
    .sort((a, b) => b.balance - a.balance);
  return { total: lines.reduce((acc, l) => acc + l.balance, 0), lines };
}

/**
 * Saldo inicial que faz a conta mostrar `currentBalance` hoje, considerando os lançamentos já feitos nela.
 * Usado quando a pessoa corrige o saldo de uma conta existente.
 */
export function initialBalanceFor(state: FinanceState, accountId: ID, currentBalance: Cents): Cents {
  const moved = state.transactions.filter((t) => t.accountId === accountId && !t.inOpeningBalance).reduce((acc, t) => acc + t.amount, 0);
  return currentBalance - moved;
}

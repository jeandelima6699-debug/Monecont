import { router } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, View } from "react-native";

import {
  bankById,
  formatDateBR,
  parseBackup,
  today,
  type BackupSummary,
  type FinanceState,
  type Objective,
} from "@/core";
import { pickBackupText } from "@/lib/backupFile";
import { useCloud } from "@/store/cloud";
import { useFinance } from "@/store/useFinance";
import { BankBadge, BankPicker } from "@/ui/bank";
import { LogoMark } from "@/ui/brand";
import {
  Button,
  Card,
  Chips,
  Field,
  IconBadge,
  MoneyField,
  Row,
  Screen,
  Spread,
  T,
  type IconName,
} from "@/ui/components";
import { C, S } from "@/ui/theme";

const OBJECTIVES: {
  id: Objective;
  title: string;
  body: string;
  icon: IconName;
  color: string;
}[] = [
  {
    id: "sair_dividas",
    title: "Sair das dívidas",
    body: "Parar de pagar juros e respirar de novo.",
    icon: "unlink",
    color: C.coral,
  },
  {
    id: "reserva",
    title: "Montar minha reserva",
    body: "Ter dinheiro guardado para imprevistos.",
    icon: "shield-checkmark",
    color: C.mint,
  },
  {
    id: "comprar",
    title: "Comprar algo planejado",
    body: "Carro, viagem, casa: à vista e sem aperto.",
    icon: "bag-check",
    color: C.blue,
  },
  {
    id: "investir",
    title: "Investir mais",
    body: "Fazer o dinheiro trabalhar por mim.",
    icon: "trending-up",
    color: C.gold,
  },
  {
    id: "controle",
    title: "Ter controle",
    body: "Saber para onde o dinheiro vai, sem susto.",
    icon: "compass",
    color: C.amber,
  },
];

const HOW: { title: string; body: string }[] = [
  {
    title: "Conte onde seu dinheiro está",
    body: "Contas, cartões e salário. Leva uns 2 minutos.",
  },
  {
    title: "Comece de hoje",
    body: "Não precisa olhar para trás. O app parte do seu saldo de hoje e te diz quanto dá para gastar por dia.",
  },
  {
    title: "Receba o seu plano",
    body: "Quanto está livre para gastar, como ficam os próximos 12 meses e o próximo passo.",
  },
];

const ROLES: {
  icon: IconName;
  color: string;
  title: string;
  question: string;
}[] = [
  {
    icon: "wallet",
    color: C.mint,
    title: "Registro",
    question: "Onde está meu dinheiro?",
  },
  {
    icon: "calendar",
    color: C.blue,
    title: "Projeção",
    question: "Como ele vai estar nos próximos meses?",
  },
  {
    icon: "sparkles",
    color: C.gold,
    title: "Consultor",
    question: "O que eu faço agora?",
  },
];

const STEPS = 4;

interface AccountDraft {
  key: number;
  bank?: string;
  name: string;
  balance: number;
}

interface CardDraft {
  key: number;
  bank?: string;
  name: string;
  limit: number;
  closing: string;
  due: string;
}

const validDay = (v: string) => Number(v) >= 1 && Number(v) <= 31;

export default function Onboarding() {
  const completeOnboarding = useFinance((s) => s.completeOnboarding);
  const restoreBackup = useFinance((s) => s.restoreBackup);
  const cloud = useCloud((s) => s.status);
  const signupNickname = useCloud((s) => s.nickname);
  const signupFullName = useCloud((s) => s.fullName);
  const needsAccount = cloud === "signedOut";
  const nextKey = useRef(1);
  const key = () => nextKey.current++;

  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  // Quem criou a conta já disse o nome: não pergunta de novo.
  const knownName = !name && signupNickname ? signupNickname : "";
  const [objective, setObjective] = useState<Objective | null>(null);
  const [incomeMode, setIncomeMode] = useState<"fixa" | "varia">("fixa");
  const [income, setIncome] = useState(0);
  const [incomeDay, setIncomeDay] = useState("5");
  const [accounts, setAccounts] = useState<AccountDraft[]>([
    { key: 0, name: "", balance: 0 },
  ]);
  const [cards, setCards] = useState<CardDraft[]>([]);
  const [pendingRestore, setPendingRestore] = useState<{
    state: FinanceState;
    summary: BackupSummary;
  } | null>(null);
  const [restoreMsg, setRestoreMsg] = useState("");

  const patchAccount = (k: number, patch: Partial<AccountDraft>) =>
    setAccounts((l) => l.map((a) => (a.key === k ? { ...a, ...patch } : a)));
  const patchCard = (k: number, patch: Partial<CardDraft>) =>
    setCards((l) => l.map((c) => (c.key === k ? { ...c, ...patch } : c)));

  const finish = (next: "/") => {
    completeOnboarding({
      name: (name || knownName).trim(),
      fullName: signupFullName,
      objective: objective ?? "controle",
      accounts: accounts.map((a) => ({
        name: a.name.trim() || bankById(a.bank)?.name || "Conta corrente",
        kind: "corrente",
        initialBalance: a.balance,
        bank: a.bank,
      })),
      cards: cards.map((c) => ({
        name:
          c.name.trim() ||
          (c.bank && c.bank !== "outro" ? bankById(c.bank)?.name : undefined) ||
          "Cartão de crédito",
        limit: c.limit,
        closingDay: Number(c.closing),
        dueDay: Number(c.due),
        color: bankById(c.bank)?.color ?? "#8A9FBA",
        bank: c.bank,
      })),
      income:
        incomeMode === "fixa" && income > 0
          ? {
              amount: income,
              day: Math.min(31, Math.max(1, Number(incomeDay) || 5)),
            }
          : undefined,
    });
    router.replace(next);
  };

  const chooseBackup = async () => {
    setRestoreMsg("");
    try {
      const text = await pickBackupText();
      if (text === null) return;
      const res = parseBackup(text, today());
      if (!res.ok) setRestoreMsg(res.error);
      else setPendingRestore({ state: res.state, summary: res.summary });
    } catch (e) {
      setRestoreMsg(
        `Não deu para ler o arquivo. ${e instanceof Error ? e.message : ""}`.trim(),
      );
    }
  };

  if (step === 0) {
    return (
      <Screen>
        <View style={{ gap: S.xl, paddingTop: 32 }}>
          <View style={{ gap: S.md }}>
            <LogoMark size={76} />
            <T variant="title" style={{ fontSize: 40, letterSpacing: -1 }}>
              Mone
              <T variant="title" color={C.gold} style={{ fontSize: 40 }}>
                cont
              </T>
            </T>
            <T variant="h2" style={{ lineHeight: 28 }}>
              Seu consultor financeiro, com alma de jogo.
            </T>
            <T variant="muted">
              Em 5 minutos por semana você sabe para onde o dinheiro vai, como
              ele vai estar nos próximos meses e qual é o próximo passo.
            </T>
          </View>

          <View style={{ gap: S.sm }}>
            <T variant="label">Como funciona</T>
            {HOW.map((h, i) => (
              <Row
                key={h.title}
                gap={S.md}
                style={{ alignItems: "flex-start" }}
              >
                <View
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 15,
                    backgroundColor: C.gold,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <T variant="bodyStrong" color={C.goldInk}>
                    {String(i + 1)}
                  </T>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <T variant="bodyStrong">{h.title}</T>
                  <T variant="small">{h.body}</T>
                </View>
              </Row>
            ))}
          </View>

          <View style={{ gap: S.sm }}>
            <T variant="label">O que ele faz por você</T>
            <Row gap={S.sm} style={{ alignItems: "stretch" }}>
              {ROLES.map((r) => (
                <Card key={r.title} style={{ flex: 1, gap: 6, padding: S.md }}>
                  <IconBadge icon={r.icon} color={r.color} size={30} />
                  <T variant="bodyStrong">{r.title}</T>
                  <T variant="small">{r.question}</T>
                </Card>
              ))}
            </Row>
          </View>

          <Card variant="inner" style={{ gap: S.sm }}>
            <Row gap={S.sm}>
              <IconBadge icon="lock-closed" color={C.mint} size={26} />
              <T variant="small" style={{ flex: 1 }}>
                {cloud === "disabled"
                  ? "Seus dados ficam só neste aparelho. Nada é vendido, nada é enviado para servidores."
                  : "Seus dados ficam guardados na sua conta, iguais no celular e no computador. Só você acessa. Nada é vendido."}
              </T>
            </Row>
            <Row gap={S.sm}>
              <IconBadge icon="gift" color={C.gold} size={26} />
              <T variant="small" style={{ flex: 1 }}>
                Grátis de verdade no essencial.{" "}
                <T
                  variant="small"
                  color={C.gold}
                  onPress={() => router.push("/planos")}
                >
                  Conheça os planos
                </T>
              </T>
            </Row>
          </Card>

          {pendingRestore ? (
            <Card variant="alert">
              <T>
                {`Usar o backup${pendingRestore.summary.exportedAt ? ` de ${formatDateBR(pendingRestore.summary.exportedAt.slice(0, 10))}` : ""}` +
                  `${pendingRestore.summary.name ? ` de ${pendingRestore.summary.name}` : ""}? ` +
                  `Ele tem ${pendingRestore.summary.transactions} lançamento(s), ${pendingRestore.summary.accounts} conta(s) e ${pendingRestore.summary.cards} cartão(ões).`}
              </T>
              <Button
                label="Sim, usar este backup"
                onPress={() => {
                  restoreBackup(pendingRestore.state);
                  router.replace(
                    pendingRestore.state.profile.onboarded
                      ? "/"
                      : "/onboarding",
                  );
                }}
              />
              <Button
                label="Cancelar"
                variant="ghost"
                onPress={() => setPendingRestore(null)}
              />
            </Card>
          ) : needsAccount ? (
            <View style={{ gap: S.sm }}>
              <Button
                label="Criar conta grátis"
                onPress={() =>
                  router.push({
                    pathname: "/entrar",
                    params: { modo: "criar" },
                  })
                }
              />
              <Button
                label="Já tenho conta"
                variant="ghost"
                onPress={() =>
                  router.push({
                    pathname: "/entrar",
                    params: { modo: "entrar" },
                  })
                }
              />
            </View>
          ) : (
            <View style={{ gap: S.sm }}>
              <Button label="Começar agora" onPress={() => setStep(1)} />
              <Button
                label="Já tenho um backup"
                icon="cloud-upload"
                variant="ghost"
                onPress={chooseBackup}
              />
              {restoreMsg ? (
                <T variant="small" color={C.coral}>
                  {restoreMsg}
                </T>
              ) : null}
            </View>
          )}
        </View>
      </Screen>
    );
  }

  const header = (
    <Spread>
      <T variant="small">
        Passo {step} de {STEPS}
      </T>
      <Pressable onPress={() => setStep(step - 1)} hitSlop={8}>
        <T variant="small" color={C.gold}>
          Voltar
        </T>
      </Pressable>
    </Spread>
  );

  if (step === 1) {
    return (
      <Screen>
        {header}
        <T variant="title">O que você quer que o dinheiro faça por você?</T>
        <T variant="muted">
          Tudo no app se ajusta a isso: conselhos, plano do mês e missões. Dá
          para mudar depois.
        </T>
        {knownName ? (
          <T variant="small">
            {`Vou te chamar de ${knownName}. Dá para mudar em Ajustes.`}
          </T>
        ) : (
          <Field
            label="Como quer ser chamado?"
            value={name}
            onChangeText={setName}
            placeholder="Seu nome"
            autoCapitalize="words"
          />
        )}
        <View style={{ gap: S.sm }}>
          {OBJECTIVES.map((o) => {
            const on = objective === o.id;
            return (
              <Card
                key={o.id}
                onPress={() => setObjective(o.id)}
                style={
                  on
                    ? { borderWidth: 1, borderColor: C.gold }
                    : { borderWidth: 1, borderColor: "transparent" }
                }
              >
                <Row gap={S.md}>
                  <IconBadge icon={o.icon} color={o.color} size={38} />
                  <View style={{ flex: 1 }}>
                    <T variant="bodyStrong">{o.title}</T>
                    <T variant="small">{o.body}</T>
                  </View>
                </Row>
              </Card>
            );
          })}
        </View>
        <Button
          label="Continuar"
          onPress={() => setStep(2)}
          disabled={!objective}
        />
      </Screen>
    );
  }

  if (step === 2) {
    return (
      <Screen>
        {header}
        <T variant="title">Quanto entra por mês?</T>
        <T variant="muted">
          Com a sua renda o app calcula quanto está livre para gastar e projeta
          os próximos 12 meses. Ela vira uma receita fixa, que você ajusta
          quando quiser.
        </T>
        <Chips
          options={[
            { value: "fixa", label: "Tenho salário fixo", icon: "briefcase" },
            { value: "varia", label: "Minha renda varia", icon: "pulse" },
          ]}
          value={incomeMode}
          onChange={setIncomeMode}
        />
        {incomeMode === "fixa" ? (
          <Card>
            <MoneyField
              label="Salário líquido (o que cai na conta)"
              value={income}
              onChange={setIncome}
              big
            />
            <Field
              label="Dia em que cai"
              value={incomeDay}
              onChangeText={setIncomeDay}
              keyboardType="number-pad"
              maxLength={2}
              placeholder="5"
            />
            <T variant="small">
              Recebe em duas vezes ou tem outra renda fixa? Depois é só
              adicionar em Lançar, com “Repete todo mês”.
            </T>
          </Card>
        ) : (
          <Card variant="inner">
            <T variant="small">
              Sem problema. O app aprende sua renda média com o que você for
              lançando.
            </T>
          </Card>
        )}
        <Button
          label="Continuar"
          onPress={() => setStep(3)}
          disabled={
            incomeMode === "fixa" && (income <= 0 || !validDay(incomeDay))
          }
        />
      </Screen>
    );
  }

  if (step === 3) {
    const cardsOk = cards.every((c) => validDay(c.closing) && validDay(c.due));
    return (
      <Screen>
        {header}
        <T variant="title">Onde seu dinheiro fica?</T>
        <T variant="muted">
          Adicione todas as contas e cartões que você usa. Com tudo junto, o app
          mostra o total e cada banco separado.
        </T>

        <T variant="label">Contas</T>
        {accounts.map((a, i) => (
          <Card key={a.key}>
            <Spread>
              <Row gap={S.sm}>
                <BankBadge bank={bankById(a.bank)} size={28} />
                <T variant="h3">
                  {a.name.trim() || bankById(a.bank)?.name || `Conta ${i + 1}`}
                </T>
              </Row>
              {accounts.length > 1 && (
                <Pressable
                  onPress={() =>
                    setAccounts((l) => l.filter((x) => x.key !== a.key))
                  }
                  hitSlop={8}
                >
                  <T variant="small" color={C.coral}>
                    Remover
                  </T>
                </Pressable>
              )}
            </Spread>
            <T variant="label">Banco</T>
            <BankPicker
              value={a.bank}
              onChange={(b) => patchAccount(a.key, { bank: b })}
            />
            <Field
              label="Apelido (opcional)"
              value={a.name}
              onChangeText={(v) => patchAccount(a.key, { name: v })}
              placeholder="Ex.: Conta corrente, Reserva"
            />
            <MoneyField
              label="Saldo de hoje"
              value={a.balance}
              onChange={(v) => patchAccount(a.key, { balance: v })}
            />
          </Card>
        ))}
        <Button
          label="Adicionar outra conta"
          icon="add"
          variant="ghost"
          onPress={() =>
            setAccounts((l) => [...l, { key: key(), name: "", balance: 0 }])
          }
        />

        <T variant="label">Cartões de crédito</T>
        {cards.length === 0 && (
          <Card variant="inner">
            <T variant="small">
              Com o fechamento e o vencimento, o app calcula suas faturas
              futuras, as parcelas e o melhor dia de compra.
            </T>
          </Card>
        )}
        {cards.map((c, i) => (
          <Card key={c.key}>
            <Spread>
              <Row gap={S.sm}>
                <BankBadge bank={bankById(c.bank)} size={28} fallback="card" />
                <T variant="h3">
                  {c.name.trim() || bankById(c.bank)?.name || `Cartão ${i + 1}`}
                </T>
              </Row>
              <Pressable
                onPress={() =>
                  setCards((l) => l.filter((x) => x.key !== c.key))
                }
                hitSlop={8}
              >
                <T variant="small" color={C.coral}>
                  Remover
                </T>
              </Pressable>
            </Spread>
            <T variant="label">Banco do cartão</T>
            <BankPicker
              value={c.bank}
              onChange={(b) => patchCard(c.key, { bank: b })}
            />
            <Field
              label="Nome (opcional)"
              value={c.name}
              onChangeText={(v) => patchCard(c.key, { name: v })}
              placeholder="Ex.: Nubank Ultravioleta"
            />
            <MoneyField
              label="Limite"
              value={c.limit}
              onChange={(v) => patchCard(c.key, { limit: v })}
            />
            <Row gap={S.md}>
              <View style={{ flex: 1 }}>
                <Field
                  label="Dia que fecha"
                  value={c.closing}
                  onChangeText={(v) => patchCard(c.key, { closing: v })}
                  keyboardType="number-pad"
                  placeholder="28"
                  maxLength={2}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Field
                  label="Dia que vence"
                  value={c.due}
                  onChangeText={(v) => patchCard(c.key, { due: v })}
                  keyboardType="number-pad"
                  placeholder="5"
                  maxLength={2}
                />
              </View>
            </Row>
          </Card>
        ))}
        <Button
          label={
            cards.length
              ? "Adicionar outro cartão"
              : "Adicionar cartão de crédito"
          }
          icon="card"
          variant="ghost"
          onPress={() =>
            setCards((l) => [
              ...l,
              { key: key(), name: "", limit: 0, closing: "", due: "" },
            ])
          }
        />
        {!cardsOk && (
          <T variant="small" color={C.coral}>
            Preencha o dia que fecha e o dia que vence de cada cartão (1 a 31).
          </T>
        )}
        <Button
          label="Continuar"
          onPress={() => setStep(4)}
          disabled={!cardsOk}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      {header}
      <T variant="title">Seu ponto de partida é hoje</T>
      <T variant="muted">
        Não importa se é dia 1 ou dia 20. O app começa pelo dinheiro que você
        tem agora e mostra quanto dá para gastar por dia até o fim do mês (ou
        até o próximo salário).
      </T>
      {[
        {
          icon: "flag" as IconName,
          color: C.gold,
          title: "Hoje é o dia 1",
          body: "Seu saldo de agora é a linha de partida. O que passou, passou.",
        },
        {
          icon: "add-circle" as IconName,
          color: C.mint,
          title: "Registre o dia a dia",
          body: "Um toque no botão do meio: valor e categoria. Leva 10 segundos.",
        },
        {
          icon: "leaf" as IconName,
          color: C.blue,
          title: "30 dias de base",
          body: "Com um mês de registros, o consultor monta o plano com os seus números reais.",
        },
      ].map((h) => (
        <Card key={h.title}>
          <Row gap={S.md}>
            <IconBadge icon={h.icon} color={h.color} size={42} />
            <View style={{ flex: 1 }}>
              <T variant="bodyStrong">{h.title}</T>
              <T variant="small">{h.body}</T>
            </View>
          </Row>
        </Card>
      ))}
      <Button label="Começar minha jornada" icon="arrow-forward" onPress={() => finish("/")} />
    </Screen>
  );
}

# Monecont — contexto para continuar o trabalho

Leia também: @AGENTS.md (regras do Expo), @README.md (como rodar) e @PROJETO.md (visão completa do produto).

## Quem é o usuário e como falar com ele
- Dono do projeto: Jean. Fala português do Brasil; responda sempre em português.
- Pediu que o Claude aja como **expert em mentalidade e sucesso**: tom de mentor, direto, prático, sem enrolação.
- Ele analisa pelo resultado visual: mostre telas/prints quando mudar interface.

## O que é o produto
App de finanças pessoais que é um **consultor** com **design de jogo**, sem perder a seriedade.
Três papéis: Registro (onde está o dinheiro), Projeção (próximos 12 meses), Consultor (o que fazer agora).
Princípios decididos:
- Números primeiro, jogo em volta. XP só por comportamento (lançar, revisar, pagar em dia, guardar), nunca por gastar.
- Sem culpa: nada de streak que zera; "semanas organizadas".
- "Pague-se primeiro": aporte das metas sai antes do "livre para gastar".
- Reimportar extrato nunca duplica; lançamento manual é reconhecido quando aparece no extrato.
- Cálculo financeiro é código determinístico e testado. IA (Fase 2) explica e sugere, nunca é a fonte do saldo.
- Investimentos: só planejamento/educação (quanto, quando, qual classe). Recomendar produto específico exige registro CVM (Res. 19/2021).
- Grátis de verdade no essencial; Pro (~R$ 14,90/mês) para consultor avançado, Open Finance, PDF ilimitado, investimentos.

## Estado atual (Fase 1 concluída — novembro/2026)
- Expo SDK 58, Expo Router, TypeScript, Zustand + AsyncStorage (dados só no aparelho), react-native-svg.
- Visual escuro fixo, paleta **"Azul-profundo & Esmeralda"** desde 30/11/2026, escolhida por pesquisa de cor (PROJETO.md, seção 10): fundo azul-petróleo `#07161D`, esmeralda `#3DDC97` = ação/progresso/XP (o token ainda se chama `gold`), verde-água `mint` = positivo, `amber` = atenção, coral = alerta, `blue` = informação. **Sem roxo** na identidade (Jean: "as pessoas têm medo do roxo"); a "Ameixa & Lima" anterior foi descartada no mesmo dia. Cores de categoria roxas antigas são trocadas por `refreshCategoryColors` (migração v3 do store e ao restaurar backup/conta). Fontes Sora, Inter, JetBrains Mono. Tokens em `src/ui/theme.ts`. Barra de abas flutuante com o botão Lançar no meio; telas com título ganham barra compacta ao rolar; botões com mola e vibração leve (`tap()` em `src/ui/components.tsx`, `expo-haptics`).
- Núcleo em `src/core` (TypeScript puro, sem React), 40 testes Vitest passando.
- Telas prontas: boas-vindas, início, linha do tempo, lançar, metas, consultor, importar (OFX/CSV + colar texto), revisão, extrato, transação, contas a pagar, fixas, cartões, simulador "Posso comprar?", índice, ajustes.
- Testado no navegador (fluxo completo). **Ainda não testado em celular real** (lembretes por notificação só funcionam no celular).
- Backup: Ajustes → Exportar/Restaurar backup (`src/core/backup.ts` + `src/lib/backupFile.ts`). É o jeito de levar os dados entre aparelhos até existir a conta Monecont.
- Versão web no ar em **https://monecont.vercel.app** (Vercel, time "Raízes", projeto `monecont`; `vercel.json`, build `npx expo export -p web` → `dist`). Cada push na branch principal publica sozinho. Jean começou a usar no computador em 27/11/2026.
- Ícone e splash ainda são os padrões do Expo (placeholder).
- Etapa 1 de melhorias (27/11/2026): sem dados de exemplo na interface, abertura explicativa, salário no cadastro, várias contas e cartões com banco (`src/core/banks.ts`, `src/ui/bank.tsx`), "Seu dinheiro" e "Cartões" no Início, "Repete todo mês" em Lançar, tela de Planos (Pro "em breve").
- PDF (27/11/2026): importar aceita PDF no site. `src/core/import/pdfText.ts` lê o texto (fatura, extrato com data por linha, extrato agrupado por dia com entradas/saídas); `src/lib/pdfText.web.ts` extrai com pdf.js servido de `public/pdfjs` (copiado no postinstall por `scripts/copy-pdfjs.mjs`, fora do git). PDF com senha pede a senha. No celular ainda não (precisa de servidor ou build nativo). Calibrado com o extrato real do Itaú do Jean (140 lançamentos, saldos diários conferidos; o arquivo não vai para o repositório, que é público). Falta calibrar com fatura em PDF e outros bancos.
- Etapas aprovadas como projeto (ainda não feitas): 2) Conta Monecont com Supabase (login e-mail/senha + Google, sincronização, Termos e Privacidade); 3) agentes Pro: rendimento da reserva vs. CDI (API do Banco Central; lista de produtos com nome só após validação jurídica) e cartão ideal para milhas pelo custo de vida (cálculo determinístico, IA só explica); 4) cobrança do Pro. Decidido em 28/11/2026: conta **obrigatória**, login por **e-mail e senha agora, Google depois**. Pendente: o que fica grátis nos agentes.
- Fixas x extrato (28/11/2026): `src/core/reconcile.ts` reconhece no extrato o pagamento da fixa cadastrada à mão (valor ±10%, ±40% se variável; dia ±5; categoria compatível), junta fixa repetida (à mão + sugerida pelo extrato) e apaga o "Paguei" quando o extrato traz o pagamento. Roda ao salvar fixa, ao importar, ao restaurar backup e na migração v2 do store.
- Conta Monecont **no ar desde 28/11/2026** (projeto Supabase `vmeqxerdmanqyuvufclr`, valores públicos em `.env`; Jean criou a conta e funcionou no PC). Pendências: testar o celular (deve perguntar "Qual versão fica?"), SMTP próprio antes de abrir para outras pessoas (o e-mail grátis do Supabase tem limite por hora), login com Google, revisão jurídica de Termos/Privacidade antes de cobrar. Peças: `src/lib/supabase.ts` (cliente; liga só com `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_KEY`, senão o app segue só no aparelho), `src/store/cloud.ts` (login, sincronização: dados inteiros no formato do backup na tabela `monecont_data`, envio 1,5 s após cada mudança, baixa ao abrir/voltar, pergunta em `/sincronizar` quando aparelho e conta divergem, nunca sobe dados de outra conta), regra em `src/core/sync.ts` com teste. Telas: `/entrar` (criar, entrar, esqueci a senha), `/nova-senha`, `/sincronizar`, `/termos`, `/privacidade`; "Sua conta" em Ajustes (sair, excluir conta). Banco: `supabase/schema.sql` (RLS: cada pessoa só a própria linha; `delete_my_account()`).
- Melhorias de 30/11/2026: **importar extrato saiu da interface** (a rota `/importar` e o núcleo continuam, sem nenhum botão levando até lá) até haver nova estratégia. No lugar, **ponto de partida** (`src/core/start.ts`): quem começa depois do dia 3 parte do saldo de hoje; o período vai até o fim do mês ou, se não entra mais renda no mês, até a véspera do próximo salário (pode atravessar o mês). O Início mostra "Livre até…" e quanto dá por dia. **Jornada de 30 dias** (`habitJourney`): dias com registro, sem zerar, marcos em 3/7/14/30 dias. **Pizza de gastos** por categoria no Início (`src/ui/spending.tsx`, `Donut` em `charts.tsx`). Lançar simplificado: grade de categorias ordenada por uso, "Mais opções" para conta, parcelas e repetição.
- Apagar lançamento (30/11/2026): `src/core/remove.ts` desfaz o que o lançamento fez (fixa do mês volta para "a pagar", conta avulsa e fatura idem; lançamentos novos guardam `billId`/`invoice`). Se a fixa ligada não tem outro lançamento (ex.: criada pelo "Repete todo mês"), a tela oferece apagar a fixa junto; antes ela ficava e o "livre" não voltava.
- Cartão x fatura fechada (30/11/2026): fixas e faturas que venceram antes do cadastro não aparecem como "atrasadas" (`listPayments`); o Lançar mostra "Pago com" sempre e avisa quando a data cai numa fatura já fechada; apagar uma compra cuja fatura foi paga no app oferece apagar o pagamento junto (`invoicePayment` em `src/core/remove.ts`, acha também pagamentos antigos pelo nome e valor).
- Lançar x Extrato (01/12/2026): o Extrato abre em **"Recentes"** (últimos 30 dias, atravessa a virada do mês) e mostra compras parceladas no dia da compra (`src/core/statement.ts`). Lançar mostra a data no "Ontem · dd/mm" e "Ver no extrato" ao salvar. Lançamento em conta com data antes do dia em que o saldo foi informado (`Account.since`, senão `profile.createdAt`) pergunta "Já estava no saldo?"; se sim, `inOpeningBalance` faz aparecer sem descontar de novo. `useToday` vira sozinho à meia-noite. Sincronização não baixa por cima de mudança local que ainda não subiu (pergunta).
- Início no PC (01/12/2026): a partir de 1.000 px, duas colunas (`WIDE_BREAKPOINT`) e barra de abas centralizada.
- Contas a pagar (01/12/2026): tocar numa conta abre a edição (avulsa → `/conta-form`, fixa → `/fixa-form`, fatura → Cartões). "Desfazer" na aba Pagas e "Desmarcar como paga" na edição chamam `unmarkPayment` (`src/core/remove.ts`): apaga o lançamento do "Paguei", devolve para "a pagar" e tira o XP; pagamento vindo do extrato importado não é desfeito. Editar conta avulsa paga atualiza o lançamento do pagamento; apagar conta paga pergunta se apaga o pagamento junto.
- Perfil e planos (01/12/2026): criar conta pede **nome completo e apelido** (vão para `user_metadata` do Supabase; `profile.fullName` + `profile.name` = apelido); o cadastro não pergunta o nome de novo; Ajustes mostra "Seu perfil" com Editar. Planos em `src/core/plans.ts` (preço mensal R$ 19,90 / anual R$ 179, fundador R$ 14,90 / R$ 119 para os 100 primeiros, `FEATURES`, `hasFeature`); tela `/planos` com mensal x anual, botão de assinar ainda desligado. Quem é Pro deve vir do servidor (webhook do pagamento), nunca de campo local. "Revisar assinaturas" do consultor abre `/fixas?filtro=assinaturas`.
- Ganhos e desbloqueios (01/12/2026): **confetes verdes** ao lançar receita (`src/ui/confetti.tsx`, `fireConfetti()`). Tela **`/perfil`** (pelo "Nv" do Início, Metas e Ajustes): broches (conquistas + medalhas de desafio), **desafios de 30 dias** sem culpa (`src/core/challenges.ts`: deslize só tira aquele dia; ouro/prata/bronze no fim, fechados em `checkAchievements`), **dias de Pro ganhos** (`src/core/rewards.ts`: 4 semanas organizadas = 7 dias; amigo confirmado = 30 dias; só valem quando o Pro abrir, conferidos no servidor) e **convite** (`?convite=<8 hex do id>`, `src/lib/invite.ts`, vai em `referred_by` no cadastro; contagem pela função `referral_count()` em `supabase/schema.sql`, já rodada pelo Jean em 01/12/2026). **Cartão ideal** (`/cartao-ideal`, pelo Consultor, marcado Pro): catálogo de 21 cartões premium em `src/core/cardCatalog.ts` (conferido em 01/12/2026, revisar a cada 3 meses) e ranking determinístico em `src/core/cardAdvisor.ts` (pontos × milheiro R$ 18, sala VIP R$ 100/visita, anuidade após isenção). Cobrança **aprovada**: Mercado Pago com CPF (CNPJ depois), R$ 19,90/mês e R$ 179/ano, fundadores (100 primeiros) a R$ 14,90/R$ 119; IA com Haiku no chat, Sonnet nas análises, limite de 100 perguntas/mês. Próximo: credenciais do MP nos Secrets do Supabase, tabela `subscriptions`, Edge Function `mp-webhook`.
- Protótipo visual original: `prototipo/monecont.html`; prints do app: `prototipo/telas-app.png`.

## Convenções do código
- Dinheiro sempre em centavos inteiros; despesa negativa, receita positiva. Datas `YYYY-MM-DD`, meses `YYYY-MM`.
- Parcelas de cartão contam pelo `InstallmentPlan` (mês de vencimento da fatura), nunca pela transação.
- Categoria do grupo `movimentacao` (pagar fatura, aplicação, transferência) não conta como gasto.
- Regras de negócio novas vão para `src/core` com teste. Telas só chamam o núcleo.
- Antes de concluir: `npm test`, `npx tsc --noEmit`, `npx expo lint`.

## Próximos passos (Fase 2), em ordem sugerida
1. Testar em celular real (Expo Go) e ajustar o que aparecer.
2. PDF: já lê no site; falta calibrar com extratos reais do Jean, levar para o celular e IA para layout desconhecido.
3. Chat com o consultor via API do Claude (precisa de backend para não expor chave).
4. Conta Monecont com Supabase: login, backup e sincronização entre aparelhos.
5. Open Finance via agregador (Pluggy/Belvo) — custo alto, fica no plano Pro.
6. Finanças a dois, widget, lançamento por voz; depois Fase 3 (investimentos, Imposto de Renda).
7. Identidade final: ícone, splash, nome definitivo.

## Git
- Branch de trabalho: `claude/personal-finance-gamified-app-2cgfcv` (é também a branch principal do repositório no GitHub).
- Repositório: github.com/jeandelima6699-debug/monecont
- O repositório é da conta `jeandelima6699-debug`; no PC do Jean o login padrão do Git é outra conta (`jeanlimasx`), por isso o remoto usa `https://jeandelima6699-debug@github.com/...`.
- Jean trabalha em dois lugares (celular/nuvem e PC). O GitHub é a fonte da verdade: puxar antes de começar, enviar antes de trocar de lugar.

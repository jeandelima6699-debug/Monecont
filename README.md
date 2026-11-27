# Monecont

Consultor financeiro pessoal com alma de jogo. App para Android, iOS e web, feito com Expo (React Native).

O projeto completo do produto está em [`PROJETO.md`](./PROJETO.md) e o protótipo visual em [`prototipo/monecont.html`](./prototipo/monecont.html).

## Como rodar

Requisitos: Node 20+ e o app **Expo Go** no celular (ou um emulador).

```bash
npm install
npm start          # abre o Expo; leia o QR code com o Expo Go
npm run web        # versão no navegador
npm test           # testes do núcleo financeiro
npm run typecheck  # checagem de tipos
npx expo lint      # lint
```

Na primeira tela, **"Explorar com dados de exemplo"** carrega 3 meses de dados fictícios para conhecer o app sem cadastrar nada.

## O que já funciona (Fase 1)

| Área | O que faz |
|---|---|
| Boas-vindas | Objetivo financeiro, conta principal e cartão. Começa importando extrato ou do zero |
| Importar extrato | Lê **OFX** e **CSV** (vários layouts de bancos, `;` ou `,`, débito/crédito separados, fatura de cartão). Categoriza, detecta contas fixas e parcelas (`07/10`), ignora o que já existe. Reimportar nunca duplica, e lançamentos feitos à mão são reconhecidos |
| Revisão | Confirma só o que o app teve dúvida. Ele aprende a categoria de cada estabelecimento |
| Lançar | Valor, categoria sugerida, conta ou cartão, compra parcelada |
| Início | Índice Monecont (0–1000), "livre para gastar" no mês, conselho do dia, próximas contas, missão |
| Linha do tempo | 12 meses projetados (renda − fixas − parcelas − contas − metas − variável), alerta de mês negativo, folgas quando parcelamentos acabam, cenários de corte |
| Cartões | Fatura acumulando, faturas futuras, limite comprometido, parcelamentos, melhor dia de compra |
| Contas a pagar | Fixas, faturas e contas avulsas com status. "Paguei" cria o lançamento. Lembretes no celular (antes e no dia) |
| Fixas | Despesas e receitas recorrentes, % da renda comprometida, alerta de reajuste |
| Metas | Aporte mensal, previsão de chegada, status, reserva de emergência sugerida (6× custo de vida), ordem de dívidas |
| Consultor | Plano de distribuição da renda pelo objetivo, conselhos priorizados, diagnóstico por área com referência saudável |
| Simulador | "Posso comprar?": à vista vs. 3x, 6x, 10x, 12x e o efeito em cada mês |
| Jogo | XP por comportamento (nunca por gastar), níveis, ligas, missões semanais, conquistas, semanas organizadas |

Os dados ficam salvos **no próprio aparelho** (AsyncStorage; no navegador, o armazenamento local do site). Nada é enviado para servidores nesta versão. Em **Ajustes → Backup** dá para exportar todos os dados num arquivo `.json` e restaurar em outro aparelho ou navegador.

## Versão web (Vercel)

No ar em **https://monecont.vercel.app**.

O `vercel.json` já configura a publicação: a Vercel roda `npx expo export -p web` e serve a pasta `dist` como site de página única. Com o repositório conectado na Vercel, cada envio para a branch principal publica sozinho. Para testar a versão final localmente: `npx expo export -p web` e `npx serve -s dist`.

## Estrutura

```
src/
  core/        Núcleo financeiro em TypeScript puro, sem React. Testado com Vitest.
    types.ts         Modelo de dados (valores sempre em centavos inteiros)
    import/          Leitura de OFX/CSV, deduplicação, pipeline de importação
    cards.ts         Fatura de cada compra, parcelamentos, limite comprometido
    budget.ts        Linha do tempo, "livre para gastar", simulação de compra
    recurrence.ts    Detecção de despesas/receitas fixas
    agenda.ts        Contas a pagar e lembretes
    goals.ts         Metas, reserva de emergência, juros compostos
    gamification.ts  Índice, níveis, missões, conquistas
    advisor.ts       Conselhos do consultor e plano de distribuição
    state.ts         Estado vazio e dados de exemplo
  store/       Estado do app (Zustand + persistência local)
  ui/          Tema, componentes e gráficos
  app/         Telas (Expo Router)
  lib/         Leitura de arquivo e notificações
```

Regra de ouro: **cálculo financeiro é código determinístico e testado**. Quando a IA entrar (Fase 2), ela explica e sugere, mas nunca é a fonte do saldo.

## Próximos passos (Fase 2)

- Leitura de **PDF** de extratos e faturas (modelos por banco + IA para layouts desconhecidos)
- **Conta Monecont** com backend (Supabase) para sincronizar entre aparelhos e fazer backup
- **Chat com o consultor** usando a API do Claude
- **Open Finance** via agregador (Pluggy/Belvo)
- Finanças a dois, widget, lançamento por voz
- Ícone e splash definitivos (os atuais são do modelo do Expo)

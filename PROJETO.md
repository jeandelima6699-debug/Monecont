# Monecont — Projeto do Produto

> Um consultor financeiro pessoal com alma de jogo.
> Leve para usar todo dia, sério quando o assunto é dinheiro.

Versão 0.1 · novembro de 2026 · documento de concepção (sem código ainda)

---

## 1. Visão

A maioria dos apps de finanças é uma planilha bonita: registra o passado e para por aí.
O Monecont tem três papéis ao mesmo tempo:

| Papel | O que faz | Pergunta que responde |
|---|---|---|
| **Registro** | Junta contas, cartões, despesas fixas, parcelas e investimentos num lugar só | "Onde está meu dinheiro?" |
| **Projeção** | Calcula os próximos 12 meses com parcelas, contas fixas e metas | "Como vai estar meu dinheiro?" |
| **Consultor** | Analisa cada área de gasto e monta uma estratégia ligada ao objetivo da pessoa | "O que eu faço agora?" |

A camada de jogo (níveis, missões, conquistas, temporadas) existe para criar **hábito e
clareza**, nunca para infantilizar. Os números sempre aparecem primeiro; o jogo fica em volta.

**Frase-guia do produto:** *"Em 5 minutos por semana, você sabe exatamente para onde
seu dinheiro vai e qual é o próximo passo."*

---

## 2. O que o mercado nos ensinou

Pesquisa em avaliações e reclamações de usuários de apps nacionais (Mobills, Organizze,
Olivia, Guiabolso) e internacionais (YNAB, Monarch, Copilot, Rocket Money).

| O que o povo reclama | Como o Monecont responde |
|---|---|
| **"Vira um segundo emprego"** — lançar tudo à mão, conciliar, categorizar | Importação de extrato com categorização automática. A pessoa só confirma o que o app não teve certeza. Meta: menos de 5 min/semana |
| **Sincronização bancária quebra** e o saldo diverge | Duas vias: Open Finance (quando disponível) **e** importação de extrato como plano B sempre funcional. Conciliação mostra a diferença e propõe o ajuste em 1 toque |
| **Saldo errado depois de reimportar** (duplicatas) | Deduplicação por impressão digital da transação (data + valor + descrição normalizada + conta). Reimportar o mesmo extrato nunca duplica |
| **Preço alto pelo básico** | Freemium generoso: registro, importação, contas a pagar, parcelas e metas grátis. Pago = consultor avançado, Open Finance e investimentos completos |
| **Culpa quando fica para trás** | Sem "streak quebrado" punitivo. Sistema de *retomada*: voltar depois de 3 semanas dá uma missão de "reorganizar", não uma bronca |
| **Só mostra o passado** | Linha do tempo futura com parcelas e contas fixas, mês a mês |
| **Complexo demais** (orçamento base zero etc.) | Três modos de orçamento: *Simples* (só acompanhar), *Envelopes* (50/30/20 ou personalizado) e *Base zero* para quem quer |
| **Suporte que não responde** | Central de ajuda dentro do app + o próprio consultor explica cada número ("por que meu saldo é esse?") |
| **Privacidade** | LGPD desde o início, dados criptografados, exportação e exclusão total em 1 toque, nenhuma venda de dados |

---

## 3. Módulos do aplicativo

### 3.1 Raio-X inicial (onboarding de quem já está no meio do caminho)

Quem chega no dia 17 do mês não quer digitar 17 dias de gastos. O fluxo:

1. **Objetivo primeiro** — "O que você quer que o dinheiro faça por você?" (sair das
   dívidas, montar reserva, comprar algo, investir, ter controle). Isso orienta tudo depois.
2. **Trazer os dados** — escolher entre:
   - Conectar banco via Open Finance; ou
   - Subir o extrato (OFX, CSV, PDF) e a fatura do cartão (PDF/CSV).
3. **Análise automática** em segundos:
   - Categoriza cada transação.
   - Detecta **recorrências** (aluguel, streaming, academia, salário).
   - Detecta **parcelas** na fatura ("3/10") e projeta as restantes.
   - Sugere quais recorrências viram **despesas fixas** e **lembretes**.
4. **Confirmar em lote** — a pessoa revisa só o que tem baixa confiança.
5. **Primeiro diagnóstico** — "Seu Raio-X": para onde o dinheiro foi, quanto sobra, e a
   primeira missão.

Depois disso, a pessoa escolhe o ritmo: lançar no dia a dia **ou** reimportar o extrato
quando quiser. Os dois convivem, e a deduplicação garante que nada se repete.

### 3.2 Lançamentos e categorias

- Lançamento rápido: valor → categoria sugerida → pronto (3 toques).
- Lançamento por texto/voz: "gastei 42 no mercado ontem no Nubank".
- Foto do comprovante/nota fiscal (fase 2).
- Categorias e subcategorias editáveis, tags livres (ex.: "viagem-praia").
- Regras automáticas aprendidas: se a pessoa recategoriza "IFOOD" como *Delivery*, o app
  passa a fazer isso sozinho.

### 3.3 Despesas fixas e recorrências

- Cadastro de fixas: valor, dia, conta/cartão de débito, categoria.
- Valor variável (luz, água): o app usa a média dos últimos meses e ajusta quando a conta real chega.
- Detecção automática a partir do extrato.
- Painel "Custo de vida fixo": quanto da renda já nasce comprometido.
- Alerta de assinatura esquecida: "Você paga R$ 39,90 de um app que não aparece em uso há 3 meses?"
- Alerta de reajuste: "Sua academia subiu 12% este mês."

### 3.4 Contas a pagar e lembretes

- Lista de contas com vencimento, valor, status (a pagar / paga / atrasada).
- Lembretes configuráveis: X dias antes, no dia, e alerta de atraso.
- Marcar como paga em 1 toque (gera o lançamento automaticamente).
- Copiar código de barras / Pix copia-e-cola guardado na conta.
- Calendário do mês com todas as saídas previstas.
- Integração opcional com o calendário do celular.

### 3.5 Cartões de crédito e parcelas

- Cadastro do cartão: limite, dia de fechamento, dia de vencimento.
- Compras parceladas: valor total, nº de parcelas, parcela atual.
- **Fatura futura**: soma automática das parcelas que caem em cada mês.
- **Limite comprometido**: quanto do limite já está "preso" em parcelas futuras.
- Simulador antes de comprar: "Se eu parcelar R$ 1.200 em 10x, como ficam os próximos meses?"
- Melhor dia de compra (logo após o fechamento).

### 3.6 Linha do tempo — os próximos 12 meses

A tela que nenhum concorrente faz bem. Para cada mês futuro:

```
Saldo projetado = renda prevista
                − despesas fixas
                − parcelas de cartão que caem no mês
                − contas a pagar já cadastradas
                − aportes de metas planejados
                − média de gastos variáveis (aprendida)
```

- Visual de barra/linha mês a mês com alerta em vermelho no mês que fecha negativo.
- Mostra quando cada parcelamento termina ("em março você ganha R$ 380/mês de folga").
- Cenários: "e se eu cortar delivery pela metade?", "e se eu receber o 13º?".

### 3.7 Metas (missões)

- Meta com valor, prazo, conta vinculada e prioridade.
- O app calcula o aporte mensal necessário e mostra se é viável pela linha do tempo.
- Tipos prontos: reserva de emergência (calcula 6× o custo de vida), quitar dívida,
  compra planejada, viagem, aposentadoria.
- Progresso visual com marcos (25%, 50%, 75%, 100%).
- Estratégias de dívida: *bola de neve* (menor dívida primeiro) ou *avalanche* (maior juros primeiro), com simulação.

### 3.8 Consultor (o cérebro do app)

O consultor lê tudo acima e fala com a pessoa como um planejador financeiro. Ele trabalha
em três níveis:

**a) Diagnóstico por área.** Cada categoria recebe uma análise:
- Peso na renda vs. referência (ex.: moradia ideal ≤ 30%).
- Tendência (subindo/caindo nos últimos 3 meses).
- Comparação com o próprio histórico, não com "os outros".

**b) Estratégia ligada ao objetivo.** O mesmo gasto recebe conselhos diferentes conforme a meta:
- Objetivo *sair das dívidas* → prioridade total em cortar variáveis e atacar o juros mais alto.
- Objetivo *investir mais* → otimizar fixas e automatizar aporte no dia do salário.

**c) Plano de distribuição do dinheiro.** Conforme o app aprende, ele propõe como dividir
a renda do mês:

> "Com base nos seus últimos 3 meses: R$ 2.950 (55%) para essenciais,
> R$ 800 (15%) para estilo de vida, R$ 1.070 (20%) para sua reserva e R$ 540 (10%)
> para investir. Quer aplicar esse plano em novembro?"

**Formato:** cartões curtos no início do app ("1 insight por dia") + chat para perguntar
qualquer coisa ("posso comprar um celular de R$ 3 mil em dezembro?").

**Como fica mais inteligente com o tempo:**

| Momento | O que o app já sabe | O que entrega |
|---|---|---|
| Dia 1 (extrato importado) | Gastos de 1–3 meses, recorrências | Raio-X, fixas, primeira missão |
| 30 dias | Padrão semanal, renda real | Orçamento sugerido, alertas de ritmo ("você gastou 70% do lazer até o dia 12") |
| 90 dias | Sazonalidade, gatilhos de gasto | Plano de distribuição, previsões com margem, estratégias por área |
| 12 meses | Ciclo anual (IPVA, IPTU, material escolar, 13º) | Planejamento anual automático, reserva para despesas sazonais |

### 3.9 Investimentos

- Carteira manual ou importada (nota de corretagem / extrato da corretora, Open Finance
  de investimentos na fase 3).
- Classes: renda fixa (CDB, Tesouro, LCI/LCA), fundos, ações, FIIs, cripto, previdência.
- Rentabilidade vs. CDI, IPCA e poupança.
- Distribuição por classe, liquidez e risco.
- **Ligação com o restante do app:**
  - Só sugere investir para crescer **depois** que a reserva de emergência está montada.
  - Calcula quanto dá para aportar todo mês a partir da linha do tempo.
  - Simulador de juros compostos ligado a metas ("se aportar R$ 500/mês, chega a R$ 100 mil em ~11 anos a 10% a.a.").
  - Questionário de perfil (conservador / moderado / arrojado) com alocação **educativa** por classe.
- **Cuidado regulatório:** recomendar produto específico para uma pessoa é consultoria de
  valores mobiliários (Resolução CVM 19/2021) e exige autorização da CVM. O app fica no
  campo educativo e de planejamento (quanto, quando, qual classe e por quê). Indicar
  produtos específicos só via parceria com consultoria/corretora autorizada.

### 3.10 Gamificação séria

Regras de design:
1. **Números primeiro, jogo em volta.** O XP nunca esconde o saldo.
2. **Recompensa comportamento, não gasto.** Nada de "ganhe pontos gastando".
3. **Sem culpa.** Nada de vidas perdidas ou streak que zera com bronca.
4. **Progresso real = progresso no jogo.** O nível sobe porque a vida financeira melhorou.

Elementos:

| Elemento | Como funciona |
|---|---|
| **Índice Monecont (0–1000)** | Nota de saúde financeira: reserva, endividamento, % poupado, contas em dia, regularidade. É o "placar" principal |
| **Níveis/Ligas** | Fundação → Construção → Crescimento → Liberdade. Cada um destrava funções e conselhos novos |
| **Missões semanais** | Pequenas e concretas: "revise 3 assinaturas", "pague a fatura sem juros", "guarde R$ 50" |
| **Conquistas** | "Primeiro mês no azul", "Reserva de 1 mês", "Cartão sem rotativo por 6 meses", "Última parcela paga" |
| **Temporadas mensais** | O fechamento do mês vira um *recap* (estilo retrospectiva): vitórias, aprendizados, a missão do próximo mês |
| **Ritmo semanal** | Em vez de streak diário: "semanas organizadas". Perder uma semana não zera nada |
| **Modo desafio** (opcional) | Desafios de 30 dias: sem delivery, 52 semanas, guardar troco |

### 3.11 Outros recursos (a lista infinita, organizada)

- **Múltiplas contas e carteiras** (corrente, poupança, dinheiro vivo, VR/VA).
- **Finanças a dois / família**: espaço compartilhado com divisão de despesas.
- **Divisão de contas** entre amigos (quem deve quanto).
- **Relatórios**: mensal, anual, por categoria, por tag, exportação CSV/PDF.
- **Imposto de Renda**: marcação de despesas dedutíveis (saúde, educação) e resumo anual.
- **Widget** de tela inicial com saldo livre do mês e próxima conta.
- **Modo discreto**: esconder valores com um toque.
- **Modo escuro**.
- **Calculadoras**: financiamento, troca de dívida, quitar antecipado vale a pena?, aluguel vs. compra.

---

## 4. Integração bancária — o caminho realista

### Fase 1 (MVP): importação de arquivos — custo zero, funciona com todo banco

| Formato | Dificuldade | Estratégia |
|---|---|---|
| **OFX** | Baixa | Padrão estruturado, exportado pela maioria dos bancos brasileiros. Parser direto |
| **CSV/XLSX** | Média | Detector de colunas (data, descrição, valor) + modelos salvos por banco |
| **PDF** (extrato e fatura) | Alta | Extração de texto + modelos por banco; quando o layout é desconhecido, extração com IA e confirmação da pessoa |

Pipeline de importação:

```
arquivo → leitura → normalização → deduplicação → categorização
        → detecção de recorrência/parcela → revisão (só baixa confiança) → salvar
```

- **Deduplicação:** hash de (conta + data + valor + descrição normalizada) com tolerância
  para a mesma compra aparecer com 1 dia de diferença entre extrato e lançamento manual.
- **Categorização:** regras da pessoa → dicionário de estabelecimentos → modelo de IA.
- **Recorrência:** mesmo estabelecimento/valor parecido em intervalos regulares (mensal, semanal, anual).

### Fase 2: Open Finance via agregador

- Agregadores autorizados no Brasil: **Pluggy**, **Belvo** (outros: Klavi, Lina, Celcoin).
- Custos variam bastante por volume (relatos de R$ 2,5 mil a R$ 6 mil/mês em planos
  iniciais); confirmar diretamente com cada fornecedor. A Pluggy anuncia um plano gratuito
  de produção para volumes baixos.
- Por isso o Open Finance fica como recurso do plano pago, e a importação de arquivo
  continua sempre disponível como plano B.

---

## 5. Arquitetura técnica proposta

| Camada | Escolha | Por quê |
|---|---|---|
| App | **React Native + Expo + TypeScript** | Um código para Android e iOS (Copilot perde usuários por ser só iOS) |
| UI | Design system próprio + Reanimated | Animações de jogo leves e fluidas |
| Backend | **Supabase** (Postgres + Auth + Storage + Edge Functions) | Rápido para MVP, SQL relacional ideal para finanças, Row Level Security |
| Importação | Serviço de parsing (OFX/CSV/PDF) em Edge Function ou worker Node | Isola o processamento pesado |
| IA | API do Claude para categorização difícil, leitura de PDF fora do padrão e o consultor | Linguagem natural em português, raciocínio sobre os números |
| Notificações | Expo Notifications + agendamento no backend | Lembretes de contas |
| Offline | Banco local (SQLite) com sincronização | Lançar gasto sem internet |

Princípio importante: **cálculos financeiros são determinísticos** (código e SQL testados).
A IA interpreta, explica e sugere — ela nunca é a fonte do saldo.

### Modelo de dados (resumo)

```
usuario ─┬─ conta (corrente, poupança, carteira, investimento)
         ├─ cartao ── fatura ── parcela
         ├─ transacao (conta|cartao, categoria, tags, origem: manual|importacao|openfinance, hash)
         ├─ recorrencia (despesa fixa / receita fixa, frequência, valor médio)
         ├─ conta_a_pagar (vencimento, status, lembretes, código de barras/pix)
         ├─ meta ── aporte
         ├─ ativo_investimento ── movimentacao
         ├─ orcamento (modo, limites por categoria)
         ├─ importacao (arquivo, banco, status, itens novos/duplicados)
         ├─ regra_categorizacao (aprendida com a pessoa)
         ├─ insight (gerado pelo consultor, lido/aplicado/dispensado)
         └─ progresso (índice, nível, xp, missões, conquistas)
```

### Segurança e LGPD

- Criptografia em trânsito e em repouso; extratos originais apagados após o processamento (opcional manter).
- Login com biometria/PIN no app.
- Exportar todos os dados e excluir a conta a qualquer momento.
- Consentimento explícito para uso de IA nos dados; dados nunca usados para treinar modelos de terceiros.

---

## 6. Roadmap

### Fase 1 — MVP "Clareza" (≈ 10–12 semanas)
- Cadastro, objetivo, contas e cartões
- Lançamentos manuais rápidos e categorias
- **Importação OFX/CSV** + deduplicação + categorização + detecção de recorrência
- Despesas fixas, contas a pagar e lembretes
- Parcelas de cartão e **linha do tempo de 12 meses**
- Metas com aporte calculado
- Índice Monecont, níveis, missões semanais e conquistas
- Primeiros insights do consultor (regras + IA)

### Fase 2 — "Consultor"
- Importação de **PDF** (extratos e faturas dos principais bancos)
- Chat com o consultor e plano de distribuição mensal
- Simulador de compra parcelada e cenários
- Open Finance (agregador)
- Finanças a dois
- Widget, lançamento por voz

### Fase 3 — "Patrimônio"
- Investimentos completos (carteira, rentabilidade, perfil, simuladores)
- Imposto de Renda
- Planejamento anual automático (despesas sazonais)
- Parcerias reguladas para recomendações de investimento

---

## 7. Modelo de negócio

| Plano | Preço sugerido | Inclui |
|---|---|---|
| **Grátis** | R$ 0 | Lançamentos, importação de arquivo, fixas, contas a pagar, parcelas, linha do tempo, metas, gamificação |
| **Pro** | ~R$ 14,90/mês ou R$ 119/ano | Consultor completo (chat + plano de distribuição), Open Finance, PDF ilimitado, investimentos, relatórios avançados, finanças a dois |

O grátis precisa ser bom de verdade. Preço alto pelo básico é a reclamação nº 1 lá fora.

---

## 8. Métricas de sucesso

- **Tempo até o primeiro "aha"**: < 3 min entre instalar e ver o Raio-X.
- **Retenção D30 / D90**.
- **Semanas organizadas por mês** (ritmo de uso saudável, não vício).
- **Evolução média do Índice Monecont** em 90 dias.
- **% de usuários com reserva de emergência** iniciada.
- **Insights aplicados** vs. dispensados (qualidade do consultor).

---

## 9. Próximos passos sugeridos

1. Validar este documento e as telas (ver protótipo visual).
2. Definir nome final, identidade visual e tom de voz.
3. Juntar extratos de exemplo (OFX/CSV/PDF) dos bancos mais usados para treinar os parsers.
4. Começar a Fase 1 pelo núcleo: modelo de dados + importação + linha do tempo.

---

## 10. Identidade de cor (pesquisa de 30/11/2026)

Paleta **"Azul-profundo & Esmeralda"**, escolhida por pesquisa de cor e não por gosto.

| Achado | Fonte | Decisão no Monecont |
|---|---|---|
| Azul é a cor que mais passa confiança num site de banco; verde vem em segundo | Kosova, *New Psychological Research* (revisão sobre cor e confiança) | Base do app em azul profundo (puxado para o petróleo) e verde como cor de ação |
| Azul e branco foram vistos como mais confiáveis; vermelho, o menos; cores sóbrias passam mais confiança que as brilhantes | Estudo com amostra do Sudeste Asiático (Redalyc) | Nada de neon; vermelho só em alerta, num coral suave |
| As cores preferidas vêm de coisas que as pessoas gostam (céu, água limpa = azul) e as rejeitadas, de coisas ruins (marrom, amarelo escuro) | Palmer & Schloss, *PNAS* 2010 (teoria da valência ecológica) | Sem marrom, sem amarelo escuro; âmbar só como sinal pontual de atenção |
| Azul, verde e roxo são as favoritas, mas o roxo divide: muitas mulheres o preferem e mais de 1 em cada 5 homens o rejeita | Pesquisa de Joe Hallock; levantamento da Smart Insights | Roxo fora da identidade (só fica a cor de marca de bancos, como o Nubank) |
| No Brasil, "estar no azul" é ter saldo positivo e "estar no vermelho" é estar devendo | Glossário de cidadania financeira do Banco Central; Serasa, Caixa | Azul como base de confiança; coral reservado para o que está no vermelho |
| Azul virou "camuflagem" em finanças: todo banco usa | Guias de branding para fintech | Azul petróleo + esmeralda, combinação que nenhum grande banco brasileiro usa como identidade |
| Não depender só de verde x vermelho (daltonismo) | Boas práticas de acessibilidade (WCAG) | Valores sempre com sinal (+/−) e ícone; contraste de texto acima de 4,5:1 (texto principal 16:1) |

Papéis: esmeralda `#3DDC97` = ação, progresso e XP; verde-água `#5EE6CB` = positivo; âmbar `#F5B83D` = atenção;
coral `#FF6F61` = alerta; azul `#6CB8FF` = informação; fundo `#07161D`. Tokens em `src/ui/theme.ts`.

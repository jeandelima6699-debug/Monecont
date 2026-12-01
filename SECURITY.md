# Segurança do Monecont

O Monecont guarda a vida financeira das pessoas. Este documento diz como os dados são
protegidos, o que fazer se algo vazar e o que conferir de tempos em tempos.

## Como reportar uma falha

Achou uma falha de segurança? **Não abra issue pública.** Use "Report a vulnerability" na aba
*Security* do repositório no GitHub (aviso privado). Respondemos em até 72 horas.

## Onde ficam os dados

| Dado | Onde | Quem lê |
|---|---|---|
| Finanças da pessoa | Tabela `monecont_data` no Supabase (uma linha por conta) e no aparelho | Só a própria pessoa (RLS) |
| Assinatura do Pro | Tabela `subscriptions` | A pessoa lê; só o servidor escreve |
| Senha | Supabase Auth (bcrypt) | Ninguém, nem nós |
| Cartão e CPF do pagamento | Mercado Pago | Nunca passam pelo Monecont |
| Backup exportado | Arquivo `.json` da pessoa, **sem senha** | Quem tiver o arquivo |

O repositório é **público**: nenhum segredo pode entrar nele.

## Chaves: o que pode e o que não pode

| Chave | Pode ficar no app/repositório? | Onde fica |
|---|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` e a chave publicável `sb_publishable_…` | Sim (são públicas por natureza; a proteção é a RLS) | `.env` |
| Chave secreta `sb_secret_…` / `service_role` | **Nunca** | Só nas funções do Supabase (automática) |
| `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET` | **Nunca** | Supabase → Edge Functions → Secrets |
| Chave da API do Claude (Fase 2) | **Nunca** | Supabase → Edge Functions → Secrets |

Regra: tudo que começa com `EXPO_PUBLIC_` vai para o navegador de qualquer pessoa. Segredo
nunca leva esse prefixo.

## Camadas de proteção

**Banco (Supabase)**
- RLS em todas as tabelas: cada pessoa só lê e altera a própria linha.
- Quem não está logado (`anon`) não tem permissão nenhuma nas tabelas.
- `subscriptions` só é escrita pelo servidor: ninguém vira Pro mexendo no app.
- Limite de 5 MB por pessoa em `monecont_data` (impede encher o banco).
- Funções `security definer` com `search_path = ''` e liberadas só para quem precisa.
- Quem é Pro vem do servidor (webhook do Mercado Pago), nunca de dado do aparelho nem de
  `user_metadata` (que a própria pessoa pode alterar).

**Funções do servidor (Edge Functions)**
- `mp-assinar` e `mp-cancelar` conferem o login por dentro; `mp-assinar` exige e-mail confirmado
  e aceita um pedido por minuto.
- `mp-webhook` confere a assinatura `x-signature` (HMAC-SHA256, comparação em tempo constante),
  recusa corpo grande e **nunca confia no conteúdo do aviso**: busca o status de novo na API do
  Mercado Pago.
- Ids validados antes de ir à API; CORS só para `monecont.vercel.app` e `localhost`.
- Logs sem e-mail, nome nem corpo das respostas do Mercado Pago.

**Site (Vercel)** — cabeçalhos em `vercel.json`
- Content-Security-Policy rígida: só scripts do próprio site, sem `eval`, conexões só com o
  Supabase do projeto e o Banco Central. Um script injetado não consegue mandar dados para fora.
- `frame-ancestors 'none'` / `X-Frame-Options: DENY` (contra clickjacking), HSTS, `nosniff`,
  `Referrer-Policy`, `Permissions-Policy` (sem câmera, microfone, localização).
- O leitor de PDF carrega sem `eval` (`public/pdfjs/loader.mjs`) e lê o arquivo no próprio
  navegador.

**App**
- Senha nova: 8+ caracteres, letras e números, fora da lista das mais vazadas, sem o e-mail
  (`src/core/security.ts`). O Supabase confere de novo.
- Só abre pagamento em `https://…mercadopago.com(.br)`.
- Sair e excluir conta apagam os dados do aparelho; excluir conta cancela a assinatura antes.
- A sincronização nunca sobe dados de outra conta (`src/core/sync.ts`).

## Lista de conferência nas contas (fazer uma vez e revisar a cada 3 meses)

Estas mudanças são de quem é dono das contas. Nenhuma pode ser feita pelo código.

**Todas as contas**
- [ ] Verificação em 2 etapas (app autenticador, não SMS) no **GitHub**, **Supabase**, **Vercel**,
      **Mercado Pago**, **Google** (e-mail de recuperação de todas) e **Anthropic** quando entrar.
- [ ] Senhas únicas num gerenciador de senhas.
- [ ] Códigos de recuperação do 2FA guardados fora do computador.

**GitHub** (Settings → Code security)
- [ ] *Secret scanning* e *Push protection* ligados (bloqueia o envio de uma chave por engano).
- [ ] *Dependabot alerts* e *security updates* ligados.
- [ ] *Private vulnerability reporting* ligado.
- [ ] Proteção da branch principal: sem `force push` e sem apagar.

**Supabase**
- [ ] Authentication → Providers → Email: *Confirm email* ligado; senha mínima 8 com letras e
      números; *Leaked password protection* ligado (plano pago).
- [ ] Authentication → Rate Limits: revisar limites de e-mail e de login.
- [ ] Authentication → Attack Protection: CAPTCHA (Cloudflare Turnstile) antes de abrir ao público.
- [ ] Authentication → URL Configuration: *Site URL* `https://monecont.vercel.app` e só as URLs
      de retorno necessárias (sem curingas largos).
- [ ] SMTP próprio antes de abrir ao público.
- [ ] Advisors → Security Advisor: zerar os avisos.
- [ ] Database → Backups: conferir que estão ativos (Point in Time no plano pago).
- [ ] Rodar de novo `supabase/schema.sql` sempre que ele mudar.

**Vercel**
- [ ] Deployment Protection nas prévias (só a produção fica pública).
- [ ] Conferir que nenhuma variável secreta está cadastrada como `EXPO_PUBLIC_`.

**Mercado Pago**
- [ ] Webhook em Modo produção apontando para `…/functions/v1/mp-webhook` com a assinatura secreta.
- [ ] Nunca colar o Access Token em chat, e-mail, print ou código.

## Se uma chave vazar

1. **Troque na hora**, antes de investigar:
   - Mercado Pago: Suas integrações → Credenciais → renovar o Access Token; Webhooks → gerar nova
     assinatura secreta. Atualizar os dois em Supabase → Edge Functions → Secrets.
   - Supabase: Settings → API Keys → criar chave secreta nova e apagar a antiga.
   - Chave publicável vazou? Não é segredo; a proteção é a RLS. Só troque se quiser.
2. Se a chave foi para o GitHub: apagar do código não basta (fica no histórico). Trocar a chave
   resolve; limpar o histórico é opcional.
3. Conferir os logs: Supabase → Logs (Auth e Edge Functions) e Mercado Pago → atividade.
4. Dados pessoais expostos: a LGPD pede aviso à ANPD e às pessoas afetadas em prazo razoável
   (orientação da ANPD: 3 dias úteis). Registrar o que aconteceu, quando e o que foi feito.

## Pontos conhecidos (a resolver)

- O backup exportado não tem senha. Próximo passo: opção de proteger com senha (criptografia
  no aparelho).
- No navegador, os dados ficam no armazenamento local do site; qualquer extensão maliciosa
  instalada pela pessoa poderia lê-los. Recomendação ao usuário: computador pessoal e
  "Sair" em computador compartilhado.
- Dias de Pro ganhos por convite e por semanas organizadas: o crédito tem de ser calculado no
  servidor (ninguém pode se dar dias de Pro pelo app).
- `npm audit`: restam avisos moderados em ferramentas de build do Expo (não vão para o app).

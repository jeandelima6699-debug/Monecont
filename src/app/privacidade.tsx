import { LegalPage } from '@/ui/legal';

export default function Privacidade() {
  return (
    <LegalPage
      title="Política de Privacidade"
      updated="28/11/2026"
      sections={[
        {
          title: 'Quais dados guardamos',
          body: 'Seu e-mail (para o login) e os dados financeiros que você cadastra ou importa: contas, cartões, lançamentos, despesas fixas, metas e preferências. A senha de PDFs protegidos é usada só para abrir o arquivo e nunca é guardada. O arquivo do extrato não é guardado: só os lançamentos que você salva.',
        },
        {
          title: 'Para que usamos',
          body: 'Só para fazer o app funcionar para você: mostrar seus números, projetar seus próximos meses, dar conselhos e manter tudo igual no celular e no computador. Base legal: execução do serviço que você contratou (LGPD, art. 7º, V).',
        },
        {
          title: 'Com quem compartilhamos',
          body: 'Com ninguém para fins comerciais. Nada é vendido. Os dados ficam no Supabase, o provedor de banco de dados que usamos, que os processa só em nosso nome.',
        },
        {
          title: 'Segurança',
          body: 'A conexão é criptografada. No banco, cada conta só consegue ler os próprios dados. A senha da sua conta é guardada de forma cifrada e ninguém da equipe consegue vê-la.',
        },
        {
          title: 'Inteligência artificial',
          body: 'Hoje o app não envia seus dados para nenhuma inteligência artificial. Se isso mudar (por exemplo, no chat com o consultor), vamos pedir seu consentimento antes, e seus dados não serão usados para treinar modelos.',
        },
        {
          title: 'Seus direitos (LGPD, art. 18)',
          body: 'Ver e levar seus dados: Ajustes → Exportar backup. Corrigir: edite no próprio app. Apagar tudo: Ajustes → Sua conta → Excluir minha conta. Os dados saem dos nossos servidores e do aparelho.',
        },
        {
          title: 'Por quanto tempo',
          body: 'Enquanto sua conta existir. Ao excluir a conta, os dados são apagados.',
        },
        {
          title: 'No seu aparelho',
          body: 'O app guarda uma cópia dos dados e o login no próprio aparelho (no navegador, no armazenamento local do site) para abrir rápido e funcionar sem internet. Não usamos cookies de propaganda nem rastreadores.',
        },
      ]}
    />
  );
}

import { LegalPage } from '@/ui/legal';

export default function Termos() {
  return (
    <LegalPage
      title="Termos de Uso"
      updated="28/11/2026"
      sections={[
        {
          title: 'O que é o Monecont',
          body: 'Um app de organização financeira pessoal. Ele registra suas contas, cartões e lançamentos, projeta os próximos meses e sugere próximos passos. Para usar, você cria uma conta com e-mail e senha.',
        },
        {
          title: 'Não é recomendação de investimento',
          body: 'O Monecont tem caráter educativo e de planejamento: mostra quanto, quando e em qual tipo de aplicação faz sentido guardar. Ele não recomenda produtos financeiros específicos e não substitui um profissional autorizado pela CVM (Resolução CVM 19/2021). As decisões sobre o seu dinheiro são suas.',
        },
        {
          title: 'Seus dados e sua responsabilidade',
          body: 'Os cálculos usam o que você cadastra e importa. Confira os valores importados de extratos antes de salvar. Guarde sua senha com cuidado: quem tiver acesso a ela vê seus dados.',
        },
        {
          title: 'Planos',
          body: 'O plano Grátis inclui o essencial e continua grátis. O plano Pro, quando lançado, terá preço e condições informados antes de qualquer cobrança. Nada é cobrado sem a sua confirmação.',
        },
        {
          title: 'Disponibilidade',
          body: 'Trabalhamos para o app funcionar sempre, mas ele pode ter falhas ou ficar fora do ar. Mantenha seus dados conferidos e, se quiser, exporte um backup em Ajustes.',
        },
        {
          title: 'Encerrar a conta',
          body: 'Você pode excluir sua conta a qualquer momento em Ajustes → Sua conta. Seus dados são apagados dos nossos servidores.',
        },
        {
          title: 'Mudanças e lei aplicável',
          body: 'Se estes termos mudarem, avisamos no app antes de valer. Vale a lei brasileira.',
        },
      ]}
    />
  );
}

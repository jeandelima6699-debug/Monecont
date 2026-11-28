/** PDF protegido por senha (muitos bancos usam parte do CPF). Compartilhado entre web e celular. */
export class PdfPasswordError extends Error {
  constructor(public reason: 'precisa' | 'errada') {
    super(reason === 'precisa' ? 'Este PDF tem senha.' : 'Senha incorreta.');
  }
}

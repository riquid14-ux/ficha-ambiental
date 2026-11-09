# NorthStart — pedidos de acesso e convites

## Percurso implementado

O utilizador submete um pedido, não um convite ativo. Indica nome, email profissional, perfil pretendido, projetos e justificação. Para uma nova empresa, indica também nome e sigla. O pedido é auditado e fica pendente. O sino do Admin inclui a fila de pedidos.

Só o Admin pode aprovar ou rejeitar. Na aprovação, confirma explicitamente empresa, perfil e projetos. Pode criar a empresa solicitada nessa mesma transação. Para EEP, deve configurar primeiro a ligação à EE principal e os módulos permitidos; o fluxo não cria autonomamente permissões EEP.

A aprovação cria um único convite ligado ao pedido e tenta enviar o email. O autor recebe um aviso na app: pedido aceite e estado do email. A rejeição exige motivo, não cria convite nem conta e notifica apenas o autor na app. Uma pessoa que ainda não tem conta não recebe notificações dentro da app.

## Email e primeiro acesso

O email contém um link de uso único, com validade de 7 dias, para criar conta com palavra-passe pessoal. Só é guardado o hash do token na base de dados. A aceitação verifica email, token, prazo, estado do convite e empresa ativa; aplica empresa, perfil e registos de projetos aprovados. As políticas existentes de autenticação e 2FA não são desativadas.

`sent` significa que o servidor SMTP aceitou o destinatário. Não confirma chegada à caixa de entrada, leitura ou ausência de devolução posterior. São distinguidos os estados `not_sent`, `sending`, `sent`, `failed` e `disabled`. O Admin pode tentar novamente envios pendentes/falhados após corrigir a configuração; não é criado um segundo convite. O envio tem timeouts. O estado na base de dados permite identificar envios interrompidos; não existe um worker automático de reenvio nesta versão.

## Configuração IT

Em Administração → Email, configurar host, porta, utilizador, credencial SMTP, remetente e ativação. Credenciais não devem ser incluídas no Git nem enviadas para o frontend. Definir `APP_BASE_URL` com o domínio HTTPS corporativo correto: o email de convite utiliza esse domínio. Testar o serviço com uma caixa controlada pela equipa de IT antes de convidar colegas. Garantir as políticas corporativas de entrega (SPF/DKIM/DMARC) e gestão das devoluções no serviço de email.

No ambiente de preview auditado, o serviço de email estava desativado. O teste real de aprovação apresentou corretamente esse estado; não foi enviado email a pessoas reais. A capacidade de envio foi testada com SMTP simulado, não com uma caixa de entrada corporativa.

## Provas desta alteração

- 28 testes Vitest focados: contratos, âmbito, autorização Admin, EEP, motivos de rejeição, estados SMTP, escaping HTML, expiração e uso único do token.
- TypeScript aprovado e build de produção concluído, incluindo a auditoria obrigatória de traduções PT/EN.
- Browser: submissão de pedido fictício, fila Admin, diálogo de aprovação, convite criado e estado SMTP desativado.
- Integração com a base de dados: token inválido rejeitado; token válido ativa empresa/perfil/registos de projeto aprovados; reutilização rejeitada. Conta temporária removida.
- Browser: rejeição com motivo obrigatório e notificação ao autor no sino.

As migrações 0088 e 0089 são aditivas. Dados, estados de envio e auditoria residem na base de dados; não há armazenamento definitivo local no servidor de aplicação.

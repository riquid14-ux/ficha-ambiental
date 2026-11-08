# Standards — simplificação material → folha de requisitos

## Entregue

O workspace inicia sem material selecionado. A pesquisa e o filtro de área existentes continuam a filtrar resultados, agora num seletor nativo compacto agrupado por área; não existe navegação lateral de dezenas de cartões. Filtrar um material selecionado para fora dos resultados mostra novamente a escolha vazia, nunca outro material escolhido automaticamente.

Depois da escolha, uma única folha apresenta **Parâmetro | Limite / requisito final | Documento a entregar | Origem / status**. Os limites vêm diretamente do resultado do motor de consolidação existente: mínimos, máximos, valor exato, zero real, conflitos e grupos de âmbito/base incompatíveis são preservados. Não se extraem valores do texto nem se inventam limiares. Um limite pendente não contribui para o final. Sem limite numérico consolidado, há aviso proeminente e explícito; isso não significa zero ou ausência de obrigações.

O texto registado distinto da orientação gerada é visível integralmente, sem truncar ressalvas, incluindo requisitos qualitativos. Texto registado que corresponde à orientação gerada não é promovido a requisito final. ISO é identificada como processo/sistema de gestão, não certificação de produto nem limiar universal. Cliente e LEED são identificados separadamente; as exclusões cliente e as chaves de certificação/sistema/versão existentes continuam sob controlo do compilador, sem alterações.

Orientações geradas e documentação de processo estão em **Orientações/documentação de processo**, fechada por defeito, com verificações individuais também recolhidas. Fontes, texto integral, todos os limites originais/suplantados e justificação de exclusões continuam disponíveis nos detalhes técnicos e pelo mesmo callback `onOpen`. As sugestões documentais são qualificadas como preparação e não entregas aceites; não se inventou ligação de documento a parâmetro numérico, apenas à referência que o originou.

A roldana Admin, configuração, formulários, permissões e fluxos de escrita existentes não foram alterados. PT/EN, tokens dark/light, foco de teclado e tabela móvel empilhada com rótulos foram implementados sem dependências novas.

## Ficheiros modificados (apenas este subtrabalho)

- `/home/ubuntu/ficha-ambiental/client/src/components/standards/standards-element-workspace.tsx`
- `/home/ubuntu/ficha-ambiental/client/src/components/standards/standards-element-workspace-summary.tsx`
- `/home/ubuntu/ficha-ambiental/client/src/components/standards/standards-element-workspace-text.ts`
- `/home/ubuntu/ficha-ambiental/client/src/components/standards/standards-element-workspace.css` — novo CSS isolado; não modifica estilos da matriz avançada/Admin.
- `/home/ubuntu/ficha-ambiental/shared/project-standards-sheet.ts` — novo helper puramente de apresentação, sem alterar dados ou consolidação.
- `/home/ubuntu/ficha-ambiental/server/project-standards-nov8-workspace.test.ts` — atualizado para contrato sem escolha automática; 14 testes interativos.
- `/home/ubuntu/ficha-ambiental/server/project-standards-sheet.test.ts` — 6 testes de preservação, escopo e não mutação.

`ProjectStandardsMatrix.tsx` não foi modificado. Não foram modificados LEED, router, db, migrations, RBAC ou dados reais neste subtrabalho. Não foi feito commit, checkpoint ou publicação. Os ficheiros LEED presentes no estado Git pertencem ao trabalho paralelo e não foram operados aqui.

## Validação

| Verificação | Resultado | Log |
|---|---|---|
| 9 suites focadas (workspace, sheet, constraints, summary, client, final-ui, compact, definitions-ui, detail) | **145/145 testes passaram** | `/home/ubuntu/nov08-simple/standards-tests.log` |
| TypeScript `pnpm check` | **Passou** | `/home/ubuntu/nov08-simple/standards-typecheck.log` |
| `pnpm audit:i18n` | **Passou**, zero literais PT não cobertos | `/home/ubuntu/nov08-simple/standards-i18n.log` |
| `git diff --check` | **Passou** | terminal |
| Bateria alargada de Standards (51 suites) | 1104 passaram, 6 falharam em 2 suites fora do componente alterado | `/home/ubuntu/nov08-simple/standards-all-tests.log` |

Cobertura interativa: estado vazio, seletor sem cartões, pesquisa/área sem escolha implícita, resultados vazios, seleção e material certo, limite restritivo 100 em vez de 90, zero real versus limite desconhecido, texto qualitativo longo exato, orientação genérica recolhida, fonte não confirmada em EN, ISO de processo versus cliente, cliente Orange excluído no SIN02, certificação LEED/versão arquivada não reutilizada, conflito bloqueante e âmbitos separados, mesmo diálogo/fonte/documentos/checkId, Admin junto ao título e leitura sem escrita.

### Falhas da bateria alargada (não corrigidas por serem fora do âmbito)

- `server/standards-ui.test.ts`: 4 cenários do antigo registo regulatório por projeto têm mock sem `trpc.projectStandards`, falhando em `ProjectStandardsMatrix.tsx:127` ao consultar `workspace`.
- `server/standards-reference-separation.test.ts`: 2 cenários esperam ausência do link `/leed` para RAA/PM em `BuildingMaterialReference`; o link está presente. Não foram alterados este componente nem regras de acesso neste subtrabalho.

Estas falhas foram observadas no estado partilhado atual; não foi executada baseline de checkout nem se afirma causalidade. Todas as suites específicas de project Standards (incluindo permissões/configuração e escopo de cliente) passaram.

## Validação visual pendente

Não foi utilizado browser, conforme delegação. O agente principal fará a inspeção visual de tabela, Admin, SIN02, mobile e temas. Os estilos novos usam os tokens atuais e sobrepõem apenas o workspace `.psm-root .nov8-element-workspace`; a tabela avançada permanece recolhida por defeito.

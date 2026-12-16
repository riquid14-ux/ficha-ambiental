# NorthStart — plataforma de governação ambiental

Plataforma interna da Start Campus para controlar conformidade ambiental, evidências, reporting e desempenho operacional. O acesso depende do papel, da atribuição ao projeto e dos módulos autorizados.

## Atualizar uma instalação existente

Seguir [o guia de atualização](handover/northstart-update/GUIA_ATUALIZACAO_IT.md). Esta entrega atualiza o código e prepara projetos/catálogos em falta de forma aditiva. Preserva utilizadores, credenciais, 2FA, associações e configurações existentes.

O atualizador só lê por defeito. A aplicação dos dados exige `--apply`, backup validado e janela de manutenção definida pelo IT. **Não executar `db:push`, baseline SQL, fresh start, bootstrap de contas ou seeds na base instalada.** Os recursos históricos de instalação inicial existentes no repositório não fazem parte do procedimento de atualização.

O ZIP de UPDATE inclui runtime compilado, código-fonte, fontes JSON do atualizador, guia e evidências de testes. As dependências externas são resolvidas pela instalação existente ou pelo processo de build do IT. Não copiar `node_modules` do laboratório para produção.

## Áreas funcionais

| Área | Utilização |
| --- | --- |
| Construção | Fichas semanais GC/EE, evidências, revisão, aprovação/rejeição e histórico por projeto. |
| Fiscalização e RDCD | Relatórios mensais sobre as mesmas medidas de acompanhamento das fichas; seleção e consolidação para o RDCD do período. |
| DCAPE | Obrigações e fases do ciclo de vida, separadas dos catálogos de acompanhamento semanal. |
| Desempenho | KPI, resíduos/e-GAR, MIRR, previsões, calendários, dashboards e exportações. |
| LEED e Standards | Certificação, análise documental de materiais, requisitos, matriz e preparação de evidências, sujeitas a confirmação humana. |
| Operação | Cockpit, sistemas, sustentabilidade, PUE/WUE, GHG e gateway BMS preparado para integração controlada. |
| Administração | Projetos/contextos, pessoas/acessos, conteúdos, definições, auditoria e recuperação. |

SIN01 é o único projeto operacional por defeito. SIN02–SIN07 são de construção; novos projetos seguem o contexto escolhido pelo Admin. A configuração explícita de módulos é aplicada a cartões, lateral, rotas e API. Um projeto novo aparece nas listagens autorizadas sem conceder acesso automático a terceiros.

## Conteúdos PT/EN e GHG

O Admin dispõe de **Editar página / Page Studio** para conteúdos PT/EN, números, gráficos manuais e tabelas, com pré-visualização, revisão e auditoria. Pode criar, ordenar e desativar abas adicionais de Operação. O editor preserva os formulários e componentes de negócio; não executa código, SQL ou fórmulas arbitrárias.

GHG suporta importação Excel com pré-visualização, hash e confirmação explícita. Mantém fatores, fórmulas, fontes, cobertura e lacunas visíveis. A fonte e-GAR é alternativa a FIN-OPS no total de resíduos, não é somada em duplicado. Valores ausentes permanecem ausentes. O inventário é parcial e não certificado.

As referências Microsoft 365 são metadados. Não existe uma conexão ativa por defeito; conectores, credenciais e sincronização exigem configuração própria do IT. O workbook privado recebido não é versionado nem colocado em assets públicos.

## Segurança e resiliência

O backend repete as verificações de papel, âmbito, módulos e ACL. Autenticação, sessões revogáveis, TOTP, limitação de tentativas, sanitização de ficheiros e auditoria mantêm-se no código. Admin e Dono de Obra têm visão global; só o Admin gere projetos e pessoas.

Os namespaces de Page Studio, GHG e recomendações Standards não são acessíveis pelas configurações genéricas. Estas aceitam apenas identificadores ASCII sem controlos, evitando aliases equivalentes na collation SQL. Inventário GHG e conteúdos editoriais usam revisões e auditoria transacionais.

O gateway BMS está desativado sem configuração, segredo e conta técnica. A integração exige HTTPS, HMAC, janela temporal, `eventId` idempotente e allowlist; não envia comandos à infraestrutura.

Backup, watchdog, deploy e rollback são ferramentas operacionais. O IT deve validar a infraestrutura, recuperação e integrações na sua instalação. Os testes locais não constituem garantia de ausência de falhas nem um benchmark de disponibilidade.

## Desenvolvimento e testes

Requer Node.js 22 e pnpm. Instalar as dependências com o lockfile:

```bash
pnpm install --frozen-lockfile
pnpm check
pnpm audit:i18n
pnpm build
```

Usar ambiente e base de desenvolvimento isolados, nunca credenciais de produção. Os testes de escrita exigem bases descartáveis e flags explícitas. O guia e as evidências da entrega identificam quais os testes executados; não assumir que `pnpm test` pode ser usado contra a base instalada.

## Estrutura do código

```text
client/       frontend React e componentes NorthStart
server/       API Express/tRPC, segurança e domínio
shared/       contratos e regras partilhadas
assets/       metadados visuais do projeto
drizzle/      esquema e histórico de migrações (não aplicar no UPDATE)
ops/          ferramentas de operação, backup e recuperação
scripts/      verificações e ferramentas de desenvolvimento
docs/         guias técnicos históricos
handover/     ferramentas de transferência; usar northstart-update neste UPDATE
```

Os guias históricos de infraestrutura encontram-se em `docs/`. Para esta alteração prevalece o guia de atualização. Segredos, dados reais, fotografias privadas e evidências de projetos não devem ser enviados para o Git. Questões de implementação seguem o canal interno do IT da Start Campus; ler também [SECURITY.md](SECURITY.md) e [CONTRIBUTING.md](CONTRIBUTING.md).

# Standards — central de preparação ISO da STAND

## Âmbito

A central está disponível no contexto de cada projeto, incluindo o SIN01 em operação, e na visão Todos os Projetos. É distinta do módulo LEED: não altera scorecards, materiais, fichas semanais ou medidas DCAPE.

O catálogo inicial reúne as 15 referências ISO legíveis na imagem de referência, incluindo normas de sistemas de gestão, orientações, inventários verificáveis e a série técnica ISO/IEC 22237. Contém 221 checkpoints práticos originais, bilingues PT/EN, com objetivo, evidências esperadas, orientação para redigir documentos, prioridade e fase. As fontes públicas da ISO foram consultadas em 3 de novembro de 2026. A família ISO 14060 é apresentada como família de referências GEE, não como uma norma autónoma de certificação net-zero.

## Áreas de trabalho complementares

**Visão geral** reúne preparação ISO, registos abertos, prazos e revisões. **Planeamento** acompanha marcos e ações. **Licenças** regista processos, autoridades, referências e evidência. **Obrigações** atribui responsabilidades, prazos, decisões de aplicabilidade e revisões. **Rede elétrica** separa potência solicitada de potência confirmada documentalmente. São registos do projeto, não licenças ou aprovações presumidas.

Os atalhos para acompanhamento de fases, calendário e documentação respeitam as permissões existentes. Não são importados nem duplicados processos DCAPE; uma medida concluída não é interpretada automaticamente como licença emitida.

**Radar regulatório** disponibiliza 14 dossiês iniciais com fontes oficiais consultadas em 3 de novembro de 2026: planeamento/licenciamento ambiental e rede em Portugal, energia/reporte e segurança/IA na UE, e referências britânicas. Cada fonte apresenta jurisdição, estado do instrumento, síntese, critérios de aplicabilidade, ação sugerida e ligações potenciais a normas ISO. Instrumentos propostos não são apresentados como legislação em vigor. Referências UK não são automaticamente aplicáveis a projetos portugueses.

O radar desta versão é de **curadoria e revisão manual**, com registo de decisões por projeto e datas de próxima revisão. Não há monitorização contínua, notificações automáticas sobre novas leis ou sincronização com autoridades. Uma fonte pública não aprova uma obrigação: a equipa deve confirmar jurisdição, entidade abrangida, edição/alterações, transposição quando relevante e evidência antes de concluir a sua avaliação.

Os checkpoints não reproduzem normas licenciadas nem constituem uma decomposição exaustiva de todas as cláusulas e controlos. A edição licenciada aplicável, os limites organizacionais, a transição entre edições e os critérios de uma entidade certificadora ou verificadora devem ser confirmados pela equipa competente. Certificações de sistemas de gestão têm um âmbito organizacional; a visualização por projeto não implica um certificado independente por edifício.

## Fluxo de trabalho

1. Selecionar um projeto e abrir **Standards**.
2. Abrir uma norma, consultar o seu tipo, edição, overview e fontes.
3. Avaliar um checkpoint: ler o objetivo, confirmar as evidências e usar a guideline para preparar ou atualizar o documento.
4. Registar uma referência documental HTTPS para o ficheiro controlado no ACC, SharePoint ou repositório autorizado, com versão, responsável e validade quando aplicável.
5. Associar a referência à avaliação e preencher lacuna, ação, responsável e prazo. A checklist indica a verificação humana de conteúdo; a associação de um link, por si só, não prova conformidade.
6. Quando necessário, colar um excerto ou carregar um PDF textual para extração transitória e análise assistida pelo fornecedor de IA configurado. Confirmar o conteúdo antes de o enviar à IA. O sistema não acede automaticamente ao endereço da referência.
7. Rever a conclusão e só então marcar como verificado. A análise IA nunca aprova o checkpoint nem aumenta automaticamente o progresso.
8. Consultar o plano de fecho e exportar uma fotografia do estado registado para acompanhamento.

Não são inseridas avaliações nem documentos demonstrativos. Um projeto sem avaliações começa em 0%; ausência de informação é uma lacuna, não uma aprovação.

## Progresso e 100%

O indicador de preparação é `checkpoints verificados / checkpoints aplicáveis`. Um estado de trabalho em curso ou em revisão não recebe uma percentagem artificial de cumprimento.

Para contar como verificado são necessárias todas as evidências esperadas confirmadas, uma referência válida do próprio projeto, conclusão de revisão e identificação/data do revisor. Referências expiradas deixam de sustentar a preparação. A edição de uma referência utilizada numa avaliação verificada exige nova revisão. Não aplicabilidade requer justificação; um âmbito integralmente excluído não é mostrado como 100%.

**100% significa que os checkpoints aplicáveis desta checklist de preparação estão verificados. Não significa certificação ISO, conformidade legal integral ou auditoria completa à edição licenciada.**

## Sistema integrado e documentos comuns

Os checkpoints estão agrupados em 17 famílias de controlos: contexto, liderança, riscos, objetivos, competência, comunicação, controlo documental, controlo operacional, compras, monitorização, auditoria, revisão pela gestão, melhoria, conformidade, emergência, conceção técnica e inventário.

Por exemplo, um registo de riscos, uma matriz de competências ou uma ata de revisão pela gestão pode apoiar várias normas. A central mostra associações potenciais por família; a equipa confirma a adequação do conteúdo e do âmbito em cada avaliação. Não há aprovação automática de uma norma porque outra utiliza o mesmo documento, nem reutilização de evidências de um projeto para dar outro como concluído.

## Segurança e operação

- Leitura: Administração, Dono de Obra, PM e RAA, dentro do alcance autorizado.
- Escrita e revisão: Administração, Dono de Obra e PM. O acesso PM depende também da autorização documental do projeto.
- EE e EEP não recebem acesso a esta central na configuração inicial.
- As consultas de portfólio só agregam projetos acessíveis ao utilizador.
- As avaliações e referências são persistidas e as alterações são auditadas.
- Os documentos de análise são transitórios; os originais continuam no repositório escolhido. Texto de análise não é colocado no audit trail.
- A IA tem limites de entrada e de frequência, resposta estruturada e instrução para não seguir comandos contidos nos documentos.
- URLs são referências, não instruções de execução ou alvos de descarga automática.

## Handover técnico

O catálogo está em `shared/standards-source/*.json`, reunido em `shared/standards-catalog.ts`. Contratos e regras de preparação estão em `shared/standards-types.ts` e `shared/standards-progress.ts`.

A interface está em `client/src/pages/Standards.tsx`. O router próprio é ligado em `server/routers.ts` e reutiliza as regras de acesso por projeto da STAND. A migração aditiva gerada no diretório `drizzle/` cria apenas as entidades Standards, sem apagar dados existentes. Aplicar as migrações pelo procedimento de implementação corporativa antes de iniciar uma versão que contenha o novo módulo.

A análise assistiva depende do serviço IA configurado; consultas, avaliações manuais, documentos comuns e plano de fecho devem continuar operacionais quando o fornecedor IA está indisponível. PDFs sem texto legível exigem OCR fora deste fluxo antes da análise.

## Extensões que não estão automaticamente incluídas

DORA, NIS2, SOC 2, PCI DSS, Taxonomia UE, EED, EU Code of Conduct, EN 50600 e BREEAM, também visíveis na referência, não são tratados como normas ISO desta central. O radar inclui referências verificadas de NIS2 e EED, não checklists exaustivas de conformidade com esses regimes. LEED mantém o seu módulo próprio. Um radar regulatório contínuo ou uma integração automática com repositórios externos requerem implementação e autorização próprias; não são simulados por este catálogo.

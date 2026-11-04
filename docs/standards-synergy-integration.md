# Integração da revisão conjunta

Sem alterações pelo subagente ao router, schema, tipos existentes ou página Standards.

Em `server/standards-router.ts`, importar `persistStandardsJointAssessments` e `standardsJointAssessmentInputSchema` de `./standards-data` e adicionar:

```ts
saveJointAssessments: writeProcedure
  .input(standardsJointAssessmentInputSchema)
  .mutation(async ({ ctx, input }) => {
    const result = await persistStandardsJointAssessments(ctx.user, input);
    return { success: true, ...result } as const;
  }),
```

O schema já está exportado, é strict em ambos os níveis e revalidado na persistência: `{projectId: null, humanConfirmed: true, assessments: [AssessmentInput & {humanConfirmed:true}]}`. Todos os registos exigem `status: "verified"`, o primeiro é o principal, 2 a 8 registos inclusive, todos de normas distintas e da mesma família canónica. Não aceita scope/reviewer/cláusula/evidência esperada do cliente. Campos AssessmentInput mantêm limites do endpoint existente (notes/gap/justification 2000; responsible 255; dueAt até 2100; listas até 100). Schema usa literals true/verified de propósito: preparação continua pelo saveAssessment normal.

Na instância de `<StandardsReview />` em `client/src/pages/Standards.tsx`, passar `catalog={workspace.catalog}`, `assessments={workspace.assessments}`, `plans={workspace.plans ?? []}` (adaptar nomes às variáveis existentes). Props opcionais com defaults [] seguros. `onSaved` deve continuar a invalidar/refrescar o workspace completo; assim ambos os registos ficam atualizados.

A UI chama `trpc.standards.saveJointAssessments`. Seleção é explícita, máximo 7 destinos + principal, um requisito por norma. Checklists e conclusões não são copiadas; documentos são partilhados por ID. Todo edit em docs invalida confirmações dos destinos; toda alteração invalida a confirmação batch. Guardar apenas o principal continua disponível mesmo com destinos incompletos.

Auditoria: por registo `standards_assessment_saved` com batchId, seguida de um único `standards_joint_assessments_saved` com o batch completo. Audit failure aborta transação como o padrão existente. Nota existente: `insertAuditLog` usa conexão independente; business writes fazem rollback em falha, mas logs de registos anteriores podem sobreviver. Não foi alterado nem enfraquecido o helper.

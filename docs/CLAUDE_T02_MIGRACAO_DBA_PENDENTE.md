# T02 — Retirada lógica: proposta para revisão IT/DBA

**Não aplicada. Não faz parte do schema ativo nem do deploy automático.** O bloqueio atual conserva os originais e recusa a retirada até estar entregue o circuito completo. Não ativar o botão ou substituir o erro por um delete físico.

## SQL aditivo proposto

A DBA deve verificar a versão do servidor, o schema e se as colunas já existem, rever backup/retoma e testar em staging antes de aplicar. Não executar este fragmento cegamente nem o juntar às migrações automáticas da aplicação.

```sql
ALTER TABLE `evidence_files`
  ADD COLUMN `deletedAt` TIMESTAMP NULL,
  ADD COLUMN `deletedBy` INT NULL,
  ADD COLUMN `deletedReason` VARCHAR(500) NULL;

ALTER TABLE `evidence_images`
  ADD COLUMN `deletedAt` TIMESTAMP NULL,
  ADD COLUMN `deletedBy` INT NULL,
  ADD COLUMN `deletedReason` VARCHAR(500) NULL;
```

Os registos legados permanecem ativos por terem `deletedAt = NULL`. Não apagar linhas, ficheiros ou IDs; não renomear ou reutilizar `fileKey`.

## Ativação exige mais do que as colunas

1. A DBA confirma a aplicação e a compatibilidade antes de introduzir as novas colunas no schema TypeScript. O código atual não as seleciona nem filtra.
2. A retirada deve atualizar evidência ativa e guardar autoria, motivo, data e auditoria na mesma transação, sob o bloqueio da ficha. A segunda tentativa não reescreve a primeira autoria.
3. As listas ativas de ficheiros/imagens, candidatos da fiscalização mensal, candidatos de relatórios LEED de obra, evolução/PDF e grants semanais do storage têm de excluir fontes retiradas.
4. Os snapshots e as referências autorizadas dos relatórios já finalizados não são reescritos, eliminados ou invalidados silenciosamente. A leitura histórica é explícita, com projeto/empresa/papel autorizados.
5. A recuperação de uma ficha anteriormente aprovada deve preservar o estado/revisor e não reabri-la como rascunho: dependência T14 ainda não implementada nesta ronda.
6. Testar retiradas repetidas, auditoria falhada, concorrência com submissão/revisão, novos candidatos versus snapshots, e ambientes sem as novas colunas.

## Estado desta entrega

Os três caminhos de mutação de evidência estão mitigados por política de estado e responsabilidade; a adição de ficheiro usa a tabela e o schema atuais, preserva a resposta existente e junta o evento de negócio na mesma transação. As duas vias de eliminação física ficam suspensas, incluindo em rascunho. Esta é uma mitigação de preservação, **não a conclusão de T02**.

Nenhuma migração, consulta de novas colunas ou publicação foi executada. T02 só pode ser fechado depois do circuito acima, testes de aceitação e validação de staging/DBA. Reverter simplesmente ao código antigo reabre o risco e não é um rollback de segurança recomendado.

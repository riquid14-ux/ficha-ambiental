# Integração RDCD mensal (em curso)

O frontend usará `trpc.monthlyInspection.list({projectId})` e `compile({projectId,startMonth,endMonth,reportIds})`. Só seleciona relatórios `finalized`; a seleção é global por relatório, não por medida. Todas as medidas devolvidas pela compilação integram a ficha anexa. Fotos/notas continuam em `selections` com o formato existente (`selectedWeeks`, `selectedImageUrls`, `notes`); `selectedWeeks` nunca será preenchido com meses e os valores legacy serão preservados.

`rdcd.save/list` requerem os novos campos `sourceType`, `startMonth`, `endMonth`, `monthlyReportIds`. Guardar inclui os campos antigos `reportYear/startWeek/endWeek` por compatibilidade, mas estes não governam as consultas nem a emissão mensal. Rascunhos legacy exibem aviso explícito e não emitem Word até confirmação da nova origem. Não é necessária alteração do validador de `selections` para esta abordagem.

Períodos de 1–6 meses podem ser preparados/guardados; o Word semestral só emite com 6 meses, todos cobertos por relatórios finalizados e compile sem lacunas. Não há aprovação automática. SIN01 continua excluído do seletor RDCD.

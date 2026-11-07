# Validação real e-GAR — 7 de novembro de 2026

## Documento e método

PDF autorizado recebido durante a execução: `/home/ubuntu/upload/PT20261022358359.pdf` (duas páginas). Foi inspecionado visualmente e lido por extração de texto local `pdftotext -layout`; o parser `parseWasteEgarPdf` utiliza o extrator já existente no projeto. Não se chamou qualquer IA, gateway, serviço de verificação SILIAMB, storage ou base de dados. Não foi criado/submetido um registo de resíduos. O PDF não foi copiado para o repositório.

O cabeçalho apresenta «Concluída (certificado de receção)». Isto é apenas texto do documento, não verificação externa da sua vigência. A página 2 repete os identificadores de cabeçalho e não acrescenta campos operacionais. Os nomes, NIF, moradas, matrícula e códigos APA/verificação não são reproduzidos neste relatório.

## Comparação manual vs extração final

| Campo | Esperado no PDF (leitura manual) | Encontrado pelo parser | Resultado |
|---|---|---|---|
| Número / código documento | Identificador do nome do PDF, também repetido nas duas páginas | Correspondência integral, sem confundir código de verificação | Passou |
| Código de verificação | Valor separado do código documento; omitido aqui | Correspondência integral, campo `code` separado | Passou |
| Data de início do transporte | `2026/10/23` na tabela de transporte, página 1 | `2026-10-23` | Passou |
| Data de emissão | Não existe campo explícito de emissão | `null`, estado `missing` | Passou; não deduzida do identificador |
| Período de reporte | Outubro de 2026, pela data de transporte | `month=10`, `year=2026` | Passou |
| Código LER original | `200108` | `200108`, proveniência `initial` | Passou |
| Código LER final/corrigido | `200108` | `200108`, proveniência `corrected` | Passou; neste PDF o código não muda |
| Designação original/final | `RESIDUO ORGANICO` em ambas as colunas | `RESIDUO ORGANICO`, proveniência final | Passou |
| Quantidade original | `720,0`, coluna «DADOS ORIGINAIS», unidade `KG` | `0.72` t, proveniência `initial` | Passou |
| Quantidade final/corrigida | `940,0`, coluna «DADOS FINAIS/CORRIGIDOS», unidade `KG` | `0.94` t, proveniência `corrected` | Passou; prevalece sobre 0,72 t |
| Produtor / detentor — organização | Organização indicada na respetiva secção; nome omitido | Correspondência integral | Passou |
| Produtor — NIF/NIPC | Número indicado na respetiva secção; omitido | Correspondência integral | Passou |
| Produtor — APA | Código entre parênteses em «ESTABELECIMENTO»; omitido | Correspondência integral | Passou |
| Transportador — organização | Organização indicada na linha da tabela; nome omitido | Correspondência integral | Passou |
| Transportador — NIF/NIPC | Número indicado na mesma linha; omitido | Correspondência integral | Passou |
| Transportador — APA | Não há código APA do transportador indicado | `null`, estado `missing` | Passou; não herdado do destinatário |
| Destinatário / operador de gestão — organização | Organização da secção «OPERADOR DE GESTÃO DE RESÍDUOS»; nome omitido | Correspondência integral | Passou |
| Destinatário — NIF/NIPC | Número da respetiva secção; omitido | Correspondência integral | Passou |
| Destinatário — APA | Código entre parênteses em «ESTABELECIMENTO»; omitido | Correspondência integral | Passou |

A execução determinística com expectativas manuais verificou **17 checks booleanos — todos verdadeiros** (algumas linhas da tabela detalham mais do que um check). `readyForPrefill=true`, `requiresReview=true`, `warnings=[]`. Pré-preenchimento estritamente editorial: `date=2026-10-23`, `month=10`, `year=2026`, `lerCode=200108`, `quantity=0.72`, `correctedQuantity=0.94`. A quantidade mantém os dois candidatos: página 1, linha textual 37, unidade `kg`, bases `initial`/`corrected`.

## Defeitos demonstrados e corrigidos

O parser inicial de labels lineares não interpretava os rótulos «CÓDIGO DOCUMENTO»/«CÓDIGO VERIFICAÇÃO», as duas colunas de resíduos, os valores com descrição por extenso entre parênteses, os códigos LER seguidos da descrição, nem a tabela de transporte. A designação juntava incorretamente as duas colunas. Estes casos passaram a ser tratados por um adaptador conservador para o layout APA efetivamente observado.

O cabeçalho decorativo `e-GAR  GUIA ELETRÓNICA...` era capturado como código inválido e bloqueava o pré-preenchimento. Foi excluído por correspondência explícita desse cabeçalho. A captura de «Nome» como se fosse «N.º» também foi descoberta nos testes sintéticos e corrigida antes da validação final.

## Limites

Foi validado um único PDF real, textual, com quantidade corrigida mas LER inalterado. A precedência de um LER efetivamente alterado, correção zero, recebida vs estimada, propostas pendentes e conflitos foi validada com fixtures **explicitamente sintéticas**, não com outro documento real. Não há OCR, leitura QR, verificação APA/SILIAMB, teste IA ou confirmação independente de pesagem/tratamento. Layouts alternativos ou tabelas degradadas podem exigir registo manual. A data de emissão não é derivada do número da guia.

O parser e a revisão isolada estão implementados; a ligação ao router/página pertence ao parent e é necessária para utilização pelo botão de importação. Não foram alterados `routers.ts`, `schema`, `db.ts` ou a página global de resíduos pelo agente egar-validation.

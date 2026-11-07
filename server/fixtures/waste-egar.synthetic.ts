/** Entirely fabricated test fixture. Not an APA/SILIAMB guide, credential, or real waste record. */
export const SYNTHETIC_EGAR_TEXT = `DOCUMENTO SINTÉTICO — NÃO VÁLIDO — e-GAR
Número e-GAR: SYNTH-2026-0001
Código e-GAR: SYNTH-CODE-0001
Data de emissão: 30/10/2026 14:00
Data de início do transporte: 02/11/2026 08:30
Produtor
Nome: Produtor Sintético A
NIF: 000000001
Código APA: SYNTH-APA-P
Transportador
Nome: Transporte Sintético B
NIF: 000000002
Código APA: SYNTH-APA-T
Resíduo
Código LER inicial: 17 09 04
Designação inicial: Resíduo misto sintético
Quantidade estimada (kg): 1250
Destinatário
Nome: Receção Sintética C
NIF: 000000003
Código APA: SYNTH-APA-R
Quantidade recebida (kg): 1100
\fDOCUMENTO SINTÉTICO — NÃO VÁLIDO — e-GAR
Correções: aceites
Código LER: 17 01 01
Designação: Betão sintético de ensaio
Quantidade (kg): 1050
`;

export const SYNTHETIC_EGAR_EXPECTED = {
  number: "SYNTH-2026-0001", code: "SYNTH-CODE-0001", issueDate: "2026-10-30", transportDate: "2026-11-02",
  lerCode: "170101", designation: "Betão sintético de ensaio", quantity: "1.05",
  producerName: "Produtor Sintético A", producerNif: "000000001", producerApa: "SYNTH-APA-P",
  transporterName: "Transporte Sintético B", transporterNif: "000000002", transporterApa: "SYNTH-APA-T",
  recipientName: "Receção Sintética C", recipientNif: "000000003", recipientApa: "SYNTH-APA-R",
} as const;

export const SYNTHETIC_MINIMAL_EGAR = `DOCUMENTO SINTÉTICO e-GAR
Número e-GAR: SYNTH-2026-0002
Data de emissão: 30/10/2026
Data de transporte: 02/11/2026
Código LER inicial: 17 09 04
Designação inicial: Resíduo sintético
Quantidade estimada (kg): 1250
`;

/** Fabricated APA-like layout, not copied real entities, codes, or operational measurements. */
export const SYNTHETIC_APA_LAYOUT = [
  "   CÓDIGO DOCUMENTO           SYNTH-2026-003          Para realizar a validação consulte o portal",
  "   CÓDIGO VERIFICAÇÃO         SYNTH-CHECK-003         Nunca é uma credencial real",
  "     e-GAR                       GUIA ELETRÓNICA DE ACOMPANHAMENTO DE RESÍDUOS",
  "               PRODUTOR/DETENTOR",
  "        NIF/NIPC                     000000001",
  "        ORGANIZAÇÃO                  Produtor Sintético A",
  "        ESTABELECIMENTO              Estabelecimento sintético (APA00000001)",
  "               RESÍDUO",
  "                                   DADOS ORIGINAIS                                                DADOS FINAIS/CORRIGIDOS",
  "        DESIGNAÇÃO                 Resíduo misto sintético                                       Betão sintético",
  "        QUANTIDADE (KG)            1250,0 (mil duzentos e cinquenta quilos)                       1050,0 (mil e cinquenta quilos)",
  "        CÓDIGO LER                 170904 - Resíduos mistos                                       170101 - Betão",
  "               TRANSPORTADOR",
  "        N.º ORDEM       NIF/NIPC                 ORGANIZAÇÃO                MATRÍCULA            DATA INÍCIO TRANSPORTE               HORA INÍCIO TRANSPORTE",
  "           1         000000002               Transporte Sintético B        XX-SYN-00                   2026/11/02                            08:30",
  "               OPERADOR DE GESTÃO DE RESÍDUOS",
  "        NIF/NIPC                     000000003",
  "        ORGANIZAÇÃO                  Receção Sintética C",
  "        ESTABELECIMENTO              Receção de ensaio (APA00000003)",
].join("\n");

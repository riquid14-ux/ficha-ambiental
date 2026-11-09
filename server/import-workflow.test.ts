import { describe, expect, it } from "vitest";
import fs from "fs";
import { ZipArchive } from "archiver";
import { extractDocumentText } from "./image-extractor";
import {
  buildMonthlyRdcdDocument,
  finalizedReportsInPeriod,
  LEGACY_RDCD_BANNER,
  monthlyRdcdDefaultReportIds,
  monthlyRdcdEmissionBlockers,
  type MonthlyInspectionCompilation,
  type MonthlyInspectionReport,
} from "../client/src/lib/monthly-rdcd";

const routerCode = fs.readFileSync(`${process.cwd()}/server/routers.ts`, "utf8");
const weeklyFormCode = fs.readFileSync(`${process.cwd()}/client/src/pages/WeeklyForm.tsx`, "utf8");
const dbCode = fs.readFileSync(`${process.cwd()}/server/db.ts`, "utf8");
const historyCode = fs.readFileSync(`${process.cwd()}/client/src/pages/SubmissionHistory.tsx`, "utf8");
const matrixCode = fs.readFileSync(`${process.cwd()}/client/src/pages/Matriz.tsx`, "utf8");
const matrixStatusCode = fs.readFileSync(`${process.cwd()}/client/src/lib/matrix-status.ts`, "utf8");
const dashboardCode = fs.readFileSync(`${process.cwd()}/client/src/pages/DashboardLegacy.tsx`, "utf8");
const rdcdCode = fs.readFileSync(`${process.cwd()}/client/src/pages/RDCD.tsx`, "utf8");

function createDocxFixture(xml: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    const archive = new ZipArchive({ zlib: { level: 0 } });
    archive.on("data", (chunk: Buffer) => chunks.push(chunk));
    archive.on("error", reject);
    archive.on("end", () => resolve(Buffer.concat(chunks)));
    archive.append(Buffer.from('<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'), { name: "[Content_Types].xml" });
    archive.append(Buffer.from('<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'), { name: "_rels/.rels" });
    archive.append(Buffer.from(xml), { name: "word/document.xml" });
    void archive.finalize();
  });
}

function createMonthlyFixture(): {
  reports: MonthlyInspectionReport[];
  compilation: MonthlyInspectionCompilation;
} {
  const reports: MonthlyInspectionReport[] = Array.from({ length: 6 }, (_, index) => ({
    id: index + 1,
    projectId: 101,
    year: 2026,
    month: index + 1,
    status: "finalized",
    revision: 1,
    finalizedAt: new Date(Date.UTC(2026, index + 1, 1)),
  }));
  const compilation: MonthlyInspectionCompilation = {
    project: { id: 101, code: "TEST", name: "Projeto sintético" },
    period: { startMonth: "2026-01", endMonth: "2026-06" },
    months: reports.map(report => ({
      id: report.id,
      year: report.year,
      month: report.month,
      revision: report.revision,
      finalizedAt: report.finalizedAt!,
      conclusion: `Conclusão sintética do mês ${report.month}`,
    })),
    missingMonths: [],
    measures: [{
      id: 201,
      number: "M01",
      description: "Medida sintética de ensaio",
      sectionName: "Secção sintética",
      monthly: reports.map(report => ({
        reportId: report.id,
        year: report.year,
        month: report.month,
        status: "C",
        comment: `Observação sintética do mês ${report.month}`,
      })),
      evidence: [],
    }],
  };
  return { reports, compilation };
}

describe("Importação de fichas externas", () => {
  describe("Permissões e estados", () => {
    it("permite o destino de revisão apenas a quem pode submeter fichas", () => {
      expect(routerCode).toContain('destination === "review" && !canSubmitForms(user.role)');
      expect(routerCode).toContain('role === "ee" || role === "rap" || role === "admin" || role === "dono_obra"');
    });

    it("permite histórico aprovado apenas a admin e RAA", () => {
      expect(routerCode).toContain('destination === "historical" && user.role !== "admin" && user.role !== "raa"');
    });

    it("limita EE e RAP à própria empresa", () => {
      expect(routerCode).toContain('(user.role === "ee" || user.role === "rap") && user.companyId !== companyId');
    });

    it("valida o acesso ao projecto e a associação da empresa", () => {
      expect(routerCode).toContain("Sem acesso ao projecto seleccionado");
      expect(routerCode).toContain("A empresa seleccionada não está associada a este projecto");
    });

    it("cria a ficha importada com o estado correcto", () => {
      expect(routerCode).toContain('status: isHistorical ? "approved" : "submitted"');
      expect(routerCode).toContain('reviewedBy: isHistorical ? ctx.user.id : null');
    });

    it("bloqueia duplicados por projecto, empresa, semana e ano", () => {
      expect(routerCode).toContain("Já existe uma ficha para a Semana");
      expect(routerCode.match(/getSubmissionForWeek\(input\.companyId, input\.weekNumber, input\.year, input\.projectId\)/g)?.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe("Segurança, rastreabilidade e integração", () => {
    it("aceita apenas PDF e DOCX e aplica o limite de 10 MB", () => {
      expect(routerCode).toContain('lower.endsWith(".pdf")');
      expect(routerCode).toContain('lower.endsWith(".docx")');
      expect(routerCode).toContain("buffer.length > 10 * 1024 * 1024");
    });

    it("sanitiza o documento antes de o analisar", () => {
      expect(routerCode).toContain("sanitizeFile(buffer, mimeType, input.filename)");
      expect(routerCode).toContain('"ficha-import-preview"');
    });

    it("impede reutilização de ficheiros temporários de outro utilizador", () => {
      expect(routerCode).toContain('const expectedPrefix = `pdf-imports/previews/${ctx.user.id}/`');
      expect(routerCode).toContain("Referência de ficheiro inválida");
    });

    it("regista o documento original, a auditoria e as evidências", () => {
      expect(routerCode).toContain("tx.insert(schema.historicalPdfs)");
      expect(routerCode).toContain("tx.insert(schema.auditLog)");
      expect(routerCode).toContain("tx.insert(schema.evidenceImages)");
    });

    it("notifica a RAA quando o destino é revisão", () => {
      expect(routerCode).toContain('if (input.destination === "review")');
      expect(routerCode).toContain("sendFichaSubmittedNotification");
    });

    it("arquiva externamente o histórico aprovado sem remover dados da BD", () => {
      expect(routerCode).toContain('archiveDocument("ficha"');
      expect(routerCode).toContain('status: "approved"');
    });

    it("faz o histórico consumir a mesma lista onde a ficha aprovada é criada", () => {
      expect(historyCode).toContain("trpc.submissions.listAll.useQuery");
      expect(historyCode).toContain('sub.status === "approved"');
      expect(routerCode).toContain('status: isHistorical ? "approved" : "submitted"');
    });

    it("faz a Matriz consumir fichas aprovadas da tabela semanal", () => {
      expect(matrixCode).toContain("trpc.matrix.getData.useQuery");
      expect(matrixCode).toContain("getMatrixStatusDisplay");
      expect(matrixStatusCode).toContain('case "approved"');
      expect(dbCode).toContain("export async function getMatrixData");
      expect(dbCode).toContain("weeklySubmissions");
    });

    it("faz o Dashboard calcular compliance apenas com fichas aprovadas", () => {
      expect(dashboardCode).toContain("trpc.analytics.overview.useQuery");
      expect(dashboardCode).toContain("scopeSubmissions");
      expect(dbCode).toContain("export async function getAnalytics");
      expect(dbCode).toContain('eq(weeklySubmissions.status, "approved")');
    });

    it("faz o RDCD compilar fontes mensais finalizadas pelo contrato atual, não respostas semanais diretas", () => {
      expect(routerCode).toContain("monthlyInspection: createMonthlyInspectionRouter");
      expect(rdcdCode).toMatch(/const monthlyApi\s*=\s*trpc\.monthlyInspection/);
      expect(rdcdCode).toMatch(/monthlyApi\.list\.useQuery\(\s*\{ projectId: catalogueProjectId \}/);
      expect(rdcdCode).toMatch(/finalizedReportsInPeriod\(\s*monthlyReports,\s*catalogueProjectId,\s*startMonth,\s*endMonth/);
      expect(rdcdCode).toMatch(/reportIds:\s*selectedMonthlyReportIds\.filter\(id\s*=>\s*eligibleMonthlyReports\.some\(report\s*=>\s*report\.id === id\)/);
      expect(rdcdCode).toContain("monthlyApi.compile.useQuery(compileInput");
      expect(rdcdCode).toContain("buildMonthlyRdcdDocument(");
      expect(rdcdCode).toMatch(/disabled=\{\s*report\.status !== "finalized"\s*\|\|/);
      expect(rdcdCode).toMatch(/if\s*\(!selectedProject\s*\|\|\s*!periodBounds\s*\|\|\s*emissionBlockers\.length\)/);
      expect(rdcdCode).not.toContain("trpc.responses.getBySubmissions.useQuery");
    });

    it("selecciona só finalizados do projecto e período, sem duplicados nem escolha automática ambígua", () => {
      const { reports } = createMonthlyFixture();
      const eligible = finalizedReportsInPeriod([
        ...reports,
        reports[0],
        { ...reports[0], id: 11, status: "draft", finalizedAt: null },
        { ...reports[0], id: 12, projectId: 102 },
        { ...reports[0], id: 13, month: 7 },
        { ...reports[0], id: 14, year: 2025 },
        { ...reports[0], id: 15, revision: 2 },
      ], 101, "2026-01", "2026-06");
      expect(eligible.map(report => report.id)).toEqual([1, 15, 2, 3, 4, 5, 6]);
      expect(monthlyRdcdDefaultReportIds(eligible)).toEqual([2, 3, 4, 5, 6]);
      expect(finalizedReportsInPeriod(reports, 101, "2026-06", "2026-01")).toEqual([]);
    });

    it("compila as decisões e observações das fontes finalizadas sem promover rascunhos ou fontes não seleccionadas", () => {
      const { reports, compilation } = createMonthlyFixture();
      const ids = reports.map(report => report.id);
      const document = buildMonthlyRdcdDocument(compilation, reports, 101, "2026-01", "2026-06", ids, {});
      expect(document.months.map(month => month.id)).toEqual(ids);
      expect(document.measures[0].monthly.map(item => item.comment)).toEqual(compilation.measures[0].monthly.map(item => item.comment));
      expect(document.totals).toEqual({ i: 0, c: 6, nc: 0, na: 0 });
      expect(monthlyRdcdEmissionBlockers("monthly_inspection", document, ids, false)).toEqual([]);

      const draftReports = reports.map(report => report.id === 1
        ? { ...report, status: "draft" as const, finalizedAt: null }
        : report);
      const restricted = buildMonthlyRdcdDocument(compilation, draftReports, 101, "2026-01", "2026-06", [1, 2, 3, 4, 5], {});
      expect(restricted.months.map(month => month.id)).toEqual([2, 3, 4, 5]);
      expect(restricted.measures[0].monthly.map(item => item.reportId)).toEqual([2, 3, 4, 5]);
      expect(restricted.missingMonths).toEqual(["2026-01", "2026-06"]);
      expect(monthlyRdcdEmissionBlockers("monthly_inspection", restricted, [1, 2, 3, 4, 5], false)).toEqual(expect.arrayContaining([
        expect.stringContaining("2026-01, 2026-06"),
        expect.stringContaining("todos os relatórios devem estar finalizados"),
      ]));
    });

    it("recusa compilações de outro projecto, período ou revisão antes da emissão", () => {
      const { reports, compilation } = createMonthlyFixture();
      const ids = reports.map(report => report.id);
      for (const invalidCompilation of [
        { ...compilation, project: { id: 102 } },
        { ...compilation, period: { startMonth: "2026-02", endMonth: "2026-07" } },
      ]) {
        const document = buildMonthlyRdcdDocument(invalidCompilation, reports, 101, "2026-01", "2026-06", ids, {});
        expect(document.months).toEqual([]);
        expect(document.measures).toEqual([]);
        expect(document.missingMonths).toEqual(["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06"]);
        expect(monthlyRdcdEmissionBlockers("monthly_inspection", document, ids, false)).toEqual(expect.arrayContaining([
          expect.stringContaining("todos os relatórios devem estar finalizados"),
        ]));
      }
      const revisedReports = reports.map(report => report.id === 1 ? { ...report, revision: 2 } : report);
      const stale = buildMonthlyRdcdDocument(compilation, revisedReports, 101, "2026-01", "2026-06", ids, {});
      expect(stale.months.map(month => month.id)).toEqual([2, 3, 4, 5, 6]);
      expect(stale.measures[0].monthly.map(item => item.reportId)).toEqual([2, 3, 4, 5, 6]);
      expect(stale.missingMonths).toEqual(["2026-01"]);
    });

    it("bloqueia emissão legada, carregamento incompleto e erro de validação sem declarar aprovação", () => {
      const { reports, compilation } = createMonthlyFixture();
      const ids = reports.map(report => report.id);
      const document = buildMonthlyRdcdDocument(compilation, reports, 101, "2026-01", "2026-06", ids, {});
      expect(monthlyRdcdEmissionBlockers("legacy_weekly", document, ids, false)).toContain(LEGACY_RDCD_BANNER);
      expect(monthlyRdcdEmissionBlockers("monthly_inspection", document, ids, true)).toEqual([
        "A compilação mensal ainda está a carregar.",
      ]);
      expect(monthlyRdcdEmissionBlockers("monthly_inspection", document, ids, false, new Error("erro sintético"))).toEqual([
        "Não foi possível validar a compilação mensal. Atualize as fontes antes de emitir.",
      ]);
      expect(monthlyRdcdEmissionBlockers("monthly_inspection", document, [], false)).toEqual([
        "Reveja a seleção: todos os relatórios devem estar finalizados e pertencer ao projeto e período.",
      ]);
    });
  });

  describe("Pré-visualização e confirmação humana", () => {
    it("tem passos explícitos de destino, análise e confirmação", () => {
      expect(weeklyFormCode).toContain("1. Escolha o destino da ficha");
      expect(weeklyFormCode).toContain("2. Seleccione o documento");
      expect(weeklyFormCode).toContain("3. Confirme a pré-visualização");
    });

    it("permite corrigir estados e observações antes de gravar", () => {
      expect(weeklyFormCode).toContain("Confirmar ou corrigir observações");
      expect(weeklyFormCode).toContain("Voltar e alterar");
      expect(weeklyFormCode).toContain("Submeter à RAA para revisão");
      expect(weeklyFormCode).toContain("Confirmar histórico aprovado");
    });

    it("extrai texto de um DOCX real sem executar conteúdo do documento", async () => {
      const docxBuffer = await createDocxFixture('<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Medida M01 Conforme</w:t></w:r></w:p><w:p><w:r><w:t>Observação validada</w:t></w:r></w:p></w:body></w:document>');
      const text = await extractDocumentText(docxBuffer, "ficha.docx");
      expect(text).toContain("Medida M01 Conforme");
      expect(text).toContain("Observação validada");
      expect(text).not.toContain("<w:t>");
    });
  });
});

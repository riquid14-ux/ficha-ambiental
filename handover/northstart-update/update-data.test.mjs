/**
 * Testes SQL REAIS, nunca contra a base da aplicação.
 * Com uma DATABASE_URL MySQL/MariaDB de TESTE já fornecida pelo ambiente:
 *   NORTHSTART_TEST_DB=1 node --test handover/northstart-update/update-data.test.mjs
 * Requer uma base de teste vazia cujo nome contenha "test" e permissão CREATE
 * para bases descartáveis northstart_update_test_*. Cada cenário importa o
 * baseline oficial e começa com exatamente UM utilizador sentinela.
 * As bases de cenário são conservadas para inspeção; descartar o servidor
 * temporário depois dos testes. O atualizador de produção não executa DDL.
 */
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import test from "node:test";
import mysql from "mysql2/promise";
import { atualizarDados, carregarFontes, ErroAtualizacao, prepararProjetos } from "./update-data-core.mjs";

if (process.env.NORTHSTART_TEST_DB !== "1" || !process.env.DATABASE_URL) {
  throw new Error("Testes SQL recusados: fornecer DATABASE_URL isolada e NORTHSTART_TEST_DB=1.");
}
let url;
try { url = new URL(process.env.DATABASE_URL); }
catch { throw new Error("DATABASE_URL de teste inválida; o valor não será apresentado."); }
if (!["mysql:", "mariadb:"].includes(url.protocol) || !/test/i.test(decodeURIComponent(url.pathname.slice(1)))) {
  throw new Error("Testes recusados: a base indicada em DATABASE_URL deve ter um nome que contenha test.");
}
const fontes = await carregarFontes();
const baseline = await readFile(new URL("../database-fresh-start/drizzle/0000_stand_schema_baseline.sql", import.meta.url), "utf8");
const execucao = `${Date.now()}_${randomBytes(4).toString("hex")}`;
let indice = 0;

async function abrir(urlLigacao = url) {
  return mysql.createConnection({
    host: urlLigacao.hostname, port: Number(urlLigacao.port || 3306),
    user: decodeURIComponent(urlLigacao.username), password: decodeURIComponent(urlLigacao.password),
    database: decodeURIComponent(urlLigacao.pathname.slice(1)),
    ...(urlLigacao.searchParams.has("ssl") ? { ssl: {} } : {}),
  });
}

async function verificarBaseIsolada() {
  const ligacao = await abrir();
  try {
    const [tabelas] = await ligacao.query("SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()");
    assert.equal(tabelas.length, 0, "A base indicada deve estar vazia: não usar a base da aplicação.");
  } finally { await ligacao.end(); }
}
await verificarBaseIsolada();

async function cenario(t, nome) {
  const admin = await abrir();
  const nomeBase = `northstart_update_test_${execucao}_${++indice}`;
  try { await admin.query(`CREATE DATABASE \`${nomeBase}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`); }
  finally { await admin.end(); }
  const urlCenario = new URL(url);
  urlCenario.pathname = `/${nomeBase}`;
  const ligacao = await abrir(urlCenario);
  t.after(async () => { await ligacao.end(); });
  for (const instrucao of baseline.split("--> statement-breakpoint").map(item => item.trim()).filter(Boolean)) {
    await ligacao.query(instrucao);
  }
  // Valores sintéticos, sem credenciais reais; jamais apresentados no terminal.
  await ligacao.execute("INSERT INTO users (openId, name, fullName, email, loginMethod, role, passwordHash, mustChangePassword, totpSecret, totpEnabled, accountStatus, sessionVersion) VALUES (?, ?, ?, ?, 'email', 'admin', ?, 0, ?, 1, 'active', 7)",
    ["sentinela_unica", "Sentinela", "Utilizador sentinela", "sentinela@example.invalid", "hash_sintetico_nao_autenticavel", "totp_sintetico",]);
  const [[contagem]] = await ligacao.query("SELECT COUNT(*) AS total FROM users");
  assert.equal(Number(contagem.total), 1, `${nome}: deve começar com exatamente um utilizador`);
  return { ligacao, urlCenario };
}

async function fotografia(ligacao) {
  const [tabelas] = await ligacao.query("SELECT TABLE_NAME AS tabela FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME");
  const resultado = {};
  for (const { tabela } of tabelas) {
    assert.match(tabela, /^[a-z0-9_]+$/i);
    const [linhas] = await ligacao.query(`SELECT * FROM \`${tabela}\``);
    resultado[tabela] = linhas.map(linha => JSON.stringify(linha)).sort();
  }
  return resultado;
}

async function afirmarSemAtribuicoes(ligacao, antes) {
  const depois = await fotografia(ligacao);
  for (const [tabela, linhas] of Object.entries(antes)) {
    if (["projects", "sections", "measures"].includes(tabela)) continue;
    assert.deepEqual(depois[tabela], linhas, `A tabela ${tabela} tem de permanecer intacta`);
  }
  const [[contagem]] = await ligacao.query("SELECT COUNT(*) AS total FROM users");
  assert.equal(Number(contagem.total), 1);
  const [[atribuicoes]] = await ligacao.query("SELECT (SELECT COUNT(*) FROM project_users) AS utilizadores, (SELECT COUNT(*) FROM project_companies) AS empresas, (SELECT COUNT(*) FROM monitoring_plan_assignments) AS planos");
  assert.deepEqual(Object.values(atribuicoes).map(Number), [0, 0, 0]);
}

function observar(ligacao, lista) {
  return {
    query: async (...argumentos) => { lista.push(argumentos[0]); return ligacao.query(...argumentos); },
    execute: async (...argumentos) => { lista.push(argumentos[0]); return ligacao.execute(...argumentos); },
    beginTransaction: () => ligacao.beginTransaction(), commit: () => ligacao.commit(), rollback: () => ligacao.rollback(),
  };
}

async function inserirProjeto(ligacao, codigo, nome = "Nome editado pelo cliente") {
  const [resultado] = await ligacao.execute("INSERT INTO projects (code, name, description, workflowDescription, enabledModules, active) VALUES (?, ?, ?, ?, ?, 0)",
    [codigo, nome, "Descrição mantida", "Fluxo mantido", '["map","ficha"]']);
  return Number(resultado.insertId);
}

async function inserirAmbito(ligacao, projetoId, ambito) {
  const ids = new Map();
  for (const seccao of fontes.catalogo.sections.filter(item => item.catalogueScope === ambito)) {
    const [resultado] = await ligacao.execute("INSERT INTO sections (projectId, catalogueScope, name, orderIndex, phase) VALUES (?, ?, ?, ?, ?)",
      [projetoId, seccao.catalogueScope, seccao.name, seccao.orderIndex, seccao.phase]);
    ids.set(seccao.key, Number(resultado.insertId));
  }
  for (const medida of fontes.catalogo.measures.filter(item => item.catalogueScope === ambito)) {
    await ligacao.execute("INSERT INTO measures (projectId, catalogueScope, number, description, responsible, sectionId, orderIndex) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [projetoId, medida.catalogueScope, medida.number, medida.description, medida.responsible, ids.get(medida.sectionKey), medida.orderIndex]);
  }
}

function chamar(ligacao, aplicar = false) {
  return atualizarDados(ligacao, { ...fontes, aplicar });
}

// A configuração de manifesto não é uma autorização para mudar módulos existentes.
test("módulos novos respeitam o manifesto e não acrescentam Forecast implicitamente", () => {
  const manifesto = structuredClone(fontes.manifesto);
  manifesto.projects.find(item => item.code === "SIN02").enabledModules = ["dashboard", "ficha"];
  const projetos = prepararProjetos(manifesto);
  assert.deepEqual(projetos.find(item => item.code === "SIN02").enabledModules,
    ["dashboard", "ficha", "documentacao", "map", "leed", "standards"]);
  const sin01 = projetos.find(item => item.code === "SIN01");
  assert.deepEqual(sin01.enabledModules, [...new Set([
    ...manifesto.projects.find(item => item.code === "SIN01").enabledModules,
    "standards", "documentacao", "map",
  ])]);
  for (const modulo of ["dashboard", "calendar", "residuos", "kpi", "operacao", "standards", "documentacao", "map"]) {
    assert.ok(sin01.enabledModules.includes(modulo));
  }
  assert.ok(!sin01.enabledModules.includes("forecast"));
});

test("uma única sentinela: pré-validação não escreve, aplicação cria sete projetos e catálogos independentes, repetição não duplica", async t => {
  const { ligacao } = await cenario(t, "base inicial");
  const antes = await fotografia(ligacao);
  const sql = [];
  const plano = await chamar(observar(ligacao, sql));
  assert.equal(plano.modo, "pre_validacao_so_leitura");
  assert.equal(plano.podeAplicar, true);
  assert.deepEqual(plano.planeado, { projetos: 7, catalogos: 12, seccoes: 168, medidas: 1902 });
  assert.equal(plano.conflitos.length, 0);
  assert.ok(sql.every(instrucao => /^SELECT\b/i.test(instrucao.trim())), "Pré-validação executa exclusivamente SELECT");
  assert.deepEqual(await fotografia(ligacao), antes);

  sql.length = 0;
  const resultado = await chamar(observar(ligacao, sql), true);
  assert.equal(resultado.confirmado, true);
  assert.deepEqual(resultado.inserido, plano.planeado);
  assert.ok(sql.every(instrucao => /^(SELECT|INSERT INTO (projects|sections|measures)\b|SET TRANSACTION ISOLATION LEVEL SERIALIZABLE)/i.test(instrucao.trim())));
  const [projetos] = await ligacao.query("SELECT * FROM projects ORDER BY code");
  assert.deepEqual(projetos.map(item => item.code), ["SIN01", "SIN02", "SIN03", "SIN04", "SIN05", "SIN06", "SIN07"]);
  const sin01 = projetos.find(item => item.code === "SIN01");
  const [[operacao]] = await ligacao.execute("SELECT (SELECT COUNT(*) FROM sections WHERE projectId = ?) AS seccoes, (SELECT COUNT(*) FROM measures WHERE projectId = ?) AS medidas", [sin01.id, sin01.id]);
  assert.deepEqual(Object.values(operacao).map(Number), [0, 0]);
  for (const projeto of projetos.filter(item => item.code !== "SIN01")) {
    const [contagens] = await ligacao.execute("SELECT catalogueScope, COUNT(*) AS total FROM measures WHERE projectId = ? GROUP BY catalogueScope ORDER BY catalogueScope", [projeto.id]);
    assert.deepEqual(contagens.map(item => [item.catalogueScope, Number(item.total)]), [["weekly", 156], ["dcape", 161]]);
    for (const modulo of ["documentacao", "map", "leed", "standards", "forecast"]) assert.ok(JSON.parse(projeto.enabledModules).includes(modulo));
  }
  const [[inconsistencias]] = await ligacao.query("SELECT COUNT(*) AS total FROM measures m LEFT JOIN sections s ON s.id = m.sectionId WHERE s.id IS NULL OR s.projectId <> m.projectId OR s.catalogueScope <> m.catalogueScope");
  assert.equal(Number(inconsistencias.total), 0);
  await afirmarSemAtribuicoes(ligacao, antes);
  const depois = await fotografia(ligacao);
  const repeticao = await chamar(ligacao, true);
  assert.deepEqual(repeticao.inserido, { projetos: 0, catalogos: 0, seccoes: 0, medidas: 0 });
  assert.deepEqual(repeticao.planeado, repeticao.inserido);
  assert.equal(repeticao.conflitos.length, 0);
  assert.ok(repeticao.catalogos.every(item => item.estado === "igual_ao_modelo"));
  assert.deepEqual(await fotografia(ligacao), depois);
});

test("preserva projeto editado, catálogo parcial e configuração; completa apenas o âmbito vazio", async t => {
  const { ligacao } = await cenario(t, "catálogo parcial");
  const id = await inserirProjeto(ligacao, "sin02");
  await ligacao.execute("INSERT INTO app_settings (`key`, value) VALUES (?, ?)", ["config_sentinela", '{"personalizado":true}']);
  const [seccao] = await ligacao.execute("INSERT INTO sections (projectId, catalogueScope, name, orderIndex, phase) VALUES (?, 'weekly', ?, 99, ?)", [id, "Secção editada", "Fase personalizada"]);
  await ligacao.execute("INSERT INTO measures (projectId, catalogueScope, number, description, responsible, sectionId, orderIndex) VALUES (?, 'weekly', 'X', ?, 'Cliente', ?, 99)", [id, "Medida editada", seccao.insertId]);
  const antes = await fotografia(ligacao);
  const plano = await chamar(ligacao);
  assert.equal(plano.planeado.projetos, 6, "sin02 é SIN02, sem criar outro código");
  assert.equal(plano.catalogos.find(item => item.codigo === "SIN02" && item.ambito === "weekly").estado, "parcial");
  assert.equal(plano.catalogos.find(item => item.codigo === "SIN02" && item.ambito === "dcape").acao, "inserir");
  assert.ok(plano.conflitos.some(item => item.tipo === "catalogo_parcial" && item.codigo === "SIN02"));
  assert.deepEqual(await fotografia(ligacao), antes);
  const resultado = await chamar(ligacao, true);
  assert.deepEqual(resultado.inserido, { projetos: 6, catalogos: 11, seccoes: 154, medidas: 1746 });
  const [projetos] = await ligacao.execute("SELECT * FROM projects WHERE id = ?", [id]);
  assert.equal(JSON.stringify(projetos[0]), antes.projects[0]);
  const [seccoes] = await ligacao.execute("SELECT * FROM sections WHERE projectId = ? AND catalogueScope = 'weekly'", [id]);
  const [medidas] = await ligacao.execute("SELECT * FROM measures WHERE projectId = ? AND catalogueScope = 'weekly'", [id]);
  assert.deepEqual(seccoes.map(JSON.stringify), antes.sections);
  assert.deepEqual(medidas.map(JSON.stringify), antes.measures);
  await afirmarSemAtribuicoes(ligacao, antes);
  const depois = await fotografia(ligacao);
  const repeticao = await chamar(ligacao, true);
  assert.deepEqual(repeticao.inserido, { projetos: 0, catalogos: 0, seccoes: 0, medidas: 0 });
  assert.ok(repeticao.conflitos.some(item => item.tipo === "catalogo_parcial"));
  assert.deepEqual(await fotografia(ligacao), depois);
});

test("o âmbito weekly completo não impede inicializar dcape vazio; dcape parcial não impede weekly vazio", async t => {
  const { ligacao } = await cenario(t, "âmbitos independentes");
  const sin02 = await inserirProjeto(ligacao, "SIN02");
  await inserirAmbito(ligacao, sin02, "weekly");
  const sin03 = await inserirProjeto(ligacao, "SIN03");
  await ligacao.execute("INSERT INTO sections (projectId, catalogueScope, name, orderIndex, phase) VALUES (?, 'dcape', ?, 1, ?)", [sin03, "DCAPE parcial do cliente", "Fase personalizada"]);
  const antes = await fotografia(ligacao);
  const plano = await chamar(ligacao);
  assert.equal(plano.catalogos.find(item => item.codigo === "SIN02" && item.ambito === "weekly").estado, "igual_ao_modelo");
  assert.equal(plano.catalogos.find(item => item.codigo === "SIN03" && item.ambito === "dcape").estado, "parcial");
  const resultado = await chamar(ligacao, true);
  assert.deepEqual(resultado.inserido, { projetos: 5, catalogos: 10, seccoes: 140, medidas: 1585 });
  const depois = await fotografia(ligacao);
  for (const linha of antes.sections) assert.ok(depois.sections.includes(linha));
  for (const linha of antes.measures) assert.ok(depois.measures.includes(linha));
  for (const linha of antes.projects) assert.ok(depois.projects.includes(linha));
  await afirmarSemAtribuicoes(ligacao, antes);
});

test("rollback integral após falha SQL real a meio da importação", async t => {
  const { ligacao } = await cenario(t, "rollback");
  const antes = await fotografia(ligacao);
  let insercoes = 0;
  let rollback = false;
  const falha = {
    query: (...argumentos) => ligacao.query(...argumentos),
    execute: async (...argumentos) => {
      if (/^INSERT INTO measures/.test(argumentos[0]) && ++insercoes === 3) {
        // Violação NOT NULL real no servidor, depois de projetos/secções/medidas inseridos.
        const parametros = [...argumentos[1]];
        parametros[3] = null;
        return ligacao.execute(argumentos[0], parametros);
      }
      return ligacao.execute(...argumentos);
    },
    beginTransaction: () => ligacao.beginTransaction(), commit: () => ligacao.commit(),
    rollback: async () => { rollback = true; return ligacao.rollback(); },
  };
  await assert.rejects(() => chamar(falha, true), erro => erro.code === "ER_BAD_NULL_ERROR");
  assert.equal(insercoes, 3);
  assert.equal(rollback, true);
  assert.deepEqual(await fotografia(ligacao), antes);
  assert.equal((await chamar(ligacao, true)).inserido.projetos, 7, "É possível executar novamente após rollback");
  await afirmarSemAtribuicoes(ligacao, antes);
});

test("recusa códigos duplicados mesmo se a collation distingue maiúsculas/minúsculas", async t => {
  const { ligacao } = await cenario(t, "código duplicado");
  // Apenas adaptação do fixture de teste; o atualizador nunca modifica o esquema.
  await ligacao.query("ALTER TABLE projects MODIFY code VARCHAR(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL");
  await inserirProjeto(ligacao, "SIN02", "Projeto A");
  await inserirProjeto(ligacao, "sin02", "Projeto B");
  const antes = await fotografia(ligacao);
  const plano = await chamar(ligacao);
  assert.equal(plano.podeAplicar, false);
  assert.ok(plano.conflitos.some(item => item.tipo === "codigo_duplicado"));
  await assert.rejects(() => chamar(ligacao, true), erro => erro instanceof ErroAtualizacao && erro.relatorio.podeAplicar === false);
  assert.deepEqual(await fotografia(ligacao), antes);
});

test("pré-validação identifica coluna necessária ausente sem executar o esquema da aplicação", async t => {
  const { ligacao } = await cenario(t, "esquema incompatível");
  await ligacao.query("ALTER TABLE measures CHANGE catalogueScope ambitoLegado ENUM('weekly','dcape') NOT NULL DEFAULT 'weekly'");
  const antes = await fotografia(ligacao);
  const plano = await chamar(ligacao);
  assert.equal(plano.podeAplicar, false);
  assert.ok(plano.conflitos.some(item => item.tipo === "colunas_ausentes" && item.tabela === "measures" && item.colunas.includes("catalogueScope")));
  await assert.rejects(() => chamar(ligacao, true), ErroAtualizacao);
  assert.deepEqual(await fotografia(ligacao), antes);
});

test("um catálogo com contagens iguais mas conteúdo alterado é sinalizado e preservado", async t => {
  const { ligacao } = await cenario(t, "conteúdo personalizado");
  const id = await inserirProjeto(ligacao, "SIN02");
  await inserirAmbito(ligacao, id, "weekly");
  await ligacao.execute("UPDATE measures SET description = ? WHERE projectId = ? AND catalogueScope = 'weekly' ORDER BY id LIMIT 1", ["Texto personalizado", id]);
  const antes = await fotografia(ligacao);
  const plano = await chamar(ligacao);
  assert.equal(plano.catalogos.find(item => item.codigo === "SIN02" && item.ambito === "weekly").estado, "personalizado_ou_divergente");
  await chamar(ligacao, true);
  const depois = await fotografia(ligacao);
  for (const linha of antes.measures) assert.ok(depois.measures.includes(linha));
  await afirmarSemAtribuicoes(ligacao, antes);
});

test("medida órfã não é confundida com catálogo vazio", async t => {
  const { ligacao } = await cenario(t, "medida órfã");
  const id = await inserirProjeto(ligacao, "SIN02");
  await ligacao.execute("INSERT INTO measures (projectId, catalogueScope, number, description, responsible, sectionId, orderIndex) VALUES (?, 'weekly', 'X', 'Medida órfã', 'Cliente', 9999999, 1)", [id]);
  const plano = await chamar(ligacao);
  const ambito = plano.catalogos.find(item => item.codigo === "SIN02" && item.ambito === "weekly");
  assert.equal(ambito.acao, "preservar");
  assert.equal(ambito.estado, "ligacoes_inconsistentes");
  const resultado = await chamar(ligacao, true);
  assert.equal(resultado.inserido.catalogos, 11);
  const [[contagem]] = await ligacao.execute("SELECT COUNT(*) AS total FROM measures WHERE projectId = ? AND catalogueScope = 'weekly'", [id]);
  assert.equal(Number(contagem.total), 1);
});

test("executável assume só leitura e não mostra DATABASE_URL em erro", async t => {
  const { ligacao, urlCenario } = await cenario(t, "executável");
  const antes = await fotografia(ligacao);
  const ficheiro = new URL("./update-data.mjs", import.meta.url);
  const resultado = spawnSync(process.execPath, [ficheiro.pathname], { env: { ...process.env, DATABASE_URL: urlCenario.toString() }, encoding: "utf8" });
  assert.equal(resultado.status, 0, "O executável de pré-validação deve ter sucesso");
  assert.equal(JSON.parse(resultado.stdout).modo, "pre_validacao_so_leitura");
  assert.deepEqual(await fotografia(ligacao), antes);
  const segredoSintetico = "segredo_sintetico_nao_imprimir";
  const falha = spawnSync(process.execPath, [ficheiro.pathname], { env: { ...process.env, DATABASE_URL: `mysql://nao_existe:${segredoSintetico}@127.0.0.1:1/test` }, encoding: "utf8", timeout: 10000 });
  assert.equal(falha.status, 1);
  assert.ok(!(falha.stdout + falha.stderr).includes(segredoSintetico));
  assert.ok(!(falha.stdout + falha.stderr).includes("mysql://"));
});

test("preserva associações já configuradas e não atribui os novos projetos", async t => {
  const { ligacao } = await cenario(t, "associações existentes");
  const projetoId = await inserirProjeto(ligacao, "SIN02");
  const [[utilizador]] = await ligacao.query("SELECT id FROM users");
  const [empresa] = await ligacao.execute("INSERT INTO companies (name, shortName, companyType, active) VALUES ('Empresa sentinela', 'EE TESTE', 'ee', 1)");
  await ligacao.execute("INSERT INTO project_users (projectId, userId, accessModules) VALUES (?, ?, ?)", [projetoId, utilizador.id, '["ficha"]']);
  await ligacao.execute("INSERT INTO project_companies (projectId, companyId, startWeek, startYear, bufferWeeks) VALUES (?, ?, 12, 2026, 8)", [projetoId, empresa.insertId]);
  await ligacao.execute("UPDATE users SET companyId = ? WHERE id = ?", [empresa.insertId, utilizador.id]);
  const antes = await fotografia(ligacao);
  const resultado = await chamar(ligacao, true);
  assert.equal(resultado.inserido.projetos, 6);
  const depois = await fotografia(ligacao);
  for (const [tabela, linhas] of Object.entries(antes)) {
    if (!["projects", "sections", "measures"].includes(tabela)) assert.deepEqual(depois[tabela], linhas);
  }
  assert.equal(depois.project_users.length, 1);
  assert.equal(depois.project_companies.length, 1);
  assert.equal(depois.users.length, 1);
});

test("pré-validação recusa tipo de coluna incompatível", async t => {
  const { ligacao } = await cenario(t, "tipo incompatível");
  await ligacao.query("ALTER TABLE measures MODIFY description INT NOT NULL");
  const antes = await fotografia(ligacao);
  const plano = await chamar(ligacao);
  assert.equal(plano.podeAplicar, false);
  assert.ok(plano.conflitos.some(item => item.tipo === "tipo_incompativel" && item.coluna === "description"));
  await assert.rejects(() => chamar(ligacao, true), ErroAtualizacao);
  assert.deepEqual(await fotografia(ligacao), antes);
});

test("trigger com possíveis efeitos laterais é recusado sem o executar", async t => {
  const { ligacao } = await cenario(t, "trigger de projeto");
  await ligacao.query("CREATE TRIGGER sentinela_trigger AFTER INSERT ON projects FOR EACH ROW INSERT INTO app_settings (`key`, value) VALUES (CONCAT('trigger_', NEW.id), 'efeito_lateral')");
  const antes = await fotografia(ligacao);
  const plano = await chamar(ligacao);
  assert.equal(plano.podeAplicar, false);
  assert.ok(plano.conflitos.some(item => item.tipo === "trigger_nao_suportado"));
  await assert.rejects(() => chamar(ligacao, true), ErroAtualizacao);
  assert.deepEqual(await fotografia(ligacao), antes);
});

/**
 * Atualização exclusivamente aditiva; nunca gere esquema, contas ou permissões.
 * Recebe uma ligação dedicada mysql2/promise, fora de qualquer transação.
 * Só --apply (no executável) / aplicar: true (nesta API) permite INSERT.
 */
import { readFile } from "node:fs/promises";

export const MODULOS_ADICIONAIS_CONSTRUCAO = Object.freeze(["documentacao", "map", "leed", "standards"]);
export const MODULOS_ADICIONAIS_OPERACAO = Object.freeze(["standards", "documentacao", "map"]);
const CODIGOS = Array.from({ length: 7 }, (_, indice) => `SIN0${indice + 1}`);
const AMBITOS = ["weekly", "dcape"];
const COLUNAS = {
  projects: ["id", "code", "name", "description", "workflowDescription", "enabledModules", "active"],
  sections: ["id", "projectId", "catalogueScope", "name", "orderIndex", "phase"],
  measures: ["id", "projectId", "catalogueScope", "number", "description", "responsible", "sectionId", "orderIndex"],
};

export class ErroAtualizacao extends Error {
  constructor(mensagem, relatorio) {
    super(mensagem);
    this.name = "ErroAtualizacao";
    this.relatorio = relatorio;
  }
}

export async function carregarFontes() {
  const [manifesto, catalogo] = await Promise.all([
    readFile(new URL("../northstart-bootstrap/northstart-bootstrap-manifest.json", import.meta.url), "utf8"),
    readFile(new URL("../database-fresh-start/catalogue-template-SIN02.json", import.meta.url), "utf8"),
  ]);
  return { manifesto: JSON.parse(manifesto), catalogo: JSON.parse(catalogo) };
}

const codigoNormalizado = valor => String(valor).trim().toUpperCase();
const assinatura = valor => JSON.stringify(valor);
const multiconjunto = valores => valores.map(assinatura).sort();
const iguais = (primeiro, segundo) => assinatura(multiconjunto(primeiro)) === assinatura(multiconjunto(segundo));
const estruturaSeccao = seccao => [seccao.catalogueScope, seccao.name, Number(seccao.orderIndex), seccao.phase];

/** Os módulos explícitos do manifesto não recebem Forecast implicitamente. */
export function prepararProjetos(manifesto) {
  if (manifesto?.format !== "northstart-installation-bootstrap/v1" || !Array.isArray(manifesto.projects)
      || manifesto.projects.length !== CODIGOS.length) {
    throw new ErroAtualizacao("Manifesto inválido: são necessários SIN01–SIN07.");
  }
  const vistos = new Set();
  return manifesto.projects.map(projeto => {
    const codigo = codigoNormalizado(projeto.code);
    if (!CODIGOS.includes(codigo) || vistos.has(codigo)
        || projeto.context !== (codigo === "SIN01" ? "operation" : "construction")
        || typeof projeto.name !== "string" || !projeto.name.trim()
        || !Array.isArray(projeto.enabledModules) || !projeto.enabledModules.length
        || projeto.enabledModules.some(modulo => typeof modulo !== "string" || !modulo.trim())
        || !Array.isArray(projeto.featureCatalog)
        || projeto.featureCatalog.some(modulo => typeof modulo !== "string")
        || ![0, 1].includes(projeto.active)) {
      throw new ErroAtualizacao("Manifesto inválido: projeto, contexto ou módulos inconsistentes.");
    }
    vistos.add(codigo);
    const adicionais = projeto.context === "operation" ? MODULOS_ADICIONAIS_OPERACAO : MODULOS_ADICIONAIS_CONSTRUCAO;
    return { ...projeto, code: codigo, enabledModules: [...new Set([...projeto.enabledModules, ...adicionais])] };
  });
}

function validarCatalogo(catalogo) {
  if (catalogo?.format !== "stand-catalogue-template/v1" || catalogo.project?.code !== "SIN02"
      || !Array.isArray(catalogo.sections) || !Array.isArray(catalogo.measures)) {
    throw new ErroAtualizacao("Catálogo-modelo SIN02 inválido.");
  }
  const seccoes = new Map();
  for (const seccao of catalogo.sections) {
    if (!AMBITOS.includes(seccao.catalogueScope) || typeof seccao.key !== "string" || !seccao.key
        || seccoes.has(seccao.key) || typeof seccao.name !== "string" || !seccao.name
        || typeof seccao.phase !== "string" || !seccao.phase || !Number.isInteger(seccao.orderIndex)) {
      throw new ErroAtualizacao("Catálogo-modelo com secção inválida ou chave repetida.");
    }
    seccoes.set(seccao.key, seccao);
  }
  for (const medida of catalogo.measures) {
    const seccao = seccoes.get(medida.sectionKey);
    if (!seccao || medida.catalogueScope !== seccao.catalogueScope || !Number.isInteger(medida.orderIndex)
        || [medida.number, medida.description, medida.responsible].some(valor => typeof valor !== "string" || !valor)) {
      throw new ErroAtualizacao("Catálogo-modelo com medida inválida ou sem secção do mesmo âmbito.");
    }
  }
  for (const ambito of AMBITOS) {
    if (!catalogo.sections.some(item => item.catalogueScope === ambito)
        || !catalogo.measures.some(item => item.catalogueScope === ambito)) {
      throw new ErroAtualizacao(`Catálogo-modelo sem conteúdo no âmbito ${ambito}.`);
    }
  }
}

function conflito(relatorio, tipo, mensagem, bloquear = false, detalhes = {}) {
  relatorio.conflitos.push({ tipo, bloquear, mensagem, ...detalhes });
  if (bloquear) relatorio.podeAplicar = false;
}

async function validarEsquema(ligacao, relatorio, projetos, catalogo) {
  const [colunas] = await ligacao.query(
    "SELECT TABLE_NAME AS tabela, COLUMN_NAME AS coluna, DATA_TYPE AS tipo, COLUMN_TYPE AS tipoCompleto, "
    + "IS_NULLABLE AS aceitaNulo, COLUMN_DEFAULT AS valorPadrao, EXTRA AS extra, CHARACTER_MAXIMUM_LENGTH AS comprimento "
    + "FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('projects','sections','measures')"
  );
  const [tabelas] = await ligacao.query(
    "SELECT TABLE_NAME AS tabela, ENGINE AS motor FROM information_schema.TABLES "
    + "WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('projects','sections','measures')"
  );
  const [indices] = await ligacao.query(
    "SELECT INDEX_NAME AS nome, COLUMN_NAME AS coluna, SEQ_IN_INDEX AS posicao, NON_UNIQUE AS naoUnico "
    + "FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'projects'"
  );
  // Um trigger pode modificar tabelas que este utilitário promete preservar.
  const [gatilhos] = await ligacao.query(
    "SELECT TRIGGER_NAME AS nome, EVENT_OBJECT_TABLE AS tabela FROM information_schema.TRIGGERS "
    + "WHERE TRIGGER_SCHEMA = DATABASE() AND EVENT_OBJECT_TABLE IN ('projects','sections','measures')"
  );
  for (const [tabela, necessarias] of Object.entries(COLUNAS)) {
    const existentes = colunas.filter(coluna => coluna.tabela === tabela);
    const ausentes = necessarias.filter(nome => !existentes.some(coluna => coluna.coluna === nome));
    if (ausentes.length) conflito(relatorio, "colunas_ausentes", `Faltam colunas em ${tabela}: ${ausentes.join(", ")}. A TI deve validar o esquema já instalado.`, true, { tabela, colunas: ausentes });
    if (String(tabelas.find(item => item.tabela === tabela)?.motor).toUpperCase() !== "INNODB") {
      conflito(relatorio, "motor_nao_transacional", `A tabela ${tabela} não está disponível como InnoDB; não é possível garantir rollback.`, true, { tabela });
    }
    for (const coluna of existentes) {
      if (coluna.coluna === "id" && !String(coluna.extra).includes("auto_increment")) {
        conflito(relatorio, "id_incompativel", `O identificador de ${tabela} não é auto_increment.`, true, { tabela });
      }
      if (necessarias.includes(coluna.coluna)) {
        const inteira = ["id", "projectId", "sectionId", "orderIndex", "active"].includes(coluna.coluna);
        const tipos = inteira ? ["tinyint", "smallint", "mediumint", "int", "bigint"]
          : coluna.coluna === "catalogueScope" ? ["enum", "char", "varchar"]
          : ["char", "varchar", "tinytext", "text", "mediumtext", "longtext"];
        if (!tipos.includes(coluna.tipo)) conflito(relatorio, "tipo_incompativel", `O tipo de ${tabela}.${coluna.coluna} não é compatível com esta atualização.`, true, { tabela, coluna: coluna.coluna });
      }
      if (!necessarias.includes(coluna.coluna) && coluna.aceitaNulo === "NO" && coluna.valorPadrao == null
          && !/auto_increment|GENERATED/i.test(coluna.extra)) {
        conflito(relatorio, "coluna_obrigatoria_adicional", `A coluna ${tabela}.${coluna.coluna} exige um valor que esta atualização não fornece.`, true, { tabela });
      }
      if (coluna.coluna === "catalogueScope" && coluna.tipo === "enum"
          && AMBITOS.some(ambito => !coluna.tipoCompleto.includes(`'${ambito}'`))) {
        conflito(relatorio, "ambitos_incompativeis", `${tabela}.catalogueScope não aceita weekly e dcape.`, true, { tabela });
      }
    }
  }
  const nomesIndices = [...new Set(indices.filter(item => Number(item.naoUnico) === 0).map(item => item.nome))];
  if (!nomesIndices.some(nome => {
    const componentes = indices.filter(item => item.nome === nome);
    return componentes.length === 1 && componentes[0].coluna === "code";
  })) conflito(relatorio, "codigo_sem_unicidade", "projects.code não tem índice único individual; a TI deve validar o esquema instalado.", true);
  for (const gatilho of gatilhos) conflito(relatorio, "trigger_nao_suportado", `Existe um trigger em ${gatilho.tabela}; rever os seus efeitos antes da atualização.`, true, { tabela: gatilho.tabela });

  const valores = {
    projects: projetos.map(projeto => ({ code: projeto.code, name: projeto.name, description: projeto.description ?? null,
      workflowDescription: `NorthStart ${projeto.context}: ${projeto.featureCatalog.join(", ")}`,
      enabledModules: JSON.stringify(projeto.enabledModules) })),
    sections: catalogo.sections,
    measures: catalogo.measures,
  };
  for (const coluna of colunas) {
    if (coluna.comprimento == null) continue;
    if (valores[coluna.tabela].some(item => item[coluna.coluna] != null
        && [...String(item[coluna.coluna])].length > Number(coluna.comprimento))) {
      conflito(relatorio, "coluna_demasiado_curta", `${coluna.tabela}.${coluna.coluna} é demasiado curta para os dados do modelo.`, true);
    }
  }
  relatorio.esquema = { valido: relatorio.podeAplicar, tabelasVerificadas: Object.keys(COLUNAS) };
}

function avaliarAmbito(projeto, ambito, seccoes, medidas, catalogo, relatorio) {
  const modeloSeccoes = catalogo.sections.filter(item => item.catalogueScope === ambito);
  const modeloMedidas = catalogo.measures.filter(item => item.catalogueScope === ambito);
  const existentesSeccoes = seccoes.filter(item => item.catalogueScope === ambito);
  // Inclui ligações cruzadas para nunca tratar um âmbito com dados inconsistentes como vazio.
  const existentesMedidas = medidas.filter(item => item.catalogueScope === ambito || item.ambitoSeccao === ambito);
  const entrada = { codigo: projeto.code, ambito,
    existentes: { seccoes: existentesSeccoes.length, medidas: existentesMedidas.length },
    modelo: { seccoes: modeloSeccoes.length, medidas: modeloMedidas.length }, acao: "preservar", estado: "existente" };
  if (!existentesSeccoes.length && !existentesMedidas.length) {
    entrada.acao = "inserir";
    entrada.estado = "ausente";
  } else {
    const idsSeccoes = new Map(seccoes.map(item => [Number(item.id), item]));
    const modeloPorChave = new Map(modeloSeccoes.map(item => [item.key, item]));
    const ligacaoInvalida = existentesMedidas.some(item => Number(item.projectId) !== Number(projeto.id)
      || Number(item.projetoSeccao) !== Number(projeto.id) || item.catalogueScope !== item.ambitoSeccao);
    const medidasEstrutura = existentesMedidas.map(item => [item.catalogueScope, item.number, item.description,
      item.responsible, Number(item.orderIndex), idsSeccoes.has(Number(item.sectionId)) ? estruturaSeccao(idsSeccoes.get(Number(item.sectionId))) : null]);
    const modeloEstrutura = modeloMedidas.map(item => [item.catalogueScope, item.number, item.description,
      item.responsible, item.orderIndex, estruturaSeccao(modeloPorChave.get(item.sectionKey))]);
    if (!ligacaoInvalida && iguais(existentesSeccoes.map(estruturaSeccao), modeloSeccoes.map(estruturaSeccao))
        && iguais(medidasEstrutura, modeloEstrutura)) entrada.estado = "igual_ao_modelo";
    else {
      const parcial = existentesSeccoes.length < modeloSeccoes.length || existentesMedidas.length < modeloMedidas.length;
      entrada.estado = ligacaoInvalida ? "ligacoes_inconsistentes" : parcial ? "parcial" : "personalizado_ou_divergente";
      conflito(relatorio, `catalogo_${entrada.estado}`, `${projeto.code}/${ambito}: catálogo existente ${entrada.estado}; preservado sem completar ou sobrescrever. Requer revisão manual.`, false,
        { codigo: projeto.code, ambito, existentes: entrada.existentes, modelo: entrada.modelo });
    }
  }
  return entrada;
}

async function planear(ligacao, projetos, catalogo, aplicar) {
  const relatorio = { modo: aplicar ? "aplicacao" : "pre_validacao_so_leitura", podeAplicar: true,
    esquema: null, projetos: [], catalogos: [], conflitos: [], avisos: [],
    planeado: { projetos: 0, catalogos: 0, seccoes: 0, medidas: 0 },
    inserido: { projetos: 0, catalogos: 0, seccoes: 0, medidas: 0 },
    nota: "Só são inseridos projetos ausentes e âmbitos weekly/dcape totalmente vazios. Projetos, módulos, catálogos editados, utilizadores, credenciais, TOTP, associações e configuração existentes não são alterados. Não são criados utilizadores nem atribuídos acessos." };
  await validarEsquema(ligacao, relatorio, projetos, catalogo);
  if (!relatorio.podeAplicar) return relatorio;
  const bloqueio = aplicar ? " FOR UPDATE" : "";
  const [existentes] = await ligacao.query("SELECT id, code, name, enabledModules, active FROM projects ORDER BY id" + bloqueio);
  const porCodigo = new Map();
  for (const projeto of existentes) {
    const codigo = codigoNormalizado(projeto.code);
    if (porCodigo.has(codigo)) conflito(relatorio, "codigo_duplicado", `Código de projeto repetido sem distinguir maiúsculas/minúsculas: ${codigo}. Nenhuma aplicação é permitida.`, true, { codigo, ids: [Number(porCodigo.get(codigo).id), Number(projeto.id)] });
    else porCodigo.set(codigo, projeto);
  }
  if (!relatorio.podeAplicar) return relatorio;
  for (const definicao of projetos) {
    const existente = porCodigo.get(definicao.code);
    relatorio.projetos.push(existente
      ? { codigo: definicao.code, id: Number(existente.id), acao: "preservar", nome: existente.name, modulos: existente.enabledModules, ativo: existente.active }
      : { codigo: definicao.code, acao: "inserir", nome: definicao.name, modulos: definicao.enabledModules, ativo: definicao.active });
    if (!existente) relatorio.planeado.projetos++;
    if (definicao.context === "operation") continue;
    let seccoes = [], medidas = [];
    if (existente) {
      [seccoes] = await ligacao.execute("SELECT id, projectId, catalogueScope, name, orderIndex, phase FROM sections WHERE projectId = ? ORDER BY id" + bloqueio, [existente.id]);
      [medidas] = await ligacao.execute("SELECT m.id, m.projectId, m.catalogueScope, m.number, m.description, m.responsible, m.sectionId, m.orderIndex, "
        + "s.projectId AS projetoSeccao, s.catalogueScope AS ambitoSeccao FROM measures m LEFT JOIN sections s ON s.id = m.sectionId "
        + "WHERE m.projectId = ? OR s.projectId = ? ORDER BY m.id" + bloqueio, [existente.id, existente.id]);
    }
    for (const ambito of AMBITOS) {
      const entrada = avaliarAmbito({ ...definicao, id: existente?.id }, ambito, seccoes, medidas, catalogo, relatorio);
      relatorio.catalogos.push(entrada);
      if (entrada.acao === "inserir") {
        relatorio.planeado.catalogos++;
        relatorio.planeado.seccoes += entrada.modelo.seccoes;
        relatorio.planeado.medidas += entrada.modelo.medidas;
      }
    }
  }
  if (relatorio.conflitos.length) relatorio.avisos.push("Os conflitos de catálogo são preservados e não bloqueiam inserções noutros âmbitos vazios. Não constituem catálogos concluídos.");
  return relatorio;
}

/**
 * API exportada para integrações e testes SQL reais. Não abre/fecha a ligação.
 * Pré-validação: apenas SELECT; aplicar: transação SERIALIZABLE + INSERT.
 * Em erro, rollback integral (as sequências auto_increment podem avançar).
 */
export async function atualizarDados(ligacao, { aplicar = false, manifesto, catalogo } = {}) {
  if (typeof aplicar !== "boolean") throw new ErroAtualizacao("A opção aplicar deve ser booleana.");
  if (!manifesto || !catalogo) {
    const fontes = await carregarFontes();
    manifesto ??= fontes.manifesto;
    catalogo ??= fontes.catalogo;
  }
  const projetos = prepararProjetos(manifesto);
  validarCatalogo(catalogo);
  if (!aplicar) return planear(ligacao, projetos, catalogo, false);
  let transacao = false;
  try {
    await ligacao.query("SET TRANSACTION ISOLATION LEVEL SERIALIZABLE");
    await ligacao.beginTransaction();
    transacao = true;
    const relatorio = await planear(ligacao, projetos, catalogo, true);
    if (!relatorio.podeAplicar) throw new ErroAtualizacao("Atualização recusada: existem conflitos bloqueantes. Nenhum dado foi inserido.", relatorio);
    const idsProjetos = new Map(relatorio.projetos.filter(item => item.acao === "preservar").map(item => [item.codigo, item.id]));
    for (const projeto of projetos) {
      if (idsProjetos.has(projeto.code)) continue;
      const [insercao] = await ligacao.execute("INSERT INTO projects (code, name, description, workflowDescription, enabledModules, active) VALUES (?, ?, ?, ?, ?, ?)",
        [projeto.code, projeto.name, projeto.description ?? null, `NorthStart ${projeto.context}: ${projeto.featureCatalog.join(", ")}`, JSON.stringify(projeto.enabledModules), projeto.active]);
      idsProjetos.set(projeto.code, Number(insercao.insertId));
      relatorio.inserido.projetos++;
    }
    for (const entrada of relatorio.catalogos.filter(item => item.acao === "inserir")) {
      const projetoId = idsProjetos.get(entrada.codigo);
      const idsSeccoes = new Map();
      for (const seccao of catalogo.sections.filter(item => item.catalogueScope === entrada.ambito)) {
        const [insercao] = await ligacao.execute("INSERT INTO sections (projectId, catalogueScope, name, orderIndex, phase) VALUES (?, ?, ?, ?, ?)",
          [projetoId, seccao.catalogueScope, seccao.name, seccao.orderIndex, seccao.phase]);
        idsSeccoes.set(seccao.key, Number(insercao.insertId));
        relatorio.inserido.seccoes++;
      }
      for (const medida of catalogo.measures.filter(item => item.catalogueScope === entrada.ambito)) {
        await ligacao.execute("INSERT INTO measures (projectId, catalogueScope, number, description, responsible, sectionId, orderIndex) VALUES (?, ?, ?, ?, ?, ?, ?)",
          [projetoId, medida.catalogueScope, medida.number, medida.description, medida.responsible, idsSeccoes.get(medida.sectionKey), medida.orderIndex]);
        relatorio.inserido.medidas++;
      }
      relatorio.inserido.catalogos++;
    }
    await ligacao.commit();
    transacao = false;
    relatorio.confirmado = true;
    return relatorio;
  } catch (erro) {
    if (transacao) {
      try { await ligacao.rollback(); }
      catch { throw new ErroAtualizacao("Falha ao confirmar rollback. Interrompa a execução e peça à TI para verificar a ligação e o estado da base."); }
    }
    throw erro;
  }
}

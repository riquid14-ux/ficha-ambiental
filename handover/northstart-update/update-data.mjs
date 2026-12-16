#!/usr/bin/env node
/**
 * Atualização de DADOS numa instalação já existente (não reinstala a aplicação).
 * A partir da raiz do projeto, com DATABASE_URL fornecida pelo ambiente seguro:
 *   node handover/northstart-update/update-data.mjs           # só leitura
 *   node handover/northstart-update/update-data.mjs --apply   # transação
 * Não passar passwords na linha de comandos nem usar o bootstrap de instalação.
 */
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import mysql from "mysql2/promise";
import { atualizarDados, ErroAtualizacao } from "./update-data-core.mjs";

export async function executar(argumentos = process.argv.slice(2), ambiente = process.env) {
  const invalidos = argumentos.filter(argumento => !["--apply", "--help"].includes(argumento));
  if (invalidos.length || argumentos.filter(argumento => argumento === "--apply").length > 1) {
    console.error("Argumentos inválidos. São aceites apenas --help e --apply; não há modo de reinstalação.");
    return 1;
  }
  if (argumentos.includes("--help")) {
    console.log("Atualização aditiva de DADOS NorthStart. Requer o esquema já instalado e DATABASE_URL no ambiente.\n"
      + "Sem argumentos: pré-validação exclusivamente de leitura, com plano de inserções e conflitos.\n"
      + "--apply: repete a validação e insere apenas projetos/âmbitos ausentes numa única transação.\n"
      + "Nunca altera os projetos ou catálogos existentes, utilizadores, credenciais, TOTP, associações ou configuração.\n"
      + "Catálogos parciais são preservados e sinalizados para revisão manual, não declarados concluídos.\n"
      + "Rever o plano e realizar um backup pela TI antes de --apply.");
    return 0;
  }
  if (!ambiente.DATABASE_URL) {
    console.error("DATABASE_URL ausente. A TI deve fornecê-la através do ambiente seguro, nunca como argumento.");
    return 1;
  }
  let ligacao;
  try {
    ligacao = await mysql.createConnection(ambiente.DATABASE_URL);
    const relatorio = await atualizarDados(ligacao, { aplicar: argumentos.includes("--apply") });
    console.log(JSON.stringify(relatorio, null, 2));
    return relatorio.podeAplicar ? 0 : 2;
  } catch (erro) {
    if (erro instanceof ErroAtualizacao) {
      console.error(erro.message);
      if (erro.relatorio) console.error(JSON.stringify(erro.relatorio, null, 2));
    } else {
      // Erros do driver podem incluir URL, SQL e parâmetros: não os imprimir.
      console.error("A atualização não foi confirmada. Se havia uma transação aberta, foi solicitado rollback. "
        + "A TI deve verificar ligação, permissões e compatibilidade do esquema; nenhum segredo é apresentado.");
    }
    return 1;
  } finally {
    if (ligacao) await ligacao.end().catch(() => undefined);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await executar();
}

# Vídeo NorthStart no slot original do bem-vindo

## Implementação

O `git show e665f48 -- client/src/pages/Welcome.tsx` e a versão anterior `1775964` confirmam que o vídeo Start Campus estava **abaixo do hero e dos acessos rápidos, à esquerda da rack**: grelha `grid-cols-1 lg:grid-cols-5 gap-6`, vídeo com `lg:col-span-2` e rack com `lg:col-span-3`. Não era o último elemento absoluto da página: fluxo de submissão e dicas permaneciam depois desse bloco.

Reposto o filme NorthStart existente nesse slot exato, retirando-o do topo. Hero, nome do utilizador, acessos rápidos, conteúdo/comportamento da rack, fluxo e dicas não foram reorganizados. A única reposição de geometria é a grelha histórica vídeo/rack eliminada no checkpoint e665f48. Em móvel mantém-se a ordem vídeo → rack numa coluna.

O player começa diretamente na moldura 16:9, sem cabeçalho editorial grande. O título PT/EN passou para a legenda pequena; voltar à imagem e rever ficam sobre o vídeo. Mantidos a fonte existente, controlos nativos, reprodução sem som, movimento reduzido, poster, nova tentativa e aviso de visão conceptual. Cores semânticas claro/escuro e foco visível nos botões.

## Ficheiros alterados

- `client/src/pages/Welcome.tsx`
- `client/src/components/stand/NorthStartWelcomeFilm.tsx`
- `client/src/components/stand/NorthStartWelcomeFilm.css`
- `server/welcome-film.ui.test.ts`
- `server/welcome-resilience.test.ts`

## Testes focados

Comando executado com sucesso:

```sh
cd /home/ubuntu/ficha-ambiental && ./node_modules/.bin/vitest run server/welcome-film.ui.test.ts server/welcome-resilience.test.ts
```

**2 ficheiros / 17 testes aprovados.** Ordem DOM: hero → acessos rápidos → bloco vídeo/rack → fluxo/dicas. Assertivas dos irmãos e colunas históricas, player único fora do hero, ausência do cabeçalho grande, seleção/abertura da rack preservada. Matriz PT/EN × claro/escuro, variantes SIN01/portefólio, e testes existentes de reprodução, erro/retry, imagem/replay e movimento reduzido. Verificação estática de que o filme continua no `AppLayout` protegido e não no login. `git diff --check` sobre os cinco ficheiros passou.

A primeira tentativa com `pnpm exec` foi bloqueada pelo wrapper do terminal antes de executar; a execução direta do binário local acima passou. Não foram executados builds globais, check TypeScript global, auditorias globais ou suite integral.

## Integração e limites

**Não é necessária integração adicional no servidor, DB ou schema.** O player conserva `NORTHSTART_WELCOME_FILM_URL` de `shared/northstart-film.ts`, a rota de streaming existente e o poster resolvido pelo mecanismo institucional existente. Não alterei endpoints, tRPC, storage, permissões ou o login.

Os testes DOM isolam sessão/rede/sidebar com mocks; o tradutor da página é identidade, mas as legendas do próprio player são testadas nos dois idiomas. Claro/escuro e móvel validam estrutura/tokens/classes, não renderização visual ou contraste medido. A reprodução real em browser e disponibilidade real do ficheiro não foram verificadas: não operei o browser partilhado nem consultei dados reais. Não foi gerado nem carregado novo vídeo.

Sem publicação, commit, push ou checkpoint; sem novas dependências. Alterações de outros agentes presentes no working tree não foram tocadas. Para rollback deste item, reverter apenas os cinco ficheiros listados, preservando o trabalho paralelo.

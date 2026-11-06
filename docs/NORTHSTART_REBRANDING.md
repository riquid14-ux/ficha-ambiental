# NorthStart — implementação do rebranding

Fonte: `NorthStart_Guia_de_Marca_e_Rebranding.pptx`, guia interno de novembro de 2026 fornecido pela Start Campus. Nome definitivo: **NorthStart**. Proprietário e marca institucional: **Start Campus**.

## Identidade aplicada

O símbolo e o wordmark são os ficheiros PNG originais incorporados no guia. Não foram redesenhados, recoloridos nem inclinados. Foram removidas apenas margens transparentes; os tamanhos móveis foram derivados dos ícones originais. Os ficheiros SVG do kit `NorthStart_kit_v1.zip` não foram enviados nesta ronda e não são simulados como vetores oficiais.

`shared/northstart-brand.ts` centraliza o nome, a paleta e as referências de imagem. `NorthStartBrand` escolhe a versão própria para claro, escuro ou fotografia. A tipografia é Figtree: títulos e nome em bold, texto regular e controlos medium. Mantêm-se a camada global de legibilidade, as fotografias institucionais e os vídeos existentes.

A interface usa NorthStart nos ecrãs de entrada, navegação e módulos PT/EN. O separador do browser, favicon, metadados de partilha e manifesto móvel têm o novo nome. O manifesto não promete disponibilidade offline e não altera os percursos existentes. O ícone pequeno preserva a variante de leitura a 16–48 px.

## Assinatura institucional e segurança

A app é NorthStart. Start Campus mantém a assinatura institucional de relatórios, entregas e e-mails. Nos novos documentos aplica-se o co-branding e a identificação da plataforma, sem reescrever documentos já emitidos nem alterar medidas, avaliações ou dados de origem.

Os logos são públicos por decisão de marca, com chaves explícitas na lista de recursos permitidos. O PowerPoint interno, evidências, fichas e documentos privados não passam para essa lista. Não foram enviados anúncios ou e-mails em massa.

## Compatibilidade para IT

Os nomes técnicos existentes — por exemplo `STAND_RUNTIME_MODE`, cookies, chaves de armazenamento, IDs de projeto, rotas e nomes de ficheiros históricos — são preservados. Rebranding visual não é uma migração de base de dados. As palavras-passe, a autenticação de dois fatores, o RBAC e os registos permanecem inalterados.

O domínio atual mantém-se. Um novo domínio/subdomínio requer escolha da Start Campus, DNS/TLS e revisão explícita de `APP_BASE_URL` e da lista CSRF; não é criado nem autorizado implicitamente pelo nome novo. Os metadados públicos usam o domínio atual para a imagem de partilha. Ao mudar de domínio, rever `client/index.html`.

Em alojamento corporativo, transferir para o storage corporativo os recursos identificados em `NORTHSTART_ASSET_KEYS` ou atualizar essas referências para o repositório corporativo. Os originais extraídos estão nesta sessão em `/home/ubuntu/webdev-static-assets/northstart/`, fora da pasta de build. A pesquisa/registo de marca INPI/EUIPO, o kit vetorial definitivo e a comunicação externa são etapas de lançamento distintas e não são apresentados como concluídos pela implementação técnica.

## Validação desta implementação — 6 de novembro de 2026

No preview autenticado foram confirmados os logos carregados no Bem-vindo, o menu expandido/recolhido, o co-branding próprio para claro e escuro e a fonte Figtree. A verificação móvel do login foi feita a 390 × 844; os pedidos às versões de logo e à imagem de partilha responderam com imagem PNG. O rodapé institucional do login e os subtítulos foram ajustados para maior contraste e leitura. Foram completadas as traduções dos rótulos da rack e de Formação detetados no teste em inglês.

Os testes focados abrangem identidade, shell, recursos públicos de marca, permissões de navegação, preservação da autenticação, e-mails e exportações. Foram renderizados exemplos Word sintéticos mensal e ESQ para verificar o co-branding e as tabelas sem sobreposição; não se criou qualquer avaliação ou submissão real. Os relatórios continuam a ser gerados mesmo se um logo estiver indisponível, usando assinatura textual e um limite curto de espera.

Os vídeos existentes não foram retirados. Nesta sessão, o fornecedor YouTube apresentou um pedido de confirmação de utilizador; preservar o vídeo não equivale a garantir reprodução automática quando o fornecedor impõe esse bloqueio. O rebranding fica guardado em checkpoint restaurável; a presença no domínio oficial depende da publicação dessa versão.

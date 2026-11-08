export const buildingExplorerText = {
  verify: { pt: "Verificar este material", en: "Verify this material" },
  intro: {
    pt: "Escolha uma categoria da peça para verificar o produto e a sua ficha técnica. A biblioteca não confirma instalação nem conformidade.",
    en: "Choose a category for this piece to verify the product and its technical sheet. The library does not confirm installation or compliance.",
  },
  reference: { pt: "Categoria de referência", en: "Reference category" },
  referenceLibrary: { pt: "Biblioteca de referência", en: "Reference library" },
  illustration: {
    pt: "Imagem ilustrativa · não identifica o produto instalado",
    en: "Illustrative image · does not identify the installed product",
  },
  selectPiece: {
    pt: "Selecionar peça sem usar o modelo 3D",
    en: "Select a piece without using the 3D model",
  },
  selected: { pt: "Seleção atual", en: "Current selection" },
  categoryRecords: {
    pt: "Dossiês desta categoria no sistema",
    en: "Dossiers for this category in the system",
  },
  categoryNote: {
    pt: "Associação por categoria; a localização nesta peça não está confirmada.",
    en: "Category association; location in this piece is not confirmed.",
  },
  otherRecords: {
    pt: "Outros dossiês do sistema · sem associação a esta peça",
    en: "Other system dossiers · not associated with this piece",
  },
  pendingCategory: {
    pt: "Dossiê de categoria · produto por confirmar",
    en: "Category dossier · product to confirm",
  },
  pendingProduct: {
    pt: "Produto registado · utilização por confirmar",
    en: "Registered product · usage to confirm",
  },
  declaredUsed: {
    pt: "Utilização declarada · não confirma conformidade LEED",
    en: "Declared usage · does not confirm LEED compliance",
  },
  openRecord: { pt: "Abrir dossiê registado", en: "Open registered dossier" },
  noTemplates: {
    pt: "Esta peça ainda não tem categorias de referência associadas. Consulte os dossiês do sistema sem inferir materiais instalados.",
    en: "This piece has no associated reference categories yet. Consult system dossiers without inferring installed materials.",
  },
  hidden: {
    pt: "A peça selecionada está oculta no modelo.",
    en: "The selected piece is hidden in the model.",
  },
  showSelected: { pt: "Mostrar peça selecionada", en: "Show selected piece" },
  navigation: {
    pt: "Escolha também uma peça na lista abaixo do modelo.",
    en: "You can also choose a piece from the list below the model.",
  },
} as const;

export type LeedBuildingArea =
  | "estrutura"
  | "fachada"
  | "cobertura"
  | "salas_servidores"
  | "eletrico"
  | "arrefecimento"
  | "geradores"
  | "agua"
  | "conectividade"
  | "exterior";

export type LeedMaterialTemplate = {
  id: string;
  area: LeedBuildingArea;
  elementName: string;
  materialFamily: string;
  description: string;
  evidence: string;
  leedFocus: string;
};

/**
 * Biblioteca de elementos a confirmar no dossiê. Não representa materiais
 * instalados nem especificações aprovadas: cria apenas um registo "A verificar".
 */
export const LEED_MATERIAL_LIBRARY: LeedMaterialTemplate[] = [
  { id: "concrete", area: "estrutura", elementName: "Betão estrutural", materialFamily: "Betão pronto", description: "Fundações, lajes, paredes e elementos prefabricados.", evidence: "Mix design, EPD, teor reciclado/SCM, guias de entrega.", leedFocus: "MR · carbono incorporado · EPD" },
  { id: "rebar", area: "estrutura", elementName: "Aço de armadura", materialFamily: "Aço para betão armado", description: "Varão, malha soldada e acessórios de ligação.", evidence: "Mill certificates, teor reciclado, EPD e origem.", leedFocus: "MR · EPD · sourcing" },
  { id: "structural-steel", area: "estrutura", elementName: "Estrutura metálica", materialFamily: "Aço estrutural", description: "Pórticos, vigas, pilares e ligações metálicas.", evidence: "Mill certificates, EPD, massas e rastreabilidade.", leedFocus: "MR · EPD · LCA" },
  { id: "facade-panels", area: "fachada", elementName: "Painéis de fachada", materialFamily: "Painel sanduíche", description: "Envolvente opaca exterior, fixações e remates.", evidence: "Datasheet, EPD, declaração de composição e reação ao fogo.", leedFocus: "MR · EPD · materiais" },
  { id: "glazing", area: "fachada", elementName: "Envidraçados e caixilharia", materialFamily: "Vidro e alumínio", description: "Vidro de fachada, portas e perfis de alumínio.", evidence: "Datasheet térmico, EPD, origem do alumínio e VOC selantes.", leedFocus: "EA · envelope · MR" },
  { id: "insulation", area: "fachada", elementName: "Isolamento da envolvente", materialFamily: "Lã mineral / isolamento rígido", description: "Isolamento em parede, fachada e zonas técnicas.", evidence: "Datasheet térmico, EPD, HPD e declaração de emissões.", leedFocus: "EA · envelope · MR" },
  { id: "roof-membrane", area: "cobertura", elementName: "Membrana de cobertura", materialFamily: "TPO / PVC / EPDM", description: "Impermeabilização, camadas de proteção e acessórios.", evidence: "Datasheet, EPD, SRI e garantia do fabricante.", leedFocus: "SS · ilha de calor · MR" },
  { id: "roof-insulation", area: "cobertura", elementName: "Isolamento de cobertura", materialFamily: "Isolamento térmico", description: "Placas de isolamento e barreira de vapor.", evidence: "Datasheet térmico, EPD e informação de agentes expansores.", leedFocus: "EA · envelope · MR" },
  { id: "pv", area: "cobertura", elementName: "Sistema fotovoltaico", materialFamily: "Módulos fotovoltaicos", description: "Módulos, estrutura, inversores e cablagem de cobertura.", evidence: "Datasheet, garantia, potência nominal e origem.", leedFocus: "EA · energia renovável" },
  { id: "rack", area: "salas_servidores", elementName: "Racks de IT", materialFamily: "Rack de servidores", description: "Bastidores, portas, acessórios e segregação de corredores.", evidence: "Datasheet, composição, embalagens e fornecedor.", leedFocus: "MR · materiais · resíduos" },
  { id: "containment", area: "salas_servidores", elementName: "Contenção de corredores", materialFamily: "Sistema de contenção", description: "Portas, painéis, perfis e acessórios para hot/cold aisle.", evidence: "Datasheet, composição, VOC e submittal aprovado.", leedFocus: "EA · eficiência · MR" },
  { id: "raised-floor", area: "salas_servidores", elementName: "Pavimento técnico", materialFamily: "Piso elevado", description: "Painéis, pedestais, travessas e acabamentos.", evidence: "EPD, conteúdo reciclado, datasheet e relatório de carga.", leedFocus: "MR · EPD · materiais" },
  { id: "transformer", area: "eletrico", elementName: "Transformadores", materialFamily: "Transformador elétrico", description: "Transformadores de potência e respetivos acessórios.", evidence: "Datasheet, perdas, óleo/isolante, fabricante e testes.", leedFocus: "EA · desempenho energético" },
  { id: "ups", area: "eletrico", elementName: "UPS e baterias", materialFamily: "UPS / baterias", description: "UPS, strings de baterias, quadros e armários.", evidence: "Datasheet de eficiência, SDS, plano de fim de vida e testes.", leedFocus: "EA · eficiência · MR" },
  { id: "busway", area: "eletrico", elementName: "Busway e distribuição", materialFamily: "Barramento elétrico", description: "Barramentos, painéis, disjuntores e cablagem de distribuição.", evidence: "Datasheet, conteúdo de cobre/alumínio e testes.", leedFocus: "EA · medição · MR" },
  { id: "dry-cooler", area: "arrefecimento", elementName: "Dry coolers", materialFamily: "Dry cooler", description: "Unidades exteriores, ventiladores, serpentinas e estrutura.", evidence: "Datasheet, refrigerante, eficiência, ruído e declaração de conformidade.", leedFocus: "EA · refrigerantes · WE" },
  { id: "crac", area: "arrefecimento", elementName: "CRAH / unidades de sala", materialFamily: "Unidade de arrefecimento", description: "Unidades interiores, serpentinas, ventiladores e controlos.", evidence: "Datasheet de eficiência, refrigerante, filtros e manutenção.", leedFocus: "EA · desempenho · IEQ" },
  { id: "pipes", area: "arrefecimento", elementName: "Tubagens e válvulas", materialFamily: "Rede hidráulica", description: "Tubagem, isolamento, válvulas, bombas e suportes.", evidence: "Submittal, EPD, isolamento e testes de estanquidade.", leedFocus: "WE · EA · MR" },
  { id: "generator", area: "geradores", elementName: "Grupos geradores", materialFamily: "Gerador a diesel", description: "Geradores, controlo, silenciosos e periféricos.", evidence: "Datasheet, emissões, combustível, ruído e plano de manutenção.", leedFocus: "EA · emissões · qualidade do ar" },
  { id: "fuel-tank", area: "geradores", elementName: "Depósitos de combustível", materialFamily: "Depósito de diesel", description: "Depósitos, bacias de retenção, tubagem e deteção de fugas.", evidence: "Ficha técnica, SDS, capacidade, contenção e inspeções.", leedFocus: "SS · prevenção de poluição" },
  { id: "exhaust", area: "geradores", elementName: "Exaustão de geradores", materialFamily: "Sistema de exaustão", description: "Condutas, silenciadores, tratamento e chaminés.", evidence: "Datasheet, emissões, ruído e certificado de instalação.", leedFocus: "EA · qualidade do ar" },
  { id: "rainwater", area: "agua", elementName: "Sistema de águas pluviais", materialFamily: "Captação e armazenamento", description: "Captação, caleiras, reservatórios, filtração e medição.", evidence: "Desenhos, volumes, datasheets e estratégia de manutenção.", leedFocus: "WE · águas pluviais · SS" },
  { id: "water-treatment", area: "agua", elementName: "Tratamento de água", materialFamily: "Equipamento de tratamento", description: "Filtração, dosagem, purga e monitorização da qualidade.", evidence: "Datasheet, consumíveis, SDS e esquema de processo.", leedFocus: "WE · eficiência hídrica" },
  { id: "plumbing", area: "agua", elementName: "Aparelhos e rede sanitária", materialFamily: "Canalização e aparelhos", description: "Torneiras, autoclismos, tubagem e acessórios sanitários.", evidence: "Datasheet de caudal, WaterSense quando aplicável e EPD.", leedFocus: "WE · redução de consumo" },
  { id: "fiber", area: "conectividade", elementName: "Cablagem de fibra", materialFamily: "Fibra ótica", description: "Cabos de fibra, conectores, racks e distribuição.", evidence: "Datasheet, declaração de composição e fornecedor.", leedFocus: "MR · materiais" },
  { id: "cable-trays", area: "conectividade", elementName: "Bandejas e condutas", materialFamily: "Gestão de cabos", description: "Bandejas, calhas, condutas e acessórios de suporte.", evidence: "EPD, conteúdo reciclado, datasheet e submittal.", leedFocus: "MR · EPD · sourcing" },
  { id: "network", area: "conectividade", elementName: "Equipamento de rede", materialFamily: "Hardware de rede", description: "Switches, distribuição, armários e alimentação associada.", evidence: "Datasheet, eficiência, embalagem e fabricante.", leedFocus: "EA · eficiência · MR" },
  { id: "paving", area: "exterior", elementName: "Pavimentos exteriores", materialFamily: "Pavimento drenante / betão", description: "Acessos, percursos pedonais, estacionamento e bordaduras.", evidence: "EPD, permeabilidade, origem de agregados e submittal.", leedFocus: "SS · águas pluviais · materiais" },
  { id: "landscape", area: "exterior", elementName: "Paisagismo e vegetação", materialFamily: "Espécies e substratos", description: "Plantações, rega, substratos e cobertura vegetal.", evidence: "Plano de plantação, espécies, consumo de água e manutenção.", leedFocus: "SS · WE · habitats" },
  { id: "lighting", area: "exterior", elementName: "Iluminação exterior", materialFamily: "Luminárias LED", description: "Postes, luminárias, controlo e circuitos de iluminação.", evidence: "Fotometria, potência, controlo e estratégia de poluição luminosa.", leedFocus: "SS · poluição luminosa · EA" },
];

export function materialTemplatesForArea(area: LeedBuildingArea) {
  return LEED_MATERIAL_LIBRARY.filter((template) => template.area === area);
}

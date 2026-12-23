/** Conteúdo de marketing alinhado ao funil real (USER_JOURNEY + AGENTS.md).
 *  Paisagem de soluções = visão High Premium em roadmap — não produto entregue. */

export const landingPrinciples = [
  { num: "01", title: "Cada etapa deixa tudo mais claro", body: "Você começa com uma ideia solta e termina com problema, requisitos, arquitetura e plano escritos. Nada se perde no caminho." },
  { num: "02", title: "Toda afirmação tem prova", body: "Notas levam aos arquivos que as sustentam, e pesquisas mostram as fontes. Quando falta evidência, isso é dito." },
  { num: "03", title: "A decisão é sempre sua", body: "O Skyforge sugere como a proposta pode servir melhor às pessoas. Você aceita, muda ou recusa cada sugestão." },
];

/** Passos do funil entregue hoje — espelha USER_JOURNEY.md */
export const landingSteps: {
  num: string;
  title: string;
  body: string;
  lift: number;
  op: number;
  status?: "live" | "roadmap";
}[] = [
  {
    num: "01",
    title: "Conte a ideia",
    body: "Escreva como contaria a um colega. Não há formulário.",
    lift: 0,
    op: 0.35,
    status: "live",
  },
  {
    num: "02",
    title: "Responda ao que falta",
    body: "O Skyforge pergunta sobre negócio, produto, experiência, tecnologia e operação, e mostra o que ainda está vago.",
    lift: 18,
    op: 0.42,
    status: "live",
  },
  {
    num: "03",
    title: "Melhore a proposta",
    body: "Receba sugestões para servir melhor às pessoas e cuidar da experiência. Você confirma cada uma.",
    lift: 36,
    op: 0.52,
    status: "live",
  },
  {
    num: "04",
    title: "Conheça o que já existe",
    body: "Veja soluções e tecnologias parecidas, com as fontes. Você aprova a pesquisa antes de seguir.",
    lift: 54,
    op: 0.62,
    status: "live",
  },
  {
    num: "05",
    title: "Desenhe o sistema",
    body: "Receba diagramas, domínios e decisões registradas. A próxima etapa só começa com a sua aprovação.",
    lift: 72,
    op: 0.74,
    status: "live",
  },
  {
    num: "06",
    title: "Leve o pacote",
    body: "Tudo sai organizado em arquivos seus. Publicar uma prévia é opcional.",
    lift: 90,
    op: 0.86,
    status: "live",
  },
  {
    num: "07",
    title: "Comece a construir",
    body: "O repositório do app já nasce com estrutura e instruções para pessoas e agentes de IA.",
    lift: 108,
    op: 1,
    status: "live",
  },
];

/** Visão High Premium — ainda não é agente/artefato no core */
export const landscapeRoadmap = {
  title: "Paisagem de soluções",
  badge: "Em breve",
  summary:
    "Antes de desenhar o sistema, compare de duas a cinco opções de solução vistas por seis ângulos e escolha uma. Ainda não está pronto: hoje a pesquisa de mercado cobre parte disso.",
  todayEquivalent: [
    { id: "market-scout", role: "Pesquisa de mercado e stack" },
    { id: "market-benchmark", role: "Comparação com o mercado e fontes" },
    { id: "sky approve -Stage research", role: "Sua aprovação da pesquisa" },
  ],
  plannedArtifacts: [
    "solution-landscape.yaml",
    "solution-options.yaml",
    "solution-decision.md",
  ],
};

export const landingIndices = [
  { sigla: "SPI", weight: "0.25", name: "Prosperidade", desc: "Amplia acesso, renda local e autonomia." },
  { sigla: "HCE", weight: "0.20", name: "Consciência", desc: "Ajuda a aprender, refletir e se conectar, sem manipular." },
  { sigla: "GAP", weight: "0.20", name: "Desafios globais", desc: "Contribui com problemas urgentes do planeta." },
  { sigla: "CWB", weight: "0.20", name: "Bem-estar coletivo", desc: "Cuida da saúde e dos laços da comunidade." },
  { sigla: "UXD", weight: "0.15", name: "Experiência digna", desc: "É acessível, calmo e claro de usar." },
];

/** Fora do SKY_SCORE composto (espec v1.2) — já entregue via market-benchmark */
export const landingMpiNote = {
  sigla: "MPI",
  name: "Diferenciação",
  desc: "Mostra o quanto a proposta é nova diante do mercado e do código aberto. Aparece ao lado da nota, sem entrar na conta.",
};

export const landingLevels = [
  { name: "Ground", range: "0–39", h: 70, op: 0.35, desc: "Resolve um problema local. Já é válido assim." },
  { name: "Rise", range: "40–59", h: 130, op: 0.55, desc: "Tem ligações iniciais com o bem coletivo." },
  { name: "Horizon", range: "60–79", h: 190, op: 0.78, desc: "O impacto mais amplo faz parte da proposta." },
  { name: "Sky", range: "80–100", h: 250, op: 1, desc: "A prosperidade das pessoas orienta o produto." },
];

/** Gates humanos reais — scripts/sky approve -Stage */
export const produtoApproveStages = [
  "ideia",
  "pesquisa",
  "arquitetura",
  "propósito",
  "pacote",
  "publicação",
];

/** Prévia roadmap da Paisagem (design High Premium — não implementada) */
export const produtoLenses = [
  {
    num: "L1",
    title: "Soluções de referência",
    chips: ["Open Food Network", "Karrot", "marketplaces hiperlocais", "apps de doação"],
    note: "Produtos, serviços e projetos open source que já circulam excedente alimentar — com contexto de onde funcionam e onde falham.",
  },
  {
    num: "L2",
    title: "Padrões arquiteturais",
    chips: ["monólito modular", "eventos", "workflows"],
    note: "Reserva e expiração de excedente pedem eventos; o restante cabe num monólito modular — microsserviços seriam prematuro.",
  },
  {
    num: "L3",
    title: "Modelos de solução",
    chips: ["marketplace", "plataforma comunitária", "PWA mobile-first"],
    note: "Marketplace de dois lados (horta publica, cozinha reserva), operado como plataforma de bairro, não como app de consumo.",
  },
  {
    num: "L4",
    title: "Estratégias de implementação",
    chips: ["buy", "adopt", "extend", "build", "hybrid"],
    note: "As quatro opções abaixo compõem estas estratégias; nenhuma foi descartada sem evidência registrada.",
  },
  {
    num: "L5",
    title: "Modelos operacionais",
    chips: ["federado por bairro", "repo-first", "operação compartilhada"],
    note: "Cada bairro opera sua rede; o dossiê e as decisões vivem no repositório, auditáveis por diff.",
  },
  {
    num: "L6",
    title: "Modelos computacionais e IA",
    chips: ["busca + geo", "regras de matching", "previsão de excedente"],
    note: "Matching determinístico (regras + geolocalização) resolve o MVP; previsão de excedente é hipótese para spike, não requisito.",
  },
];

export const produtoOptions = [
  {
    letter: "A",
    strategy: "buy",
    title: "Comprar plataforma de marketplace",
    desc: "SaaS de marketplace local pronto, integrado via API. Rápido para validar, mas dados ficam fora e a reserva não é nativa.",
    reco: false,
    evidence: "3 evidências , confiança média",
  },
  {
    letter: "B",
    strategy: "adopt + extend",
    title: "Adotar Open Food Network e estender",
    desc: "OSS maduro para redes alimentares; extensão própria para reserva de excedente e prestação de contas por bairro.",
    reco: false,
    evidence: "5 evidências , confiança média-alta",
  },
  {
    letter: "C",
    strategy: "build repo-first",
    title: "Construir domínio próprio",
    desc: "Solução própria via Skyforge + ARAH Harness: domínio sob medida, custo maior de tempo e sustentação.",
    reco: false,
    evidence: "2 evidências , exige um teste antes",
  },
  {
    letter: "D",
    strategy: "hybrid",
    title: "Serviços gerenciados + OSS + domínio próprio",
    desc: "Auth e mapas gerenciados, catálogo open source, e só o domínio de reserva/expiração construído — o núcleo que diferencia.",
    reco: true,
    evidence: "4 evidências , confiança alta , aguarda sua decisão",
  },
];

export type MarketingNavId = "none" | "metodo" | "landing" | "avaliar" | "produto" | "galeria" | "design" | "evolucao";

export const marketingNav: { id: MarketingNavId; href: string; label: string }[] = [
  { id: "avaliar", href: "/avaliar/", label: "Ver sua carta" },
  { id: "produto", href: "/produto/", label: "Planejar uma ideia" },
  { id: "metodo", href: "/metodo/", label: "Propósito" },
  { id: "galeria", href: "/galeria/", label: "Projetos" },
];

/** Páginas de bastidor: continuam no ar, no rodapé. */
export const footerNav = [
  { href: "/avaliar/metodo/", label: "Como as notas funcionam" },
  { href: "/agentes/", label: "Agentes" },
  { href: "/sobre/", label: "Sobre" },
  { href: "/hub/", label: "Hub de projetos" },
  { href: "/design-system/", label: "Design system" },
  { href: "/evolucao/", label: "Evolução do projeto" },
];

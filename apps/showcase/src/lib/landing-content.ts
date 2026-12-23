/** Conteúdo de marketing alinhado ao funil real (USER_JOURNEY + AGENTS.md).
 *  Paisagem de soluções = visão High Premium em roadmap — não produto entregue. */

export const landingPrinciples = [
  { title: "Cada etapa deixa tudo mais claro", body: "Você começa com uma ideia solta e termina com problema, requisitos, arquitetura e plano escritos. Nada se perde no caminho." },
  { title: "Toda afirmação tem prova", body: "Notas levam aos arquivos que as sustentam, e pesquisas mostram as fontes. Quando falta evidência, isso é dito." },
  { title: "A decisão é sempre sua", body: "O Skyforge sugere como a proposta pode servir melhor às pessoas. Você aceita, muda ou recusa cada sugestão." },
];

/** As sete etapas (docs/_meta/USER_JOURNEY.md). Única lista do site: início e Planejar usam esta.
 *  `approve` marca onde o Skyforge para e espera a pessoa (sky approve -Stage). */
export const landingSteps: { title: string; short: string; body: string; approve?: string }[] = [
  { title: "Conte a ideia", short: "Do seu jeito, em uma conversa.", body: "Escreva como contaria a um colega. Não há formulário." },
  { title: "Responda ao que falta", short: "Ele pergunta o que ainda está vago.", body: "O Skyforge pergunta sobre negócio, produto, experiência, tecnologia e operação, e mostra o que ainda está vago.", approve: "Você aprova a visão da ideia" },
  { title: "Melhore a proposta", short: "Sugestões para servir melhor às pessoas.", body: "Receba sugestões para servir melhor às pessoas e cuidar da experiência. A ideia ganha uma nota de propósito.", approve: "Você aceita, muda ou recusa cada sugestão" },
  { title: "Conheça o que já existe", short: "Soluções parecidas, com as fontes.", body: "Veja soluções e tecnologias parecidas, com as fontes, e em que a sua ideia é diferente.", approve: "Você aprova a pesquisa" },
  { title: "Desenhe o sistema", short: "Diagramas e decisões registradas.", body: "Receba diagramas, as partes do sistema e as decisões registradas, com o motivo de cada uma.", approve: "Você aprova a arquitetura" },
  { title: "Leve o plano", short: "Tudo em arquivos seus.", body: "Requisitos, arquitetura e fases saem organizados em arquivos seus.", approve: "Você decide se publica um resumo ou se mantém tudo privado" },
  { title: "Comece a construir", short: "O repositório já nasce pronto.", body: "O repositório do app nasce com a estrutura e com instruções para pessoas e agentes de IA." },
];

/** Visão High Premium — ainda não é agente/artefato no core */
export const landscapeRoadmap = {
  title: "Paisagem de soluções",
  badge: "Em breve",
  summary:
    "Antes de desenhar o sistema, compare de duas a cinco opções de solução vistas por seis ângulos e escolha uma. Ainda não está pronto: hoje a pesquisa de mercado cobre parte disso.",
};

export const landingLevels = [
  { name: "Ground", range: "0–39", desc: "Resolve um problema local. Já é válido assim." },
  { name: "Rise", range: "40–59", desc: "Tem ligações iniciais com o bem coletivo." },
  { name: "Horizon", range: "60–79", desc: "O impacto mais amplo faz parte da proposta." },
  { name: "Sky", range: "80–100", desc: "A prosperidade das pessoas orienta o produto." },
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

export const footerNav = [
  { title: "Usar", links: [
    { href: "/avaliar/", label: "Ver sua carta" },
    { href: "/produto/", label: "Planejar uma ideia" },
    { href: "/galeria/", label: "Projetos" },
  ] },
  { title: "Entender", links: [
    { href: "/metodo/", label: "Propósito" },
    { href: "/avaliar/metodo/", label: "Notas da carta" },
    { href: "/sobre/", label: "Sobre o Skyforge" },
  ] },
  { title: "Para quem desenvolve", links: [
    { href: "https://github.com/sraphaz/sky-forge", label: "Código no GitHub" },
    { href: "/design-system/", label: "Design system" },
    { href: "/evolucao/", label: "Evolução do projeto" },
  ] },
];

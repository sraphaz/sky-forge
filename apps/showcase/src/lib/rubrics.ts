/** Régua aberta dos Índices Sky, espec v1.2 (docs/_meta/SKY_INDICES_METHOD.md). */
export const SPEC_VERSION = "1.2";

export type Band = { faixa: string; texto: string; contra?: string };
export const rubricas: { sigla: string; nome: string; bands: Band[] }[] = [
  {
    sigla: "SPI",
    nome: "Prosperidade",
    bands: [
      { faixa: "0–19", texto: "Sem mecanismo identificável de prosperidade material; valor concentrado no operador." },
      { faixa: "20–39", texto: "Benefício material plausível mas não desenhado — efeito colateral, não feature.", contra: "\u201CGera empregos indiretos\u201D sem mecanismo no produto." },
      { faixa: "40–59", texto: "Pelo menos uma feature confirmada cujo objetivo declarado é renda, acesso ou autonomia de um grupo definido.", contra: "Feature em backlog sem confirmação do criador." },
      { faixa: "60–79", texto: "Mecanismo de prosperidade no fluxo principal, população-alvo nomeada no brief e métrica de acompanhamento definida.", contra: "\u201CNúmero de usuários\u201D não mede prosperidade." },
      { faixa: "80–100", texto: "Prosperidade é eixo co-criador: o modelo de negócio distribui valor e existe checkpoint de impacto previsto vs. observado.", contra: "Doação de % do lucro — filantropia não é desenho." },
    ],
  },
  {
    sigla: "HCE",
    nome: "Consciência",
    bands: [
      { faixa: "0–19", texto: "Padrões de captura de atenção; opacidade sobre uso de IA e dados." },
      { faixa: "20–39", texto: "Neutro: não manipula, mas nada amplia reflexão, aprendizado ou conexão significativa.", contra: "\u201CConteúdo educativo\u201D genérico em blog anexo." },
      { faixa: "40–59", texto: "Pelo menos um mecanismo confirmado de reflexão ou educação no uso do produto — não em material paralelo." },
      { faixa: "60–79", texto: "Separação explícita fato/inferência quando há IA; o usuário entende o que o sistema faz e por quê.", contra: "Disclaimer em letra pequena." },
      { faixa: "80–100", texto: "O produto amplia agência: o usuário sai mais capaz e mais consciente do que entrou; sem métricas de vício.", contra: "Gamificação de streaks — engajamento não é consciência." },
    ],
  },
  {
    sigla: "GAP",
    nome: "Desafios globais",
    bands: [
      { faixa: "0–19", texto: "Sem relação com o catálogo de desafios, ou relação negativa." },
      { faixa: "20–39", texto: "Conexão narrativa com um desafio do catálogo, sem feature associada.", contra: "Citação de ODS no pitch." },
      { faixa: "40–59", texto: "Conexão de humanidade com feature real ligada a desafio do catálogo, confirmada pelo criador.", contra: "Conexão sugerida pela IA e nunca confirmada." },
      { faixa: "60–79", texto: "Duas ou mais conexões confirmadas + frugalidade operacional considerada: dados mínimos, funciona em rede lenta e aparelho modesto." },
      { faixa: "80–100", texto: "Desafio planetário é requisito de produto com critério de aceite; pegada operacional medida (tokens por sessão, minimização de dados).", contra: "Compensação de carbono comprada." },
    ],
  },
  {
    sigla: "CWB",
    nome: "Bem-estar coletivo",
    bands: [
      { faixa: "0–19", texto: "Dinâmicas de competição predatória, polarização ou isolamento." },
      { faixa: "20–39", texto: "Individual: resolve bem para uma pessoa, sem dimensão coletiva.", contra: "\u201CComunidade\u201D = seção de comentários." },
      { faixa: "40–59", texto: "Pelo menos um mecanismo confirmado de cooperação, cuidado ou coesão entre usuários.", contra: "Leaderboard — ranking não é coesão." },
      { faixa: "60–79", texto: "Grupo ou território beneficiado nomeado; o produto fortalece vínculo existente em vez de substituí-lo pela mediação da plataforma." },
      { faixa: "80–100", texto: "Bem-estar coletivo tem métrica própria acompanhada e caminho de saída digno: dados portáveis, sem lock-in social." },
    ],
  },
  {
    sigla: "UXD",
    nome: "Experiência digna",
    bands: [
      { faixa: "0–19", texto: "Dark patterns presentes; contraste abaixo de AA em fluxo principal." },
      { faixa: "20–39", texto: "Sem dark patterns, mas com cores hardcoded, sem mobile ou excitação alta (urgência artificial)." },
      { faixa: "40–59", texto: "Tokens de design definidos; mobile-first declarado; alvo WCAG AA registrado na spec de UX." },
      { faixa: "60–79", texto: "Verificado: contraste AA nos fluxos principais, reduced-motion respeitado, foco visível de teclado, estados de vazio/carregando/erro especificados." },
      { faixa: "80–100", texto: "Auditoria de acessibilidade executada (ferramenta + manual); baixa excitação comprovada; tipografia mínima ≥ 11.5px." },
    ],
  },
];

export const evidencias = [
  { tipo: "intake", desc: "Trecho da conversa em que o criador confirma", peso: "médio" },
  { tipo: "artifact", desc: "Campo em brief, requisito ou spec com confirmação do usuário", peso: "alto" },
  { tipo: "external", desc: "Documento, pesquisa ou dado de mercado citado", peso: "médio" },
  { tipo: "verified", desc: "Medição pós-lançamento (checkpoint 90/180 dias)", peso: "máximo" },
];

export const confiancas = [
  { nivel: "Alta", criterio: "4+ evidências, sendo 2+ de artefato", exibicao: "Score exato com banda — \u201CSPI 81 ±9\u201D" },
  { nivel: "Média", criterio: "2–3 evidências", exibicao: "Score com banda alargada" },
  { nivel: "Baixa", criterio: "0–1 evidência", exibicao: "Faixa provável (ex.: \u201C40–59\u201D) — nunca número exato" },
];

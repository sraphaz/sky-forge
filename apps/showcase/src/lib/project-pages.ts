/** Texto em linguagem comum para a página pública de cada projeto.
 *  Fica fora do registro porque `sky publish` reescreve o registro a cada publicação.
 *  Projeto sem entrada aqui usa os textos do próprio registro. */
export type ProjectPage = {
  name: string; line: string; audience: string; problem: string; answer: string;
  users: string[]; limits: string[];
  features: Record<string, [string, string]>;
  phases: Record<string, string>;
  market: Record<string, string>;
  quality: string[]; screens: string[];
};

export const projectPages: Record<string, ProjectPage> = {
  iautos: {
    name: "IAutos",
    line: "Um sistema para escritórios de advocacia organizarem os casos e usarem IA sem misturar fato com interpretação.",
    audience: "Escritórios pequenos e médios no Brasil",
    problem: "Escritórios menores não têm um sistema com a própria marca que junte a organização dos casos e a ajuda da IA, com fontes à vista e respeito ao sigilo e à LGPD.",
    answer: "Cada caso vira uma pasta organizada, com histórico. A IA responde com base nos documentos daquele caso, mostra de onde tirou cada resposta e prepara rascunhos que uma pessoa revisa.",
    users: ["Advogados, que cuidam dos casos, revisam as análises e aprovam os rascunhos", "Equipe administrativa, que envia e organiza documentos e acompanha prazos", "Quem administra o escritório, que define marca, conexões e privacidade", "Clientes do escritório, que recebem um atendimento mais organizado"],
    limits: ["Não tira conclusão jurídica sem revisão de uma pessoa", "Não mistura dados de escritórios ou casos diferentes", "Não vende contatos de possíveis clientes", "Não substitui o sistema financeiro completo do escritório na primeira versão"],
    features: {
      "RF-001": ["Cada escritório com a sua marca", "Tema e domínio próprios, com os dados separados dos outros escritórios."],
      "RF-002": ["Um caso, uma pasta", "Toda pasta nasce com a mesma organização e guarda o histórico."],
      "RF-003": ["O original nunca muda", "A IA escreve em pastas próprias, separadas dos documentos originais."],
      "RF-004": ["Envio de documentos", "Reconhece o texto de páginas escaneadas e guarda as versões."],
      "RF-005": ["O caso em abas", "Arquivos, raciocínio, análises, linha do tempo e dossiê."],
      "RF-006": ["Respostas com a fonte", "A IA consulta os documentos do caso e mostra de onde tirou a resposta."],
      "RF-007": ["Fato ou hipótese?", "Cada afirmação da IA vem marcada como fato, inferência, hipótese ou dúvida."],
      "RF-008": ["Agentes de IA por caso", "Vários agentes especializados, com um que coordena os outros."],
      "RF-009": ["Conversa e editor", "A IA prepara o rascunho, e uma pessoa revisa."],
      "RF-010": ["IA incluída ou a sua conta", "O escritório escolhe, e as chaves ficam em um cofre."],
      "RF-011": ["Segurança e LGPD", "Um painel para cuidar da proteção dos dados."],
      "RF-012": ["Site do escritório", "Um site institucional com a marca de cada escritório."],
      "RF-013": ["Equipe conectada", "Conversa interna e conexão com outros serviços."],
      "RF-014": ["Prazos com alertas", "Agenda por caso, com aviso por e-mail ou no sistema."],
      "RF-015": ["Intimações e andamentos", "Busca nos tribunais e guarda na pasta do caso."],
      "RF-016": ["Honorários e horas", "Parcelas, despesas e horas registradas por caso."],
      "RF-017": ["Área do cliente", "O cliente acompanha o caso e recebe avisos."],
      "RF-018": ["Assinatura eletrônica", "Procurações e contratos assinados dentro do caso."],
      "RF-019": ["Atendimento antes do caso", "O primeiro contato vira caso sem perder o histórico."],
    },
    phases: { E1: "Fundação", E2: "Casos e documentos", E3: "Núcleo de IA", E4: "Agentes de IA", E5: "Ajustes e proteção de dados", E6: "Equipe e conexões" },
    market: {
      "Gestão processual básica (prazos, intimações, financeiro, portal do cliente)": "Prazos, intimações, financeiro e área do cliente",
      "Casos como pastas versionadas com regra ouro (original ≠ interpretação)": "Casos em pastas com histórico, com o original separado da interpretação",
      "Copiloto IA com RAG por caso, modelo Claim e human-in-the-loop": "IA que responde pelos documentos do caso, com revisão humana",
      "White-label multi-tenant com site institucional por escritório": "Marca e site próprios para cada escritório",
      "Soberania de dados — BYOK híbrido, LGPD, sigilo OAB": "Controle dos dados, LGPD e sigilo profissional",
    },
    quality: ["Dados de um escritório nunca aparecem para outro", "Regras da LGPD para guardar, exportar e apagar dados", "Sigilo profissional: o provedor de IA incluído não treina com os dados nem os guarda", "Acessível no padrão WCAG 2.1 AA", "Busca nos documentos em menos de 3 segundos em 95% das vezes, em uma pasta média", "Código com tipos estritos e testes automáticos"],
    screens: ["Painel", "Lista de casos", "Detalhe do caso", "Agentes", "Equipe e conversa", "Editor de rascunhos", "Configurações"],
  },
};

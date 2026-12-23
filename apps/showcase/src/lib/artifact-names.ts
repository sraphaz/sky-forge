/** Nome e explicação em linguagem comum dos arquivos que todo plano gera. */
export const artifactNames: Record<string, [string, string]> = {
  brief: ["Visão da ideia", "O problema, para quem é, a proposta e o que fica de fora"],
  "functional-requirements": ["Funções", "Tudo o que o sistema faz, com prioridade e fase"],
  nfr: ["Qualidade e segurança", "Regras de proteção de dados, acessibilidade e velocidade"],
  integrations: ["Conexões e tecnologia", "Login, arquivos, e-mail e outros serviços"],
  "ux-spec": ["Experiência", "Princípios, telas principais e padrões visuais"],
  architecture: ["Resumo da arquitetura", "As partes do sistema e o que o diferencia"],
  "c4-context": ["Diagrama 1: o sistema e quem usa", "Pessoas e serviços em volta do sistema"],
  "c4-containers": ["Diagrama 2: as partes", "Aplicações, serviços e onde os dados ficam"],
  "c4-components": ["Diagrama 3: dentro das partes", "Os componentes mais importantes"],
  domains: ["Áreas do sistema", "Como o trabalho se divide e como as áreas conversam"],
  "context-flow": ["Caminho completo", "Do primeiro acesso ao resultado entregue"],
  sequences: ["Jornadas passo a passo", "O que acontece em cada jornada principal"],
  "craft-review": ["Revisão técnica", "Recomendações sobre a organização do código"],
  adrs: ["Decisões técnicas", "O que foi decidido e por quê"],
  "agent-architecture": ["Agentes de IA do sistema", "O que cada agente faz e como trabalham juntos"],
  "agent-graph": ["Mapa dos agentes", "Quem passa o trabalho para quem"],
  "agent-manifests": ["Configuração dos agentes", "Definições e limites de cada agente"],
  "agent-harness": ["Regras dos agentes", "Limites que podem ser verificados e revisão humana"],
  maturity: ["O quanto o plano está completo", "Cada parte do plano e as aprovações"],
  roadmap: ["Fases de construção", "A ordem, as dependências e o próximo passo"],
  prompts: ["Instruções para agentes de código", "O que dizer à IA que vai construir"],
  scaffold: ["Início do repositório", "Estrutura e combinados para começar o código"],
  "cloud-design": ["Protótipos de tela", "Aqui aparece só a lista. As telas são privadas"],
};
const files: Record<string, string> = {
  "journey-caso-analise-rascunho": "Do caso ao rascunho", "journey-onboarding-tenant": "Entrada de um escritório", "journey-upload-ingestao": "Envio de documentos",
  "ADR-001-multi-tenant-rls": "Dados separados por escritório", "ADR-002-case-folder-gold-rule": "Original separado da interpretação",
  "aplicacao-mockup.dc": "Aplicação", "arquitetura.dc": "Arquitetura", DESIGN_INVENTORY: "Inventário", "handoff-desenvolvimento.dc": "Entrega para desenvolvimento", "handoff-navigation.dc": "Navegação", "handoff.dc": "Entrega resumida", "produto-mercado.dc": "Produto e mercado", "site-bonomi.dc": "Site do escritório", support: "Apoio",
};
export const fileName = (id: string, label: string) => files[id] ?? label;

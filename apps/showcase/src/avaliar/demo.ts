import type { CardData, TierId } from "../../../../packages/ui/src/card.ts";
export const STARS: { id: string; label: string; full: string; hint: string }[] = [
  { id: "engineering", label: "Engenharia", full: "Engenharia", hint: "Testes, automação, tratamento de falhas e manutenção do código." },
  { id: "architecture", label: "Arquitetura", full: "Arquitetura", hint: "Limites entre partes, dependências e decisões registradas." },
  { id: "security", label: "Segurança", full: "Segurança", hint: "Segredos, dependências, validação de entrada e permissões." },
  { id: "communication", label: "Documentação", full: "Documentação", hint: "Quem chega consegue entender, instalar e ajudar." },
  { id: "specification", label: "Concepção", full: "Concepção e especificação", hint: "Problema, público e limites bem explicados." },
  { id: "autonomy", label: "Autonomia", full: "Autonomia e acesso", hint: "Licença, acessibilidade e liberdade de sair ou adaptar." },
  { id: "efficiency", label: "Eficiência", full: "Eficiência", hint: "Dependências, peso e operação na medida do que o projeto entrega." },
];
export const TIERS: { id: TierId; name: string; from: number; level: number }[] = [
  { id: "explorer", name: "Explorador", from: 1, level: 6 }, { id: "builder", name: "Construtor", from: 11, level: 18 }, { id: "integrator", name: "Integrador", from: 26, level: 34 },
  { id: "architect", name: "Arquiteto", from: 51, level: 58 }, { id: "catalyst", name: "Catalisador", from: 76, level: 81 }, { id: "guardian", name: "Guardião", from: 91, level: 94 },
];
const SHAPES: Record<TierId, number[]> = { explorer: [38, 24, 45, 52, 30, 48, 41], builder: [62, 48, 66, 70, 52, 71, 58], integrator: [72, 64, 70, 82, 74, 66, 69], architect: [84, 91, 73, 78, 88, 70, 76], catalyst: [86, 82, 80, 92, 85, 94, 79], guardian: [93, 90, 95, 94, 91, 96, 89] };
export const demoCard = (tier: TierId): CardData => { const t = TIERS.find((x) => x.id === tier)!; return { login: "exemplo-ficticio", name: "Lia Duarte", tier: { id: tier, name: t.name }, level: t.level, preview: false, stars: STARS.map((s, i) => ({ id: s.id, label: s.label, score: SHAPES[tier][i]!, projects: 2 + (i % 2) })), projects: 4 + TIERS.indexOf(t) * 3, evidence: 90 + TIERS.indexOf(t) * 74, method: "SAF 1.0.0", demo: true }; };

import type { TierId } from "./card.ts";
/** Nome curto (na carta) e completo de cada competência. */
export const SKILLS: Record<string, { pt: [string, string]; en: [string, string] }> = {
  engineering: { pt: ["Engenharia", "Engenharia"], en: ["Engineering", "Engineering"] }, architecture: { pt: ["Arquitetura", "Arquitetura"], en: ["Architecture", "Architecture"] },
  security: { pt: ["Segurança", "Segurança"], en: ["Security", "Security"] }, communication: { pt: ["Documentação", "Documentação"], en: ["Docs", "Documentation"] },
  specification: { pt: ["Concepção", "Concepção e especificação"], en: ["Conception", "Conception and specification"] }, autonomy: { pt: ["Autonomia", "Autonomia e acesso"], en: ["Autonomy", "Autonomy and access"] },
  efficiency: { pt: ["Eficiência", "Eficiência"], en: ["Efficiency", "Efficiency"] },
};
export const TIER_NAMES: Record<TierId, { pt: string; en: string }> = { explorer: { pt: "Explorador", en: "Explorer" }, builder: { pt: "Construtor", en: "Builder" }, integrator: { pt: "Integrador", en: "Integrator" }, architect: { pt: "Arquiteto", en: "Architect" }, catalyst: { pt: "Catalisador", en: "Catalyst" }, guardian: { pt: "Guardião", en: "Guardian" } };

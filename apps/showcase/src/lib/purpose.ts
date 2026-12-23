/** As cinco lentes da nota de propósito, em linguagem comum.
 *  Fonte: docs/_meta/SKY_INDICES_METHOD.md v1.2 (faixas 40–59 e 60–79 e contraexemplos). */
export const lenses = [
  { id: "SPI", name: "Prosperidade", weight: 25, question: "Quem ganha renda, acesso ou autonomia com isso?", counts: "Uma função do produto feita para melhorar a renda, o acesso ou a autonomia de um grupo definido.", not: "Dizer que “gera empregos indiretos”, ou doar parte do lucro." },
  { id: "HCE", name: "Consciência", weight: 20, question: "A pessoa sai mais capaz do que entrou?", counts: "Ajudar a refletir ou aprender durante o uso, e separar fato de opinião quando há IA.", not: "Um blog educativo ao lado do produto, ou sequências diárias para prender a atenção." },
  { id: "GAP", name: "Desafios globais", weight: 20, question: "Que problema do mundo isso ajuda a resolver?", counts: "Uma função real ligada a um dos oito desafios, confirmada por quem criou a ideia.", not: "Citar um objetivo da ONU na apresentação." },
  { id: "CWB", name: "Bem-estar coletivo", weight: 20, question: "Isso aproxima ou isola as pessoas?", counts: "Um jeito concreto de as pessoas cooperarem ou cuidarem umas das outras.", not: "Um ranking entre usuários, ou uma área de comentários." },
  { id: "UXD", name: "Experiência digna", weight: 15, question: "É calmo, claro e acessível para todos?", counts: "Contraste bom, uso pelo teclado, funcionar bem no celular e respeitar quem pede menos movimento.", not: "Urgência falsa, ou truques que levam ao clique errado." },
];

/** Início da faixa: 0, 20, 40, 60 ou 80. O 100 pertence à última. */
export const bandStart = (n: number) => Math.min(80, Math.floor(n / 20) * 20);

/** Com zero ou uma evidência, a espec manda mostrar a faixa, nunca o número. */
export const band = (n: number) => `${bandStart(n)} a ${bandStart(n) === 80 ? 100 : bandStart(n) + 19}`;
export const shown = (n: number, evidence?: number) => (evidence != null && evidence < 2 ? band(n) : String(n));

#!/usr/bin/env node
// Atualiza a seção do Skyforge no README do perfil. Escreve só em README.md e na pasta skyforge/.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { renderCard, type CardData, type TierId } from "../../ui/src/card.ts";
import { SKILLS, TIER_NAMES } from "../../ui/src/labels.ts";
import { PIECES, placeBlock, readmeBlock, renderSeal, renderStrip, type Piece } from "../../ui/src/readme.ts";
import { THEME_NAMES } from "../src/humanity.ts";
import { loadMethodology } from "../src/methodology.ts";
import { parseLogin, useToken } from "../src/reader/github.ts";
import { readPortfolio } from "../src/reader/portfolio.ts";
import { criterionNames, strongest } from "../src/reader/proofs.ts";
import { COMPETENCES, loadProgression } from "../src/recognition.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../.."), out = resolve(process.env.SKY_OUT ?? "."), DIR = "skyforge";
const login = parseLogin(process.env.SKY_USER ?? ""), lang = process.env.SKY_LANG === "en" ? "en" : "pt";
const pieces = (process.env.SKY_SHOW ?? "strip,text").split(",").map((s) => s.trim()).filter((s): s is Piece => PIECES.includes(s as Piece));
if (!login || !pieces.length) { console.error("Informe SKY_USER e, em SKY_SHOW, uma ou mais peças: strip, card, seal, text."); process.exit(2); }
useToken(process.env.GITHUB_TOKEN);
const methodology = loadMethodology(root);
const p = await readPortfolio(login, { methodology, progression: loadProgression(root), limit: 12 }, (e) => { if (e.type === "project") console.log(`Lido: ${e.project.name}`); if (e.type === "skipped") console.log(`Pulado: ${e.project}. ${e.reason}`); });
// Uma leitura pela metade não pode rebaixar o que já está publicado.
if (p.note) { console.error(`Nada foi alterado. ${p.note}`); process.exit(1); }
const avatar = await fetch(`${p.info.avatarUrl}${p.info.avatarUrl.includes("?") ? "&" : "?"}s=160`).then(async (r) => (r.ok && /^image\/(png|jpeg|webp|gif)/.test(r.headers.get("content-type") ?? "") ? `data:${r.headers.get("content-type")};base64,${Buffer.from(await r.arrayBuffer()).toString("base64")}` : null)).catch(() => null);
const tier = p.totals.tier as TierId;
const d: CardData = { login: p.info.login, name: p.info.name, avatar, tier: { id: tier, name: TIER_NAMES[tier][lang] }, level: p.totals.level, preview: false, projects: p.projects.length, evidence: p.totals.evidence, method: `SAF ${methodology.version}`,
  stars: COMPETENCES.map((c) => { const x = p.totals.competences.find((k) => k.id === c.id); return { id: c.id, label: SKILLS[c.id]![lang][0], score: x?.score ?? null, projects: x?.projects ?? 0 }; }) };
const font = (f: string, family: string, w: string) => `@font-face{font-family:"${family}";src:url(data:font/woff2;base64,${readFileSync(join(root, "packages/ui/fonts", f)).toString("base64")});font-weight:${w}}`;
const css = font("familjen-grotesk-latin-wght-normal.woff2", "Familjen Grotesk Variable", "400 700") + font("atkinson-hyperlegible-next-latin-wght-normal.woff2", "Atkinson Hyperlegible Next Variable", "200 800");
const files: Record<string, string | null> = { "strip.svg": pieces.includes("strip") ? renderStrip(d, { lang, css }) : null, "strip-light.svg": pieces.includes("strip") ? renderStrip(d, { lang, css, light: true }) : null, "card.svg": pieces.includes("card") ? renderCard(d, { lang, css }) : null, "seal.svg": pieces.includes("seal") ? renderSeal(d, { lang, css }) : null };
const weight = new Map<string, number>();
for (const x of p.projects) for (const [i, t] of x.purpose.themes.entries()) weight.set(t.id, (weight.get(t.id) ?? 0) + t.depth * (3 - i));
const about = [...weight].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => THEME_NAMES[id]![lang].toLowerCase());
const readme = join(out, "README.md");
const next = placeBlock(existsSync(readme) ? readFileSync(readme, "utf8") : "", readmeBlock(d, strongest(p, criterionNames(methodology, lang), lang).map((x) => ({ skill: SKILLS[x.id]![lang][1], score: x.score, items: x.items })), pieces, DIR, lang, about));
mkdirSync(join(out, DIR), { recursive: true });
for (const [f, s] of Object.entries(files)) if (s) writeFileSync(join(out, DIR, f), s); else rmSync(join(out, DIR, f), { force: true });
if (!Object.values(files).some(Boolean)) writeFileSync(join(out, DIR, ".gitkeep"), "");
writeFileSync(readme, next);
console.log("README atualizado.");

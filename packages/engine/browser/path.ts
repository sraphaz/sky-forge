const normalize = (p: string) => { const out: string[] = []; for (const s of p.split("/")) { if (s === "" || s === ".") continue; if (s === ".." && out.length && out.at(-1) !== "..") out.pop(); else out.push(s); } return (p.startsWith("/") ? "/" : "") + out.join("/") || "."; };
export const join = (...p: string[]) => normalize(p.filter(Boolean).join("/"));
export const relative = (a: string, b: string) => b.slice(a.length + 1);
export const sep = "/";
const dirname = (p: string) => { const i = p.lastIndexOf("/"); return i < 0 ? "." : p.slice(0, i) || "/"; };
export const posix = { normalize, join, dirname };

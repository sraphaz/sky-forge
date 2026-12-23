// Sem JavaScript a página continua utilizável: há botão de atualizar e exportação por link.
const printer = document.querySelector<HTMLButtonElement>("[data-print]");
if (printer) { printer.hidden = false; printer.addEventListener("click", () => { document.querySelectorAll("details").forEach((d) => (d.open = true)); window.print(); }); }
const reveal = () => { const d = location.hash && document.getElementById(location.hash.slice(1)); if (d instanceof HTMLDetailsElement) d.open = true; };
reveal(); addEventListener("hashchange", reveal);

const box = document.querySelector<HTMLElement>("[data-watch]");
if (box) {
  const steps = [...box.querySelectorAll<HTMLElement>("[data-step]")];
  let wait = 1200;
  const poll = async () => {
    try {
      const s = (await (await fetch(box.dataset.watch!, { headers: { accept: "application/json" } })).json()) as { state: string; stage: string };
      if (s.state !== "queued" && s.state !== "running") { location.reload(); return; }
      const at = steps.findIndex((e) => e.dataset.step === s.stage);
      steps.forEach((e, i) => { e.classList.toggle("done", at > i); e.classList.toggle("now", at === i); });
    } catch { wait = Math.min(wait * 2, 15_000); }
    setTimeout(poll, wait);
  };
  setTimeout(poll, wait);
}
export {};

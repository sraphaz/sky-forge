export function initMarketingThemeToggle() {
  const root = document.documentElement;
  const stored = typeof localStorage !== "undefined" ? localStorage.getItem("sf-mk-theme") : null;
  if (stored === "light") root.setAttribute("data-mk-theme", "light");

  const btn = document.getElementById("mk-theme-toggle");
  const label = document.getElementById("mk-theme-toggle-label");
  const updateLabel = () => {
    if (label) label.textContent = root.getAttribute("data-mk-theme") === "light" ? "Claro" : "Escuro";
  };
  updateLabel();

  if (!btn || btn.dataset.bound === "true") return;
  btn.dataset.bound = "true";
  btn.addEventListener("click", () => {
    const isLight = root.getAttribute("data-mk-theme") === "light";
    const next = isLight ? "dark" : "light";
    if (next === "light") root.setAttribute("data-mk-theme", "light");
    else root.removeAttribute("data-mk-theme");
    localStorage.setItem("sf-mk-theme", next);
    updateLabel();
  });
}

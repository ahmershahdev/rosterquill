(() => {
  const key = "rq-theme";
  const root = document.documentElement;
  const system = window.matchMedia("(prefers-color-scheme: dark)");
  let preference;
  try {
    preference = localStorage.getItem(key);
  } catch {}

  function apply(mode) {
    root.dataset.theme = mode;
    document.querySelector('meta[name="theme-color"]')?.setAttribute(
      "content", mode === "dark" ? "#14201c" : "#f6f5ef",
    );
    for (const button of document.querySelectorAll("[data-theme-toggle]")) {
      const label = mode === "dark" ? "Switch to light mode" : "Switch to dark mode";
      button.setAttribute("aria-label", label);
      button.setAttribute("title", label);
    }
  }

  apply(preference === "light" || preference === "dark" ? preference : system.matches ? "dark" : "light");
  document.addEventListener("DOMContentLoaded", () => apply(root.dataset.theme));
  document.addEventListener("click", (event) => {
    if (!event.target.closest?.("[data-theme-toggle]")) return;
    const mode = root.dataset.theme === "dark" ? "light" : "dark";
    apply(mode);
    try {
      localStorage.setItem(key, mode);
    } catch {}
  });
})();

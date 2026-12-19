// Portfolio e modo terminal na mesma URL: /#terminal mostra o terminal.
// A troca usa a transição "TV de tubo" (crt.css). Voltar/avançar do navegador também troca.
// Uso: <a href="#terminal" data-crt>, <a href="#" data-crt> ou window.crtSwitch(true|false).
(() => {
  const site = document.getElementById("site");
  const terminal = document.getElementById("terminal-mode");
  const terminalCss = document.getElementById("terminal-css");
  const siteTitle = document.title;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let terminalLoaded = false;

  const isTerminal = () => location.hash === "#terminal";

  const apply = () => {
    const on = isTerminal();
    site.hidden = on;
    terminal.hidden = !on;
    // O CSS do terminal tem regras globais (body, :root); só fica ativo no modo terminal.
    terminalCss.disabled = !on;
    document.title = on ? "Terminal — Gustavo Loper" : siteTitle;
    if (!on) return;
    if (!terminalLoaded) {
      terminalLoaded = true;
      const script = document.createElement("script");
      script.src = "./terminal.js";
      document.body.appendChild(script);
    }
    document.getElementById("command-input")?.focus();
  };

  const overlay = (mode) => {
    const el = document.createElement("div");
    el.className = `crt crt--${mode}`;
    el.setAttribute("aria-hidden", "true");
    el.innerHTML = "<i></i><i></i><b></b>";
    document.body.appendChild(el);
    return el;
  };

  const change = (toTerminal) => {
    if (toTerminal) location.hash = "terminal";
    else history.pushState(null, "", location.pathname + location.search);
    apply();
    scrollTo(0, 0);
  };

  window.crtSwitch = (toTerminal) => {
    if (toTerminal === isTerminal()) return;
    if (still) return change(toTerminal);
    const off = overlay("off");
    setTimeout(() => {
      change(toTerminal);
      off.remove();
      const on = overlay("on");
      setTimeout(() => on.remove(), 700);
    }, 640);
  };

  addEventListener("hashchange", apply);
  addEventListener("popstate", apply);

  document.addEventListener("click", (event) => {
    const link = event.target.closest("a[data-crt]");
    if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    window.crtSwitch(link.hash === "#terminal");
  });

  apply();
})();

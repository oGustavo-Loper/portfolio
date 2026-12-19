// Contagem 0 → valor final quando o número entra na tela.
// O valor final já está no HTML; sem JS ou com "reduzir movimento" nada muda.
const counters = document.querySelectorAll("[data-count]");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

if (counters.length && !reduceMotion && "IntersectionObserver" in window) {
  const DURATION = 1200;

  const run = (el) => {
    const target = Number(el.dataset.count);
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min((now - start) / DURATION, 1);
      const eased = 1 - Math.pow(1 - t, 3); // desacelera no final
      el.textContent = Math.round(target * eased);
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        run(entry.target);
      }
    },
    { threshold: 0.6 }
  );

  counters.forEach((el) => {
    el.textContent = "0";
    observer.observe(el);
  });
}

// Efeito de digitação em títulos com data-type: começa quando o título aparece na tela.
// O texto completo fica no HTML (SEO e leitor de tela); o trecho ainda não digitado
// continua ocupando espaço, então nada abaixo se mexe.
const typeTargets = document.querySelectorAll("[data-type]");

if (typeTargets.length && !reduceMotion && "IntersectionObserver" in window) {
  const typeOut = (el) => {
    const text = el.dataset.text;
    const [done, rest] = el.children;
    let i = 0;
    const step = () => {
      i += 1;
      done.textContent = text.slice(0, i);
      rest.textContent = text.slice(i);
      if (i >= text.length) return el.classList.remove("is-typing");
      const pause = /[,.?]/.test(text[i - 1]) ? 320 : 38 + Math.random() * 40;
      setTimeout(step, pause);
    };
    setTimeout(step, 300);
  };

  const typeObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        typeObserver.unobserve(entry.target);
        typeOut(entry.target);
      }
    },
    { threshold: 0.6 }
  );

  typeTargets.forEach((el) => {
    const text = el.textContent.trim();
    el.dataset.text = text;
    el.setAttribute("aria-label", text);
    el.classList.add("is-typing");
    el.innerHTML = '<span aria-hidden="true"></span><span class="type-rest" aria-hidden="true"></span>';
    el.children[1].textContent = text;
    typeObserver.observe(el);
  });
}

// Ponto ativo = seção que cruza o meio da tela.
const dots = document.querySelectorAll(".dots a");
if (dots.length && "IntersectionObserver" in window) {
  const byId = new Map([...dots].map((a) => [a.hash.slice(1), a]));
  const spy = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        dots.forEach((a) => a.removeAttribute("aria-current"));
        byId.get(entry.target.id)?.setAttribute("aria-current", "true");
      }
    },
    { rootMargin: "-50% 0px -50% 0px" }
  );
  byId.forEach((_, id) => spy.observe(document.getElementById(id)));
}

// Setup: "roda" o fastfetch quando a seção aparece. Digita o comando e imprime a saída
// linha por linha, com o logo desenhado de cima para baixo. As linhas ficam invisíveis
// (visibility), não removidas, então o layout não pula.
const printTerm = document.querySelector("[data-print]");

if (printTerm && !reduceMotion && "IntersectionObserver" in window) {
  const cmd = printTerm.querySelector("[data-print-cmd]");
  const command = cmd.textContent;
  const lines = [...printTerm.querySelectorAll("[data-print-line]")];
  const LINE_MS = 90;

  printTerm.style.setProperty("--print-ms", `${lines.length * LINE_MS}ms`);
  printTerm.classList.add("is-printing");
  cmd.textContent = "";

  const print = (n = 0) => {
    if (n === 0) printTerm.classList.add("is-drawing");
    lines[n].classList.add("is-shown");
    if (n + 1 < lines.length) setTimeout(() => print(n + 1), LINE_MS);
  };

  const type = (i = 1) => {
    cmd.textContent = command.slice(0, i);
    if (i < command.length) setTimeout(() => type(i + 1), 70);
    else setTimeout(print, 300);
  };

  const printObserver = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return;
      printObserver.disconnect();
      setTimeout(type, 400);
    },
    { threshold: 0.5 }
  );
  printObserver.observe(printTerm);
}

// Menu do celular (popover nativo): fecha ao escolher um link.
const menu = document.getElementById("menu");
// O painel abre logo abaixo do cabeçalho, seja qual for a altura dele.
menu?.addEventListener("beforetoggle", (event) => {
  if (event.newState === "open") menu.style.top = `${document.querySelector(".site-header").getBoundingClientRect().bottom}px`;
});
menu?.addEventListener("click", (event) => {
  if (event.target.closest("a") && menu.matches(":popover-open")) menu.hidePopover();
});

// Prévias dos projetos (só desktop): o iframe só recebe o endereço numa tela larga,
// para o celular não baixar os sites à toa.
if (matchMedia("(min-width: 761px)").matches) {
  document.querySelectorAll(".preview iframe[data-src]").forEach((frame) => { frame.src = frame.dataset.src; });
}

// Prévia expandida: abre o site numa janela sobre o portfolio; ao fechar, volta a about:blank (para de rodar).
const viewer = document.querySelector(".viewer");

if (viewer) {
  const frame = viewer.querySelector(".viewer__frame");
  const title = viewer.querySelector(".viewer__title");
  const url = viewer.querySelector(".viewer__url");

  document.addEventListener("click", (event) => {
    const trigger = event.target.closest("[data-preview]");
    if (!trigger) return;
    title.textContent = trigger.dataset.title;
    frame.title = `Prévia de ${trigger.dataset.title}`;
    url.href = trigger.dataset.preview;
    url.textContent = `${new URL(trigger.dataset.preview).host} ↗`;
    frame.src = trigger.dataset.preview;
    viewer.showModal();
  });

  viewer.addEventListener("close", () => frame.setAttribute("src", "about:blank"));
  viewer.addEventListener("click", (event) => {
    if (event.target === viewer) viewer.close();
  });
}

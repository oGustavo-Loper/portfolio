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

// Blocos aparecem uma vez ao entrar na tela (subindo e clareando), com um pequeno
// atraso entre vizinhos. Sem JS ou com movimento reduzido, tudo já aparece visível.
const revealTargets = document.querySelectorAll(
  ".fact, .section-head, .project, .about__text > *, .about__stack, #setup > *, .contact > *, .contact-card, " +
  ".case-hero > *, .before-after figure, .bench figure, .case-split > *, .part, .learned li"
);
if (revealTargets.length && !reduceMotion && "IntersectionObserver" in window) {
  const revealer = new IntersectionObserver(
    (entries) => entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-in");
      revealer.unobserve(entry.target);
    }),
    { rootMargin: "0px 0px -8% 0px" }
  );
  revealTargets.forEach((el) => {
    const siblings = [...el.parentElement.children].filter((s) => s.matches(".fact, .project, .contact-card, .before-after figure, .bench figure, .part"));
    const i = siblings.indexOf(el);
    if (i > 0) el.style.setProperty("--reveal-delay", `${(i % 4) * 80}ms`);
    el.classList.add("reveal");
    revealer.observe(el);
  });
}

// Carrossel de projetos: setas e estado (início/fim). A largura de um passo é um card + o espaço.
const track = document.getElementById("lista-projetos");
const carouselBtns = document.querySelectorAll(".carousel-btn");
const carouselStep = () => track.querySelector(".project").offsetWidth + parseFloat(getComputedStyle(track).columnGap || 0);
const carouselAt = () => ({
  start: track.scrollLeft <= 2,
  end: track.scrollLeft >= track.scrollWidth - track.clientWidth - 2,
  active: track.scrollWidth > track.clientWidth + 2,
});
// O card mais perto do centro da faixa ganha .is-focus (fica maior e aceso).
const updateCarousel = () => {
  const at = carouselAt();
  carouselBtns.forEach((b) => { b.disabled = b.dataset.dir === "-1" ? at.start : at.end; });
  const box = track.getBoundingClientRect();
  const middle = box.left + box.width / 2;
  const dist = (card) => { const r = card.getBoundingClientRect(); return Math.abs(r.left + r.width / 2 - middle); };
  const focus = [...track.querySelectorAll(".project")].sort((a, b) => dist(a) - dist(b)).slice(0, 1);
  track.querySelectorAll(".project").forEach((card) => card.classList.toggle("is-focus", focus.includes(card)));
};
if (track) {
  carouselBtns.forEach((b) => b.addEventListener("click", () => track.scrollBy({ left: carouselStep() * b.dataset.dir })));
  track.addEventListener("scroll", updateCarousel, { passive: true });
  addEventListener("resize", updateCarousel);
  updateCarousel();
}

// Telas grandes: cada giro da roda vai para a seção seguinte/anterior (como as páginas da Apple).
// Com o mouse sobre os cards de projetos, a roda passa os cards (veja abaixo).
// Os giros durante a animação (e a inércia do touchpad) são engolidos. Se a seção atual for mais
// alta que a tela, a roda rola normalmente até o fim dela antes de pular.
const screens = [...document.querySelectorAll("#site .screen")];
const pagedMedia = matchMedia("(min-width: 900px) and (min-height: 700px)");
if (screens.length) {
  let busyUntil = 0;
  let animating = false;
  const startAnimation = (target) => {
    animating = true;
    const done = () => { animating = false; busyUntil = performance.now() + 180; };
    target.addEventListener("scrollend", done, { once: true });
    setTimeout(() => animating && done(), 1200); // segurança, caso o scrollend não venha
  };

  addEventListener("wheel", (event) => {
    if (!pagedMedia.matches || event.ctrlKey || Math.abs(event.deltaY) < 4) return;
    if (event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return; // rolagem lateral: fica com o carrossel
    if (document.getElementById("site").hidden || document.querySelector("dialog[open], :popover-open")) return;

    const now = performance.now();
    if (animating || now < busyUntil) {
      event.preventDefault();
      if (!animating) busyUntil = now + 180; // inércia: espera a roda parar
      return;
    }

    const down = event.deltaY > 0;
    const header = document.querySelector(".site-header").offsetHeight;
    const current = screens.reduce((best, el) =>
      Math.abs(el.getBoundingClientRect().top - header) < Math.abs(best.getBoundingClientRect().top - header) ? el : best);


    // Mouse sobre os cards: a roda passa os cards. Nas pontas (primeiro card subindo,
    // último descendo) ela libera e troca de seção, para ninguém ficar preso no carrossel.
    if (track && event.target.closest?.("#lista-projetos")) {
      const at = carouselAt();
      if (at.active && (down ? !at.end : !at.start)) {
        event.preventDefault();
        startAnimation(track);
        track.scrollBy({ left: carouselStep() * (down ? 1 : -1) });
        return;
      }
    }

    const rect = current.getBoundingClientRect();
    if (down ? rect.bottom > innerHeight + 2 : rect.top < header - 2) return;

    const next = screens[screens.indexOf(current) + (down ? 1 : -1)];
    if (!next) return;
    event.preventDefault();
    startAnimation(window);
    next.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  }, { passive: false });
}

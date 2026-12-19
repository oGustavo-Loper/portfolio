const terminalOutput = document.getElementById("terminal-output");
const terminalForm = document.getElementById("terminal-form");
const commandInput = document.getElementById("command-input");
const quickActions = document.getElementById("quick-actions");
const workspace = document.getElementById("workspace");

const commandHistory = [];
let historyIndex = -1;
let renderSession = 0;
let printQueue = Promise.resolve();
let isCommandRunning = false;
let isTypingCommand = false;

const RESPONSE_DELAY_MS = 90;
const TYPE_DELAY_MS = 45;
const TYPE_END_PAUSE_MS = 120;
const LINK_TOKEN_PATTERN =
  /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|(?:https?:\/\/)?(?:www\.)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s<]*)?/gi;

let portfolioData = null;

const quickCommands = [
  { label: "help", command: "help" },
  { label: "sobre", command: "about" },
  { label: "skills", command: "skills" },
  { label: "projetos", command: "projetos" },
  { label: "linux", command: "linux" },
  { label: "contato", command: "contato" },
  { label: "clear", command: "clear" },
  { label: "portfolio", command: "portfolio" },
];

function normalizeCommand(value) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

function escapeHtml(text) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeExternalUrl(url) {
  const value = String(url).trim();
  if (!value) {
    return "";
  }

  if (/^https?:\/\//i.test(value)) {
    return value;
  }

  return `https://${value}`;
}

function buildLinkedValueHtml(rawValue, label = rawValue) {
  const resolved = normalizeExternalUrl(rawValue);
  const safeResolved = escapeHtml(resolved);
  const safeLabel = escapeHtml(label);

  return [
    "<span class='link-inline'>",
    `  <a class='terminal-link' href='${safeResolved}' target='_blank' rel='noopener noreferrer'>${safeLabel}</a>`,
    "</span>",
  ].join("");
}

function buildMailtoValueHtml(rawValue, label = rawValue) {
  const email = String(rawValue).trim();
  const safeEmail = escapeHtml(email);
  const safeLabel = escapeHtml(label);

  return [
    "<span class='link-inline'>",
    `  <a class='terminal-link' href='mailto:${safeEmail}'>${safeLabel}</a>`,
    "</span>",
  ].join("");
}

function isStandaloneUrl(value) {
  const source = String(value).trim();
  if (!source) {
    return false;
  }

  return /^(?:https?:\/\/)?(?:www\.)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/\S*)?$/i.test(source);
}

function isStandaloneEmail(value) {
  const source = String(value).trim();
  if (!source) {
    return false;
  }

  return /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(source);
}

function linkifyPlainTextLine(line) {
  const source = String(line);
  const matches = [...source.matchAll(LINK_TOKEN_PATTERN)];

  if (!matches.length) {
    return escapeHtml(source);
  }

  let cursor = 0;
  let html = "";
  let hasLinks = false;

  for (const match of matches) {
    const index = match.index ?? 0;
    const fullMatch = match[0];
    const cleanToken = fullMatch.replace(/[),.;!?]+$/g, "");
    const trailing = fullMatch.slice(cleanToken.length);
    const prevChar = index > 0 ? source[index - 1] : "";

    if (!cleanToken) {
      continue;
    }

    html += escapeHtml(source.slice(cursor, index));

    if (isStandaloneEmail(cleanToken)) {
      html += buildMailtoValueHtml(cleanToken);
      html += escapeHtml(trailing);
      cursor = index + fullMatch.length;
      hasLinks = true;
      continue;
    }

    // Nomes de tecnologia como Next.js e Node.js não são sites.
    if (/\.js$/i.test(cleanToken)) {
      html += escapeHtml(fullMatch);
      cursor = index + fullMatch.length;
      continue;
    }

    if (prevChar === "@") {
      html += escapeHtml(fullMatch);
      cursor = index + fullMatch.length;
      continue;
    }

    html += buildLinkedValueHtml(cleanToken);
    html += escapeHtml(trailing);
    cursor = index + fullMatch.length;
    hasLinks = true;
  }

  if (!hasLinks) {
    return escapeHtml(source);
  }

  html += escapeHtml(source.slice(cursor));
  return html;
}

function scrollOutputToBottom() {
  terminalOutput.scrollTop = terminalOutput.scrollHeight;
}

function keepPromptAtBottom() {
  if (terminalForm.parentElement === terminalOutput) {
    terminalOutput.appendChild(terminalForm);
  }
  scrollOutputToBottom();
}

function attachPrompt() {
  if (terminalForm.parentElement !== terminalOutput) {
    terminalOutput.appendChild(terminalForm);
  }
  keepPromptAtBottom();
}

function detachPrompt() {
  if (terminalForm.parentElement === terminalOutput) {
    terminalOutput.removeChild(terminalForm);
  }
}

function setQuickActionsDisabled(disabled) {
  quickActions.querySelectorAll("button").forEach((button) => {
    button.disabled = disabled;
  });
}

function syncTerminalInteractivity() {
  const isLocked = isCommandRunning || isTypingCommand;

  commandInput.readOnly = isTypingCommand;
  setQuickActionsDisabled(isLocked);

  if (isCommandRunning) {
    commandInput.blur();
    detachPrompt();
  } else {
    attachPrompt();
  }

  if (!isLocked) {
    commandInput.focus();
  }
}

function setTerminalBusy(isBusy) {
  isCommandRunning = isBusy;
  syncTerminalInteractivity();
}

function setTerminalTyping(isTyping) {
  isTypingCommand = isTyping;
  syncTerminalInteractivity();
}

function createLineNode(line) {
  const lineNode = document.createElement("p");
  lineNode.className = "line";

  if (line && typeof line === "object") {
    if (line.className) {
      lineNode.classList.add(...line.className.split(" ").filter(Boolean));
    }
    lineNode.innerHTML = line.html || "&nbsp;";
    return lineNode;
  }

  if (!line) {
    lineNode.innerHTML = "&nbsp;";
    return lineNode;
  }

  if (!line.includes("<")) {
    lineNode.innerHTML = linkifyPlainTextLine(line);
    return lineNode;
  }

  lineNode.innerHTML = line;
  return lineNode;
}

async function printEntry(command, lines, skipCommand = false, sessionToken = renderSession) {
  const entry = document.createElement("article");
  entry.className = "entry";

  if (!skipCommand) {
    const commandNode = document.createElement("p");
    commandNode.className = "command";
    commandNode.textContent = `gustavo@portfolio:~$ ${command}`;
    entry.appendChild(commandNode);
  }

  const responseNode = document.createElement("div");
  responseNode.className = "response";
  entry.appendChild(responseNode);

  if (terminalForm.parentElement === terminalOutput) {
    terminalOutput.insertBefore(entry, terminalForm);
  } else {
    terminalOutput.appendChild(entry);
  }

  scrollOutputToBottom();

  for (let index = 0; index < lines.length; index += 1) {
    if (sessionToken !== renderSession) {
      return;
    }

    responseNode.appendChild(createLineNode(lines[index]));
    scrollOutputToBottom();

    if (index < lines.length - 1) {
      await wait(RESPONSE_DELAY_MS);
    }
  }
}

function queueEntry(command, lines, skipCommand = false) {
  const normalizedLines = Array.isArray(lines) ? lines : String(lines).split("\n");
  const sessionToken = renderSession;

  printQueue = printQueue
    .then(() => {
      if (sessionToken !== renderSession) {
        return;
      }
      return printEntry(command, normalizedLines, skipCommand, sessionToken);
    })
    .catch(() => {
      // Keep the render queue alive even if one entry fails.
    });

  return printQueue;
}

function clearTerminal() {
  renderSession += 1;
  terminalOutput.innerHTML = "";
  commandInput.value = "";
  printQueue = Promise.resolve();
  if (!isCommandRunning) {
    attachPrompt();
  }
}

function printWelcome() {
  return queueEntry(
    "",
    [
      "Portfolio terminal online",
      "Digite <span class='warn'>help</span> para ver os comandos disponiveis.",
      "<span class='muted'>Dica: use os atalhos abaixo ou tente `linux`, `projetos` e `contato`.</span>",
    ],
    true
  );
}

function helpResponse() {
  return [
    "Comandos disponiveis:",
    "",
    "help / ajuda        -> mostra os comandos",
    "about               -> resumo sobre mim",
    "skills              -> habilidades tecnicas",
    "projetos            -> projetos com linguagem e stack",
    "linux               -> configuracao do meu Linux",
    "contato             -> links e contato",
    "clear               -> limpa o terminal",
    "portfolio / exit    -> volta para o portfolio visual",
  ];
}

function neofetchCardHtml() {
  const lines = [
    { key: "Nome", value: portfolioData.name },
    { key: "Idade", value: `${portfolioData.profile.age} anos` },
    { key: "Formado em", value: `${portfolioData.profile.formacao}` },
    { key: "Estudante de", value: `${portfolioData.profile.study}` },
    { key: "Role", value: portfolioData.role },
    { key: "Experiencia", value: portfolioData.experience.years },
    { key: "Foco", value: portfolioData.experience.focus },
    { key: "Interesses", value: portfolioData.interests.join(", ") },
    { key: "GitHub", value: portfolioData.contact.github },
    { key: "Local", value: portfolioData.profile.location },
  ];

  const rowsHtml = lines
    .map(
      (line) => {
        const valueHtml = isStandaloneUrl(line.value)
          ? buildLinkedValueHtml(line.value, line.value)
          : isStandaloneEmail(line.value)
            ? buildMailtoValueHtml(line.value, line.value)
            : escapeHtml(line.value);

        return `<span class='nf-row'><span class='nf-key'>${escapeHtml(
          line.key
        )}:</span><span class='nf-value'>${valueHtml}</span></span>`;
      }
    )
    .join("");

  return [
    "<span class='nf-card'>",
    "  <span class='nf-art-wrap'>",
    `    <img class='nf-art' src='${escapeHtml(portfolioData.profile.photo)}' alt='Foto de ${escapeHtml(
      portfolioData.name
    )}' />`,
    "  </span>",
    "  <span class='nf-meta'>",
    `    <span class='nf-handle'>${escapeHtml(portfolioData.profile.handle)}</span>`,
    "    <span class='nf-divider'></span>",
    `    ${rowsHtml}`,
    "  </span>",
    "</span>",
  ].join("");
}

function aboutResponse() {
  return [
    { className: "neofetch-line", html: neofetchCardHtml() },
    "",
    `<span class='warn'>${escapeHtml(portfolioData.tagline)}</span>`,
    portfolioData.bio,
    "",
  ];
}

function skillsResponse() {
  const lines = ["Habilidades:", ""];
  portfolioData.skills.forEach((skill) => lines.push(`- ${skill.name} (${skill.area})`));
  return lines;
}

function projectsResponse() {
  const lines = ["Projetos:", ""];

  portfolioData.projects.forEach((project, index) => {
    lines.push(`${index + 1}. ${project.name}`);
    lines.push(`   Descricao: ${project.desc}`);
    lines.push(`   Linguagem principal: ${project.language}`);
    lines.push(`   Stack: ${project.stack}`);
    if (project.highlights) lines.push(`   Destaques: ${project.highlights.join(", ")}`);
    if (project.site) lines.push(`   Site: ${project.site}`);
    if (project.siteNote) lines.push(`   Site: ${project.siteNote}`);
    if (project.repo) lines.push(`   Repo: ${project.repo}`);
    if (project.photos) {
      const photoLinks = Object.entries(project.photos)
        .map(([label, src]) => `<a class='terminal-link' href='./${escapeHtml(src)}' target='_blank' rel='noopener'>${escapeHtml(label)}</a>`)
        .join(" · ");
      lines.push({ html: `   Fotos e vídeo: <span class='link-inline'>${photoLinks}</span>` });
    }
    if (project.page) {
      lines.push({ html: `   Detalhes: <span class='link-inline'><a class='terminal-link' href='./${escapeHtml(project.page)}'>${escapeHtml(project.page)}</a></span>` });
    }
    if (project.year) lines.push(`   Ano: ${project.year}`);
    lines.push(`   Status: ${project.status}`);
    lines.push("");
  });

  return lines;
}

function linuxResponse() {
  return [
    "Linux setup:",
    "",
    `Distro: ${portfolioData.linux.distro}`,
    `Kernel: ${portfolioData.linux.kernel}`,
    `Shell: ${portfolioData.linux.shell}`,
    `Terminal: ${portfolioData.linux.terminal}`,
    `WM/DE: ${portfolioData.linux.wm}`,
    `Editor: ${portfolioData.linux.editor}`,
    `Idioma: ${portfolioData.profile.language}`,
    `Nix Config flake: ${portfolioData.linux.dotfiles}`,
  ];
}

function contactResponse() {
  return [
    "",
    `Email: ${portfolioData.contact.email}`,
    `LinkedIn: ${portfolioData.contact.linkedin}`,
    `GitHub: ${portfolioData.contact.github}`,
    `WhatsApp: ${portfolioData.contact.whatsapp} (${portfolioData.contact.whatsappLink})`,
    `Local: ${portfolioData.contact.location}`,
  ];
}

function runCommand(rawCommand) {
  const command = normalizeCommand(rawCommand);

  if (!command) {
    return { type: "noop" };
  }

  if (["help", "ajuda", "comandos"].includes(command)) {
    return { type: "response", lines: helpResponse() };
  }

  if (["sobre", "sobre eu", "about", "quem sou eu"].includes(command)) {
    return { type: "response", lines: aboutResponse() };
  }

  if (["skills", "habilidades", "stack"].includes(command)) {
    return { type: "response", lines: skillsResponse() };
  }

  if (["projetos", "projects", "trabalhos"].includes(command)) {
    return { type: "response", lines: projectsResponse() };
  }

  if (["linux", "config linux", "setup", "neofetch", "fastfetch"].includes(command)) {
    return { type: "response", lines: linuxResponse() };
  }

  if (["contato", "contact", "social"].includes(command)) {
    return { type: "response", lines: contactResponse() };
  }

  if (["portfolio", "exit", "sair", "gui", "site"].includes(command)) {
    return { type: "exit", lines: ["Desligando o terminal... abrindo o portfolio."] };
  }

  if (["clear", "limpar", "cls"].includes(command)) {
    return { type: "clear" };
  }

  return {
    type: "response",
    lines: [
      `<span class="danger">Comando nao encontrado:</span> ${escapeHtml(command)}`,
      "Digite <span class='warn'>help</span> para listar os comandos.",
    ],
  };
}

function processCommand(command, trackHistory = true) {
  if (trackHistory) {
    commandHistory.push(command);
    historyIndex = commandHistory.length;
  }

  const result = runCommand(command);

  if (result.type === "noop") {
    return;
  }

  if (result.type === "clear") {
    clearTerminal();
    return;
  }

  setTerminalBusy(true);
  queueEntry(command, result.lines).finally(() => {
    setTerminalBusy(false);
    if (result.type === "exit") window.crtSwitch(false);
  });
}

function executeCommand(rawCommand, trackHistory = true) {
  if (isCommandRunning || isTypingCommand) {
    return;
  }

  const typedCommand = rawCommand.trim();
  if (!typedCommand) {
    return;
  }

  processCommand(typedCommand, trackHistory);
}

async function typeAndRunCommand(command) {
  const normalized = command.trim();
  if (!normalized || isCommandRunning || isTypingCommand) {
    return;
  }

  setTerminalTyping(true);
  attachPrompt();
  commandInput.value = "";
  commandInput.focus();

  for (let index = 0; index < normalized.length; index += 1) {
    if (!isTypingCommand || isCommandRunning) {
      return;
    }

    commandInput.value += normalized[index];
    keepPromptAtBottom();
    await wait(TYPE_DELAY_MS);
  }

  await wait(TYPE_END_PAUSE_MS);
  setTerminalTyping(false);
  processCommand(normalized, false);
  commandInput.value = "";
}

function buildQuickActions() {
  quickCommands.forEach((item) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "quick-btn";
    button.dataset.command = item.command;
    button.textContent = item.label;
    quickActions.appendChild(button);
  });
}

terminalForm.addEventListener("submit", (event) => {
  event.preventDefault();
  executeCommand(commandInput.value);
  commandInput.value = "";
});

quickActions.addEventListener("click", (event) => {
  const trigger = event.target.closest("button[data-command]");
  if (!trigger || isCommandRunning || isTypingCommand) {
    return;
  }

  typeAndRunCommand(trigger.dataset.command);
});

commandInput.addEventListener("keydown", (event) => {
  if (isCommandRunning || isTypingCommand) {
    return;
  }

  if (event.key === "ArrowUp") {
    event.preventDefault();

    if (historyIndex > 0) {
      historyIndex -= 1;
      commandInput.value = commandHistory[historyIndex];
    }
    return;
  }

  if (event.key === "ArrowDown") {
    event.preventDefault();

    if (historyIndex < commandHistory.length - 1) {
      historyIndex += 1;
      commandInput.value = commandHistory[historyIndex];
    } else {
      historyIndex = commandHistory.length;
      commandInput.value = "";
    }
  }
});

document.addEventListener("click", () => {
  if (!isCommandRunning && !isTypingCommand) {
    commandInput.focus();
  }
});

terminalOutput.addEventListener("click", (event) => {
  const trigger = event.target.closest(".side-open-link");
  if (!trigger) {
    return;
  }

  event.preventDefault();
  event.stopPropagation();
});


async function init() {
  try {
    portfolioData = await fetch("./data.json").then((r) => r.json());
  } catch {
    portfolioData = {};
    queueEntry("", ["Erro ao carregar dados do portfolio."], true);
    return;
  }
  buildQuickActions();
  setTerminalBusy(true);
  printWelcome().finally(() => {
    setTerminalBusy(false);
  });
}

init();

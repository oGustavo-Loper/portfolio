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

const portfolioData = {
  name: "Gustavo Loper",
  role: "Desenvolvedor Front-end",
  profile: {
    photo: "./assets/GustavoLoper.png",
    age: "25",
    location: "Brasil",
    focus: "Front-end / Linux / Performance",
    handle: "gustavo@portfolio",
    host: "NixOS Workstation",
    language: "PT-BR",
    studeny: "Engenharia de Computação 9/10",
    formacao: "Analise e Desenvolvimento de Sistemas"
  },
  summary:
    "Construo produtos web com foco em performance, UX e codigo limpo. Gosto de transformar ideias em interfaces e APIs escalaveis.",
  skills: [
    "JavaScript / TypeScript",
    "React / Next.js",
    "Node.js / APIs REST",
    "PostgreSQL / Prisma",
    "Testes automatizados",
    "CI/CD e deploy cloud",
  ],
  projects: [
    {
      name: "Terminal Portfolio",
      desc: "Portfolio interativo em formato de terminal Linux.",
      language: "JavaScript",
      stack: "HTML, CSS, JavaScript",
      repo: "github.com/oGustavo-Loper/portfolio",
      status: "Ativo",
    },
    {
      name: "SaaS Dashboard",
      desc: "Painel com metricas em tempo real e controle de acesso.",
      language: "TypeScript",
      stack: "Next.js, Node.js, PostgreSQL",
      repo: "github.com/seu-usuario/saas-dashboard",
      status: "Em evolucao",
    },
    {
      name: "API de Catalogo",
      desc: "API para catalogo de produtos com cache e busca full-text.",
      language: "JavaScript",
      stack: "Node.js, Express, Redis, PostgreSQL",
      repo: "github.com/seu-usuario/api-catalogo",
      status: "Concluido",
    },
  ],
  linux: {
    distro: "NixOS 25.05 (Warbler)",
    kernel: "Linux 6.12.40",
    shell: "bash",
    terminal: "rio",
    wm: "GNOME",
    editor: "nano",
    dotfiles: "github.com/oGustavo-Loper/nix-config",
  },
  contact: {
    email: "theloper7@gmail.com",
    linkedin: "linkedin.com/in/gustavo-loper",
    github: "github.com/oGustavo-Loper",
    location: "Brasil",
  },
};

const quickCommands = [
  { label: "help", command: "help" },
  { label: "sobre", command: "sobre eu" },
  { label: "skills", command: "skills" },
  { label: "projetos", command: "projetos" },
  { label: "linux", command: "linux" },
  { label: "contato", command: "contato" },
  { label: "clear", command: "clear" },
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
    "sobre eu            -> resumo sobre mim",
    "skills              -> habilidades tecnicas",
    "projetos            -> projetos com linguagem e stack",
    "linux               -> configuracao do meu Linux",
    "contato             -> links e contato",
    "clear               -> limpa o terminal",
  ];
}

function neofetchCardHtml() {
  const lines = [
    { key: "Nome", value: portfolioData.name },
    { key: "Idade", value: `${portfolioData.profile.age} anos` },
    { key: "Formado em", value: `${portfolioData.profile.formacao}` },    
    { key: "Estudante de", value: `${portfolioData.profile.studeny}` },
    { key: "OS", value: portfolioData.linux.distro },
    { key: "Host", value: portfolioData.profile.host },
    { key: "Kernel", value: portfolioData.linux.kernel },
    { key: "Shell", value: portfolioData.linux.shell },
    { key: "Terminal", value: portfolioData.linux.terminal },
    { key: "WM/DE", value: portfolioData.linux.wm },
    { key: "Editor", value: portfolioData.linux.editor },
    { key: "Role", value: portfolioData.role },
    { key: "Foco", value: portfolioData.profile.focus },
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
    "    <span class='nf-palette'>",
    "      <span class='nf-color c1'></span>",
    "      <span class='nf-color c2'></span>",
    "      <span class='nf-color c3'></span>",
    "      <span class='nf-color c4'></span>",
    "      <span class='nf-color c5'></span>",
    "      <span class='nf-color c6'></span>",
    "      <span class='nf-color c7'></span>",
    "      <span class='nf-color c8'></span>",
    "    </span>",
    "  </span>",
    "</span>",
  ].join("");
}

function aboutResponse() {
  return [{ className: "neofetch-line", html: neofetchCardHtml() }, ""];
}

function skillsResponse() {
  const lines = ["Habilidades:", ""];
  portfolioData.skills.forEach((skill) => lines.push(`- ${skill}`));
  return lines;
}

function projectsResponse() {
  const lines = ["Projetos:", ""];

  portfolioData.projects.forEach((project, index) => {
    lines.push(`${index + 1}. ${project.name}`);
    lines.push(`   Descricao: ${project.desc}`);
    lines.push(`   Linguagem principal: ${project.language}`);
    lines.push(`   Stack: ${project.stack}`);
    lines.push(`   Repo: ${project.repo}`);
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
    `Nix Config flake: ${portfolioData.linux.dotfiles}`,
  ];
}

function contactResponse() {
  return [
    "",
    `Email: ${portfolioData.contact.email}`,
    `LinkedIn: ${portfolioData.contact.linkedin}`,
    `GitHub: ${portfolioData.contact.github}`,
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

  if (["linux", "config linux", "setup", "neofetch"].includes(command)) {
    return { type: "response", lines: linuxResponse() };
  }

  if (["contato", "contact", "social"].includes(command)) {
    return { type: "response", lines: contactResponse() };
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


buildQuickActions();
setTerminalBusy(true);
printWelcome().finally(() => {
  setTerminalBusy(false);
});

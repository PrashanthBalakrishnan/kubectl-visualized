import { callFor } from "./calls.js";
import { categories, commands, commandById, matchCommand } from "./commands.js";
import { drawLinks, renderDiagram } from "./diagram.js";
import { baseScene } from "./scene.js";

const app = document.querySelector("#app");

const state = {
  query: "",
  category: "all",
  commandId: null,
  step: 0,
  playing: false,
  timer: null,
  history: [
    { kind: "muted", text: "Welcome. Type a kubectl command, or pick one below." },
    { kind: "muted", text: "Try: kubectl apply -f web-deploy.yaml" },
  ],
  revealStage: false,
};

function escapeHtml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function filteredCommands() {
  const query = state.query.trim().toLowerCase();
  return commands.filter((command) => {
    const inCategory = state.category === "all" || command.category === state.category;
    if (!inCategory) return false;
    if (!query) return true;
    const haystack = `${command.name} ${command.summary} ${command.example} ${command.syntax}`.toLowerCase();
    return haystack.includes(query);
  });
}

function currentCommand() {
  return commandById(state.commandId);
}

function stopTimer() {
  if (state.timer) {
    clearInterval(state.timer);
    state.timer = null;
  }
  state.playing = false;
}

function showStep(index, { play = false } = {}) {
  const command = currentCommand();
  if (!command) return;
  state.step = Math.max(0, Math.min(index, command.steps.length - 1));
  if (state.step === command.steps.length - 1) {
    stopTimer();
    const already = state.history.some((line) => line.forCommand === command.id && line.kind === "ok");
    if (!already) {
      for (const line of command.output) {
        state.history.push({ kind: "ok", text: line, forCommand: command.id });
      }
    }
  }
  render();
  if (play && state.step < command.steps.length - 1) startPlayback();
}

function startPlayback() {
  const command = currentCommand();
  if (!command) return;
  stopTimer();
  state.playing = true;
  state.timer = setInterval(() => {
    if (state.step >= command.steps.length - 1) {
      stopTimer();
      render();
      return;
    }
    showStep(state.step + 1);
    if (state.step >= command.steps.length - 1) stopTimer();
    else state.playing = true;
    updateControls();
  }, 3600);
  updateControls();
}

function selectCommand(command, { typed } = {}) {
  stopTimer();
  state.commandId = command.id;
  state.step = 0;
  state.history = state.history.filter((line) => line.kind === "muted" || line.prompt);
  state.history.push({ kind: "prompt", text: typed || command.example, prompt: true });
  state.history.push({ kind: "muted", text: command.summary });
  location.hash = `#/command/${command.id}`;
  state.revealStage = true;
  render();
  startPlayback();
}

function runInput(raw) {
  const text = raw.trim();
  if (!text) return;
  if (text === "help" || text === "kubectl" || text === "kubectl help") {
    state.history.push({ kind: "prompt", text, prompt: true });
    state.history.push({ kind: "muted", text: "Pick a command from the list, or type one such as kubectl scale deployment/web --replicas=5" });
    render();
    return;
  }
  if (text === "clear") {
    state.history = [];
    render();
    return;
  }
  const command = matchCommand(text);
  if (!command) {
    state.history.push({ kind: "prompt", text, prompt: true });
    state.history.push({ kind: "err", text: "I do not have a visual for that yet. Try kubectl get pods or kubectl apply." });
    render();
    return;
  }
  selectCommand(command, { typed: text });
}

function updateControls() {
  const play = app.querySelector("[data-action=play]");
  if (!play) return;
  play.textContent = state.playing ? "Pause" : "Play";
}

function renderDiagramPanel() {
  const command = currentCommand();
  const wrap = app.querySelector(".diagram-wrap");
  if (!command || !wrap) return;
  const scene = command.steps[state.step].scene;
  renderDiagram(wrap, scene);
  requestAnimationFrame(() => drawLinks(wrap, scene, callFor(command.id, state.step)));
}

function renderCall(call) {
  if (!call) return "";
  const kind = call.kind === "reply" ? "Reply" : call.kind === "local" ? "On this machine" : "Request";
  return `
    <section class="call-card" aria-live="polite">
      <div class="call-head">
        <span class="call-kind ${escapeHtml(call.kind)}">${kind}</span>
        <strong>${escapeHtml(call.title)}</strong>
      </div>
      <p class="call-route">${escapeHtml(call.from)} <span aria-hidden="true">→</span> ${escapeHtml(call.to)}</p>
      <div class="call-grid">
        <div class="call-pane">
          <h3>What is sent</h3>
          <p class="call-method">${escapeHtml(call.request.method)} <span>${escapeHtml(call.request.path)}</span></p>
          <pre>${escapeHtml(call.request.body)}</pre>
        </div>
        <div class="call-pane reply">
          <h3>What comes back</h3>
          <p class="call-method">${escapeHtml(call.response.method)} <span>${escapeHtml(call.response.path)}</span></p>
          <pre>${escapeHtml(call.response.body)}</pre>
        </div>
      </div>
      <p class="learned">${escapeHtml(call.learned)}</p>
    </section>
  `;
}

function render() {
  const command = currentCommand();
  const list = filteredCommands();
  const step = command ? command.steps[state.step] : null;
  const call = command ? callFor(command.id, state.step) : null;
  const finished = Boolean(command && state.step === command.steps.length - 1);
  const scrollY = window.scrollY;
  const typed = app.querySelector("#term-input")?.value ?? "";

  app.innerHTML = `
    <div class="shell">
      <header class="topbar">
        <div class="brand">
          <h1>Kubernetes Commands, Visualized</h1>
          <p>A calm guide to kubectl. Type a command and watch the API server, controllers, scheduler, kubelets, and Pods do the work.</p>
        </div>
        <div class="credit">From @PrashanthOps</div>
      </header>

      <section class="terminal" aria-label="Practice terminal">
        <div class="terminal-bar"><span class="dot"></span><span class="dot"></span><span class="dot"></span> practice cluster · nothing here touches a real cluster</div>
        <div class="terminal-body">
          ${state.history
            .slice(-8)
            .map((line) =>
              line.prompt
                ? `<div class="term-line"><span class="prompt">visitor@learn:~$</span> ${escapeHtml(line.text)}</div>`
                : `<div class="term-line ${line.kind}">${escapeHtml(line.text)}</div>`,
            )
            .join("")}
          <form class="term-form" id="term-form">
            <label class="prompt" for="term-input">visitor@learn:~$</label>
            <input id="term-input" name="command" autocomplete="off" spellcheck="false" placeholder="kubectl get pods" />
          </form>
        </div>
        <div class="chips">
          ${["kubectl get pods", "kubectl apply -f web-deploy.yaml", "kubectl scale deployment/web --replicas=5", "kubectl drain node-a --ignore-daemonsets", "kubectl logs web-2k4m"]
            .map((item) => `<button class="chip" type="button" data-run="${escapeHtml(item)}">${escapeHtml(item)}</button>`)
            .join("")}
        </div>
      </section>

      <main class="layout" id="main">
        <aside class="panel sidebar">
          <input class="search" id="search" type="search" placeholder="Search commands" value="${escapeHtml(state.query)}" />
          <div class="cats">
            ${categories
              .map(
                (category) =>
                  `<button class="cat${state.category === category.id ? " is-on" : ""}" type="button" data-cat="${category.id}">${category.label}</button>`,
              )
              .join("")}
          </div>
          <p class="count">${list.length} command${list.length === 1 ? "" : "s"}</p>
          <div class="cmd-list">
            ${
              list.length
                ? list
                    .map(
                      (item) => `
                        <button class="cmd${command?.id === item.id ? " is-on" : ""}" type="button" data-id="${item.id}">
                          <strong>${escapeHtml(item.name)}</strong>
                          <span>${escapeHtml(item.summary)}</span>
                        </button>`,
                    )
                    .join("")
                : `<p class="empty">No commands match that search.</p>`
            }
          </div>
        </aside>

        <section class="panel stage">
          ${
            command
              ? `
            <p class="kicker">${escapeHtml(categories.find((item) => item.id === command.category)?.label ?? "")}</p>
            <h2>${escapeHtml(command.syntax)}</h2>
            <p class="summary">${escapeHtml(command.summary)}</p>
            <div class="meta-grid">
              <div class="meta">
                <h3>Example</h3>
                <div class="example">${escapeHtml(command.example)}</div>
              </div>
              <div class="meta">
                <h3>Key flags</h3>
                <ul class="flags">
                  ${command.flags.map((flag) => `<li><b>${escapeHtml(flag.flag)}</b> ${escapeHtml(flag.text)}</li>`).join("")}
                </ul>
              </div>
            </div>
            <div class="lesson-bar">
              <p class="caption">${escapeHtml(step.caption)}</p>
              <div class="controls">
                <button class="playbtn primary" type="button" data-action="play">${state.playing ? "Pause" : "Play"}</button>
                <button class="playbtn" type="button" data-action="replay">Replay</button>
                <button class="playbtn" type="button" data-action="step">Step forward</button>
                <span class="step-label">Step ${state.step + 1} of ${command.steps.length}</span>
              </div>
            </div>
            ${renderCall(call)}
            ${
              finished
                ? `<div class="result"><h3>What the terminal gets back</h3><pre>${escapeHtml(command.output.join("\n"))}</pre></div>`
                : `<p class="result-wait">The terminal reply appears here when the last step finishes.</p>`
            }
            <div class="diagram-wrap" aria-live="polite"></div>
          `
              : `
            <p class="kicker">Start here</p>
            <h2>See what kubectl actually does</h2>
            <p class="home-note">Kubernetes is a team of parts. kubectl talks to the API server. etcd stores the desired state. Controllers and the scheduler make that state real. Kubelets start containers on worker nodes. This practice cluster already has the web app running. Commands such as apply start from an empty cluster so you can watch each request go out and each reply come back.</p>
            <div class="diagram-wrap"></div>
          `
          }
        </section>
      </main>
    </div>
  `;

  const wrap = app.querySelector(".diagram-wrap");
  if (command) renderDiagramPanel();
  else if (wrap) {
    renderDiagram(wrap, baseScene());
  }

  const input = app.querySelector("#term-input");
  if (input && typed) input.value = typed;
  if (state.revealStage) {
    state.revealStage = false;
    app.querySelector(".lesson-bar")?.scrollIntoView({ block: "start" });
  } else {
    window.scrollTo(0, scrollY);
  }

  app.querySelector("#term-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const value = input.value;
    input.value = "";
    runInput(value);
  });

  app.querySelector("#search")?.addEventListener("input", (event) => {
    state.query = event.target.value;
    const cursor = event.target.selectionStart;
    render();
    const search = app.querySelector("#search");
    search.focus();
    search.setSelectionRange(cursor, cursor);
  });

  app.querySelectorAll("[data-cat]").forEach((button) => {
    button.addEventListener("click", () => {
      state.category = button.dataset.cat;
      render();
    });
  });

  app.querySelectorAll(".cmd").forEach((button) => {
    button.addEventListener("click", () => {
      const next = commandById(button.dataset.id);
      if (next) selectCommand(next);
    });
  });

  app.querySelectorAll("[data-run]").forEach((button) => {
    button.addEventListener("click", () => runInput(button.dataset.run));
  });

  app.querySelector("[data-action=play]")?.addEventListener("click", () => {
    if (!command) return;
    if (state.playing) {
      stopTimer();
      render();
      return;
    }
    if (state.step >= command.steps.length - 1) showStep(0, { play: true });
    else startPlayback();
  });

  app.querySelector("[data-action=replay]")?.addEventListener("click", () => {
    if (!command) return;
    state.history = state.history.filter((line) => line.forCommand !== command.id);
    showStep(0, { play: true });
  });

  app.querySelector("[data-action=step]")?.addEventListener("click", () => {
    if (!command) return;
    stopTimer();
    if (state.step >= command.steps.length - 1) showStep(0);
    else showStep(state.step + 1);
  });
}

function readHash() {
  const match = location.hash.match(/^#\/command\/([a-z0-9-]+)$/);
  if (!match) return;
  const command = commandById(match[1]);
  if (command && command.id !== state.commandId) selectCommand(command);
}

window.addEventListener("hashchange", readHash);
window.addEventListener("resize", () => {
  const command = currentCommand();
  const wrap = app.querySelector(".diagram-wrap");
  if (command && wrap) drawLinks(wrap, command.steps[state.step].scene, callFor(command.id, state.step));
});

render();
readHash();

import { callFor } from "./calls.js";
import { categories, commands, commandById, matchCommand } from "./commands.js";
import { renderSequence } from "./sequence.js";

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
  intro: false,
  phase: "request",
};

const REQUEST_MS = 2200;
const REPLY_MS = 2400;
const THEME_KEY = "kubectl-theme";

function currentTheme() {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function themeToggleCopy(theme) {
  return theme === "dark"
    ? { icon: sunIcon(), label: "Switch to light mode" }
    : { icon: moonIcon(), label: "Switch to dark mode" };
}

function moonIcon() {
  return `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 14.2A8.2 8.2 0 0 1 9.8 3.5 8.5 8.5 0 1 0 20.5 14.2z"/></svg>`;
}

function sunIcon() {
  return `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6"/></svg>`;
}

function applyTheme(theme, { persist = false } = {}) {
  const next = theme === "dark" ? "dark" : "light";
  document.documentElement.dataset.theme = next;
  document.documentElement.style.colorScheme = next;
  if (persist) localStorage.setItem(THEME_KEY, next);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = next === "dark" ? "#121a24" : "#f4f7f8";
  const button = app.querySelector("[data-theme-toggle]");
  if (button) {
    const copy = themeToggleCopy(next);
    button.innerHTML = copy.icon;
    button.setAttribute("aria-label", copy.label);
    button.setAttribute("aria-pressed", next === "dark" ? "true" : "false");
  }
  mountSequence();
}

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

function revealSelectedCommand() {
  const selected = app.querySelector(".cmd.is-on");
  if (!selected) return;
  const list = app.querySelector(".cmd-list");
  const sidebar = app.querySelector(".sidebar");
  const scroller = list && list.scrollHeight > list.clientHeight + 1 ? list : sidebar;
  if (!scroller) return;
  const box = selected.getBoundingClientRect();
  const frame = scroller.getBoundingClientRect();
  if (box.top < frame.top) scroller.scrollTop -= frame.top - box.top + 6;
  else if (box.bottom > frame.bottom) scroller.scrollTop += box.bottom - frame.bottom + 6;
}

function stopTimer() {
  if (state.timer) {
    clearTimeout(state.timer);
    state.timer = null;
  }
  state.playing = false;
}

function revealOutput(command) {
  const already = state.history.some((line) => line.forCommand === command.id && line.kind === "ok");
  if (already) return;
  for (const line of command.output) {
    state.history.push({ kind: "ok", text: line, forCommand: command.id });
  }
}

function showStep(index, { play = false, phase = "request" } = {}) {
  const command = currentCommand();
  if (!command) return;
  state.intro = false;
  state.phase = phase;
  state.step = Math.max(0, Math.min(index, command.steps.length - 1));
  if (app.querySelector(".player")) paintStep();
  else render();
  if (play) startPlayback();
}

function startPlayback() {
  const command = currentCommand();
  if (!command) return;
  if (state.timer) clearTimeout(state.timer);
  state.playing = true;
  state.timer = setTimeout(advancePlayback, state.phase === "reply" ? REPLY_MS : REQUEST_MS);
  updateControls();
  paintStep();
}

function advancePlayback() {
  const command = currentCommand();
  if (!command || !state.playing) return;
  if (state.phase === "request") {
    state.phase = "reply";
    paintStep();
    state.timer = setTimeout(advancePlayback, REPLY_MS);
    return;
  }
  if (state.step >= command.steps.length - 1) {
    stopTimer();
    paintStep();
    return;
  }
  state.phase = "request";
  state.step += 1;
  state.playing = true;
  paintStep();
  state.timer = setTimeout(advancePlayback, REQUEST_MS);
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
  state.intro = true;
  state.phase = "request";
  render();
  window.setTimeout(() => {
    if (state.commandId !== command.id || !state.intro) return;
    state.intro = false;
    state.phase = "request";
    paintStep();
    startPlayback();
  }, 1600);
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
  play.textContent = state.intro || state.playing ? "Pause" : "Play";
}

function mountSequence() {
  const host = app.querySelector(".sequence-stage");
  if (!host) return;
  const command = currentCommand();
  if (command) renderSequence(host, command, { step: state.step, phase: state.phase, intro: state.intro });
  else renderSequence(host, commandById("apply"), { complete: true });
}

function paintStep() {
  const command = currentCommand();
  if (!command) return;
  const step = command.steps[state.step];
  const call = callFor(command.id, state.step);
  const last = state.step === command.steps.length - 1;
  const finished = last && state.phase === "reply";
  if (finished) revealOutput(command);
  const caption = app.querySelector(".caption");
  const stepLabel = app.querySelector(".step-label");
  const phaseLabel = app.querySelector(".phase-label");
  const play = app.querySelector("[data-action=play]");
  const callHost = app.querySelector(".call-host");
  const resultHost = app.querySelector(".result-host");
  const intro = app.querySelector(".intro-card");
  const lower = app.querySelector(".lower-line");
  const banner = app.querySelector(".scene-banner");
  if (caption) caption.textContent = step.caption;
  if (stepLabel) stepLabel.textContent = `Step ${state.step + 1} of ${command.steps.length}`;
  const showingReply = state.phase === "reply" || call?.kind === "reply";
  if (phaseLabel) {
    phaseLabel.textContent = state.intro ? "Starting" : showingReply ? "Reply coming back" : "Request going out";
  }
  if (play) play.textContent = state.intro || state.playing ? "Pause" : "Play";
  if (callHost) callHost.innerHTML = renderCall(call, showingReply ? "reply" : state.phase);
  if (lower && call) lower.textContent = beatLine(call, showingReply ? "reply" : state.phase);
  if (banner) banner.textContent = step.scene.banner || "";
  if (intro) intro.hidden = !state.intro;
  app.querySelector(".player")?.classList.toggle("is-reply", showingReply);
  app.querySelector(".player")?.classList.toggle("is-playing", state.playing);
  if (resultHost) {
    resultHost.innerHTML = finished
      ? `<div class="result"><h3>What the terminal gets back</h3><pre>${escapeHtml(command.output.join("\n"))}</pre></div>`
      : `<p class="result-wait">The terminal reply appears here when the last step finishes.</p>`;
  }
  app.querySelectorAll(".beat").forEach((beat, index) => {
    beat.classList.toggle("is-on", index === state.step);
    beat.classList.toggle("is-done", index < state.step);
    beat.style.setProperty("--fill", index < state.step ? "100%" : index === state.step ? (state.phase === "reply" ? "100%" : "48%") : "0%");
  });
  mountSequence();
  if (finished) {
    const body = app.querySelector(".terminal-body");
    if (body && command.output[0] && !body.textContent.includes(command.output[0])) render();
  }
}

function beatLine(call, phase) {
  if (!call) return "";
  const reply = phase === "reply" || call.kind === "reply";
  if (!reply) return `${call.from} → ${call.to} · ${call.request.method} ${call.request.path}`;
  if (call.kind === "reply") return `${call.from} → ${call.to} · ${call.response.method} ${call.response.path}`;
  return `${call.to} → ${call.from} · ${call.response.method} ${call.response.path}`;
}

function renderCall(call, phase = "request") {
  if (!call) return "";
  const kind = phase === "reply" || call.kind === "reply" ? "Reply" : call.kind === "local" ? "On this machine" : "Request";
  const sending = phase !== "reply";
  return `
    <section class="call-card" aria-live="polite">
      <div class="call-head">
        <span class="call-kind ${escapeHtml(phase === "reply" || call.kind === "reply" ? "reply" : call.kind)}">${kind}</span>
        <strong>${escapeHtml(call.title)}</strong>
      </div>
      <p class="call-route">${escapeHtml(call.from)} <span aria-hidden="true">→</span> ${escapeHtml(call.to)}</p>
      <div class="call-grid">
        <div class="call-pane${sending ? " is-live" : ""}">
          <h3>What is sent</h3>
          <p class="call-method">${escapeHtml(call.request.method)} <span>${escapeHtml(call.request.path)}</span></p>
          <pre>${escapeHtml(call.request.body)}</pre>
        </div>
        <div class="call-pane reply${sending ? "" : " is-live"}">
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
  const showingReply = state.phase === "reply" || call?.kind === "reply";
  const finished = Boolean(command && state.step === command.steps.length - 1 && state.phase === "reply" && !state.intro);
  const scrollY = window.scrollY;
  const typed = app.querySelector("#term-input")?.value ?? "";

  app.innerHTML = `
    <div class="shell">
      <header class="topbar">
        <div class="brand">
          <h1>Kubernetes Commands, Visualized</h1>
          <p>A calm guide to kubectl. Type a command and watch the API server, controllers, scheduler, kubelets, and Pods do the work.</p>
        </div>
        <div class="top-actions">
          <button class="theme-toggle" type="button" data-theme-toggle aria-pressed="${currentTheme() === "dark" ? "true" : "false"}" aria-label="${themeToggleCopy(currentTheme()).label}">${themeToggleCopy(currentTheme()).icon}</button>
          <div class="credit">From @PrashanthOps</div>
        </div>
      </header>

      <section class="terminal" aria-label="Practice commands">
        <div class="terminal-bar">Practice commands. This page does not touch a real cluster.</div>
        <div class="terminal-body">
          ${state.history
            .slice(-8)
            .map((line) =>
              line.prompt
                ? `<div class="term-line"><span class="prompt">Try</span> ${escapeHtml(line.text)}</div>`
                : `<div class="term-line ${line.kind}">${escapeHtml(line.text)}</div>`,
            )
            .join("")}
          <form class="term-form" id="term-form">
            <label class="prompt" for="term-input">Try</label>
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
            <h2 class="syntax">${escapeHtml(command.syntax)}</h2>
            <p class="summary">${escapeHtml(command.summary)}</p>
            <div class="player${state.playing ? " is-playing" : ""}${showingReply ? " is-reply" : ""}">
              <div class="sequence-stage" aria-label="Command sequence"></div>
              <div class="intro-card"${state.intro ? "" : " hidden"}>
                <p class="kicker">Now playing</p>
                <strong>${escapeHtml(command.example)}</strong>
                <span>${escapeHtml(command.summary)}</span>
              </div>
              <div class="video-chrome">
                <div class="video-meta">
                  <span class="phase-label">${state.intro ? "Starting" : showingReply ? "Reply coming back" : "Request going out"}</span>
                  <span class="step-label">Step ${state.step + 1} of ${command.steps.length}</span>
                </div>
                <p class="scene-banner">${escapeHtml(step.scene.banner || "")}</p>
                <p class="caption">${escapeHtml(step.caption)}</p>
                <p class="lower-line">${call ? escapeHtml(beatLine(call, showingReply ? "reply" : state.phase)) : ""}</p>
              </div>
            </div>
            <div class="timeline" aria-label="Command timeline">
              ${command.steps
                .map(
                  (_, index) =>
                    `<button class="beat${index === state.step ? " is-on" : ""}${index < state.step ? " is-done" : ""}" type="button" data-beat="${index}" aria-label="Step ${index + 1}" style="--fill:${index < state.step ? "100%" : index === state.step ? (state.phase === "reply" ? "100%" : "48%") : "0%"}"></button>`,
                )
                .join("")}
            </div>
            <div class="lesson-bar">
              <div class="controls">
                <button class="playbtn primary" type="button" data-action="play">${state.intro || state.playing ? "Pause" : "Play"}</button>
                <button class="playbtn" type="button" data-action="replay">Replay</button>
                <button class="playbtn" type="button" data-action="step">Step forward</button>
              </div>
            </div>
            <div class="call-host">${renderCall(call, showingReply ? "reply" : state.phase)}</div>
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
            <div class="result-host">
            ${
              finished
                ? `<div class="result"><h3>What the terminal gets back</h3><pre>${escapeHtml(command.output.join("\n"))}</pre></div>`
                : `<p class="result-wait">The terminal reply appears here when the last step finishes.</p>`
            }
            </div>
          `
              : `
            <p class="kicker">Start here</p>
            <h2>See what kubectl actually does</h2>
            <p class="home-note">Kubernetes is a team of parts. kubectl talks to the API server. etcd stores API data. Controllers watch the API and create the missing objects. The scheduler picks a node and binds the Pod through the API server. The kubelet on that node starts the containers. This practice cluster already has the web app running. Commands such as apply start from an empty cluster so you can watch each request go out and each reply come back.</p>
            <p class="home-note">The diagram below is kubectl apply, drawn as a sequence. Time runs downward. Each arrow is one call, and the arrow back is the reply.</p>
            <div class="sequence-stage home-stage" aria-label="Example sequence for kubectl apply"></div>
          `
          }
        </section>
      </main>
    </div>
  `;

  mountSequence();
  revealSelectedCommand();

  const input = app.querySelector("#term-input");
  if (input && typed) input.value = typed;
  if (state.revealStage) {
    state.revealStage = false;
    app.querySelector(".stage")?.scrollIntoView({ block: "start" });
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

  app.querySelector("[data-theme-toggle]")?.addEventListener("click", () => {
    applyTheme(currentTheme() === "dark" ? "light" : "dark", { persist: true });
  });

  app.querySelector("[data-action=play]")?.addEventListener("click", () => {
    if (!command) return;
    if (state.playing) {
      stopTimer();
      paintStep();
      return;
    }
    state.intro = false;
    if (state.step >= command.steps.length - 1 && state.phase === "reply") showStep(0, { play: true });
    else startPlayback();
  });

  app.querySelector("[data-action=replay]")?.addEventListener("click", () => {
    if (!command) return;
    state.history = state.history.filter((line) => line.forCommand !== command.id);
    state.intro = true;
    state.step = 0;
    state.phase = "request";
    render();
    window.setTimeout(() => {
      if (state.commandId !== command.id) return;
      state.intro = false;
      state.phase = "request";
      paintStep();
      startPlayback();
    }, 1600);
  });

  app.querySelectorAll("[data-beat]").forEach((button) => {
    button.addEventListener("click", () => {
      stopTimer();
      showStep(Number(button.dataset.beat));
    });
  });

  app.querySelector(".sequence-stage")?.addEventListener("click", (event) => {
    const message = event.target.closest(".seq-msg");
    if (!message || !command) return;
    stopTimer();
    showStep(Number(message.dataset.step), { phase: message.dataset.phase === "reply" ? "reply" : "request" });
  });

  app.querySelector("[data-action=step]")?.addEventListener("click", () => {
    if (!command) return;
    stopTimer();
    if (state.phase === "request") showStep(state.step, { phase: "reply" });
    else if (state.step >= command.steps.length - 1) showStep(0);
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
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (event) => {
  if (localStorage.getItem(THEME_KEY)) return;
  applyTheme(event.matches ? "dark" : "light");
});
window.addEventListener("resize", () => {
  mountSequence();
});

render();
readHash();

import { callFor } from "./calls.js";

const LANES = {
  kubectl: { label: "kubectl", group: "You" },
  kubeconfig: { label: "kubeconfig", group: "You" },
  browser: { label: "browser", group: "You" },
  api: { label: "API Server", group: "Control plane" },
  etcd: { label: "etcd", group: "Control plane" },
  controllers: { label: "controllers", group: "Control plane" },
  scheduler: { label: "scheduler", group: "Control plane" },
  kubelet: { label: "kubelet", group: "Worker node" },
  containerd: { label: "containerd", group: "Worker node" },
  metrics: { label: "metrics", group: "Worker node" },
};

function cssVar(name, fallback) {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

function laneColor(id) {
  return cssVar(`--lane-${id}`, "#1d4f86");
}

const ORDER = ["kubectl", "kubeconfig", "browser", "api", "etcd", "controllers", "scheduler", "kubelet", "containerd", "metrics"];

export function laneId(name) {
  const value = String(name || "").toLowerCase();
  if (value.includes("kubeconfig")) return "kubeconfig";
  if (value.includes("browser")) return "browser";
  if (value.includes("metric")) return "metrics";
  if (value.includes("etcd")) return "etcd";
  if (value.includes("scheduler")) return "scheduler";
  if (value.includes("controller")) return "controllers";
  if (value.includes("api")) return "api";
  if (value.includes("kubelet")) return "kubelet";
  if (value.includes("container") || value === "pod" || value.includes("debug")) return "containerd";
  return "kubectl";
}

function shortLabel(text, limit = 28) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  return clean.length > limit ? `${clean.slice(0, limit - 1)}…` : clean;
}

function touchesRuntime(call) {
  if (laneId(call.to) !== "kubelet" && laneId(call.from) !== "kubelet") return false;
  const text = `${call.title} ${call.request?.body || ""} ${call.response?.body || ""} ${call.response?.path || ""}`;
  return /start|container|pull|bind|ready|running|exec|stop|evict/i.test(text);
}

export function messagesFor(command) {
  const messages = [];
  command.steps.forEach((step, stepIndex) => {
    const call = callFor(command.id, stepIndex);
    if (!call) return;
    const from = laneId(call.from);
    const to = laneId(call.to);
    if (call.kind === "reply") {
      messages.push({
        stepIndex,
        phase: "request",
        from,
        to,
        label: call.title,
        reply: true,
      });
      messages.push({
        stepIndex,
        phase: "reply",
        from,
        to,
        label: call.response.method,
        reply: true,
      });
    } else {
      messages.push({
        stepIndex,
        phase: "request",
        from,
        to,
        label: call.title,
        reply: false,
      });
      messages.push({
        stepIndex,
        phase: "reply",
        from: to,
        to: from,
        label: call.response.method,
        reply: true,
      });
    }
    if (touchesRuntime(call)) {
      messages.push({
        stepIndex,
        phase: "reply",
        from: "kubelet",
        to: "containerd",
        label: /stop|evict/i.test(`${call.title} ${call.request?.body || ""}`) ? "stop" : "start",
        reply: false,
        extra: true,
      });
      messages.push({
        stepIndex,
        phase: "reply",
        from: "containerd",
        to: "kubelet",
        label: "done",
        reply: true,
        extra: true,
      });
    }
  });
  return messages;
}

export function lanesFor(command) {
  const used = new Set(["kubectl"]);
  const localOnly = command.steps.every((_, index) => {
    const call = callFor(command.id, index);
    return call?.kind === "local" || laneId(call?.from) === "kubeconfig" || laneId(call?.to) === "kubeconfig";
  });
  if (localOnly) {
    used.add("kubeconfig");
    return ORDER.filter((id) => used.has(id));
  }
  for (const id of ["api", "etcd", "scheduler", "kubelet", "containerd"]) used.add(id);
  for (const message of messagesFor(command)) {
    used.add(message.from);
    used.add(message.to);
  }
  return ORDER.filter((id) => used.has(id));
}

function messageVisible(message, step, phase, intro) {
  if (intro) return false;
  if (message.stepIndex < step) return true;
  if (message.stepIndex > step) return false;
  if (phase === "reply") return true;
  return message.phase === "request" && !message.extra;
}

export function renderSequence(host, command, { step = 0, phase = "request", intro = false, complete = false } = {}) {
  const lanes = lanesFor(command);
  const messages = messagesFor(command);
  const width = Math.max(host.clientWidth || 640, lanes.length * 108);
  const laneWidth = width / lanes.length;
  const top = 30;
  const rowHeight = 40;
  const visible = messages.filter((message) => complete || messageVisible(message, step, phase, intro));
  const height = top + Math.max(visible.length, 4) * rowHeight + 28;
  const xOf = (id) => lanes.indexOf(id) * laneWidth + laneWidth / 2;

  const groups = [];
  for (const id of lanes) {
    const group = LANES[id].group;
    const last = groups[groups.length - 1];
    if (last && last.name === group) last.ids.push(id);
    else groups.push({ name: group, ids: [id] });
  }

  const groupHead = groups
    .map((group) => {
      const w = group.ids.length * laneWidth;
      return `<div class="seq-group" style="width:${w - 12}px" title="${escapeXml(group.name)}">${group.name}</div>`;
    })
    .join("");

  const laneHead = lanes
    .map((id) => {
      const meta = LANES[id];
      const active = visible.some((message) => message === visible[visible.length - 1] && (message.from === id || message.to === id));
      const color = laneColor(id);
      return `<div class="seq-lane${active ? " is-active" : ""}" style="width:${laneWidth - 12}px;color:${color};border-color:${color}" title="${escapeXml(meta.label)}">${meta.label}</div>`;
    })
    .join("");

  const laneSvg = lanes
    .map((id, index) => {
      const x = index * laneWidth + laneWidth / 2;
      return `<line x1="${x}" y1="0" x2="${x}" y2="${height - 8}" stroke="${cssVar("--seq-line", "#c5d4e2")}" stroke-width="1.4"></line>`;
    })
    .join("");

  const messageSvg = visible
    .map((message, index) => {
      const y = top + index * rowHeight;
      const x1 = xOf(message.from);
      const x2 = xOf(message.to);
      const current = !complete && index === visible.length - 1;
      const color = laneColor(message.from);
      const dir = x2 >= x1 ? 1 : -1;
      const start = x1 + dir * 8;
      const end = x2 - dir * 8;
      const mid = (start + end) / 2;
      const label = shortLabel(message.label, 42);
      const ink = cssVar("--seq-bg", "#f8fbfc");
      return `<g class="seq-msg${current ? " is-current" : ""}" data-step="${message.stepIndex}" data-phase="${message.phase}">
        <title>${escapeXml(message.label)}</title>
        <line x1="${start}" y1="${y}" x2="${end}" y2="${y}" stroke="${color}" stroke-width="${current ? 2.6 : 1.7}" marker-end="url(#arrow-${message.from})"></line>
        <text x="${mid}" y="${y - 7}" text-anchor="middle" fill="${color}" stroke="${ink}" stroke-width="4" paint-order="stroke" font-size="12">${escapeXml(label)}</text>
        ${current ? `<circle r="4.5" fill="${color}"><animateMotion dur="1.1s" repeatCount="indefinite" path="M ${start} ${y} L ${end} ${y}"></animateMotion></circle>` : ""}
      </g>`;
    })
    .join("");

  const markers = lanes
    .map(
      (id) => `<marker id="arrow-${id}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M 0 0 L 10 5 L 0 10 z" fill="${laneColor(id)}"></path>
      </marker>`,
    )
    .join("");

  host.innerHTML = `<div class="sequence-board" style="width:${width}px">
    <div class="seq-sticky" style="width:${width}px">
      <div class="seq-groups">${groupHead}</div>
      <div class="seq-lanes">${laneHead}</div>
    </div>
    <svg class="sequence" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Sequence of calls for ${escapeXml(command.name)}">
      <defs>${markers}</defs>
      <rect width="${width}" height="${height}" fill="${cssVar("--seq-bg", "#f7fafc")}"></rect>
      ${laneSvg}
      ${messageSvg}
    </svg>
  </div>`;

  requestAnimationFrame(() => {
    const current = host.querySelector(".seq-msg.is-current");
    if (!current || !host.isConnected) return;
    const box = current.getBoundingClientRect();
    const frame = host.getBoundingClientRect();
    host.scrollTop += box.top - frame.top - 128;
    host.scrollLeft += box.left - frame.left - 24;
    const sticky = host.querySelector(".seq-sticky")?.getBoundingClientRect();
    if (!sticky) return;
    for (const label of host.querySelectorAll(".seq-msg text")) {
      const rect = label.getBoundingClientRect();
      if (rect.bottom > sticky.top && rect.top < sticky.bottom + 2) {
        host.scrollTop -= sticky.bottom - rect.top + 6;
        break;
      }
    }
  });
}

function escapeXml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

import { callFor } from "./calls";
import type { Call, Command, SequenceMessage, SequencePhase } from "./types";

export const LANES = {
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
} as const;

export type LaneId = keyof typeof LANES;

export const ORDER: LaneId[] = [
  "kubectl",
  "kubeconfig",
  "browser",
  "api",
  "etcd",
  "controllers",
  "scheduler",
  "kubelet",
  "containerd",
  "metrics",
];

export function laneId(name: string | null | undefined): LaneId {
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

export function shortLabel(text: string | null | undefined, limit = 28): string {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  return clean.length > limit ? `${clean.slice(0, limit - 1)}…` : clean;
}

function touchesRuntime(call: Call): boolean {
  if (laneId(call.to) !== "kubelet" && laneId(call.from) !== "kubelet") return false;
  const text = `${call.title} ${call.request?.body || ""} ${call.response?.body || ""} ${call.response?.path || ""}`;
  return /start|container|pull|bind|ready|running|exec|stop|evict/i.test(text);
}

export function messagesFor(command: Command): SequenceMessage[] {
  const messages: SequenceMessage[] = [];
  command.steps.forEach((_step, stepIndex) => {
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

export function lanesFor(command: Command): LaneId[] {
  const used = new Set<LaneId>(["kubectl"]);
  const localOnly = command.steps.every((_, index) => {
    const call = callFor(command.id, index);
    return call?.kind === "local" || laneId(call?.from) === "kubeconfig" || laneId(call?.to) === "kubeconfig";
  });
  if (localOnly) {
    used.add("kubeconfig");
    return ORDER.filter((id) => used.has(id));
  }
  for (const id of ["api", "etcd", "scheduler", "kubelet", "containerd"] as LaneId[]) used.add(id);
  for (const message of messagesFor(command)) {
    used.add(message.from as LaneId);
    used.add(message.to as LaneId);
  }
  return ORDER.filter((id) => used.has(id));
}

export function messageVisible(
  message: SequenceMessage,
  step: number,
  phase: SequencePhase,
  intro: boolean,
): boolean {
  if (intro) return false;
  if (message.stepIndex < step) return true;
  if (message.stepIndex > step) return false;
  if (phase === "reply") return true;
  return message.phase === "request" && !message.extra;
}

export function visibleMessages(
  command: Command,
  step: number,
  phase: SequencePhase,
  intro: boolean,
  complete = false,
): SequenceMessage[] {
  const messages = messagesFor(command);
  return messages.filter((message) => complete || messageVisible(message, step, phase, intro));
}

export function sequenceGroups(lanes: LaneId[]): { name: string; ids: LaneId[] }[] {
  const groups: { name: string; ids: LaneId[] }[] = [];
  for (const id of lanes) {
    const group = LANES[id].group;
    const last = groups[groups.length - 1];
    if (last && last.name === group) last.ids.push(id);
    else groups.push({ name: group, ids: [id] });
  }
  return groups;
}

import type { Call, Command, SequencePhase } from "./types";

export const REQUEST_MS = 2200;
export const REPLY_MS = 2400;
export const INTRO_MS = 1600;

export function beatLine(call: Call | null, phase: SequencePhase): string {
  if (!call) return "";
  const reply = phase === "reply" || call.kind === "reply";
  if (!reply) return `${call.from} → ${call.to} · ${call.request.method} ${call.request.path}`;
  if (call.kind === "reply") return `${call.from} → ${call.to} · ${call.response.method} ${call.response.path}`;
  return `${call.to} → ${call.from} · ${call.response.method} ${call.response.path}`;
}

export function showingReply(call: Call | null, phase: SequencePhase): boolean {
  return phase === "reply" || call?.kind === "reply";
}

export function isFinished(command: Command | null, step: number, phase: SequencePhase, intro: boolean): boolean {
  if (!command || intro) return false;
  return step === command.steps.length - 1 && phase === "reply";
}

export function nextPlaybackState(
  command: Command,
  step: number,
  phase: SequencePhase,
): { step: number; phase: SequencePhase; done: boolean } {
  if (phase === "request") {
    return { step, phase: "reply", done: false };
  }
  if (step >= command.steps.length - 1) {
    return { step, phase: "reply", done: true };
  }
  return { step: step + 1, phase: "request", done: false };
}

export function nextStepForward(
  command: Command,
  step: number,
  phase: SequencePhase,
): { step: number; phase: SequencePhase } {
  if (phase === "request") return { step, phase: "reply" };
  if (step >= command.steps.length - 1) return { step: 0, phase: "request" };
  return { step: step + 1, phase: "request" };
}

export function beatFill(index: number, step: number, phase: SequencePhase): string {
  if (index < step) return "100%";
  if (index === step) return phase === "reply" ? "100%" : "48%";
  return "0%";
}

export function readCommandHash(hash: string): string | null {
  const match = hash.match(/^#\/command\/([a-z0-9-]+)$/);
  return match?.[1] ?? null;
}

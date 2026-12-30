import { describe, expect, it } from "vitest";
import { commandById } from "./commands";
import { beatLine, nextPlaybackState, nextStepForward, readCommandHash } from "./playback";
import { callFor } from "./calls";
import { laneId, lanesFor, messageVisible, messagesFor, visibleMessages } from "./sequence";

describe("sequence helpers", () => {
  it("maps participant names onto diagram lanes", () => {
    expect(laneId("API server")).toBe("api");
    expect(laneId("controller manager")).toBe("controllers");
    expect(laneId("node-a kubelet")).toBe("kubelet");
    expect(laneId("kubeconfig")).toBe("kubeconfig");
    expect(laneId("metrics-server")).toBe("metrics");
  });

  it("builds request and reply arrows for kubectl apply", () => {
    const apply = commandById("apply");
    expect(apply).not.toBeNull();
    const messages = messagesFor(apply!);
    expect(messages.length).toBeGreaterThan(apply!.steps.length);
    expect(messages.some((message) => message.reply)).toBe(true);
    expect(lanesFor(apply!)).toContain("api");
    expect(visibleMessages(apply!, 0, "request", true)).toHaveLength(0);
    expect(visibleMessages(apply!, 0, "request", false).every((message) => message.phase === "request")).toBe(true);
  });

  it("keeps local context commands on kubectl and kubeconfig lanes", () => {
    const contexts = commandById("config-get-contexts");
    expect(lanesFor(contexts!)).toEqual(["kubectl", "kubeconfig"]);
  });

  it("hides later steps until playback reaches them", () => {
    const apply = commandById("apply")!;
    const later = messagesFor(apply).find((message) => message.stepIndex === 2)!;
    expect(messageVisible(later, 0, "reply", false)).toBe(false);
    expect(messageVisible(later, 2, "request", false)).toBe(later.phase === "request" && !later.extra);
  });
});

describe("playback helpers", () => {
  it("advances from request to reply, then to the next step", () => {
    const get = commandById("get")!;
    expect(nextPlaybackState(get, 0, "request")).toEqual({ step: 0, phase: "reply", done: false });
    expect(nextPlaybackState(get, 0, "reply")).toEqual({ step: 1, phase: "request", done: false });
    expect(nextPlaybackState(get, get.steps.length - 1, "reply")).toEqual({
      step: get.steps.length - 1,
      phase: "reply",
      done: true,
    });
  });

  it("steps forward through request and reply, then wraps", () => {
    const get = commandById("get")!;
    expect(nextStepForward(get, 0, "request")).toEqual({ step: 0, phase: "reply" });
    expect(nextStepForward(get, 0, "reply")).toEqual({ step: 1, phase: "request" });
    expect(nextStepForward(get, get.steps.length - 1, "reply")).toEqual({ step: 0, phase: "request" });
  });

  it("formats the current call line and reads command hashes", () => {
    const call = callFor("get", 0);
    expect(beatLine(call, "request")).toContain("kubectl → API server");
    expect(readCommandHash("#/command/apply")).toBe("apply");
    expect(readCommandHash("#/other")).toBeNull();
  });
});

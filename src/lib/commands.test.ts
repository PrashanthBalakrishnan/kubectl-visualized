import { describe, expect, it } from "vitest";
import { commandById, commands, matchCommand } from "./commands";
import { filterCommands } from "./filter";

describe("matchCommand", () => {
  it("matches each command example to itself", () => {
    for (const command of commands) {
      expect(matchCommand(command.example)?.id).toBe(command.id);
    }
  });

  it("matches common typed commands and aliases", () => {
    const samples: [string, string][] = [
      ["kubectl get pods", "get"],
      ["kubectl get svc", "get-svc"],
      ["kubectl get events", "events"],
      ["kubectl events", "events"],
      ["kubectl get endpointslices -l kubernetes.io/service-name=web", "get-endpoints"],
      ["kubectl apply -f web-deploy.yaml", "apply"],
      ["kubectl drain node-a --ignore-daemonsets", "drain"],
      ["  KUBECTL   GET   PODS  ", "get"],
      ["kubectl scale deployment/web --replicas=5", "scale"],
    ];
    for (const [input, id] of samples) {
      expect(matchCommand(input)?.id, input).toBe(id);
    }
  });

  it("returns null for empty or unknown input", () => {
    expect(matchCommand("")).toBeNull();
    expect(matchCommand("   ")).toBeNull();
    expect(matchCommand("kubectl frobnicate")).toBeNull();
    expect(matchCommand("helm install")).toBeNull();
  });

  it("looks up commands by id", () => {
    expect(commandById("apply")?.name).toBe("kubectl apply");
    expect(commandById("missing")).toBeNull();
    expect(commandById(null)).toBeNull();
  });
});

describe("filterCommands", () => {
  it("returns every command when the query is empty and category is all", () => {
    expect(filterCommands(commands, "", "all")).toHaveLength(commands.length);
  });

  it("filters by category", () => {
    const workloads = filterCommands(commands, "", "workloads");
    expect(workloads.length).toBeGreaterThan(3);
    expect(workloads.every((command) => command.category === "workloads")).toBe(true);
  });

  it("searches name, summary, example, and syntax", () => {
    const rollout = filterCommands(commands, "rollout", "all");
    expect(rollout.length).toBeGreaterThanOrEqual(3);
    expect(rollout.every((command) => `${command.name} ${command.summary} ${command.example} ${command.syntax}`.toLowerCase().includes("rollout"))).toBe(true);

    const apply = filterCommands(commands, "web-deploy.yaml", "all");
    expect(apply.map((command) => command.id)).toContain("apply");
  });

  it("combines search and category, and can return no matches", () => {
    const debugLogs = filterCommands(commands, "logs", "debug");
    expect(debugLogs.map((command) => command.id)).toEqual(["logs"]);
    expect(filterCommands(commands, "logs", "nodes")).toHaveLength(0);
    expect(filterCommands(commands, "no-such-command", "all")).toHaveLength(0);
  });
});

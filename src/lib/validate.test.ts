import { describe, expect, it } from "vitest";
import { commands } from "./commands";
import { validateCommands } from "./validate";

describe("command data validation", () => {
  it("keeps about 41 documented kubectl commands", () => {
    expect(commands.length).toBeGreaterThanOrEqual(40);
    expect(commands.length).toBe(41);
  });

  it("passes the command data checks used by npm test", () => {
    expect(validateCommands()).toEqual([]);
  });

  it("keeps corrected Kubernetes facts", () => {
    const byId = Object.fromEntries(commands.map((command) => [command.id, command]));
    expect(byId.run.summary).toMatch(/restart policy is Always/i);
    expect(byId.apply.summary).toMatch(/returns when the API server accepts/i);
    expect(byId["get-endpoints"].name).toBe("kubectl get endpointslices");
    expect(byId["get-endpoints"].summary).toMatch(/deprecated since Kubernetes v1.33/);
    expect(byId.version.output.join("\n")).toMatch(/Kustomize Version/);
    expect(byId["create-secret"].summary).toMatch(/not encrypted at rest/);
    expect(byId.describe.steps[1].caption).toMatch(/does not query the kubelet/);
    expect(byId.events.aliases).toContain("kubectl get events");
  });
});

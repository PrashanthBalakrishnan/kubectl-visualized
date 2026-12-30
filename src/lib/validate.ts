import { callFor } from "./calls";
import { categories, commands, matchCommand } from "./commands";

export function validateCommands(): string[] {
  const errors: string[] = [];

  if (commands.length < 40) errors.push(`Expected about 40 commands, found ${commands.length}`);

  const ids = new Set<string>();
  for (const command of commands) {
    if (ids.has(command.id)) errors.push(`Duplicate id ${command.id}`);
    ids.add(command.id);
    for (const field of ["name", "syntax", "summary", "example", "category"] as const) {
      if (!command[field]) errors.push(`${command.id} missing ${field}`);
    }
    if (!command.flags?.length) errors.push(`${command.id} has no flags`);
    if (!command.steps?.length) errors.push(`${command.id} has no steps`);
    if (!categories.some((category) => category.id === command.category)) {
      errors.push(`${command.id} has unknown category ${command.category}`);
    }
    command.steps.forEach((step, index) => {
      if (!step.caption) errors.push(`${command.id} step ${index} missing caption`);
      if (!step.scene?.nodes?.length) errors.push(`${command.id} step ${index} missing nodes`);
      if (!step.scene?.control?.api) errors.push(`${command.id} step ${index} missing control plane`);
      const call = callFor(command.id, index);
      if (!call?.request?.path || !call?.response?.body || !call?.learned) {
        errors.push(`${command.id} step ${index} missing request/response detail`);
      }
    });
    if (callFor(command.id, command.steps.length) || !callFor(command.id, command.steps.length - 1)) {
      errors.push(`${command.id} call count does not match steps`);
    }
    const matched = matchCommand(command.example);
    if (!matched || matched.id !== command.id) {
      errors.push(`${command.id} example did not match itself: ${command.example} -> ${matched?.id ?? "none"}`);
    }
  }

  const samples: [string, string][] = [
    ["kubectl get pods", "get"],
    ["kubectl get svc", "get-svc"],
    ["kubectl get events", "events"],
    ["kubectl events", "events"],
    ["kubectl get endpointslices -l kubernetes.io/service-name=web", "get-endpoints"],
    ["kubectl apply -f web-deploy.yaml", "apply"],
    ["kubectl drain node-a --ignore-daemonsets", "drain"],
  ];
  for (const [input, id] of samples) {
    const matched = matchCommand(input);
    if (matched?.id !== id) errors.push(`match ${input} -> ${matched?.id ?? "none"}, expected ${id}`);
  }

  return errors;
}

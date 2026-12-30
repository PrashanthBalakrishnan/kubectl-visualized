import type { Command } from "./types";

export function filterCommands(commands: Command[], query: string, category: string): Command[] {
  const needle = query.trim().toLowerCase();
  return commands.filter((command) => {
    const inCategory = category === "all" || command.category === category;
    if (!inCategory) return false;
    if (!needle) return true;
    const haystack = `${command.name} ${command.summary} ${command.example} ${command.syntax}`.toLowerCase();
    return haystack.includes(needle);
  });
}

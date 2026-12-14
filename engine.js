
/* LUCIFERUS X - INTELLIGENCE ENGINE */

const LUCIFERUS = {

  name: "LUCIFERUS X",
  version: "0.5.0",
  status: "ONLINE",

  execute(command) {

    const cmd = command.trim();
    const lower = cmd.toLowerCase();

    if (!cmd) return "Enter a command.";

    if (lower === "help") {
      return `LUCIFERUS X COMMAND CENTER

help
status
time
date
about
remember: your information
recall
search: keyword
clear`;
    }

    if (lower === "status") {
      return "SYSTEM ONLINE\nENGINE ACTIVE\nMEMORY MODULE READY";
    }

    if (lower === "time") {
      return new Date().toLocaleTimeString();
    }

    if (lower === "date") {
      return new Date().toLocaleDateString();
    }

    if (lower === "about") {
      return "LUCIFERUS X is an independent modular AI platform.";
    }

    if (lower.startsWith("remember:")) {
      if (!window.LuciferusMemory)
        return "Memory module unavailable.";

      return window.LuciferusMemory.remember(
        cmd.substring(9).trim()
      );
    }

    if (lower === "recall") {
      if (!window.LuciferusMemory)
        return "Memory module unavailable.";

      const memories = window.LuciferusMemory.recall();

      if (!memories.length) return "No memories saved.";

      return memories.map(m =>
        "[" + m.id + "] " + m.content
      ).join("\n");
    }

    if (lower.startsWith("search:")) {
      const keyword = cmd.substring(7).trim();

      const results = window.LuciferusMemory.search(keyword);

      return results.length
        ? results.map(m => m.content).join("\n")
        : "No matching memories.";
    }

    if (lower === "clear") {
      return "__CLEAR__";
    }

    return "Command received: " + cmd +
      "\nNo AI model connected yet. Type HELP.";
  }
};

window.LUCIFERUS = LUCIFERUS;


/* LUCIFERUS X - INTEGRATED CORE */

(function () {
  "use strict";

  const STORAGE = "luciferus_x_memory";

  const memory = {
    load() {
      try {
        return JSON.parse(localStorage.getItem(STORAGE) || "[]");
      } catch {
        return [];
      }
    },

    save(content) {
      if (!content.trim()) return "Nothing to remember.";

      const items = this.load();

      items.push({
        id: Date.now(),
        content: content.trim(),
        date: new Date().toISOString()
      });

      localStorage.setItem(STORAGE, JSON.stringify(items));
      return "Memory saved.";
    },

    recall() {
      return this.load();
    },

    search(term) {
      return this.load().filter(item =>
        item.content.toLowerCase().includes(term.toLowerCase())
      );
    },

    clear() {
      localStorage.removeItem(STORAGE);
      return "Memory cleared.";
    }
  };

  const system = {
    name: "LUCIFERUS X",
    version: "1.0.0",
    status: "ONLINE",

    execute(command) {
      const cmd = command.trim();
      const lower = cmd.toLowerCase();

      if (!cmd) return "Enter a command.";

      if (lower === "help") {
        return `LUCIFERUS X COMMANDS

help
status
about
time
date
remember: information
recall
search: keyword
clear memory
clear screen`;
      }

      if (lower === "status") {
        return `SYSTEM: ONLINE
VERSION: ${this.version}
MEMORY: ACTIVE
AI MODEL: NOT CONNECTED`;
      }

      if (lower === "about") {
        return "LUCIFERUS X is an independent modular AI platform.";
      }

      if (lower === "time") return new Date().toLocaleTimeString();

      if (lower === "date") return new Date().toLocaleDateString();

      if (lower.startsWith("remember:")) {
        return memory.save(cmd.substring(9));
      }

      if (lower === "recall") {
        const items = memory.recall();
        return items.length
          ? items.map(item => item.content).join("\n")
          : "No memories stored.";
      }

      if (lower.startsWith("search:")) {
        const results = memory.search(cmd.substring(7).trim());
        return results.length
          ? results.map(item => item.content).join("\n")
          : "No matching memories.";
      }

      if (lower === "clear memory") return memory.clear();

      if (lower === "clear screen") return "__CLEAR__";

      return `I received: ${cmd}

My local command system does not yet have an AI model connected.`;
    }
  };

  window.LUCIFERUS = system;
  window.LUCIFERUS_MEMORY = memory;

})();


/* LUCIFERUS X - MEMORY MODULE */

const LuciferusMemory = {

  key: "luciferus_x_memory",

  load() {
    try {
      return JSON.parse(
        localStorage.getItem(this.key) || "[]"
      );
    } catch {
      return [];
    }
  },

  save(data) {
    localStorage.setItem(
      this.key,
      JSON.stringify(data)
    );
  },

  remember(content) {
    if (!content || !content.trim()) {
      return "Nothing to remember.";
    }

    const memories = this.load();

    memories.push({
      id: Date.now(),
      content: content.trim(),
      created: new Date().toISOString()
    });

    this.save(memories);

    return "Memory saved successfully.";
  },

  recall() {
    return this.load();
  },

  search(query) {
    const memories = this.load();

    return memories.filter(memory =>
      memory.content.toLowerCase().includes(
        query.toLowerCase()
      )
    );
  },

  forget(id) {
    const memories = this.load();

    this.save(
      memories.filter(memory => memory.id !== id)
    );

    return "Memory removed.";
  },

  clear() {
    this.save([]);
    return "Memory cleared.";
  }
};

window.LuciferusMemory = LuciferusMemory;

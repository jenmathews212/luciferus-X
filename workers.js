
const CHAT_MODEL = "@cf/zai-org/glm-4.7-flash";
const IMAGE_MODEL = "@cf/black-forest-labs/flux-1-schnell";

const HEADERS = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type"
};

function json(data, status = 200) {
  return Response.json(data, { status, headers: HEADERS });
}

function getText(result) {
  return (
    result?.response ||
    result?.result?.response ||
    result?.choices?.[0]?.message?.content ||
    result?.output_text ||
    ""
  );
}

function cleanBase64(value) {
  if (typeof value !== "string") return null;

  const cleaned = value
    .replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "")
    .replace(/\s/g, "");

  return /^[A-Za-z0-9+/]*={0,2}$/.test(cleaned)
    ? cleaned
    : null;
}

async function imageToBase64(result) {
  if (typeof result === "string") {
    return cleanBase64(result);
  }

  if (result?.image) {
    const image = cleanBase64(result.image);
    if (image) return image;
  }

  if (result?.data) {
    if (typeof result.data === "string") {
      const image = cleanBase64(result.data);
      if (image) return image;
    }

    if (result.data instanceof Uint8Array) {
      return bytesToBase64(result.data);
    }

    if (result.data instanceof ArrayBuffer) {
      return bytesToBase64(new Uint8Array(result.data));
    }
  }

  let bytes = null;

  if (result instanceof Response) {
    if (!result.ok) {
      throw new Error("Image provider returned HTTP " + result.status);
    }
    bytes = new Uint8Array(await result.arrayBuffer());
  } else if (result instanceof ArrayBuffer) {
    bytes = new Uint8Array(result);
  } else if (result instanceof Uint8Array) {
    bytes = result;
  } else if (result && typeof result.getReader === "function") {
    const reader = result.getReader();
    const chunks = [];
    let total = 0;

    try {
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        chunks.push(part.value);
        total += part.value.length;
      }
    } finally {
      reader.releaseLock();
    }

    bytes = new Uint8Array(total);
    let offset = 0;

    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
  }

  if (!bytes || !bytes.length) return null;

  return bytesToBase64(bytes);
}

function bytesToBase64(bytes) {
  const chunkSize = 0x8000;
  let binary = "";

  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }

  return btoa(binary);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: HEADERS });
    }

    // SYSTEM STATUS
    if (url.pathname === "/api/status" && request.method === "GET") {
      return json({
        name: "LUCIFERUS X",
        engine: env.AI ? "CONNECTED" : "OFFLINE",
        chat: env.AI ? "CONFIGURED" : "OFFLINE",
        image: env.AI ? "CONFIGURED — TEST REQUIRED" : "OFFLINE",
        image_model: IMAGE_MODEL,
        upgrade_engine: env.AI ? "PLANNING READY" : "OFFLINE"
      });
    }

    // AI CHAT
    if (url.pathname === "/api/chat" && request.method === "POST") {
      if (!env.AI) {
        return json({ error: "Cloudflare AI binding is missing." }, 503);
      }

      try {
        const body = await request.json();
        const history = Array.isArray(body.messages)
          ? body.messages
          : [];

        const messages = history
          .filter(m =>
            m &&
            ["user", "assistant"].includes(m.role) &&
            typeof m.content === "string" &&
            m.content.trim()
          )
          .slice(-30)
          .map(m => ({
            role: m.role,
            content: m.content.slice(0, 12000)
          }));

        if (!messages.length ||
            messages[messages.length - 1].role !== "user") {
          return json({ error: "A user message is required." }, 400);
        }

        const result = await env.AI.run(CHAT_MODEL, {
          messages: [
            {
              role: "system",
              content:
                "You are LUCIFERUS X, an independent AI assistant. " +
                "Be accurate, helpful, direct, creative, and transparent. " +
                "Never claim to have performed actions you have not performed."
            },
            ...messages
          ],
          max_tokens: 1800
        });

        const reply = getText(result);

        if (typeof reply !== "string" || !reply.trim()) {
          return json({ error: "Chat model returned no text." }, 502);
        }

        return json({
          success: true,
          reply,
          model: CHAT_MODEL,
          messages_received: messages.length
        });

      } catch (error) {
        return json({
          error: error.message || "Chat request failed."
        }, 500);
      }
    }

    // IMAGE GENERATION
    if (url.pathname === "/api/image" && request.method === "POST") {
      if (!env.AI) {
        return json({ error: "Cloudflare AI binding is missing." }, 503);
      }

      try {
        const body = await request.json();
        const prompt = String(body.prompt || "").trim();

        if (!prompt) {
          return json({ error: "Describe the image you want." }, 400);
        }

        if (prompt.length > 2000) {
          return json({ error: "Image prompt must be under 2,000 characters." }, 400);
        }

        const result = await env.AI.run(IMAGE_MODEL, {
          prompt
        });

        const base64 = await imageToBase64(result);

        if (!base64) {
          return json({
            error: "The image model returned an unsupported or empty image format.",
            model: IMAGE_MODEL
          }, 502);
        }

        return json({
          success: true,
          image: "data:image/jpeg;base64," + base64,
          model: IMAGE_MODEL
        });

      } catch (error) {
        return json({
          error: error.message || "Image generation failed.",
          model: IMAGE_MODEL
        }, 500);
      }
    }

    // UPGRADE PLANNER
    if (url.pathname === "/api/upgrade/plan" &&
        request.method === "POST") {
      if (!env.AI) {
        return json({ error: "Cloudflare AI binding is missing." }, 503);
      }

      try {
        const body = await request.json();
        const goal = String(body.goal || "").trim();

        if (!goal) {
          return json({ error: "Enter an upgrade goal." }, 400);
        }

        if (goal.length > 3000) {
          return json({ error: "Goal must be under 3,000 characters." }, 400);
        }

        const result = await env.AI.run(CHAT_MODEL, {
          messages: [
            {
              role: "system",
              content:
                "You are the LUCIFERUS X engineering planner. " +
                "Create practical, testable engineering plans. " +
                "Include architecture, steps, resources, risks, tests, " +
                "costs, and rollback strategy. Never claim code has been " +
                "changed, models trained, or deployments completed. " +
                "Require human approval before implementation."
            },
            {
              role: "user",
              content: "Create an upgrade plan for: " + goal
            }
          ],
          max_tokens: 1800
        });

        const plan = getText(result);

        if (!plan) {
          return json({ error: "Planner returned no result." }, 502);
        }

        return json({
          success: true,
          engine: "LUCIFERUS X UPGRADE PLANNER",
          status: "PLAN CREATED — APPROVAL REQUIRED",
          plan
        });

      } catch (error) {
        return json({
          error: error.message || "Upgrade planning failed."
        }, 500);
      }
    }

    // WEBSITE FILES
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response("LUCIFERUS X website assets are unavailable.", {
      status: 404
    });
  }
};

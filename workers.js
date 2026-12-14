
const CHAT_MODEL = "@cf/zai-org/glm-4.7-flash";
const IMAGE_MODEL = "@cf/black-forest-labs/flux-1-schnell";

const headers = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type"
};

const json = (data, status = 200) =>
  Response.json(data, { status, headers });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { headers });
    }

    if (url.pathname === "/api/status") {
      return json({
        name: "LUCIFERUS X",
        engine: env.AI ? "CONNECTED" : "OFFLINE",
        chat: "READY",
        image: "READY",
        upgrade_engine: env.AI ? "PLANNING READY" : "OFFLINE"
      });
    }

    if (url.pathname === "/api/upgrade/plan" &&
        request.method === "POST") {
      if (!env.AI) {
        return json({ error: "AI binding is missing." }, 500);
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
                "You are the LUCIFERUS X upgrade planning engine. " +
                "Analyze requested improvements and create practical, " +
                "testable engineering plans. Never claim you have " +
                "changed code, trained a model, or deployed anything. " +
                "Return JSON only with these keys: title, objective, " +
                "steps (array of strings), resources (array of strings), " +
                "risks (array of strings), tests (array of strings), " +
                "approval_required (boolean). Require human approval " +
                "before code changes, training jobs, spending, or deployment. " +
                "Distinguish actual capabilities from future proposals."
            },
            {
              role: "user",
              content: "Create an upgrade plan for: " + goal
            }
          ],
          max_tokens: 1400
        });

        const raw =
          result?.response ||
          result?.result?.response ||
          result?.choices?.[0]?.message?.content ||
          "";

        if (!raw) {
          return json({ error: "Planner returned no result." }, 502);
        }

        let plan;
        try {
          const cleaned = raw
            .replace(/^```json\s*/i, "")
            .replace(/^```\s*/, "")
            .replace(/\s*```$/, "");
          plan = JSON.parse(cleaned);
        } catch {
          return json({
            success: true,
            format: "text",
            plan: raw
          });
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

    if (!env.AI) {
      return json({ error: "Cloudflare AI binding is missing." }, 500);
    }

    if (url.pathname === "/api/chat" &&
        request.method === "POST") {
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
                "You are LUCIFERUS X. Use the conversation history. " +
                "Be accurate, helpful, direct, and creative."
            },
            ...messages
          ],
          max_tokens: 1800
        });

        const reply =
          result?.response ||
          result?.result?.response ||
          result?.choices?.[0]?.message?.content ||
          result?.output_text ||
          "";

        if (!reply) {
          return json({ error: "Chat model returned no text." }, 502);
        }

        return json({
          success: true,
          reply,
          messages_received: messages.length
        });

      } catch (error) {
        return json({ error: error.message || "Chat failed." }, 500);
      }
    }

    if (url.pathname === "/api/image" &&
        request.method === "POST") {
      try {
        const body = await request.json();
        const prompt = String(body.prompt || "").trim();

        if (!prompt) {
          return json({ error: "Describe the image you want." }, 400);
        }

        if (prompt.length > 2000) {
          return json({ error: "Image prompt is too long." }, 400);
        }

        const result = await env.AI.run(IMAGE_MODEL, { prompt });

        if (!result?.image) {
          return json({ error: "Image model returned no image." }, 502);
        }

        return json({
          success: true,
          image: "data:image/jpeg;base64," + result.image
        });

      } catch (error) {
        return json({
          error: error.message || "Image generation failed."
        }, 500);
      }
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response("Website assets are not connected.", {
      status: 500
    });
  }
};

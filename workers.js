
const MODEL = "@cf/zai-org/glm-4.7-flash";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    const headers = {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { headers });
    }

    if (url.pathname === "/api/status") {
      return Response.json({
        name: "LUCIFERUS X",
        status: "ONLINE",
        engine: env.AI ? "CONNECTED" : "OFFLINE"
      }, { headers });
    }

    if (url.pathname === "/api/chat" && request.method === "POST") {
      try {
        if (!env.AI) {
          throw new Error("Cloudflare AI binding is missing.");
        }

        const body = await request.json();

        let conversation = Array.isArray(body.messages)
          ? body.messages
          : [{
              role: "user",
              content: String(body.message || body.prompt || "")
            }];

        conversation = conversation
          .filter(m =>
            m &&
            ["user", "assistant"].includes(m.role) &&
            typeof m.content === "string" &&
            m.content.trim()
          )
          .slice(-20)
          .map(m => ({
            role: m.role,
            content: m.content.slice(0, 8000)
          }));

        if (!conversation.length) {
          return Response.json(
            { error: "Enter a message." },
            { status: 400, headers }
          );
        }

        const result = await env.AI.run(MODEL, {
          messages: [
            {
              role: "system",
              content: "You are LUCIFERUS X, an intelligent AI assistant. Remember and use the conversation history provided. Give accurate, direct, helpful answers. Format responses in clean Markdown. Use normal readable math symbols instead of unnecessary LaTeX delimiters."
            },
            ...conversation
          ],
          max_tokens: 1600
        });

        const answer =
          result?.response ||
          result?.result?.response ||
          result?.choices?.[0]?.message?.content ||
          result?.output_text ||
          "";

        if (!answer) {
          return Response.json(
            { error: "AI returned no text." },
            { status: 502, headers }
          );
        }

        return Response.json({
          success: true,
          reply: answer
        }, { headers });

      } catch (error) {
        return Response.json(
          { error: error.message || "AI request failed." },
          { status: 500, headers }
        );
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

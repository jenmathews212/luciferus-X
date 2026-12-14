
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
        const message = body.message || body.prompt;

        if (!message) {
          return Response.json(
            { error: "Enter a message." },
            { status: 400, headers }
          );
        }

        const result = await env.AI.run(MODEL, {
          messages: [
            {
              role: "system",
              content: "You are LUCIFERUS X, an intelligent AI assistant. Be helpful, capable, direct, and creative."
            },
            {
              role: "user",
              content: String(message)
            }
          ],
          max_tokens: 1200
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
          reply: answer,
          response: answer,
          message: answer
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

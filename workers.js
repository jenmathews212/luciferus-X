const MODEL = "@cf/zai-org/glm-4.7-flash";

export default {
  async fetch(request, env) {
    const headers = {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { headers });
    }

    const url = new URL(request.url);

    if (url.pathname === "/" || url.pathname === "/api/status") {
      return Response.json({
        name: "LUCIFERUS X",
        status: "ONLINE",
        engine: env.AI ? "CONNECTED" : "NOT CONNECTED"
      }, { headers });
    }

    if (url.pathname === "/api/chat" && request.method === "POST") {
      try {
        if (!env.AI) {
          throw new Error("Cloudflare AI binding is missing.");
        }

        const body = await request.json();
        const message = body.message || body.prompt ||
          body.text || body.messages?.[body.messages.length - 1]?.content;

        if (!message) {
          return Response.json({
            error: "Please enter a message."
          }, { status: 400, headers });
        }

        const result = await env.AI.run(MODEL, {
          messages: [
            {
              role: "system",
              content: "You are LUCIFERUS X, an intelligent, helpful, independent AI assistant. Give clear, thoughtful and useful answers."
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
          return Response.json({
            error: "The AI returned no text.",
            details: JSON.stringify(result).slice(0, 1500)
          }, { status: 502, headers });
        }

        return Response.json({
          success: true,
          reply: answer,
          response: answer,
          message: answer
        }, { headers });

      } catch (error) {
        return Response.json({
          error: error.message || "AI request failed."
        }, { status: 500, headers });
      }
    }

    return Response.json({
      error: "Route not found."
    }, { status: 404, headers });
  }
};

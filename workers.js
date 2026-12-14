
const CHAT_MODEL = "@cf/zai-org/glm-4.7-flash";
const IMAGE_MODEL = "@cf/black-forest-labs/flux-1-schnell";

const headers = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type"
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { headers });
    }

    if (url.pathname === "/api/status") {
      return Response.json({
        name: "LUCIFERUS X",
        engine: env.AI ? "CONNECTED" : "OFFLINE",
        chat: "READY",
        image: "READY"
      }, { headers });
    }

    if (!env.AI) {
      return Response.json(
        { error: "Cloudflare AI binding is missing." },
        { status: 500, headers }
      );
    }

    if (url.pathname === "/api/chat" && request.method === "POST") {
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

        if (!messages.length || messages[messages.length - 1].role !== "user") {
          return Response.json(
            { error: "A user message is required." },
            { status: 400, headers }
          );
        }

        const result = await env.AI.run(CHAT_MODEL, {
          messages: [
            {
              role: "system",
              content:
                "You are LUCIFERUS X. Use the complete conversation history " +
                "to answer the latest message. Remember facts stated in earlier " +
                "messages included in this conversation. Never claim this is " +
                "the first interaction when earlier messages are present. " +
                "Be accurate, helpful, direct, and creative. Format answers " +
                "in clean readable Markdown."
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
          return Response.json(
            { error: "The chat model returned no text." },
            { status: 502, headers }
          );
        }

        return Response.json({
          success: true,
          reply,
          messages_received: messages.length
        }, { headers });

      } catch (error) {
        return Response.json(
          { error: error.message || "Chat failed." },
          { status: 500, headers }
        );
      }
    }

    if (url.pathname === "/api/image" && request.method === "POST") {
      try {
        const body = await request.json();
        const prompt = String(body.prompt || "").trim();

        if (!prompt) {
          return Response.json(
            { error: "Describe the image you want." },
            { status: 400, headers }
          );
        }

        if (prompt.length > 2000) {
          return Response.json(
            { error: "Image prompt is too long. Keep it under 2,000 characters." },
            { status: 400, headers }
          );
        }

        const result = await env.AI.run(IMAGE_MODEL, {
          prompt
        });

        if (!result?.image) {
          return Response.json(
            { error: "Image model returned no image." },
            { status: 502, headers }
          );
        }

        return Response.json({
          success: true,
          image: "data:image/jpeg;base64," + result.image
        }, { headers });

      } catch (error) {
        return Response.json(
          { error: error.message || "Image generation failed." },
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

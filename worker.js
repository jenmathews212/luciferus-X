
const SYSTEM_PROMPT = `You are LUCIFERUS X, an advanced, independent AI assistant.
Be intelligent, analytical, creative, honest, and helpful.
Explain complex topics clearly. Never pretend to have capabilities you do not have.`;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type"
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json"
    }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }

    if (request.method === "GET" && url.pathname === "/") {
      return json({
        name: "LUCIFERUS X",
        status: "online",
        version: "1.0"
      });
    }

    if (request.method !== "POST" || url.pathname !== "/api/chat") {
      return json({ error: "Endpoint not found" }, 404);
    }

    if (!env.GROQ_API_KEY) {
      return json({ error: "AI key is not configured" }, 503);
    }

    try {
      const body = await request.json();

      if (!Array.isArray(body.messages) || body.messages.length === 0) {
        return json({ error: "Messages are required" }, 400);
      }

      if (body.messages.length > 30) {
        return json({ error: "Too many messages" }, 400);
      }

      const messages = body.messages.map((message) => {
        if (
          !["user", "assistant"].includes(message.role) ||
          typeof message.content !== "string" ||
          message.content.length > 12000
        ) {
          throw new Error("Invalid message format");
        }

        return {
          role: message.role,
          content: message.content
        };
      });

      const response = await fetch(
        "https://api.groq.com/openai/v1/chat/completions",
        {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${env.GROQ_API_KEY}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            model: "llama-3.3-70b-versatile",
            messages: [
              { role: "system", content: SYSTEM_PROMPT },
              ...messages
            ],
            temperature: 0.7,
            max_completion_tokens: 2048
          })
        }
      );

      const result = await response.json();

      if (!response.ok) {
        return json({
          error: "AI provider request failed",
          details: result.error?.message || "Unknown provider error"
        }, response.status);
      }

      return json({
        success: true,
        reply: result.choices?.[0]?.message?.content || "",
        model: result.model
      });

    } catch (error) {
      return json({
        error: error.message || "Internal server error"
      }, 500);
    }
  }
};

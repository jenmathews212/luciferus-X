const CHAT_MODEL = "@cf/zai-org/glm-4.7-flash";
const IMAGE_MODEL = "@cf/black-forest-labs/flux-1-schnell";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

function cors(response) {
  const headers = new Headers(response.headers);
  headers.set("Access-Control-Allow-Origin", "*");
  headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  headers.set("Access-Control-Allow-Headers", "Content-Type");
  return new Response(response.body, {
    status: response.status,
    headers
  });
}

async function gpuRequest(request, env, path) {
  if (!env.GPU_ENGINE_URL || !env.LUCIFERUS_API_KEY) {
    return json({
      error: "GPU engine is not configured.",
      required: ["GPU_ENGINE_URL", "LUCIFERUS_API_KEY"]
    }, 503);
  }

  const url = new URL(path, env.GPU_ENGINE_URL);

  const headers = new Headers({
    "Authorization": `Bearer ${env.LUCIFERUS_API_KEY}`
  });

  if (request.method === "POST") {
    headers.set("Content-Type", "application/json");
  }

  const options = {
    method: request.method,
    headers
  };

  if (request.method === "POST") {
    options.body = await request.text();
  }

  try {
    const upstream = await fetch(url, options);
    const body = await upstream.arrayBuffer();

    return new Response(body, {
      status: upstream.status,
      headers: {
        "Content-Type":
          upstream.headers.get("Content-Type") || "application/json",
        "Cache-Control": "no-store"
      }
    });
  } catch {
    return json({
      error: "Could not reach the GPU engine."
    }, 502);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (request.method === "OPTIONS") {
      return cors(new Response(null, { status: 204 }));
    }

    let response;

    if (path === "/api/status" && request.method === "GET") {
      response = json({
        name: "LUCIFERUS X",
        status: "online",
        gpuEngineConfigured: Boolean(env.GPU_ENGINE_URL),
        imageGeneration: "Requires connected generation infrastructure",
        videoGeneration: "Not yet configured"
      });
    }

    else if (path === "/api/chat" && request.method === "POST") {
      try {
        const body = await request.json();

        if (!body.messages || !Array.isArray(body.messages)) {
          return cors(json({ error: "messages must be an array" }, 400));
        }

        const result = await env.AI.run(CHAT_MODEL, {
          messages: body.messages
        });

        response = json(result);
      } catch {
        response = json({ error: "Chat request failed." }, 500);
      }
    }

    else if (path === "/api/image" && request.method === "POST") {
      try {
        const body = await request.json();

        if (!body.prompt || typeof body.prompt !== "string") {
          return cors(json({ error: "A prompt is required." }, 400));
        }

        const result = await env.AI.run(IMAGE_MODEL, {
          prompt: body.prompt
        });

        if (result instanceof ReadableStream) {
          response = new Response(result, {
            headers: { "Content-Type": "image/jpeg" }
          });
        } else if (result && result.image) {
          response = json({
            image: result.image,
            format: "base64"
          });
        } else {
          response = json({
            error: "The image provider returned an unsupported response."
          }, 502);
        }
      } catch {
        response = json({
          error: "Image generation failed or the provider rejected the request."
        }, 502);
      }
    }

    else if (path === "/api/jobs" && request.method === "POST") {
      response = await gpuRequest(request, env, "/v1/jobs");
    }

    else if (path === "/api/jobs" && request.method === "GET") {
      response = await gpuRequest(request, env, "/v1/jobs");
    }

    else if (path.startsWith("/api/jobs/") && request.method === "GET") {
      const jobId = path.slice("/api/jobs/".length);

      if (!/^[a-zA-Z0-9_-]+$/.test(jobId)) {
        return cors(json({ error: "Invalid job ID." }, 400));
      }

      response = await gpuRequest(
        request,
        env,
        `/v1/jobs/${encodeURIComponent(jobId)}`
      );
    }

    else {
      response = env.ASSETS ? await env.ASSETS.fetch(request) : json({ error: "Not found." }, 404);
    }

    return cors(response);
  }
};

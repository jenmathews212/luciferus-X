
const MODEL = "@cf/meta/llama-3.1-8b-instruct";

const HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#080812">
<title>LUCIFERUS X</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#080812;color:#eee;font-family:Arial,sans-serif}
header{text-align:center;padding:35px 15px 20px}
h1{font-size:32px;letter-spacing:5px;color:#bd72ff;margin:0}
.sub{color:#888;font-size:12px;letter-spacing:3px;margin:10px}
#status{font-size:12px;color:#77e6a1;margin-top:16px}
main{max-width:750px;margin:auto;padding:15px}
#chat{height:55vh;min-height:300px;overflow-y:auto;border:1px solid #292638;border-radius:14px;padding:12px}
.msg{padding:12px 14px;margin:10px 0;border-radius:12px;white-space:pre-wrap;line-height:1.5;overflow-wrap:anywhere}
.user{background:#28203a;margin-left:25px}
.ai{background:#171525;margin-right:25px;border:1px solid #302448}
form{display:flex;gap:8px;margin-top:14px}
input{flex:1;min-width:0;background:#151321;color:white;border:1px solid #55446b;border-radius:10px;padding:14px;font-size:16px}
button{background:#914bce;color:white;border:0;border-radius:10px;padding:14px 20px;font-weight:bold}
button:disabled{opacity:.5}
.note{text-align:center;color:#777;font-size:11px;margin:18px}
</style>
</head>
<body>
<header>
<h1>LUCIFERUS X</h1>
<div class="sub">INDEPENDENT AI SYSTEM</div>
<div id="status">CONNECTING...</div>
</header>
<main>
<div id="chat">
<div class="msg ai">LUCIFERUS X initialized. Ask me anything.</div>
</div>
<form id="form">
<input id="message" placeholder="Message LUCIFERUS X..." autocomplete="off">
<button id="send" type="submit">SEND</button>
</form>
<div class="note">AI POWERED BY CLOUDFLARE WORKERS AI</div>
</main>
<script>
const chat=document.getElementById("chat");
const form=document.getElementById("form");
const input=document.getElementById("message");
const send=document.getElementById("send");

function addMessage(text,who){
 const div=document.createElement("div");
 div.className="msg "+who;
 div.textContent=text;
 chat.appendChild(div);
 chat.scrollTop=chat.scrollHeight;
 return div;
}

fetch("/api/status")
.then(r=>r.json())
.then(data=>{
 document.getElementById("status").textContent=
 data.status==="ONLINE"?"● SYSTEM ONLINE":"● "+data.status;
})
.catch(()=>{
 document.getElementById("status").textContent="● CONNECTION ERROR";
});

form.addEventListener("submit",async e=>{
 e.preventDefault();
 const message=input.value.trim();
 if(!message)return;

 addMessage(message,"user");
 input.value="";
 send.disabled=true;
 const waiting=addMessage("Thinking...","ai");

 try{
  const response=await fetch("/api/chat",{
   method:"POST",
   headers:{"Content-Type":"application/json"},
   body:JSON.stringify({message})
  });
  const data=await response.json();
  if(!response.ok)throw new Error(data.error||"Request failed");
  waiting.textContent=data.response||"No response received.";
 }catch(error){
  waiting.textContent="Connection error: "+error.message;
 }
 send.disabled=false;
 input.focus();
});
</script>
</body>
</html>`;

export default {
 async fetch(request, env) {
  const url = new URL(request.url);
  const headers = {
   "Content-Type": "application/json; charset=utf-8",
   "Cache-Control": "no-store"
  };

  if (url.pathname === "/api/status") {
   return Response.json({
    name: "LUCIFERUS X",
    status: env.AI ? "ONLINE" : "AI_BINDING_MISSING",
    engine: "Cloudflare Workers AI",
    version: "2.0"
   }, { headers });
  }

  if (url.pathname === "/api/chat" && request.method === "POST") {
   if (!env.AI) {
    return Response.json(
     { error: "Cloudflare AI binding is not connected." },
     { status: 503, headers }
    );
   }

   try {
    const body = await request.json();
    const message = String(body.message || "").trim();

    if (!message) {
     return Response.json(
      { error: "Please enter a message." },
      { status: 400, headers }
     );
    }

    if (message.length > 12000) {
     return Response.json(
      { error: "Message is too long. Please shorten it." },
      { status: 400, headers }
     );
    }

    const result = await env.AI.run(MODEL, {
     messages: [
      {
       role: "system",
       content: "You are LUCIFERUS X, an intelligent, helpful, independent AI assistant. Be accurate, direct, thoughtful, and transparent about uncertainty. Never claim to have performed actions you have not performed."
      },
      { role: "user", content: message }
     ],
     max_tokens: 1200
    });

    return Response.json({
     response: result.response || "The AI returned an empty response."
    }, { headers });

   } catch (error) {
    return Response.json(
     { error: "AI request failed: " + error.message },
     { status: 500, headers }
    );
   }
  }

  if (request.method === "GET" &&
      (url.pathname === "/" || url.pathname === "/index.html")) {
   return new Response(HTML, {
    headers: {
     "Content-Type": "text/html; charset=utf-8",
     "Cache-Control": "no-store"
    }
   });
  }

  return Response.json(
   { error: "Not found" },
   { status: 404, headers }
  );
 }
};

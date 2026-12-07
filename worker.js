const MODEL = "@cf/black-forest-labs/flux-1-schnell";
const TRANSLATION_MODEL = "@cf/meta/m2m100-1.2b";
const recentRequests = new Map();

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/health" && request.method === "GET") {
      const bindings = { ai: Boolean(env.AI), assets: Boolean(env.ASSETS) };
      const ok = bindings.ai && bindings.assets;
      return json({
        ok,
        service: "LUMORA AI Image Studio",
        bindings,
      }, ok ? 200 : 503);
    }

    if (url.pathname === "/api/generate-image" && request.method === "POST") {
      // Only accept browser requests originating from this same site.
      const origin = request.headers.get("Origin");
      if (origin !== url.origin) return json({ error: "არასწორი მოთხოვნის წყარო." }, 403);

      // Lightweight per-isolate guard; Cloudflare AI daily free quota is the main usage cap.
      const ip = request.headers.get("CF-Connecting-IP") || "unknown";
      const now = Date.now();
      const previous = recentRequests.get(ip) || [];
      const recent = previous.filter((t) => now - t < 60_000);
      if (recent.length >= 4) return json({ error: "ძალიან ბევრი მოთხოვნაა. ერთი წუთის შემდეგ სცადე." }, 429);
      recent.push(now);
      recentRequests.set(ip, recent);

      let body;
      try { body = await request.json(); }
      catch { return json({ error: "მოთხოვნის ფორმატი არასწორია." }, 400); }

      const rawPrompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
      const orientation = ["square", "portrait", "landscape"].includes(body.orientation) ? body.orientation : "square";
      const orientationHint = orientation === "portrait" ? " Portrait composition, vertical framing." : orientation === "landscape" ? " Landscape composition, wide horizontal framing." : " Square composition.";
      if (!rawPrompt || rawPrompt.length > 1800) return json({ error: "აღწერა აუცილებელია და 1800 სიმბოლოზე ნაკლები უნდა იყოს." }, 400);
      if (!env.AI) return json({ error: "Cloudflare Workers AI ჯერ არ არის ჩართული ამ Worker-ზე." }, 503);

      try {
        // Flux follows English prompts more reliably. Translate Georgian descriptions first.
        let imagePrompt = rawPrompt;
        if (/[\u10A0-\u10FF]/.test(rawPrompt)) {
          const translation = await env.AI.run(TRANSLATION_MODEL, {
            text: rawPrompt,
            source_lang: "ka",
            target_lang: "en",
          });
          imagePrompt = typeof translation?.translated_text === "string"
            ? translation.translated_text.trim()
            : "";
          if (!imagePrompt) {
            return json({ error: "ქართული აღწერის თარგმნა ვერ მოხერხდა. სცადე თავიდან ან აღწერა ინგლისურად დაწერე." }, 502);
          }
        }

        const result = await env.AI.run(MODEL, {
          prompt: imagePrompt + orientationHint,
          steps: 4,
        });
        if (!result || !result.image) return json({ error: "AI-მ სურათი ვერ დააბრუნა. მოგვიანებით სცადე." }, 502);
        return json({ dataURI: `data:image/jpeg;charset=utf-8;base64,${result.image}` });
      } catch (error) {
        return json({ error: "სურათის გენერაცია დროებით ვერ შესრულდა. გადაამოწმე Workers AI-ის დღიური ლიმიტი და სცადე მოგვიანებით." }, 502);
      }
    }

    // Serve the existing LUMORA frontend and static assets.
    return env.ASSETS.fetch(request);
  },
};

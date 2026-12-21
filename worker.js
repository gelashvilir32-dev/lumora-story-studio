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

    if (url.pathname === "/api/generate-story" && request.method === "POST") {
      const origin = request.headers.get("Origin");
      if (origin !== url.origin) return json({ error: "არასწორი მოთხოვნის წყარო." }, 403);
      const ip = request.headers.get("CF-Connecting-IP") || "unknown";
      const now = Date.now();
      const previous = recentRequests.get("story:" + ip) || [];
      const recent = previous.filter((t) => now - t < 60_000);
      if (recent.length >= 3) return json({ error: "ძალიან ბევრი მოთხოვნაა. ერთი წუთის შემდეგ სცადე." }, 429);
      recent.push(now);
      recentRequests.set("story:" + ip, recent);
      if (!env.AI) return json({ error: "Cloudflare Workers AI ჯერ არ არის ჩართული." }, 503);
      let body;
      try { body = await request.json(); }
      catch { return json({ error: "მოთხოვნის ფორმატი არასწორია." }, 400); }
      const idea = typeof body.idea === "string" ? body.idea.trim() : "";
      const title = typeof body.title === "string" ? body.title.trim().slice(0, 100) : "ჩემი სერიალი";
      const genre = typeof body.genre === "string" ? body.genre.trim().slice(0, 60) : "დრამა";
      const hero = typeof body.hero === "string" ? body.hero.trim().slice(0, 160) : "მთავარი გმირი";
      const count = [3, 5, 8].includes(Number(body.count)) ? Number(body.count) : 5;
      if (!idea || idea.length > 2500) return json({ error: "იდეა აუცილებელია და 2500 სიმბოლოზე ნაკლები უნდა იყოს." }, 400);
      try {
        const result = await env.AI.run("@cf/zai-org/glm-4.7-flash", {
          messages: [
            { role: "system", content: "შენ ხარ გამოცდილი ქართველი სცენარისტი. წერე გამართული, ბუნებრივი ქართულით. მიჰყევი მომხმარებლის იდეას, შეინარჩუნე სახელები და ძირითადი ჩანაფიქრი. შექმენი ორიგინალური, თანმიმდევრული და ემოციური სიუჟეტი. არ ახსენო, რომ AI ხარ." },
            { role: "user", content: "შექმენი ორიგინალური მინი-სერიალის სრული მონახაზი ქართულად.\nსათაური: " + title + "\nჟანრი: " + genre + "\nმთავარი გმირი: " + hero + "\nეპიზოდები: " + count + "\nმომხმარებლის იდეა:\n" + idea + "\n\nდაწერე მოკლე აღწერა, გმირის მიზანი და ზუსტად " + count + " ეპიზოდი. თითოეულ ეპიზოდს ჰქონდეს სათაური და 3-5 წინადადებიანი შინაარსი. ეპიზოდები ლოგიკურად დააკავშირე და დაასრულე ძლიერი ფინალით. მოერიდე ზოგად შაბლონურ ფრაზებს." }
          ],
          max_completion_tokens: 2600,
          temperature: 0.75
        });
        const story = typeof result?.response === "string"
          ? result.response.trim()
          : typeof result?.choices?.[0]?.message?.content === "string"
            ? result.choices[0].message.content.trim()
            : typeof result?.result?.response === "string"
              ? result.result.response.trim()
              : "";
        if (!story) return json({ error: "AI-მ ისტორიის ტექსტი ვერ დააბრუნა. სცადე მოგვიანებით." }, 502);
        return json({ story });
      } catch (error) {
        return json({ error: "ისტორიის შექმნა დროებით ვერ შესრულდა. შესაძლოა AI-ის დღიური ლიმიტი ამოიწურა." }, 502);
      }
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
        // Georgian prompts need more than literal translation: preserve every visual detail
        // and rewrite them as a clear, image-model-friendly English prompt.
        let imagePrompt = rawPrompt;
        if (/[\u10A0-\u10FF]/.test(rawPrompt)) {
          try {
            const enhanced = await env.AI.run("@cf/zai-org/glm-4.7-flash", {
              messages: [
                {
                  role: "system",
                  content: "You are a professional visual prompt translator for FLUX. Translate Georgian into precise natural English and optimize it for image generation. Preserve every concrete detail exactly: subject, age, clothing, colors, objects, setting, action, mood, lighting, and composition. Do not omit, replace, invent, or reinterpret details. Do not add text, logos, watermarks, borders, or extra people. Return only one concise English image prompt, with no explanation or quotation marks."
                },
                {
                  role: "user",
                  content: "Translate and prepare this exact visual description for an image model. Keep all requested details: " + rawPrompt
                }
              ],
              max_completion_tokens: 450,
              temperature: 0.15
            });
            imagePrompt = typeof enhanced?.response === "string"
              ? enhanced.response.trim()
              : typeof enhanced?.choices?.[0]?.message?.content === "string"
                ? enhanced.choices[0].message.content.trim()
                : "";
          } catch {
            imagePrompt = "";
          }

          // Keep a multilingual translation fallback if the prompt-optimization model is unavailable.
          if (!imagePrompt) {
            const translation = await env.AI.run(TRANSLATION_MODEL, {
              text: rawPrompt,
              source_lang: "ka",
              target_lang: "en",
            });
            imagePrompt = typeof translation?.translated_text === "string"
              ? translation.translated_text.trim()
              : "";
          }
          if (!imagePrompt) {
            return json({ error: "ქართული აღწერის დამუშავება ვერ მოხერხდა. სცადე თავიდან." }, 502);
          }
        }

        const finalPrompt = (imagePrompt + orientationHint).trim();
        if (finalPrompt.length > 2048) {
          return json({ error: "აღწერა ძალიან გრძელია თარგმნის შემდეგ. შეამოკლე ტექსტი და სცადე თავიდან." }, 400);
        }
        const result = await env.AI.run(MODEL, {
          prompt: finalPrompt,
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

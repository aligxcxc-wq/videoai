export const config = { runtime: 'edge' };

const MODELS = {
  ltx: "bytedance/seedance-1-lite",
    mochi: "minimax/video-01",
      hunyuan: "minimax/hailuo-02"
      };

      const COSTS = { ltx: 0.05, mochi: 0.5, hunyuan: 0.5 };

      export default async function handler(req) {
        const token = process.env.REPLICATE_API_TOKEN;
          if (!token) return json({ error: "Token not set" }, 500);

            const url = new URL(req.url);

              if (url.searchParams.get("action") === "status") {
                  return json({ ok: true, credit: 10 });
                    }

                      if (req.method !== "POST") return json({ error: "Method" }, 405);

                        try {
                            const { model, prompt } = await req.json();
                                if (!prompt) return json({ error: "Prompt required" }, 400);

                                    const modelName = MODELS[model] || MODELS.ltx;
                                        const cost = COSTS[model] || 0.05;

                                            const start = await fetch("https://api.replicate.com/v1/models/" + modelName + "/predictions", {
                                                  method: "POST",
                                                        headers: { "Authorization": "Token " + token, "Content-Type": "application/json" },
                                                              body: JSON.stringify({ input: { prompt } })
                                                                  });

                                                                      if (!start.ok) return json({ error: "Replicate: " + await start.text() }, 500);

                                                                          const pred = await start.json();
                                                                              let output = null, tries = 0;

                                                                                  while (tries < 150) {
                                                                                        await new Promise(r => setTimeout(r, 2000));
                                                                                              const s = await (await fetch("https://api.replicate.com/v1/predictions/" + pred.id, {
                                                                                                      headers: { "Authorization": "Token " + token }
                                                                                                            })).json();
                                                                                                                  if (s.status === "succeeded") { output = s.output; break; }
                                                                                                                        if (s.status === "failed") return json({ error: s.error || "Failed" }, 500);
                                                                                                                              tries++;
                                                                                                                                  }

                                                                                                                                      if (!output) return json({ error: "Timeout" }, 504);
                                                                                                                                          const video = Array.isArray(output) ? output[0] : output;
                                                                                                                                              return json({ video, cost: "$" + cost.toFixed(2) });

                                                                                                                                                } catch (e) { return json({ error: e.message }, 500); }
                                                                                                                                                }

                                                                                                                                                function json(data, status = 200) {
                                                                                                                                                  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
                                                                                                                                                  }
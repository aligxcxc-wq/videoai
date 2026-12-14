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

              // فحص الحالة (polling)
                if (url.searchParams.get("action") === "status") {
                    const id = url.searchParams.get("id");
                        if (!id) return json({ error: "No id" }, 400);
                            const r = await fetch("https://api.replicate.com/v1/predictions/" + id, {
                                  headers: { "Authorization": "Token " + token }
                                      });
                                          const t = await r.text();
                                              let s;
                                                  try { s = JSON.parse(t); } catch (e) { return json({ status: "processing" }); }
                                                      if (s.status === "succeeded") {
                                                            const v = Array.isArray(s.output) ? s.output[0] : s.output;
                                                                  return json({ status: "succeeded", video: v });
                                                                      }
                                                                          if (s.status === "failed") return json({ status: "failed", error: s.error || "Failed" });
                                                                              return json({ status: "processing" });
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

                                                                                                                                  const txt = await start.text();
                                                                                                                                      let pred;
                                                                                                                                          try { pred = JSON.parse(txt); } catch (e) { return json({ error: "Replicate: " + txt }, start.status); }
                                                                                                                                              if (!start.ok) return json({ error: "Replicate: " + (pred.detail || txt) }, start.status);

                                                                                                                                                  return json({ id: pred.id, cost: "$" + cost.toFixed(2) });
                                                                                                                                                    } catch (e) {
                                                                                                                                                        return json({ error: e.message }, 500);
                                                                                                                                                          }
                                                                                                                                                          }

                                                                                                                                                          function json(data, status = 200) {
                                                                                                                                                            return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
                                                                                                                                                            }
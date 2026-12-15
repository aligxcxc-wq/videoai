 export const config = { runtime: 'nodejs' };

const COSTS = { fast: 0.05, audio: 0.30, cinematic: 0.50 };

function buildInput(model, prompt, duration, resolution, image) {
      const d = parseInt(duration) || 5;
        const res = resolution || '720p';
          const neg = 'low quality, blurry, distorted, watermark';

            if (image) {
                    if (model === 'cinematic') {
                              const map = { '480p': '512p', '720p': '768p', '1080p': '1080p' };
                                    let r = map[res] || '768p';
                                          let dur = d >= 10 ? 10 : 6;
                                                if (r === '1080p') dur = 6;
                                                      return { model: 'minimax/hailuo-02', input: { first_frame_image: image, prompt, duration: dur, resolution: r } };
                    }
                        const m = model === 'fast' ? 'wan-video/wan-2.5-i2v-fast' : 'wan-video/wan-2.5-i2v';
                            return { model: m, input: { image, prompt, duration: d, resolution: res, negative_prompt: neg } };
                }

                  if (model === 'cinematic') {
                        const map = { '480p': '512p', '720p': '768p', '1080p': '1080p' };
                            let r = map[res] || '768p';
                                let dur = d >= 10 ? 10 : 6;
                                    if (r === '1080p') dur = 6;
                                        return { model: 'minimax/hailuo-02', input: { prompt, duration: dur, resolution: r } };
                  }
                    if (model === 'audio') {
                            const sizeMap = { '480p': '832*480', '720p': '1280*720', '1080p': '1920*1080' };
                                return { model: 'wan-video/wan-2.5-t2v', input: { prompt, duration: d, size: sizeMap[res] || '1280*720', negative_prompt: neg } };
                    }
                      const resMap = { '480p': '480p', '720p': '720p', '1080p': '720p' };
                        return { model: 'bytedance/seedance-1-lite', input: { prompt, duration: d, resolution: resMap[res] || '720p' } };
                }

                export default async function handler(req) {
                      const token = process.env.REPLICATE_API_TOKEN;
                        if (!token) return json({ error: "Token not set" }, 500);

                          const url = new URL(req.url);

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
                                                                    const { model, prompt, duration, resolution, image } = await req.json();
                                                                        if (!prompt) return json({ error: "Prompt required" }, 400);

                                                                            const built = buildInput(model, prompt, duration, resolution, image);
                                                                                const cost = COSTS[model] || 0.05;

                                                                                    let start = null, startText = "", tries = 0;
                                                                                        while (tries < 3) {
                                                                                                  start = await fetch("https://api.replicate.com/v1/models/" + built.model + "/predictions", {
                                                                                                            method: "POST",
                                                                                                                    headers: { "Authorization": "Token " + token, "Content-Type": "application/json" },
                                                                                                                            body: JSON.stringify({ input: built.input })
                                                                                                  });
                                                                                                        startText = await start.text();
                                                                                                              if (start.ok) break;
                                                                                                                    tries++;
                                                                                                                          await new Promise(r => setTimeout(r, 3000));
                                                                                                }

                                                                                                    if (!start.ok) return json({ error: "Replicate: " + startText }, start.status);
                                                                                                        let pred;
                                                                                                            try { pred = JSON.parse(startText); } catch (e) { return json({ error: "Bad response" }, 500); }

                                                                                                                return json({ id: pred.id, cost: "$" + cost.toFixed(2) });
                                                                                            } catch (e) {
                                                                                                    return json({ error: e.message }, 500);
                                                                                            }
                                                                                        }

                                                                                        function json(data, status = 200) {
                                                                                              return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
                                                                                        }
                                                                                                  }
                                            )
                    }
            }
}
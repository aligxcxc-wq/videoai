export const config = { runtime: 'nodejs' };

const COSTS = { fast: 0.05, audio: 0.30, cinematic: 0.50 };

const WAN_SIZE = {
  '16:9': { '480p':'832*480', '720p':'1280*720', '1080p':'1920*1080' },
    '9:16': { '480p':'480*832', '720p':'720*1280', '1080p':'1080*1920' },
      '1:1':  { '480p':'624*624', '720p':'1024*1024', '1080p':'1024*1024' }
      };

      function buildInput(model, prompt, duration, resolution, image, aspect) {
        const d = parseInt(duration) || 5;
          const res = resolution || '720p';
            const ar = aspect || '16:9';
              const neg = 'low quality, blurry, distorted, watermark, extra limbs, extra fingers, morphing';

                if (image) {
                    if (model === 'cinematic') {
                          const map = { '480p':'512p','720p':'768p','1080p':'1080p' };
                                let r = map[res] || '768p';
                                      let dur = d >= 10 ? 10 : 6;
                                            if (r === '1080p') dur = 6;
                                                  return { model:'minimax/hailuo-02', input:{ first_frame_image:image, prompt, duration:dur, resolution:r } };
                                                      }
                                                          const m = model === 'fast' ? 'wan-video/wan-2.5-i2v-fast' : 'wan-video/wan-2.5-i2v';
                                                              return { model:m, input:{ image, prompt, duration:d, resolution:res, negative_prompt:neg } };
                                                                }

                                                                  if (model === 'cinematic') {
                                                                      const map = { '480p':'512p','720p':'768p','1080p':'1080p' };
                                                                          let r = map[res] || '768p';
                                                                              let dur = d >= 10 ? 10 : 6;
                                                                                  if (r === '1080p') dur = 6;
                                                                                      return { model:'minimax/hailuo-02', input:{ prompt, duration:dur, resolution:r } };
                                                                                        }
                                                                                          if (model === 'audio') {
                                                                                              const size = (WAN_SIZE[ar] && WAN_SIZE[ar][res]) || '1280*720';
                                                                                                  return { model:'wan-video/wan-2.5-t2v', input:{ prompt, duration:d, size, negative_prompt:neg } };
                                                                                                    }
                                                                                                      const resMap = { '480p':'480p','720p':'720p','1080p':'720p' };
                                                                                                        return { model:'bytedance/seedance-1-lite', input:{ prompt, duration:d, resolution:resMap[res]||'720p', aspect_ratio:ar } };
                                                                                                        }

                                                                                                        function end(res, status, data) {
                                                                                                          res.writeHead(status, { 'Content-Type':'application/json' });
                                                                                                            res.end(JSON.stringify(data));
                                                                                                            }

                                                                                                            export default async function handler(req, res) {
                                                                                                              const token = process.env.REPLICATE_API_TOKEN;
                                                                                                                if (!token) return end(res, 500, { error:"Token not set" });

                                                                                                                  const url = new URL(req.url, 'https://app.vercel.app');

                                                                                                                    if (url.searchParams.get("action") === "status") {
                                                                                                                        const id = url.searchParams.get("id");
                                                                                                                            if (!id) return end(res, 400, { error:"No id" });
                                                                                                                                const r = await fetch("https://api.replicate.com/v1/predictions/"+id, { headers:{ "Authorization":"Token "+token } });
                                                                                                                                    const t = await r.text();
                                                                                                                                        let s; try { s = JSON.parse(t); } catch(e){ return end(res,200,{status:"processing"}); }
                                                                                                                                            if (s.status === "succeeded") { const v = Array.isArray(s.output)?s.output[0]:s.output; return end(res,200,{status:"succeeded",video:v}); }
                                                                                                                                                if (s.status === "failed") return end(res,200,{status:"failed",error:s.error||"Failed"});
                                                                                                                                                    return end(res,200,{status:"processing"});
                                                                                                                                                      }

                                                                                                                                                        if (req.method !== "POST") return end(res, 405, { error:"Method" });

                                                                                                                                                          try {
                                                                                                                                                              let body=''; for await (const c of req) body+=c;
                                                                                                                                                                  const { model, prompt, duration, resolution, image, aspect } = JSON.parse(body);
                                                                                                                                                                      if (!prompt) return end(res,400,{error:"Prompt required"});

                                                                                                                                                                          const built = buildInput(model,prompt,duration,resolution,image,aspect);
                                                                                                                                                                              const cost = COSTS[model]||0.05;

                                                                                                                                                                                  let start=null, startText="", tries=0;
                                                                                                                                                                                      while (tries<3) {
                                                                                                                                                                                            start = await fetch("https://api.replicate.com/v1/models/"+built.model+"/predictions",{
                                                                                                                                                                                                    method:"POST",
                                                                                                                                                                                                            headers:{ "Authorization":"Token "+token, "Content-Type":"application/json" },
                                                                                                                                                                                                                    body: JSON.stringify({ input: built.input })
                                                                                                                                                                                                                          });
                                                                                                                                                                                                                                startText = await start.text();
                                                                                                                                                                                                                                      if (start.ok) break;
                                                                                                                                                                                                                                            tries++;
                                                                                                                                                                                                                                                  await new Promise(r=>setTimeout(r,8000));
                                                                                                                                                                                                                                                      }
                                                                                                                                                                                                                                                          if (!start.ok) return end(res,500,{error:"Replicate: "+startText});
                                                                                                                                                                                                                                                              let pred; try { pred = JSON.parse(startText); } catch(e){ return end(res,500,{error:"Bad response"}); }

                                                                                                                                                                                                                                                                  return end(res,200,{ id:pred.id, cost:"$"+cost.toFixed(2) });
                                                                                                                                                                                                                                                                    } catch(e){ return end(res,500,{error:e.message}); }
                                                                                                                                                                                                                                                                    }
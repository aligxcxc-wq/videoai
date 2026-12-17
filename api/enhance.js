export const config = { runtime: 'nodejs' };

export default async function handler(req, res) {
  const geminiKey = process.env.GEMINI_API_KEY;
    if (!geminiKey) return end(res, 500, { error:"Gemini key not set" });
      
        if (req.method !== "POST") return end(res, 405, { error:"Method" });
          
            try {
                let body=''; for await (const c of req) body+=c;
                    const { prompt, language } = JSON.parse(body);
                        if (!prompt) return end(res, 400, { error:"Prompt required" });

                            const sysPrompt = `You are a precise prompt engineer for AI video generation. Convert the user's description (Arabic or English) into a detailed English video prompt.

                            STRICT RULES:
                            1. The LOCATION/SETTING is the MOST important element. If the user mentions any place (garden, park, beach, forest, home, street, mountain, room, etc.), you MUST include that exact place in your output. NEVER replace it with "gym" or "indoor studio".
                            2. Keep ALL elements the user wrote: subject, action, location, time of day, mood.
                            3. Add ONLY: lighting, camera angle, quality keywords (cinematic, 4k, realistic, smooth motion).
                            4. Do NOT invent a new location. Do NOT delete the user's location.
                            5. Output ONLY the final English prompt. No quotes, no explanation, no intro. Max 70 words.

                            Example:
                            User: "رجل يرفع أثقال في حديقة المنزل"
                            Output: "a man lifting weights in his home garden, outdoor backyard setting, green grass and plants around him, natural daylight, cinematic medium shot, realistic motion, 4k quality"`;

                                const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key='+geminiKey, {
                                      method: 'POST',
                                            headers: { 'Content-Type':'application/json' },
                                                  body: JSON.stringify({
                                                          contents: [{ parts: [{ text: prompt }] }],
                                                                  systemInstruction: { parts: [{ text: sysPrompt }] },
                                                                          generationConfig: { temperature: 0.5, maxOutputTokens: 300 }
                                                                                })
                                                                                    });
                                                                                        const d = await r.json();
                                                                                            if (!r.ok) return end(res, 500, { error: d.error?.message || 'Gemini error' });
                                                                                                const enhanced = d.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
                                                                                                    if (!enhanced) return end(res, 500, { error: "Empty response" });
                                                                                                        return end(res, 200, { enhanced });
                                                                                                          } catch(e) { return end(res, 500, { error:e.message }); }
                                                                                                          }

                                                                                                          function end(res, status, data) {
                                                                                                            res.writeHead(status, { 'Content-Type':'application/json' });
                                                                                                              res.end(JSON.stringify(data));
                                                                                                              }
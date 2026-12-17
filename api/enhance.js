export const config = { runtime: 'nodejs' };

export default async function handler(req, res) {
  const geminiKey = process.env.GEMINI_API_KEY;
    if (!geminiKey) return end(res, 500, { error:"Gemini key not set" });
      
        if (req.method !== "POST") return end(res, 405, { error:"Method" });
          
            try {
                let body=''; for await (const c of req) body+=c;
                    const { prompt, language } = JSON.parse(body);
                        if (!prompt) return end(res, 400, { error:"Prompt required" });

                            const sysPrompt = 'You are a professional prompt engineer for AI video generation. Convert the user input (Arabic or English) into a detailed, cinematic English prompt. Include subject, action, environment, lighting, camera motion, and quality keywords. Output ONLY the final English prompt, no explanations, no quotes. Max 80 words.';

                                const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key='+geminiKey, {
                                      method: 'POST',
                                            headers: { 'Content-Type':'application/json' },
                                                  body: JSON.stringify({
                                                          contents: [{ parts: [{ text: prompt }] }],
                                                                  systemInstruction: { parts: [{ text: sysPrompt }] },
                                                                          generationConfig: { temperature: 0.7, maxOutputTokens: 300 }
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
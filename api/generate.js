export const config = { runtime: 'nodejs' };

const API = 'https://api.replicate.com/v1';
const COSTS = { fast: 0.05, audio: 0.30, cinematic: 0.50 };
const MAX_BODY = 4 * 1024 * 1024; // حد Vercel تقريباً 4.5MB
const MAX_PROMPT = 2000;
const NEGATIVE = 'low quality, blurry, distorted, watermark';

const HAILUO_RES = { '480p': '512p', '720p': '768p', '1080p': '1080p' };
const WAN_SIZE = { '480p': '832*480', '720p': '1280*720', '1080p': '1920*1080' };
const SEEDANCE_RES = { '480p': '480p', '720p': '720p', '1080p': '720p' };

// ---------- Helpers ----------

function send(res, status, data) {
  res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
            });
              res.end(JSON.stringify(data));
              }

              const httpError = (status, message) => Object.assign(new Error(message), { status });
              const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

              async function readJson(req) {
                // Vercel يحلل الـ body تلقائياً في أغلب الحالات
                  if (req.body !== undefined && req.body !== null) {
                      return typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
                        }
                          const chunks = [];
                            let size = 0;
                              for await (const chunk of req) {
                                  size += chunk.length;
                                      if (size > MAX_BODY) throw httpError(413, 'Request too large');
                                          chunks.push(chunk);
                                            }
                                              // Buffer.concat يحمي الحروف العربية من التلف عند تقسيم الـ chunks
                                                return JSON.parse(Buffer.concat(chunks).toString('utf8'));
                                                }

                                                async function replicate(token, path, options = {}, retries = 0) {
                                                  for (let attempt = 0; ; attempt++) {
                                                      const r = await fetch(API + path, {
                                                            ...options,
                                                                  headers: {
                                                                          Authorization: 'Bearer ' + token,
                                                                                  'Content-Type': 'application/json',
                                                                                        },
                                                                                              signal: AbortSignal.timeout(20000),
                                                                                                  });
                                                                                                      const retryable = r.status === 429 || r.status >= 500;
                                                                                                          if (r.ok || !retryable || attempt >= retries) return r;
                                                                                                              await r.body?.cancel();
                                                                                                                  await sleep(1000 * 2 ** attempt);
                                                                                                                    }
                                                                                                                    }

                                                                                                                    // ---------- بناء مدخلات النماذج ----------

                                                                                                                    function hailuo(prompt, d, res, image) {
                                                                                                                      const resolution = HAILUO_RES[res];
                                                                                                                        const duration = d >= 10 && resolution !== '1080p' ? 10 : 6;
                                                                                                                          const input = { prompt, duration, resolution };
                                                                                                                            if (image) input.first_frame_image = image;
                                                                                                                              return { model: 'minimax/hailuo-02', input };
                                                                                                                              }

                                                                                                                              function buildInput(model, prompt, duration, resolution, image) {
                                                                                                                                const d = parseInt(duration, 10) || 5;
                                                                                                                                  const res = WAN_SIZE[resolution] ? resolution : '720p';

                                                                                                                                    if (model === 'cinematic') return hailuo(prompt, d, res, image);

                                                                                                                                      const wanDuration = d >= 10 ? 10 : 5; // wan يقبل 5 أو 10 فقط

                                                                                                                                        if (image) {
                                                                                                                                            return {
                                                                                                                                                  model: model === 'fast' ? 'wan-video/wan-2.5-i2v-fast' : 'wan-video/wan-2.5-i2v',
                                                                                                                                                        input: { image, prompt, duration: wanDuration, resolution: res, negative_prompt: NEGATIVE },
                                                                                                                                                            };
                                                                                                                                                              }

                                                                                                                                                                if (model === 'audio') {
                                                                                                                                                                    return {
                                                                                                                                                                          model: 'wan-video/wan-2.5-t2v',
                                                                                                                                                                                input: { prompt, duration: wanDuration, size: WAN_SIZE[res], negative_prompt: NEGATIVE },
                                                                                                                                                                                    };
                                                                                                                                                                                      }

                                                                                                                                                                                        return {
                                                                                                                                                                                            model: 'bytedance/seedance-1-lite',
                                                                                                                                                                                                input: { prompt, duration: Math.min(Math.max(d, 2), 12), resolution: SEEDANCE_RES[res] },
                                                                                                                                                                                                  };
                                                                                                                                                                                                  }

                                                                                                                                                                                                  function validateImage(image) {
                                                                                                                                                                                                    if (image === undefined || image === null || image === '') return null;
                                                                                                                                                                                                      if (typeof image !== 'string') throw httpError(400, 'Invalid image');
                                                                                                                                                                                                        if (!/^https:\/\//i.test(image) && !/^data:image\/(png|jpe?g|webp);base64,/i.test(image)) {
                                                                                                                                                                                                            throw httpError(400, 'Image must be an https URL or a base64 image');
                                                                                                                                                                                                              }
                                                                                                                                                                                                                return image;
                                                                                                                                                                                                                }

                                                                                                                                                                                                                // ---------- المعالجات ----------

                                                                                                                                                                                                                async function handleStatus(res, token, id) {
                                                                                                                                                                                                                  // منع حقن مسارات في الرابط
                                                                                                                                                                                                                    if (!/^[a-z0-9]{8,40}$/i.test(id || '')) return send(res, 400, { error: 'Invalid id' });

                                                                                                                                                                                                                      const r = await replicate(token, '/predictions/' + id, {}, 1);

                                                                                                                                                                                                                        if (r.status === 404) return send(res, 404, { status: 'failed', error: 'Prediction not found' });

                                                                                                                                                                                                                          const data = await r.json().catch(() => null);
                                                                                                                                                                                                                            if (!r.ok || !data) return send(res, 200, { status: 'processing' }); // خطأ مؤقت: حاول لاحقاً

                                                                                                                                                                                                                              switch (data.status) {
                                                                                                                                                                                                                                  case 'succeeded': {
                                                                                                                                                                                                                                        const video = Array.isArray(data.output) ? data.output[0] : data.output;
                                                                                                                                                                                                                                              return send(res, 200, { status: 'succeeded', video });
                                                                                                                                                                                                                                                  }
                                                                                                                                                                                                                                                      case 'failed':
                                                                                                                                                                                                                                                          case 'canceled':
                                                                                                                                                                                                                                                                return send(res, 200, { status: 'failed', error: data.error || 'Generation ' + data.status });
                                                                                                                                                                                                                                                                    default:
                                                                                                                                                                                                                                                                          return send(res, 200, { status: 'processing' });
                                                                                                                                                                                                                                                                            }
                                                                                                                                                                                                                                                                            }

                                                                                                                                                                                                                                                                            async function handleCreate(req, res, token) {
                                                                                                                                                                                                                                                                              let body;
                                                                                                                                                                                                                                                                                try {
                                                                                                                                                                                                                                                                                    body = await readJson(req);
                                                                                                                                                                                                                                                                                      } catch (e) {
                                                                                                                                                                                                                                                                                          if (e.status) throw e;
                                                                                                                                                                                                                                                                                              throw httpError(400, 'Invalid JSON');
                                                                                                                                                                                                                                                                                                }

                                                                                                                                                                                                                                                                                                  const model = body.model || 'fast';
                                                                                                                                                                                                                                                                                                    if (!(model in COSTS)) return send(res, 400, { error: 'Unknown model' });

                                                                                                                                                                                                                                                                                                      const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
                                                                                                                                                                                                                                                                                                        if (!prompt) return send(res, 400, { error: 'Prompt required' });
                                                                                                                                                                                                                                                                                                          if (prompt.length > MAX_PROMPT) return send(res, 400, { error: 'Prompt too long' });

                                                                                                                                                                                                                                                                                                            const image = validateImage(body.image);
                                                                                                                                                                                                                                                                                                              const built = buildInput(model, prompt, body.duration, body.resolution, image);

                                                                                                                                                                                                                                                                                                                const r = await replicate(
                                                                                                                                                                                                                                                                                                                    token,
                                                                                                                                                                                                                                                                                                                        '/models/' + built.model + '/predictions',
                                                                                                                                                                                                                                                                                                                            { method: 'POST', body: JSON.stringify({ input: built.input }) },
                                                                                                                                                                                                                                                                                                                                2 // إعادة المحاولة فقط عند 429 أو أخطاء الخادم
                                                                                                                                                                                                                                                                                                                                  );

                                                                                                                                                                                                                                                                                                                                    if (!r.ok) {
                                                                                                                                                                                                                                                                                                                                        console.error('Replicate error', r.status, await r.text().catch(() => ''));
                                                                                                                                                                                                                                                                                                                                            return send(res, r.status === 429 ? 429 : 502, { error: 'Video service error' });
                                                                                                                                                                                                                                                                                                                                              }

                                                                                                                                                                                                                                                                                                                                                const pred = await r.json().catch(() => null);
                                                                                                                                                                                                                                                                                                                                                  if (!pred?.id) return send(res, 502, { error: 'Bad response from video service' });

                                                                                                                                                                                                                                                                                                                                                    return send(res, 200, { id: pred.id, cost: '$' + COSTS[model].toFixed(2) });
                                                                                                                                                                                                                                                                                                                                                    }

                                                                                                                                                                                                                                                                                                                                                    export default async function handler(req, res) {
                                                                                                                                                                                                                                                                                                                                                      try {
                                                                                                                                                                                                                                                                                                                                                          const token = process.env.REPLICATE_API_TOKEN;
                                                                                                                                                                                                                                                                                                                                                              if (!token) return send(res, 500, { error: 'Server not configured' });

                                                                                                                                                                                                                                                                                                                                                                  const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));

                                                                                                                                                                                                                                                                                                                                                                      if (url.searchParams.get('action') === 'status') {
                                                                                                                                                                                                                                                                                                                                                                            if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed' });
                                                                                                                                                                                                                                                                                                                                                                                  return await handleStatus(res, token, url.searchParams.get('id'));
                                                                                                                                                                                                                                                                                                                                                                                      }

                                                                                                                                                                                                                                                                                                                                                                                          if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
                                                                                                                                                                                                                                                                                                                                                                                              return await handleCreate(req, res, token);
                                                                                                                                                                                                                                                                                                                                                                                                } catch (e) {
                                                                                                                                                                                                                                                                                                                                                                                                    if (e.status) return send(res, e.status, { error: e.message });
                                                                                                                                                                                                                                                                                                                                                                                                        console.error(e);
                                                                                                                                                                                                                                                                                                                                                                                                            return send(res, 500, { error: 'Internal error' });
                                                                                                                                                                                                                                                                                                                                                                                                              }
                                                                                                                                                                                                                                                                                                                                                                                                              }
                                                                                                                                                                                                                                                                                                                                                                                                              
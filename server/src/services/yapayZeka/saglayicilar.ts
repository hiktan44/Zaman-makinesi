import { randomInt } from 'crypto';
import { CozulmusGorsel } from './girdi';

/**
 * Sağlayıcı bağdaştırıcıları. Anahtarlar yalnızca bu süreçte, ortam değişkenlerinden okunur
 * (VITE_ öneki YOK). Hata mesajları kullanıcıya gitmez; denetleyici genel bir mesaj döner.
 */

type Ortam = Record<string, string | undefined>;
type Getir = typeof fetch;

export class SaglayiciHatasi extends Error {}

const GEMINI_TABAN = 'https://generativelanguage.googleapis.com/v1beta/models';
const KIE_TABAN = 'https://api.kie.ai/api/v1';
const KIE_YUKLEME = 'https://kieai.redpandaai.co/api/file-base64-upload';
const FAL_KUYRUK = 'https://queue.fal.run';
const YEDEK_TABAN = 'https://image.pollinations.ai/prompt';

const VARSAYILAN_GEMINI_MODELLERI = ['gemini-2.5-flash-image', 'gemini-3-pro-image-preview'];
const AZAMI_SONUC_BAYT = 20 * 1024 * 1024;

const bekle = (ms: number) => new Promise(r => setTimeout(r, ms));
const temiz = (v: string | undefined) => (v || '').trim();

export function anahtarlar(ortam: Ortam = process.env) {
  return {
    gemini: temiz(ortam.GEMINI_API_KEY),
    kie: temiz(ortam.KIE_API_KEY),
    fal: temiz(ortam.FAL_KEY),
  };
}

export function yedekGorselAcik(ortam: Ortam = process.env): boolean {
  return temiz(ortam.AI_YEDEK_GORSEL) !== '0';
}

export function geminiModelleri(ortam: Ortam = process.env): string[] {
  const liste = temiz(ortam.GEMINI_IMAGE_MODEL).split(',').map(s => s.trim()).filter(Boolean);
  return Array.from(new Set(liste.length ? liste : VARSAYILAN_GEMINI_MODELLERI));
}

async function govdeOzeti(r: Response): Promise<string> {
  try {
    return (await r.text()).replace(/\s+/g, ' ').slice(0, 200);
  } catch {
    return '';
  }
}

/** Uzak görseli indirip data URL'e çevirir (tuval işlemleri için aynı köken). */
async function gorseliIndir(url: string, f: Getir, zamanAsimiMs: number): Promise<string> {
  if (!/^https:\/\//i.test(url)) throw new SaglayiciHatasi('sonuç adresi https değil');
  const r = await f(url, { signal: AbortSignal.timeout(zamanAsimiMs) });
  if (!r.ok) throw new SaglayiciHatasi(`sonuç indirilemedi HTTP ${r.status}`);
  const tur = (r.headers.get('content-type') || '').split(';')[0].trim();
  if (!tur.startsWith('image/')) throw new SaglayiciHatasi('sonuç görsel değil');
  const tampon = Buffer.from(await r.arrayBuffer());
  if (tampon.length === 0 || tampon.length > AZAMI_SONUC_BAYT) throw new SaglayiciHatasi('sonuç boyutu geçersiz');
  return `data:${tur};base64,${tampon.toString('base64')}`;
}

export async function geminiGorsel(anahtar: string, model: string, istem: string, gorsel: CozulmusGorsel, f: Getir = fetch): Promise<string> {
  const r = await f(`${GEMINI_TABAN}/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': anahtar },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: istem }, { inline_data: { mime_type: gorsel.mime, data: gorsel.base64 } }] }],
      generationConfig: { responseModalities: ['TEXT', 'IMAGE'] },
    }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!r.ok) throw new SaglayiciHatasi(`gemini ${model} HTTP ${r.status} ${await govdeOzeti(r)}`);
  const j: any = await r.json();
  const parcalar: any[] = j?.candidates?.[0]?.content?.parts ?? [];
  for (const p of parcalar) {
    const veri = p?.inlineData ?? p?.inline_data;
    if (veri?.data) return `data:${veri.mimeType ?? veri.mime_type ?? 'image/png'};base64,${veri.data}`;
  }
  throw new SaglayiciHatasi(`gemini ${model} görsel döndürmedi`);
}

export async function kieGorsel(anahtar: string, istem: string, gorsel: CozulmusGorsel, ortam: Ortam = process.env, f: Getir = fetch): Promise<string> {
  const basliklar = { 'Content-Type': 'application/json', Authorization: `Bearer ${anahtar}` };
  const yukle = await f(KIE_YUKLEME, {
    method: 'POST',
    headers: basliklar,
    body: JSON.stringify({ base64Data: `data:${gorsel.mime};base64,${gorsel.base64}`, uploadPath: 'zaman-makinesi', fileName: `portre-${Date.now()}.${gorsel.mime.split('/')[1]}` }),
    signal: AbortSignal.timeout(60_000),
  });
  const yj: any = await yukle.json().catch(() => ({}));
  const kaynakUrl = yj?.data?.downloadUrl || yj?.data?.fileUrl || yj?.data?.url;
  if (!yukle.ok || typeof kaynakUrl !== 'string') throw new SaglayiciHatasi(`kie yükleme HTTP ${yukle.status}`);

  const model = temiz(ortam.KIE_IMAGE_MODEL) || 'google/nano-banana-edit';
  const olustur = await f(`${KIE_TABAN}/jobs/createTask`, {
    method: 'POST',
    headers: basliklar,
    body: JSON.stringify({ model, input: { prompt: istem, image_urls: [kaynakUrl], output_format: 'png', image_size: '1:1' } }),
    signal: AbortSignal.timeout(30_000),
  });
  const oj: any = await olustur.json().catch(() => ({}));
  const gorevId = oj?.data?.taskId;
  if (!olustur.ok || oj?.code !== 200 || typeof gorevId !== 'string') throw new SaglayiciHatasi(`kie görev HTTP ${olustur.status}`);

  const son = Date.now() + 120_000;
  while (Date.now() < son) {
    await bekle(3000);
    const d = await f(`${KIE_TABAN}/jobs/recordInfo?taskId=${encodeURIComponent(gorevId)}`, { headers: basliklar, signal: AbortSignal.timeout(20_000) });
    if (!d.ok) continue;
    const dj: any = await d.json().catch(() => ({}));
    const durum = dj?.data?.state || dj?.data?.status;
    if (durum === 'success') {
      let cikti = dj.data.resultJson;
      if (typeof cikti === 'string') { try { cikti = JSON.parse(cikti); } catch { cikti = {}; } }
      const url = cikti?.resultUrls?.[0];
      if (typeof url !== 'string') throw new SaglayiciHatasi('kie sonuç adresi yok');
      return gorseliIndir(url, f, 60_000);
    }
    if (durum === 'fail' || durum === 'failed') throw new SaglayiciHatasi('kie görevi başarısız');
  }
  throw new SaglayiciHatasi('kie zaman aşımı');
}

/** Anahtarsız metinden görsel yedeği (eski istemci davranışı). Fotoğrafı kullanmaz. */
export async function yedekGorsel(istem: string, f: Getir = fetch): Promise<string> {
  const zengin = `masterpiece portrait, authentic historical period costume, ${istem}, ultra-realistic human face, detailed skin texture, period lighting and background, 8k resolution, cinematic photorealism`;
  const url = `${YEDEK_TABAN}/${encodeURIComponent(zengin)}?width=768&height=768&nologo=true&seed=${randomInt(100000, 1000000)}&model=flux`;
  return gorseliIndir(url, f, 30_000);
}

export type GorselKaynagi = 'gemini' | 'kie' | 'yedek';

export function gorselUretilebilir(ortam: Ortam = process.env): boolean {
  const a = anahtarlar(ortam);
  return Boolean(a.gemini || a.kie || yedekGorselAcik(ortam));
}

/**
 * Sağlayıcı zinciri: Gemini (modeller sırayla) -> Kie -> anahtarsız yedek.
 * Ayrıntılı hata sunucu günlüğüne yazılır, anahtar asla yazılmaz.
 */
export async function gorselUret(
  istem: { istem: string; yedekIstem: string },
  gorsel: CozulmusGorsel,
  ortam: Ortam = process.env,
  f: Getir = fetch,
): Promise<{ dataUrl: string; kaynak: GorselKaynagi }> {
  const a = anahtarlar(ortam);
  if (a.gemini) {
    for (const model of geminiModelleri(ortam)) {
      try {
        return { dataUrl: await geminiGorsel(a.gemini, model, istem.istem, gorsel, f), kaynak: 'gemini' };
      } catch (e) {
        console.warn('[ai] gorsel saglayici 1 basarisiz:', (e as Error).message);
      }
    }
  }
  if (a.kie) {
    try {
      return { dataUrl: await kieGorsel(a.kie, istem.istem, gorsel, ortam, f), kaynak: 'kie' };
    } catch (e) {
      console.warn('[ai] gorsel saglayici 2 basarisiz:', (e as Error).message);
    }
  }
  if (yedekGorselAcik(ortam)) {
    for (const metin of [istem.istem, istem.yedekIstem]) {
      try {
        return { dataUrl: await yedekGorsel(metin, f), kaynak: 'yedek' };
      } catch (e) {
        console.warn('[ai] gorsel yedegi basarisiz:', (e as Error).message);
      }
    }
  }
  throw new SaglayiciHatasi('hiçbir görsel sağlayıcısı sonuç vermedi');
}

// ---------------------------------------------------------------- video ----

export const VIDEO_KALITELERI = ['sinematik', 'hd', 'hizli'] as const;
export type VideoKalitesi = (typeof VIDEO_KALITELERI)[number];

const VIDEO_MODELLERI: Record<VideoKalitesi, { ortamAdi: string; varsayilan: string; govde: (istem: string, gorselUrl: string) => Record<string, unknown> }> = {
  sinematik: {
    ortamAdi: 'FAL_VIDEO_MODEL_SINEMATIK',
    varsayilan: 'fal-ai/veo2/image-to-video',
    govde: (prompt, image_url) => ({ prompt, image_url, aspect_ratio: '9:16', duration: '5s' }),
  },
  hd: {
    ortamAdi: 'FAL_VIDEO_MODEL_HD',
    varsayilan: 'fal-ai/kling-video/v1.5/pro/image-to-video',
    govde: (prompt, image_url) => ({ prompt, image_url, aspect_ratio: '9:16', duration: '5' }),
  },
  hizli: {
    ortamAdi: 'FAL_VIDEO_MODEL_HIZLI',
    varsayilan: 'fal-ai/minimax/video-01/image-to-video',
    govde: (prompt, image_url) => ({ prompt, image_url, prompt_optimizer: true }),
  },
};

export function videoKalitesi(deger: unknown): VideoKalitesi | null {
  return typeof deger === 'string' && (VIDEO_KALITELERI as readonly string[]).includes(deger) ? (deger as VideoKalitesi) : null;
}

export function videoModeli(kalite: VideoKalitesi, ortam: Ortam = process.env): string {
  const tanim = VIDEO_MODELLERI[kalite];
  const secilen = temiz(ortam[tanim.ortamAdi]);
  return /^[a-z0-9-]+\/[a-z0-9./_-]+$/i.test(secilen) ? secilen : tanim.varsayilan;
}

/** Sağlayıcının döndürdüğü kuyruk adresleri yalnızca kuyruk alan adına işaret edebilir. */
export function kuyrukAdresiGecerli(url: unknown): url is string {
  return typeof url === 'string' && url.startsWith(`${FAL_KUYRUK}/`) && !url.includes('..');
}

function falBaslik(anahtar: string) {
  return { Authorization: anahtar.startsWith('Key ') ? anahtar : `Key ${anahtar}` };
}

export async function videoGonder(
  anahtar: string,
  kalite: VideoKalitesi,
  istem: string,
  gorsel: CozulmusGorsel,
  ortam: Ortam = process.env,
  f: Getir = fetch,
): Promise<{ model: string; istekId: string; durumUrl: string; sonucUrl: string }> {
  const model = videoModeli(kalite, ortam);
  const govde = VIDEO_MODELLERI[kalite].govde(istem, `data:${gorsel.mime};base64,${gorsel.base64}`);
  const r = await f(`${FAL_KUYRUK}/${model}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...falBaslik(anahtar) },
    body: JSON.stringify(govde),
    signal: AbortSignal.timeout(60_000),
  });
  if (!r.ok) throw new SaglayiciHatasi(`video kuyruk HTTP ${r.status} ${await govdeOzeti(r)}`);
  const j: any = await r.json();
  const istekId = j?.request_id;
  if (typeof istekId !== 'string' || !/^[A-Za-z0-9-]{8,80}$/.test(istekId)) throw new SaglayiciHatasi('video istek kimliği yok');
  const durumUrl = kuyrukAdresiGecerli(j.status_url) ? j.status_url : `${FAL_KUYRUK}/${model}/requests/${istekId}/status`;
  const sonucUrl = kuyrukAdresiGecerli(j.response_url) ? j.response_url : `${FAL_KUYRUK}/${model}/requests/${istekId}`;
  return { model, istekId, durumUrl, sonucUrl };
}

export type VideoDurumu =
  | { tur: 'bekliyor'; asama: 'kuyrukta' | 'isleniyor'; sira?: number }
  | { tur: 'tamam'; videoUrl: string }
  | { tur: 'hata'; neden: string }
  | { tur: 'gecici' };

export async function videoDurumu(anahtar: string, durumUrl: string, sonucUrl: string, f: Getir = fetch): Promise<VideoDurumu> {
  if (!kuyrukAdresiGecerli(durumUrl) || !kuyrukAdresiGecerli(sonucUrl)) return { tur: 'hata', neden: 'geçersiz kuyruk adresi' };
  let j: any;
  try {
    const r = await f(durumUrl, { headers: falBaslik(anahtar), signal: AbortSignal.timeout(20_000) });
    if (!r.ok) return { tur: 'gecici' };
    j = await r.json();
  } catch {
    return { tur: 'gecici' };
  }
  const durum = j?.status;
  if (durum === 'IN_QUEUE') {
    const sira = Number(j?.queue_position);
    return { tur: 'bekliyor', asama: 'kuyrukta', ...(Number.isFinite(sira) ? { sira } : {}) };
  }
  if (durum === 'IN_PROGRESS') return { tur: 'bekliyor', asama: 'isleniyor' };
  if (durum !== 'COMPLETED') {
    if (durum === 'FAILED' || durum === 'ERROR') return { tur: 'hata', neden: `durum ${durum}` };
    return { tur: 'gecici' };
  }
  try {
    const r = await f(sonucUrl, { headers: falBaslik(anahtar), signal: AbortSignal.timeout(30_000) });
    if (r.status >= 500) return { tur: 'gecici' };
    if (!r.ok) return { tur: 'hata', neden: `sonuç HTTP ${r.status}` };
    const s: any = await r.json();
    const url = s?.video?.url || s?.video_url || s?.output?.url || s?.data?.video?.url;
    if (typeof url !== 'string' || !/^https:\/\//i.test(url)) return { tur: 'hata', neden: 'video adresi yok' };
    return { tur: 'tamam', videoUrl: url };
  } catch {
    return { tur: 'gecici' };
  }
}

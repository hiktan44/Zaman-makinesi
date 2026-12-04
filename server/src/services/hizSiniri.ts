import { NextFunction, Request, RequestHandler, Response } from 'express';
import { query } from '../config/database';

/**
 * Veritabanı tabanlı sabit pencere hız sınırlayıcı.
 * Ek altyapı yok: tek tablo, tek INSERT ... ON CONFLICT sorgusu.
 * Sınırlayıcı hata verirse istek geçirilir (fail-open), ürün düşmez.
 */

type AnahtarTuru = 'ip' | 'kullanici';

interface Kural {
  limit: number;
  pencereSn: number;
  anahtar: AnahtarTuru;
}

// Tek kural tablosu: limitleri buradan değiştir.
export const KURALLAR = {
  giris: { limit: 10, pencereSn: 15 * 60, anahtar: 'ip' },
  kayit: { limit: 5, pencereSn: 60 * 60, anahtar: 'ip' },
  ai_gorsel_ip: { limit: 60, pencereSn: 60, anahtar: 'ip' },
  // Toplu "tüm çağlar" üretimi sırayla ~15 istek/dk yapar; 30 bu akışa yer bırakır.
  ai_gorsel: { limit: 30, pencereSn: 60, anahtar: 'kullanici' },
  ai_video_ip: { limit: 30, pencereSn: 60 * 60, anahtar: 'ip' },
  ai_video: { limit: 10, pencereSn: 60 * 60, anahtar: 'kullanici' },
  // Durum sorgusu istemci tarafından birkaç saniyede bir çağrılır; cömert tutulur.
  ai_video_durum: { limit: 120, pencereSn: 60, anahtar: 'kullanici' },
} satisfies Record<string, Kural>;

export type KuralAdi = keyof typeof KURALLAR;

type Sorgu = (text: string, params?: unknown[]) => Promise<{ rows: any[] }>;

export async function initHizSiniri(sorgu: Sorgu = query) {
  await sorgu(`CREATE TABLE IF NOT EXISTS hiz_siniri (
    anahtar TEXT NOT NULL,
    pencere BIGINT NOT NULL,
    sayac INTEGER NOT NULL DEFAULT 0,
    bitis TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (anahtar, pencere)
  )`);
}

/** Proxy arkasında: x-forwarded-for'un ilk değeri, sonra x-real-ip. */
export function istemciIp(req: Pick<Request, 'headers' | 'socket'>): string {
  const xff = req.headers['x-forwarded-for'];
  const ilk = (Array.isArray(xff) ? xff[0] : xff)?.split(',')[0]?.trim();
  if (ilk) return ilk.slice(0, 64);
  const xr = req.headers['x-real-ip'];
  const gercek = (Array.isArray(xr) ? xr[0] : xr)?.trim();
  if (gercek) return gercek.slice(0, 64);
  return req.socket?.remoteAddress || 'bilinmiyor';
}

export async function say(
  kuralAdi: KuralAdi,
  kimlik: string,
  simdi: number = Date.now(),
  sorgu: Sorgu = query,
): Promise<{ asildi: boolean; kalanSn: number; sayac: number }> {
  const kural = KURALLAR[kuralAdi];
  const pencereMs = kural.pencereSn * 1000;
  const pencere = Math.floor(simdi / pencereMs);
  const bitis = new Date((pencere + 1) * pencereMs);
  const sonuc = await sorgu(
    `INSERT INTO hiz_siniri (anahtar, pencere, sayac, bitis) VALUES ($1, $2, 1, $3)
     ON CONFLICT (anahtar, pencere) DO UPDATE SET sayac = hiz_siniri.sayac + 1
     RETURNING sayac`,
    [`${kuralAdi}:${kimlik}`, pencere, bitis],
  );
  const sayac = Number(sonuc.rows[0]?.sayac ?? 0);
  if (sayac === 1) {
    // Fırsatçı temizlik: ayrı cron yok.
    sorgu("DELETE FROM hiz_siniri WHERE bitis < now() - interval '24 hours'").catch(() => undefined);
  }
  const kalanSn = Math.max(1, Math.ceil((bitis.getTime() - simdi) / 1000));
  return { asildi: sayac > kural.limit, kalanSn, sayac };
}

export function hizSiniri(kuralAdi: KuralAdi, sorgu: Sorgu = query): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction) => {
    const kural = KURALLAR[kuralAdi];
    const kimlik = kural.anahtar === 'kullanici' && req.user
      ? `u${req.user.id}`
      : `ip${istemciIp(req)}`;
    try {
      const durum = await say(kuralAdi, kimlik, Date.now(), sorgu);
      if (durum.asildi) {
        const dakika = Math.max(1, Math.ceil(durum.kalanSn / 60));
        res.set('Retry-After', String(durum.kalanSn));
        return res.status(429).json({
          error: `Çok fazla deneme yaptınız. Lütfen ${dakika} dakika sonra tekrar deneyin.`,
          kod: 'hiz_siniri',
          tekrarSn: durum.kalanSn,
        });
      }
    } catch {
      console.warn(`[hiz-siniri] ${kuralAdi} sayacı yazılamadı, istek geçiriliyor`);
    }
    next();
  };
}

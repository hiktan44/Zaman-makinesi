import { getClient } from '../config/database';

/**
 * Atomik kredi defteri.
 * - krediAyir: sağlayıcı çağrısından ÖNCE krediyi tek UPDATE ile ayırır (yarış yok, eksiye düşmez)
 *   ve aynı işlemde etkinlik kaydı açar.
 * - krediKesinlestir: başarıda kaydı "tamam" işaretler.
 * - krediIade: başarısızlıkta krediyi geri verir. Etkinlik kaydındaki credits_used koruması
 *   sayesinde aynı ayırma iki kez iade edilemez.
 */

export class YetersizKrediHatasi extends Error {
  constructor() {
    super('Yetersiz kredi');
  }
}

export type KrediEylemi = 'image_generation' | 'video_generation';

export interface Istemci {
  query: (text: string, params?: unknown[]) => Promise<{ rows: any[] }>;
  release: () => void;
}
export type IstemciAl = () => Promise<Istemci>;

const varsayilanIstemci: IstemciAl = () => getClient();

export async function islemIcinde<T>(fn: (c: Istemci) => Promise<T>, istemciAl: IstemciAl = varsayilanIstemci): Promise<T> {
  const c = await istemciAl();
  try {
    await c.query('BEGIN');
    const sonuc = await fn(c);
    await c.query('COMMIT');
    return sonuc;
  } catch (e) {
    await c.query('ROLLBACK').catch(() => undefined);
    throw e;
  } finally {
    c.release();
  }
}

export async function krediAyir(
  kullaniciId: number,
  miktar: number,
  eylem: KrediEylemi,
  aciklama: string,
  ek: Record<string, unknown> = {},
  istemciAl: IstemciAl = varsayilanIstemci,
): Promise<{ hareketId: number; kalanKredi: number }> {
  if (!Number.isInteger(miktar) || miktar <= 0) throw new Error('Geçersiz kredi miktarı');
  return islemIcinde(async c => {
    const kullanici = await c.query(
      `UPDATE users SET credits = credits - $2, updated_at = CURRENT_TIMESTAMP
       WHERE id = $1 AND credits >= $2 RETURNING credits`,
      [kullaniciId, miktar],
    );
    if (kullanici.rows.length === 0) throw new YetersizKrediHatasi();
    const hareket = await c.query(
      `INSERT INTO user_activities (user_id, action_type, credits_used, description, metadata)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [kullaniciId, eylem, miktar, aciklama, JSON.stringify({ ...ek, durum: 'ayrildi' })],
    );
    return { hareketId: Number(hareket.rows[0].id), kalanKredi: Number(kullanici.rows[0].credits) };
  }, istemciAl);
}

export async function krediKesinlestir(
  hareketId: number,
  ek: Record<string, unknown> = {},
  istemciAl: IstemciAl = varsayilanIstemci,
): Promise<void> {
  const c = await istemciAl();
  try {
    await c.query(
      `UPDATE user_activities SET metadata = COALESCE(metadata, '{}'::jsonb) || $2::jsonb WHERE id = $1`,
      [hareketId, JSON.stringify({ ...ek, durum: 'tamam' })],
    );
  } finally {
    c.release();
  }
}

/** Açık bir işlem içinde iade. İade yapılmışsa ya da kayıt yoksa null döner. */
export async function iadeEt(
  c: Istemci,
  kullaniciId: number,
  hareketId: number,
  miktar: number,
  neden: string,
): Promise<number | null> {
  const hareket = await c.query(
    `UPDATE user_activities
     SET credits_used = 0,
         metadata = COALESCE(metadata, '{}'::jsonb) || $4::jsonb
     WHERE id = $1 AND user_id = $2 AND credits_used = $3
     RETURNING id`,
    [hareketId, kullaniciId, miktar, JSON.stringify({ durum: 'iade', iade: miktar, neden: neden.slice(0, 120) })],
  );
  if (hareket.rows.length === 0) return null;
  const kullanici = await c.query(
    `UPDATE users SET credits = credits + $2, updated_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING credits`,
    [kullaniciId, miktar],
  );
  return kullanici.rows.length ? Number(kullanici.rows[0].credits) : null;
}

export async function krediIade(
  kullaniciId: number,
  hareketId: number,
  miktar: number,
  neden: string,
  istemciAl: IstemciAl = varsayilanIstemci,
): Promise<number | null> {
  return islemIcinde(c => iadeEt(c, kullaniciId, hareketId, miktar, neden), istemciAl);
}

import { query } from '../../config/database';
import { iadeEt, islemIcinde, IstemciAl } from '../krediDefteri';

/**
 * Uzun süren video işleri. Sağlayıcı kuyruk adresleri ve model kimliği yalnız burada,
 * sunucuda saklanır; istemci yalnızca iş kimliğini görür.
 */

type Sorgu = (text: string, params?: unknown[]) => Promise<{ rows: any[] }>;

export const IS_ZAMAN_ASIMI_MS = 20 * 60 * 1000;

export interface VideoIsi {
  id: string;
  user_id: number;
  hareket_id: number;
  kredi: number;
  durum: 'bekliyor' | 'tamam' | 'hata';
  durum_url: string;
  sonuc_url: string;
  video_url: string | null;
  olusturma: Date;
}

export async function initYapayZekaIsleri(sorgu: Sorgu = query) {
  await sorgu(`CREATE TABLE IF NOT EXISTS ai_isleri (
    id UUID PRIMARY KEY,
    user_id INTEGER NOT NULL,
    hareket_id INTEGER NOT NULL,
    kredi INTEGER NOT NULL,
    model TEXT NOT NULL,
    saglayici_istek TEXT NOT NULL,
    durum_url TEXT NOT NULL,
    sonuc_url TEXT NOT NULL,
    video_url TEXT,
    durum TEXT NOT NULL CHECK (durum IN ('bekliyor','tamam','hata')),
    hata TEXT,
    olusturma TIMESTAMPTZ NOT NULL DEFAULT now(),
    guncelleme TIMESTAMPTZ NOT NULL DEFAULT now()
  )`);
  await sorgu('CREATE INDEX IF NOT EXISTS ai_isleri_kullanici_idx ON ai_isleri (user_id, olusturma DESC)');
}

export async function isEkle(
  is: { id: string; userId: number; hareketId: number; kredi: number; model: string; istekId: string; durumUrl: string; sonucUrl: string },
  sorgu: Sorgu = query,
) {
  await sorgu(
    `INSERT INTO ai_isleri (id, user_id, hareket_id, kredi, model, saglayici_istek, durum_url, sonuc_url, durum)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'bekliyor')`,
    [is.id, is.userId, is.hareketId, is.kredi, is.model, is.istekId, is.durumUrl, is.sonucUrl],
  );
}

export async function isGetir(id: string, kullaniciId: number, sorgu: Sorgu = query): Promise<VideoIsi | null> {
  const r = await sorgu(
    `SELECT id, user_id, hareket_id, kredi, durum, durum_url, sonuc_url, video_url, olusturma
     FROM ai_isleri WHERE id = $1 AND user_id = $2`,
    [id, kullaniciId],
  );
  return (r.rows[0] as VideoIsi) ?? null;
}

export async function isTamamla(id: string, videoUrl: string, sorgu: Sorgu = query): Promise<boolean> {
  const r = await sorgu(
    `UPDATE ai_isleri SET durum = 'tamam', video_url = $2, guncelleme = now()
     WHERE id = $1 AND durum = 'bekliyor' RETURNING id`,
    [id, videoUrl],
  );
  return r.rows.length > 0;
}

/** İşi hata ile kapatır ve krediyi aynı işlemde iade eder. Zaten kapanmışsa null döner. */
export async function isHataylaKapat(id: string, neden: string, istemciAl?: IstemciAl): Promise<{ kalanKredi: number | null } | null> {
  return islemIcinde(async c => {
    const r = await c.query(
      `UPDATE ai_isleri SET durum = 'hata', hata = $2, guncelleme = now()
       WHERE id = $1 AND durum = 'bekliyor'
       RETURNING user_id, hareket_id, kredi`,
      [id, neden.slice(0, 200)],
    );
    if (r.rows.length === 0) return null;
    const { user_id, hareket_id, kredi } = r.rows[0];
    const kalanKredi = await iadeEt(c, Number(user_id), Number(hareket_id), Number(kredi), neden);
    return { kalanKredi };
  }, istemciAl);
}

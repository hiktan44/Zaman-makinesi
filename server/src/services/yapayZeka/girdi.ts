/**
 * Yapay zekâ uçlarının girdi doğrulaması. Sağlayıcıya giden her şey burada daraltılır.
 */

export const AZAMI_GORSEL_BAYT = 8 * 1024 * 1024; // çözülmüş görsel en fazla 8 MB
export const AZAMI_NOT_UZUNLUGU = 300;

export interface CozulmusGorsel {
  mime: 'image/jpeg' | 'image/png' | 'image/webp';
  base64: string;
  bayt: number;
}

const DATA_URL = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/;

function imzaUyuyor(mime: CozulmusGorsel['mime'], bas: Buffer): boolean {
  if (mime === 'image/jpeg') return bas[0] === 0xff && bas[1] === 0xd8 && bas[2] === 0xff;
  if (mime === 'image/png') return bas.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  return bas.subarray(0, 4).toString('latin1') === 'RIFF' && bas.subarray(8, 12).toString('latin1') === 'WEBP';
}

/** data:image/...;base64,... biçimindeki görseli doğrular; geçersizse null döner. */
export function gorselCoz(deger: unknown): CozulmusGorsel | null {
  if (typeof deger !== 'string') return null;
  // Uzunluk denetimi regex'ten önce: base64 4/3 büyür, başlık için pay bırak.
  if (deger.length > Math.ceil(AZAMI_GORSEL_BAYT / 3) * 4 + 64) return null;
  const eslesme = DATA_URL.exec(deger);
  if (!eslesme) return null;
  const mime = eslesme[1] as CozulmusGorsel['mime'];
  const base64 = eslesme[2];
  const dolgu = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  const bayt = Math.floor((base64.length * 3) / 4) - dolgu;
  if (bayt < 64 || bayt > AZAMI_GORSEL_BAYT) return null;
  const bas = Buffer.from(base64.slice(0, 24), 'base64');
  if (!imzaUyuyor(mime, bas)) return null;
  return { mime, base64, bayt };
}

/** Dönem kimliği: küçük harf, rakam ve alt çizgi. */
export function donemKimligi(deger: unknown): string | null {
  if (typeof deger !== 'string') return null;
  return /^[a-z0-9_]{2,40}$/.test(deger) ? deger : null;
}

/** Kullanıcının video için yazdığı kısa yönetmen notu: kontrol karakterleri atılır, kısaltılır. */
export function yonetmenNotu(deger: unknown): string {
  if (typeof deger !== 'string') return '';
  return deger
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, AZAMI_NOT_UZUNLUGU);
}

export function isKimligi(deger: unknown): string | null {
  if (typeof deger !== 'string') return null;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(deger) ? deger : null;
}

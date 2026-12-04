import { randomUUID } from 'crypto';
import { Request, Response } from 'express';
import { krediAyir, krediIade, krediKesinlestir, YetersizKrediHatasi } from '../services/krediDefteri';
import { donemKimligi, gorselCoz, isKimligi, yonetmenNotu } from '../services/yapayZeka/girdi';
import { donemIstemi, videoIstemi } from '../services/yapayZeka/istemler';
import { IS_ZAMAN_ASIMI_MS, isEkle, isGetir, isHataylaKapat, isTamamla } from '../services/yapayZeka/isler';
import { anahtarlar, gorselUret, gorselUretilebilir, videoDurumu, videoGonder, videoKalitesi } from '../services/yapayZeka/saglayicilar';

/**
 * Dar kapsamlı yapay zekâ uçları. İstemci yalnızca fotoğraf + dönem kimliği (ya da video kalitesi)
 * gönderir; istem, model ve sağlayıcı sunucuda seçilir. Kredi sağlayıcı çağrısından önce atomik
 * ayrılır, başarısızlıkta iade edilir. Yanıtlarda sağlayıcı adı geçmez.
 */

function maliyet(ad: string, varsayilan: number): number {
  const n = Number(process.env[ad]);
  return Number.isInteger(n) && n > 0 ? n : varsayilan;
}

export const kredi = {
  gorsel: () => maliyet('AI_KREDI_GORSEL', 1),
  video: () => maliyet('AI_KREDI_VIDEO', 5),
};

const MESAJ = {
  girdi: 'Geçersiz fotoğraf ya da seçim. JPEG, PNG veya WEBP, en fazla 8 MB.',
  kredi: 'Yetersiz kredi. Lütfen kredi satın alın.',
  hazirDegil: 'Bu özellik şu anda kullanılamıyor. Lütfen daha sonra tekrar deneyin.',
  gorselHata: 'Görsel şu anda üretilemedi. Krediniz iade edildi.',
  videoHata: 'Video üretilemedi. Krediniz iade edildi.',
  sunucu: 'Sunucu hatası',
};

async function iadeDene(kullaniciId: number, hareketId: number, miktar: number, neden: string): Promise<number | null> {
  try {
    return await krediIade(kullaniciId, hareketId, miktar, neden);
  } catch {
    console.error('[ai] KREDI IADESI BASARISIZ', { kullaniciId, hareketId, miktar, neden });
    return null;
  }
}

export async function donemGorseli(req: Request, res: Response) {
  const kullanici = req.user!;
  const gorsel = gorselCoz(req.body?.image);
  const kimlik = donemKimligi(req.body?.eraId);
  const istem = kimlik ? donemIstemi(kimlik) : null;
  if (!gorsel || !kimlik || !istem) return res.status(400).json({ error: MESAJ.girdi, kod: 'gecersiz_girdi' });
  if (!gorselUretilebilir()) return res.status(503).json({ error: MESAJ.hazirDegil, kod: 'servis_hazir_degil' });

  const miktar = kredi.gorsel();
  let ayrim: { hareketId: number; kalanKredi: number };
  try {
    ayrim = await krediAyir(kullanici.id, miktar, 'image_generation', `Dönem görseli: ${kimlik}`, { eraId: kimlik });
  } catch (e) {
    if (e instanceof YetersizKrediHatasi) return res.status(402).json({ error: MESAJ.kredi, kod: 'yetersiz_kredi' });
    console.error('[ai] kredi ayrilamadi:', (e as Error).message);
    return res.status(500).json({ error: MESAJ.sunucu });
  }

  try {
    const sonuc = await gorselUret(istem, gorsel);
    await krediKesinlestir(ayrim.hareketId, { kaynak: sonuc.kaynak }).catch(() => console.warn('[ai] kayit kesinlestirilemedi'));
    res.set('Cache-Control', 'no-store');
    return res.json({ image: sonuc.dataUrl, kalanKredi: ayrim.kalanKredi });
  } catch (e) {
    console.warn('[ai] donem gorseli uretilemedi:', (e as Error).message);
    const kalanKredi = await iadeDene(kullanici.id, ayrim.hareketId, miktar, 'uretim_basarisiz');
    return res.status(502).json({ error: MESAJ.gorselHata, kod: 'uretim_basarisiz', kalanKredi });
  }
}

export async function videoBaslat(req: Request, res: Response) {
  const kullanici = req.user!;
  const gorsel = gorselCoz(req.body?.image);
  const kalite = videoKalitesi(req.body?.kalite ?? 'sinematik');
  const not = yonetmenNotu(req.body?.not);
  if (!gorsel || !kalite) return res.status(400).json({ error: MESAJ.girdi, kod: 'gecersiz_girdi' });
  const { fal } = anahtarlar();
  if (!fal) return res.status(503).json({ error: MESAJ.hazirDegil, kod: 'servis_hazir_degil' });

  const miktar = kredi.video();
  let ayrim: { hareketId: number; kalanKredi: number };
  try {
    ayrim = await krediAyir(kullanici.id, miktar, 'video_generation', `Video: ${kalite}`, { kalite });
  } catch (e) {
    if (e instanceof YetersizKrediHatasi) return res.status(402).json({ error: MESAJ.kredi, kod: 'yetersiz_kredi' });
    console.error('[ai] kredi ayrilamadi:', (e as Error).message);
    return res.status(500).json({ error: MESAJ.sunucu });
  }

  let gonderim: Awaited<ReturnType<typeof videoGonder>>;
  try {
    gonderim = await videoGonder(fal, kalite, videoIstemi(not), gorsel);
  } catch (e) {
    console.warn('[ai] video kuyruga alinamadi:', (e as Error).message);
    const kalanKredi = await iadeDene(kullanici.id, ayrim.hareketId, miktar, 'kuyruk_hatasi');
    return res.status(502).json({ error: MESAJ.videoHata, kod: 'uretim_basarisiz', kalanKredi });
  }

  const isId = randomUUID();
  try {
    await isEkle({ id: isId, userId: kullanici.id, hareketId: ayrim.hareketId, kredi: miktar, model: gonderim.model, istekId: gonderim.istekId, durumUrl: gonderim.durumUrl, sonucUrl: gonderim.sonucUrl });
  } catch (e) {
    console.error('[ai] video isi kaydedilemedi:', (e as Error).message);
    const kalanKredi = await iadeDene(kullanici.id, ayrim.hareketId, miktar, 'is_kaydi_hatasi');
    return res.status(500).json({ error: MESAJ.videoHata, kod: 'uretim_basarisiz', kalanKredi });
  }
  res.set('Cache-Control', 'no-store');
  return res.status(202).json({ isId, durum: 'bekliyor', kalanKredi: ayrim.kalanKredi });
}

export async function videoDurumGetir(req: Request, res: Response) {
  const kullanici = req.user!;
  const id = isKimligi(req.params.id);
  if (!id) return res.status(400).json({ error: 'Geçersiz iş kimliği.', kod: 'gecersiz_girdi' });
  res.set('Cache-Control', 'no-store');
  try {
    const is = await isGetir(id, kullanici.id);
    if (!is) return res.status(404).json({ error: 'İş bulunamadı.' });
    if (is.durum === 'tamam') return res.json({ durum: 'tamam', videoUrl: is.video_url });
    if (is.durum === 'hata') return res.json({ durum: 'hata', mesaj: MESAJ.videoHata });

    if (Date.now() - new Date(is.olusturma).getTime() > IS_ZAMAN_ASIMI_MS) {
      const kapanis = await isHataylaKapat(id, 'zaman_asimi');
      return res.json({ durum: 'hata', mesaj: MESAJ.videoHata, kalanKredi: kapanis?.kalanKredi ?? null });
    }

    const { fal } = anahtarlar();
    if (!fal) return res.json({ durum: 'bekliyor', asama: 'isleniyor' });
    const d = await videoDurumu(fal, is.durum_url, is.sonuc_url);
    if (d.tur === 'tamam') {
      await isTamamla(id, d.videoUrl);
      await krediKesinlestir(is.hareket_id).catch(() => console.warn('[ai] kayit kesinlestirilemedi'));
      return res.json({ durum: 'tamam', videoUrl: d.videoUrl });
    }
    if (d.tur === 'hata') {
      console.warn('[ai] video isi basarisiz:', d.neden);
      const kapanis = await isHataylaKapat(id, d.neden);
      return res.json({ durum: 'hata', mesaj: MESAJ.videoHata, kalanKredi: kapanis?.kalanKredi ?? null });
    }
    if (d.tur === 'bekliyor') return res.json({ durum: 'bekliyor', asama: d.asama, ...(d.sira !== undefined ? { sira: d.sira } : {}) });
    return res.json({ durum: 'bekliyor', asama: 'isleniyor' });
  } catch (e) {
    console.error('[ai] video durumu okunamadi:', (e as Error).message);
    return res.status(500).json({ error: MESAJ.sunucu });
  }
}

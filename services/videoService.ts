/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/*
 * Video üretimi: iş sunucuda kuyruğa alınır, istemci yalnızca kendi API'mizden durum sorar.
 */
import { t } from '../lib/i18n';
import { ApiHatasi, istek } from './apiClient';
import { gorseliHazirla } from './aiService';

export type VideoKalitesi = 'sinematik' | 'hd' | 'hizli';

export interface VideoSonucu {
    videoUrl: string;
    kalanKredi: number | null;
}

interface BaslatYaniti { isId: string; durum: 'bekliyor'; kalanKredi: number }
interface DurumYaniti {
    durum: 'bekliyor' | 'tamam' | 'hata';
    asama?: 'kuyrukta' | 'isleniyor';
    sira?: number;
    videoUrl?: string;
    mesaj?: string;
    kalanKredi?: number | null;
}

const SORGU_ARALIGI_MS = 5000;
const AZAMI_BEKLEME_MS = 21 * 60 * 1000;

const bekle = (ms: number) => new Promise(coz => setTimeout(coz, ms));

export async function videoUret(
    gorsel: string,
    kalite: VideoKalitesi,
    not: string,
    ilerleme: (mesaj: string, kalanKredi?: number) => void,
): Promise<VideoSonucu> {
    ilerleme(t('video.p1'));
    const image = await gorseliHazirla(gorsel);
    const baslat = await istek<BaslatYaniti>('/api/ai/video', { govde: { image, kalite, not: not.slice(0, 300) } });
    ilerleme(t('video.p2'), baslat.kalanKredi);

    const baslangic = Date.now();
    let ardisikHata = 0;
    while (Date.now() - baslangic < AZAMI_BEKLEME_MS) {
        await bekle(SORGU_ARALIGI_MS);
        let d: DurumYaniti;
        try {
            d = await istek<DurumYaniti>(`/api/ai/video/${encodeURIComponent(baslat.isId)}`);
            ardisikHata = 0;
        } catch (e) {
            // Geçici ağ/sunucu hatası: birkaç kez daha dene; oturum düştüyse dur.
            if (e instanceof ApiHatasi && (e.durum === 401 || e.durum === 404)) throw e;
            if (++ardisikHata >= 5) throw e;
            continue;
        }
        if (d.durum === 'tamam' && d.videoUrl) {
            ilerleme(t('video.done'));
            return { videoUrl: d.videoUrl, kalanKredi: baslat.kalanKredi };
        }
        if (d.durum === 'hata') {
            throw new ApiHatasi(t('api.err.videoRefunded'), 502, { kod: 'uretim_basarisiz', kalanKredi: d.kalanKredi ?? null });
        }
        const sn = Math.round((Date.now() - baslangic) / 1000);
        if (d.asama === 'kuyrukta' && typeof d.sira === 'number') ilerleme(t('video.queue', undefined, { pos: d.sira + 1 }));
        else ilerleme(t('video.working', undefined, { s: sn }));
    }
    throw new ApiHatasi(t('video.timeout'), 504);
}

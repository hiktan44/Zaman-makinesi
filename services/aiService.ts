/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/*
 * Yapay zekâ üretimi: tarayıcı yalnızca fotoğrafı ve seçimi gönderir.
 * İstem, model ve sağlayıcı sunucuda seçilir; kredi sunucuda düşülür.
 */
import { istek } from './apiClient';

const AZAMI_KENAR = 1600;
const JPEG_KALITESI = 0.9;

/**
 * Fotoğrafı gönderime hazırlar: büyükse küçültür (sunucu sınırı 8 MB),
 * adres olarak verilmişse (ör. örnek fotoğraf) JPEG veri adresine çevirir.
 */
export async function gorseliHazirla(dataUrl: string): Promise<string> {
    try {
        const img = await new Promise<HTMLImageElement>((coz, reddet) => {
            const i = new Image();
            if (!dataUrl.startsWith('data:')) i.crossOrigin = 'anonymous';
            i.onload = () => coz(i);
            i.onerror = () => reddet(new Error('gorsel'));
            i.src = dataUrl;
        });
        const enBuyuk = Math.max(img.naturalWidth, img.naturalHeight);
        const kucukVeUygun = enBuyuk <= AZAMI_KENAR && /^data:image\/(jpeg|png|webp);/.test(dataUrl) && dataUrl.length < 6_000_000;
        if (kucukVeUygun) return dataUrl;
        const oran = Math.min(1, AZAMI_KENAR / enBuyuk);
        const tuval = document.createElement('canvas');
        tuval.width = Math.max(1, Math.round(img.naturalWidth * oran));
        tuval.height = Math.max(1, Math.round(img.naturalHeight * oran));
        const ctx = tuval.getContext('2d');
        if (!ctx) return dataUrl;
        ctx.drawImage(img, 0, 0, tuval.width, tuval.height);
        return tuval.toDataURL('image/jpeg', JPEG_KALITESI);
    } catch {
        return dataUrl;
    }
}

export interface DonemGorseliSonucu {
    image: string;
    kalanKredi: number;
}

export async function generateDecadeImage(imageDataUrl: string, eraId: string): Promise<DonemGorseliSonucu> {
    const image = await gorseliHazirla(imageDataUrl);
    return istek<DonemGorseliSonucu>('/api/ai/donem-gorseli', { govde: { image, eraId } });
}

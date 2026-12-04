/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/*
 * Zaman Makinesi API istemcisi. Tarayıcı yalnızca kendi API'mizle konuşur:
 * oturum (JWT), kredi ve yapay zekâ üretimi hep api.zamanmakinesi.app üzerinden geçer.
 * Bu dosyada sağlayıcı anahtarı ya da sağlayıcı adresi yoktur ve olmamalıdır.
 */
import { t } from '../lib/i18n';

const VARSAYILAN_TABAN = 'https://api.zamanmakinesi.app';

function tabanAdres(): string {
    const ham = (import.meta.env.VITE_API_URL as string | undefined)?.trim();
    if (!ham || !/^https?:\/\//i.test(ham)) return VARSAYILAN_TABAN;
    return ham.replace(/\/+$/, '').replace(/\/api$/i, '');
}

export const API_TABAN = tabanAdres();

const TOKEN_ANAHTARI = 'zm_api_token';
export const OTURUM_OLAYI = 'zm_oturum_degisti';

export function tokenAl(): string | null {
    try {
        return localStorage.getItem(TOKEN_ANAHTARI);
    } catch {
        return null;
    }
}

function tokenYaz(token: string | null) {
    try {
        if (token) localStorage.setItem(TOKEN_ANAHTARI, token);
        else localStorage.removeItem(TOKEN_ANAHTARI);
    } catch {
        /* özel gezinti: oturum yalnız bellekte kalır */
    }
    window.dispatchEvent(new Event(OTURUM_OLAYI));
}

export interface ApiKullanici {
    id: number;
    email: string;
    is_admin: boolean;
    credits: number;
    user_metadata: { name: string };
}

function kullaniciCevir(ham: any): ApiKullanici {
    const email = String(ham?.email ?? '');
    return {
        id: Number(ham?.id),
        email,
        is_admin: !!ham?.is_admin,
        credits: Number.isFinite(Number(ham?.credits)) ? Number(ham.credits) : 0,
        user_metadata: { name: email.split('@')[0] },
    };
}

/** API hatası: `kod` sunucunun makine okunur kodu, `message` kullanıcıya gösterilecek metin. */
export class ApiHatasi extends Error {
    durum: number;
    kod?: string;
    kalanKredi?: number | null;
    tekrarSn?: number;

    constructor(mesaj: string, durum: number, govde?: any) {
        super(mesaj);
        this.name = 'ApiHatasi';
        this.durum = durum;
        this.kod = govde?.kod;
        this.kalanKredi = typeof govde?.kalanKredi === 'number' ? govde.kalanKredi : govde?.kalanKredi === null ? null : undefined;
        this.tekrarSn = typeof govde?.tekrarSn === 'number' ? govde.tekrarSn : undefined;
    }
}

function hataMesaji(durum: number, govde: any): string {
    const kod: string | undefined = govde?.kod;
    if (durum === 429 || kod === 'hiz_siniri') {
        const dk = typeof govde?.tekrarSn === 'number' ? Math.max(1, Math.ceil(govde.tekrarSn / 60)) : null;
        return dk ? t('api.err.rateMin', undefined, { n: dk }) : t('auth.err.rate');
    }
    if (kod === 'yetersiz_kredi' || durum === 402) return t('api.err.credits');
    if (kod === 'gecersiz_girdi') return t('api.err.input');
    if (kod === 'servis_hazir_degil' || durum === 503) return t('api.err.unavailable');
    if (kod === 'uretim_basarisiz') return t('api.err.failedRefunded');
    if (durum === 401) return t('api.err.session');
    return t('api.err.generic');
}

interface IstekSecenekleri {
    method?: 'GET' | 'POST';
    govde?: unknown;
    signal?: AbortSignal;
}

export async function istek<T>(yol: string, secenek: IstekSecenekleri = {}): Promise<T> {
    const basliklar: Record<string, string> = { Accept: 'application/json' };
    const token = tokenAl();
    if (token) basliklar.Authorization = `Bearer ${token}`;
    if (secenek.govde !== undefined) basliklar['Content-Type'] = 'application/json';

    let yanit: Response;
    try {
        yanit = await fetch(`${API_TABAN}${yol}`, {
            method: secenek.method ?? (secenek.govde !== undefined ? 'POST' : 'GET'),
            headers: basliklar,
            body: secenek.govde !== undefined ? JSON.stringify(secenek.govde) : undefined,
            signal: secenek.signal,
            cache: 'no-store',
        });
    } catch (e) {
        if ((e as Error)?.name === 'AbortError') throw e;
        throw new ApiHatasi(t('api.err.network'), 0);
    }

    let govde: any = null;
    try {
        govde = await yanit.json();
    } catch {
        govde = null;
    }
    if (!yanit.ok) {
        if (yanit.status === 401 && token) tokenYaz(null);
        throw new ApiHatasi(hataMesaji(yanit.status, govde), yanit.status, govde);
    }
    return govde as T;
}

// --- Oturum ---

function girisHatasi(e: unknown, durumaGore: Record<number, string>): never {
    if (e instanceof ApiHatasi) {
        if (e.durum === 429) throw e;
        const anahtar = durumaGore[e.durum];
        if (anahtar) throw new ApiHatasi(t(anahtar), e.durum);
    }
    throw e;
}

export async function girisYap(email: string, sifre: string): Promise<ApiKullanici> {
    try {
        const r = await istek<{ token: string; user: any }>('/api/auth/login', { govde: { email, password: sifre } });
        tokenYaz(r.token);
        return kullaniciCevir(r.user);
    } catch (e) {
        return girisHatasi(e, { 401: 'auth.err.invalid' });
    }
}

export async function kayitOl(email: string, sifre: string): Promise<ApiKullanici> {
    try {
        const r = await istek<{ token: string; user: any }>('/api/auth/register', { govde: { email, password: sifre } });
        tokenYaz(r.token);
        return kullaniciCevir(r.user);
    } catch (e) {
        return girisHatasi(e, { 400: 'auth.err.exists' });
    }
}

/** Google girişi API üzerinden yapılır; dönüşte `/auth/google/callback?token=` sayfasına gelinir. */
export function googleIleGiris(): void {
    window.location.assign(`${API_TABAN}/api/auth/google`);
}

/**
 * Google dönüşünü işler: adres çubuğundaki token'ı alır, saklar ve adresi temizler.
 * Döndürülen değer: 'tamam' | 'hata' | null (dönüş sayfası değil).
 */
export function googleDonusunuIsle(): 'tamam' | 'hata' | null {
    const { pathname, search } = window.location;
    const parametreler = new URLSearchParams(search);
    if (pathname === '/auth/google/callback') {
        const token = parametreler.get('token');
        window.history.replaceState({}, '', '/');
        if (token && /^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) {
            tokenYaz(token);
            return 'tamam';
        }
        return 'hata';
    }
    if (pathname === '/login' && parametreler.get('error')) {
        window.history.replaceState({}, '', '/');
        return 'hata';
    }
    return null;
}

export async function benKimim(): Promise<ApiKullanici | null> {
    if (!tokenAl()) return null;
    try {
        const r = await istek<{ user: any }>('/api/auth/me');
        return kullaniciCevir(r.user);
    } catch (e) {
        if (e instanceof ApiHatasi && (e.durum === 401 || e.durum === 404)) {
            tokenYaz(null);
            return null;
        }
        throw e;
    }
}

export function cikisYap(): void {
    tokenYaz(null);
}

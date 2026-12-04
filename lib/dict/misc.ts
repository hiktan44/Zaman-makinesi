/**
 * Hata/servis mesajları, meta ve yasal bağlantı metinleri.
 * `tr` metinleri koddaki orijinal Türkçe ile birebir aynıdır.
 */
import type { Entry } from '../i18n';

export const MISC_DICT: Record<string, Entry> = {
  // --- errors ---
  'auth.err.invalid': {
    tr: 'E-posta adresi veya şifre hatalı.',
    en: 'Incorrect email address or password.',
  },
  'auth.err.exists': {
    tr: 'Bu e-posta adresi ile zaten bir hesap mevcut.',
    en: 'An account with this email address already exists.',
  },
  'auth.err.short': {
    tr: 'Şifre en az 6 karakter olmalıdır.',
    en: 'Password must be at least 6 characters.',
  },
  'auth.err.rate': {
    tr: 'Çok fazla istek gönderildi. Lütfen birkaç dakika sonra tekrar deneyin.',
    en: 'Too many requests were sent. Please try again in a few minutes.',
  },
  'api.err.network': {
    tr: 'Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.',
    en: 'Could not reach the server. Check your connection and try again.',
  },
  'api.err.generic': {
    tr: 'Bir hata oluştu. Lütfen tekrar deneyin.',
    en: 'Something went wrong. Please try again.',
  },
  'api.err.session': {
    tr: 'Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın.',
    en: 'Your session has expired. Please sign in again.',
  },
  'api.err.credits': {
    tr: 'Yetersiz kredi. Lütfen kredi satın alın.',
    en: 'Not enough credits. Please buy credits.',
  },
  'api.err.input': {
    tr: 'Fotoğraf kabul edilmedi. JPEG, PNG veya WEBP, en fazla 8 MB olmalı.',
    en: 'The photo was not accepted. Use JPEG, PNG or WEBP, up to 8 MB.',
  },
  'api.err.unavailable': {
    tr: 'Bu özellik şu anda kullanılamıyor. Lütfen daha sonra tekrar deneyin.',
    en: 'This feature is unavailable right now. Please try again later.',
  },
  'api.err.failedRefunded': {
    tr: 'Görsel şu anda üretilemedi. Krediniz iade edildi.',
    en: 'The image could not be created right now. Your credit was refunded.',
  },
  'api.err.videoRefunded': {
    tr: 'Video üretilemedi. Krediniz iade edildi.',
    en: 'The video could not be created. Your credits were refunded.',
  },
  'api.err.rateMin': {
    tr: 'Çok fazla istek gönderildi. Lütfen {n} dakika sonra tekrar deneyin.',
    en: 'Too many requests. Please try again in {n} minutes.',
  },
  'video.p1': {
    tr: '[1/3] Fotoğraf hazırlanıyor ve gönderiliyor...',
    en: '[1/3] Preparing and sending the photo...',
  },
  'video.p2': {
    tr: '[2/3] Video sıraya alındı...',
    en: '[2/3] The video is queued...',
  },
  'video.queue': {
    tr: '[2/3] Sırada bekleniyor (sıra: {pos})...',
    en: '[2/3] Waiting in the queue (position: {pos})...',
  },
  'video.working': {
    tr: '[2/3] Canlı kareler ve kıyafet dönüşümü işleniyor ({s} sn)...',
    en: '[2/3] Processing the live frames and outfit transformation ({s}s)...',
  },
  'video.done': {
    tr: '[3/3] Video tamamlandı, yükleniyor...',
    en: '[3/3] Video complete, loading...',
  },
  'video.timeout': {
    tr: 'Video beklenenden uzun sürdü. Tamamlanmazsa krediniz otomatik iade edilir.',
    en: 'The video took longer than expected. If it does not finish, your credits are refunded automatically.',
  },
  'stripe.loadError': {
    tr: 'Stripe yüklenemedi. Lütfen sayfayı yenileyin.',
    en: 'Stripe could not be loaded. Please refresh the page.',
  },
  'album.title': {
    tr: 'Past Forward ile oluşturuldu',
    en: 'Created with Past Forward',
  },
  'album.sub': {
    tr: 'zamanmakinesi.app ile hazırlandı',
    en: 'Made with zamanmakinesi.app',
  },
  'album.credit': {
    tr: 'Hikmet Tanrıverdi tarafından oluşturuldu',
    en: 'Created by Hikmet Tanrıverdi',
  },
  // --- misc ---
  'meta.title': {
    tr: 'Zaman Makinesi Fotoğrafları',
    en: 'Time Machine Photos',
  },
  'meta.description': {
    tr: 'Fotoğraflarınızı farklı dönemlerin estetiğiyle yeniden yorumlayan yapay zekâ destekli Zaman Makinesi deneyimi.',
    en: 'An AI-powered Time Machine experience that reimagines your photos in the aesthetics of different eras.',
  },
  'meta.ogDescription': {
    tr: 'Fotoğraflarınızı farklı dönemlerin estetiğiyle yeniden yorumlayın.',
    en: 'Reimagine your photos in the aesthetics of different eras.',
  },
  'meta.siteDescription': {
    tr: 'Fotoğraflarınızı farklı dönemlerin estetiğiyle yeniden yorumlayan yapay zekâ destekli deneyim.',
    en: 'An AI-powered experience that reimagines your photos in the aesthetics of different eras.',
  },
  'meta.ogLocale': {
    tr: 'tr_TR',
    en: 'en_US',
  },
  'legal.privacy': {
    tr: 'Gizlilik ve KVKK',
    en: 'Privacy and KVKK',
  },
  'legal.terms': {
    tr: 'Kullanım Koşulları',
    en: 'Terms of Use',
  },
  'legal.cookies': {
    tr: 'Çerez Politikası',
    en: 'Cookie Policy',
  },
  'legal.contact': {
    tr: 'İletişim',
    en: 'Contact',
  },
  'common.toggleTheme': {
    tr: 'Toggle theme',
    en: 'Toggle theme',
  },
  'common.langTitle': {
    tr: 'Language / Dil',
    en: 'Language / Dil',
  },
};

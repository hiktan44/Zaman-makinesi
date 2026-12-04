/// <reference types="vite/client" />

// Yalnızca herkese açık değerler. Gizli anahtarlar VITE_ önekiyle tanımlanmaz.
interface ImportMetaEnv {
    readonly VITE_API_URL?: string
    readonly VITE_STRIPE_PUBLIC_KEY?: string
}

interface ImportMeta {
    readonly env: ImportMetaEnv
}

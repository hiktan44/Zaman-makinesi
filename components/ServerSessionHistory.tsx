import React, { FormEvent, useState } from 'react';
import { useT } from '../lib/useT';

const origin = 'https://api.zamanmakinesi.app';
type Row = { method: 'password' | 'register' | 'google'; created_at: string };

export default function ServerSessionHistory() {
    const { isTR } = useT();
    const [token, setToken] = useState('');
    const [rows, setRows] = useState<Row[]>([]);
    const [next, setNext] = useState<string | null>(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [loaded, setLoaded] = useState(false);
    const labels = isTR ? { password: 'Parola', register: 'Kayıt', google: 'Google' } :
        { password: 'Password', register: 'Registration', google: 'Google' };
    const inputClass = 'bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white';
    async function load(auth: string, before?: string) {
        const url = new URL('/api/admin/login-events', origin);
        if (before) url.searchParams.set('before', before);
        const response = await fetch(url, { headers: { Authorization: 'Bearer ' + auth }, cache: 'no-store' });
        if (!response.ok) {
            if (response.status === 401 || response.status === 403) {
                setToken(''); setRows([]); setNext(null); setLoaded(false);
                throw new Error(isTR ? 'Sunucu yönetici yetkisi gerekli.' : 'Server administrator access is required.');
            }
            throw new Error(isTR ? 'Sunucu günlüğü alınamadı.' : 'Unable to read the server journal.');
        }
        const data = await response.json();
        setRows(previous => before ? [...previous, ...data.events] : data.events);
        setNext(data.next); setToken(auth); setLoaded(true);
    }
    async function signIn(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = event.currentTarget;
        const values = new FormData(form);
        setBusy(true); setError('');
        try {
            const response = await fetch(new URL('/api/auth/login', origin), { method: 'POST',
                headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
                body: JSON.stringify({ email: values.get('email'), password: values.get('password') }) });
            if (!response.ok) throw new Error(isTR ? 'Sunucu girişi başarısız.' : 'Server sign-in failed.');
            const body = await response.json();
            await load(body.token);
        } catch (e) { setError(e instanceof Error ? e.message : (isTR ? 'Bağlantı hatası.' : 'Connection error.')); }
        finally { form.reset(); setBusy(false); }
    }
    async function refresh(before?: string) {
        setBusy(true); setError('');
        try { await load(token, before); }
        catch (e) { setError(e instanceof Error ? e.message : (isTR ? 'Bağlantı hatası.' : 'Connection error.')); }
        finally { setBusy(false); }
    }
    return <section className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
        <h3 className="font-bold text-white">{isTR ? 'Sunucu oturum geçmişi' : 'Server session history'}</h3>
        <p className="text-xs text-slate-400">{isTR ? 'API sunucusunun oluşturduğu oturumlar. Tarayıcıdaki etkinlikler aşağıda yer alır.' : 'Sessions issued by the API server. Browser activities appear below.'}</p>
        {!token && <form onSubmit={signIn} className="flex flex-wrap gap-2">
            <input className={inputClass} type="email" name="email" autoComplete="username" required aria-label={isTR ? 'Sunucu yönetici e-postası' : 'Server admin email'} placeholder={isTR ? 'Sunucu yönetici e-postası' : 'Server admin email'} />
            <input className={inputClass} type="password" name="password" autoComplete="current-password" required aria-label={isTR ? 'Parola' : 'Password'} placeholder={isTR ? 'Parola' : 'Password'} />
            <button disabled={busy} className="rounded-lg px-3 py-2 bg-amber-400 text-slate-950">{isTR ? 'Sunucuda oturum aç' : 'Sign in to server'}</button>
        </form>}
        {error && <p role="alert" className="text-red-300">{error}</p>}
        {loaded && <><button disabled={busy} onClick={() => refresh()}>{isTR ? 'Yenile' : 'Refresh'}</button>
            {rows.length ? <ul>{rows.map((row, index) => <li key={index}>{new Intl.DateTimeFormat(isTR ? 'tr-TR' : 'en-GB', { timeZone: 'Europe/Istanbul', dateStyle: 'medium', timeStyle: 'medium' }).format(new Date(row.created_at))} · {labels[row.method]}</li>)}</ul> :
                <p>{isTR ? 'Sunucu günlüğünde kayıt yok.' : 'No events in the server journal.'}</p>}
            {next && <button disabled={busy} onClick={() => refresh(next)}>{isTR ? 'Daha eski kayıtlar' : 'Older events'}</button>}</>}
    </section>;
}

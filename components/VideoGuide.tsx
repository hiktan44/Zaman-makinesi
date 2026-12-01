import { useEffect, useRef, useState } from 'react';
import { useT } from '../lib/useT';

const videoId = 'PfYehW_z7Fk';
const bolumler = [0, 58, 124, 188, 226, 246, 291, 322, 362, 427, 483, 502, 539, 577];

function zaman(saniye: number) {
    return [Math.floor(saniye / 60), saniye % 60].map(parca => String(parca).padStart(2, '0')).join(':');
}

export default function VideoGuide() {
    const { t } = useT();
    const rehber = useRef<HTMLElement>(null);
    const oynatici = useRef<HTMLDivElement>(null);
    const [secim, setSecim] = useState<{ saniye: number; tekrar: number } | null>(null);
    const youtube = 'https://www.youtube.com/watch?v=' + videoId;
    const gomulu = 'https://www.youtube-nocookie.com/embed/' + videoId + '?rel=0&playsinline=1';

    useEffect(() => {
        if (location.hash === '#video-rehber') rehber.current?.scrollIntoView();
    }, []);

    return (
        <section id="video-rehber" ref={rehber} aria-labelledby="video-rehber-baslik"
            className="mx-auto w-[calc(100%-24px)] min-[601px]:w-[calc(100%-32px)] max-w-[1400px] scroll-mt-36 py-12">
            <div className="mb-7 max-w-2xl">
                <h2 id="video-rehber-baslik" className="text-3xl font-black tracking-tight text-white sm:text-4xl">{t('guide.title')}</h2>
                <p className="mt-3 leading-relaxed text-slate-300">{t('guide.description')}</p>
            </div>
            <div className="grid min-w-0 gap-4 min-[921px]:grid-cols-[minmax(0,1fr)_clamp(264px,21vw,296px)] min-[921px]:gap-5">
                <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-700 bg-slate-900">
                    <div ref={oynatici} className="relative aspect-video w-full min-h-[200px] scroll-mt-36 bg-black">
                        <iframe
                            key={secim?.tekrar ?? 0}
                            src={secim ? gomulu + '&start=' + secim.saniye + '&autoplay=1' : gomulu}
                            className="absolute inset-0 h-full w-full border-0"
                            title={t('guide.title')}
                            loading={secim ? 'eager' : 'lazy'}
                            referrerPolicy="strict-origin-when-cross-origin"
                            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                            allowFullScreen
                        />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm text-slate-300">
                        <span>{t('guide.narration')}</span>
                        <a href={secim ? youtube + '&t=' + secim.saniye + 's' : youtube} target="_blank" rel="noopener noreferrer"
                            className="font-semibold text-amber-300 underline underline-offset-4">
                            {t('guide.youtube')} <span aria-hidden="true">↗</span>
                        </a>
                    </div>
                </div>
                <div className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900">
                    <h3 className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-slate-700 px-4 py-3 font-bold text-white">
                        <span id="video-bolumleri">{t('guide.chapters')}</span>
                        <small className="font-normal text-slate-300">{t('guide.summary', { count: bolumler.length })}</small>
                    </h3>
                    <div className="min-[921px]:relative min-[921px]:min-h-0 min-[921px]:flex-1">
                        <ol aria-labelledby="video-bolumleri" role="list"
                            className="max-h-[248px] overflow-y-auto p-2 min-[921px]:absolute min-[921px]:inset-0 min-[921px]:max-h-none">
                            {bolumler.map((saniye, i) => (
                                <li key={saniye}>
                                    <a href={youtube + '&t=' + saniye + 's'}
                                        aria-current={secim?.saniye === saniye ? 'true' : undefined}
                                        className="grid grid-cols-[3.25rem_minmax(0,1fr)] items-baseline gap-2 rounded-lg px-3 py-2.5 text-sm text-slate-100 hover:bg-slate-800 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-amber-300 aria-[current=true]:bg-amber-400/15 aria-[current=true]:font-semibold"
                                        onClick={event => {
                                            if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                                            event.preventDefault();
                                            setSecim(onceki => ({ saniye, tekrar: (onceki?.tekrar ?? 0) + 1 }));
                                            oynatici.current?.scrollIntoView({ block: 'nearest' });
                                        }}>
                                        <span className="font-mono text-amber-300">{zaman(saniye)}</span>
                                        <span>{t('guide.chapter' + i)}</span>
                                    </a>
                                </li>
                            ))}
                        </ol>
                    </div>
                </div>
            </div>
        </section>
    );
}

import React, { useEffect, useRef, useState } from "react";
import { Images, Pause, Play, X } from "lucide-react";
import { useLanguage } from "../i18n";
import { responsive } from "../utils/responsiveImage";

/** A page can open without its media: nothing here depends on the film or the loop. */
export type CoverMedia = {
  /** The first frame, light enough to read as a photo on its own. A listing without photos has none. */
  poster?: { src: string; small?: string };
  /** Short silent loop shown in place of the poster. */
  loop?: string;
  /** Full film, opened on request only. */
  film?: string;
};

const pill =
  "inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-ink shadow-sm hover:bg-mist transition-colors whitespace-nowrap cursor-pointer";

/**
 * Header of a hotel, resort or residence. Words stand on the page, never on the picture:
 * any property's photo works without a dark layer, and the text stays readable.
 */
export function PropertyCover({
  name,
  place,
  text,
  facts,
  media,
  images,
  onOpenImage,
}: {
  name: string;
  place: string;
  text: string;
  facts: string[];
  media: CoverMedia;
  images: string[];
  onOpenImage: (index: number) => void;
}) {
  const { t } = useLanguage();
  const loop = useRef<HTMLVideoElement>(null);
  const film = useRef<HTMLDialogElement>(null);
  const filmPlayer = useRef<HTMLVideoElement>(null);
  const stopped = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  // When the main picture is itself the first photo, the side pictures start from the next one.
  const first = images[0] === media.poster?.src ? 1 : 0;
  const side = images.slice(first, first + 2);

  // The loop runs only while it is on screen, and never for people who asked for less motion or less data.
  useEffect(() => {
    const video = loop.current;
    if (!video) return;
    const saver = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
    if (saver || matchMedia("(prefers-reduced-motion: reduce)").matches) stopped.current = true;
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) video.pause();
      else if (!stopped.current && !film.current?.open) void video.play().catch(() => {});
    }, { threshold: 0.25 });
    seen.observe(video);
    return () => seen.disconnect();
  }, []);

  return (
    <header className="space-y-5">
      <div className="grid gap-x-10 gap-y-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:items-end">
        <div className="min-w-0 space-y-2">
          <p className="text-sm font-medium text-muted">{place}</p>
          <h1 className="font-serif font-normal tracking-tight text-ink text-[2.5rem] md:text-6xl leading-[1.02] text-balance">
            {name}
          </h1>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm md:text-base font-medium text-ink">
            {facts.map((fact) => (
              <li key={fact}>{fact}</li>
            ))}
          </ul>
        </div>
        {text && <p className="text-sm md:text-base text-body leading-relaxed">{text}</p>}
      </div>

      {media.poster && <div className={"grid gap-2 " + (side.length > 1 ? "md:grid-cols-[minmax(0,2.35fr)_minmax(0,1fr)]" : "")}>
        <div className="relative overflow-hidden rounded-sheet bg-mist aspect-[4/3] sm:aspect-[16/9] md:aspect-auto md:h-[clamp(18rem,27vw,25rem)]">
          <img
            src={media.poster.src}
            srcSet={media.poster.small && `${media.poster.small} 800w, ${media.poster.src} 1272w`}
            sizes="(min-width: 1440px) 900px, (min-width: 768px) 68vw, 135vw"
            alt={name}
            fetchPriority="high"
            decoding="async"
            className="absolute inset-0 size-full object-cover"
          />
          {media.loop && !failed && (
            <video
              ref={loop}
              className={"absolute inset-0 size-full object-cover " + (playing ? "" : "opacity-0")}
              src={media.loop}
              preload="none"
              muted
              loop
              playsInline
              aria-hidden="true"
              tabIndex={-1}
              onPlaying={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onError={() => setFailed(true)}
            />
          )}
          {media.loop && !failed && (
            <button
              type="button"
              aria-label={playing ? t("Пауза", "Pause") : t("Смотреть видео", "Play video")}
              className="absolute right-3 top-3 grid size-11 place-items-center rounded-full bg-white text-ink shadow-sm hover:bg-mist transition-colors cursor-pointer"
              onClick={() => {
                stopped.current = playing;
                if (playing) loop.current?.pause();
                else void loop.current?.play().catch(() => {});
              }}
            >
              {playing ? (
                <Pause className="size-4" aria-hidden="true" />
              ) : (
                <Play className="size-4 fill-current" aria-hidden="true" />
              )}
            </button>
          )}
          <div className="absolute inset-x-3 bottom-3 flex justify-between gap-2 sm:justify-start">
            {media.film && (
              <button
                type="button"
                className={pill}
                onClick={() => {
                  loop.current?.pause();
                  film.current?.showModal();
                  const video = filmPlayer.current;
                  if (video) {
                    video.currentTime = 0;
                    void video.play().catch(() => {});
                  }
                }}
              >
                <Play className="size-3.5 fill-current" aria-hidden="true" />
                <span className="sm:hidden">{t("Фильм", "Film")}</span>
                <span className="hidden sm:inline">{t("Смотреть фильм", "Watch the film")}</span>
              </button>
            )}
            {images.length > 0 && (
              <button type="button" className={pill} onClick={() => onOpenImage(0)}>
                <Images className="size-3.5" aria-hidden="true" />
                <span className="sm:hidden">{t("Фото", "Photos")} · {images.length}</span>
                <span className="hidden sm:inline">{t("Все фото", "All photos")} · {images.length}</span>
              </button>
            )}
          </div>
        </div>
        {side.length > 1 && (
          <div className="hidden min-h-0 gap-2 md:grid md:h-[clamp(18rem,27vw,25rem)] md:grid-rows-2">
            {side.map((src, i) => (
              <button
                type="button"
                key={src}
                aria-label={t("Открыть фото", "Open photo") + " " + (first + i + 1)}
                onClick={() => onOpenImage(first + i)}
                className="group min-h-0 overflow-hidden rounded-card bg-mist cursor-pointer"
              >
                <img
                  {...responsive(src, "(min-width: 1440px) 380px, 29vw")}
                  alt=""
                  decoding="async"
                  className="size-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                />
              </button>
            ))}
          </div>
        )}
      </div>}

      {media.film && (
        <dialog
          ref={film}
          aria-label={t("Фильм", "Film") + " · " + name}
          className="m-auto w-[94vw] max-w-5xl overflow-hidden rounded-card bg-white text-ink backdrop:bg-ink/60"
          onClick={(e) => {
            if (e.target === e.currentTarget) e.currentTarget.close();
          }}
          onClose={() => {
            filmPlayer.current?.pause();
            if (!stopped.current) void loop.current?.play().catch(() => {});
          }}
        >
          <div className="flex items-center justify-between gap-3 pl-4">
            <strong className="min-w-0 truncate text-sm font-semibold">{name}</strong>
            <button
              type="button"
              aria-label={t("Закрыть", "Close")}
              className="grid size-12 shrink-0 place-items-center cursor-pointer"
              onClick={() => film.current?.close()}
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>
          <video
            ref={filmPlayer}
            className="block w-full max-h-[78vh] bg-mist"
            src={media.film}
            poster={media.poster?.src}
            playsInline
            controls
            preload="none"
          />
        </dialog>
      )}
    </header>
  );
}

"use client";

import { ExternalLink, Headphones } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { requestVideo } from "@/app/actions/video";
import { BUTTON_PRIMARY, TILE } from "@/components/ui/styles";
import { signInHref } from "@/lib/auth/returnPath";
import { useLocalStorage } from "@/lib/useLocalStorage";
import { EMBED_ORIGIN, embedUrl, isPlayerError } from "@/lib/video/link";
import type { VideoResult, VideoState } from "@/lib/video/types";

const CONSENT_KEY = "ghnaya:youtube";
const TEXT_LINK = "font-medium text-link underline underline-offset-4";
const QUIET = "inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-ink-2 hover:bg-well hover:text-ink";

const outside = (href: string) =>
  function OutsideLink(chunks: ReactNode) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={TEXT_LINK}>
        {chunks}
      </a>
    );
  };

/** Vrai si le lecteur ne répond pas (bloqué, hors ligne) ou refuse la vidéo (retirée, intégration interdite). */
function useBrokenPlayer(showing: boolean) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    if (!showing) return;
    const send = (message: object) => frame.current?.contentWindow?.postMessage(JSON.stringify(message), EMBED_ORIGIN);
    let answered = false;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== EMBED_ORIGIN || event.source !== frame.current?.contentWindow) return;
      if (!answered) send({ event: "command", func: "addEventListener", args: ["onError"] });
      answered = true;
      if (isPlayerError(event.data)) setBroken(true);
    };
    window.addEventListener("message", onMessage);
    // Le lecteur ne parle qu'après « listening », répété tant que l'iframe n'est pas prête.
    const ping = setInterval(() => {
      if (!answered) send({ event: "listening" });
    }, 500);
    const timeout = setTimeout(() => {
      if (!answered) setBroken(true);
    }, 10_000);
    return () => {
      window.removeEventListener("message", onMessage);
      clearInterval(ping);
      clearTimeout(timeout);
    };
  }, [showing]);

  return { frame, broken };
}

/**
 * « Écouter » (spec lecteur YouTube §3) : rien n'est chargé depuis Google avant le clic et l'accord.
 * Le lien YouTube Music n'est qu'un secours : sans vidéo, il prend la place du bouton ; il s'ajoute à la demande
 * d'accord (pour qui la refuse) et sous une vidéo qui ne s'affiche pas. `children` : les autres cases de la rangée.
 */
export function SongListen({
  songId,
  title,
  musicUrl,
  video,
  enabled,
  canSearch,
  children,
}: {
  songId: string;
  title: string;
  musicUrl: string;
  video: VideoState;
  /** Faux sans configuration : seul le lien s'affiche. */
  enabled: boolean;
  canSearch: boolean;
  children?: ReactNode;
}) {
  const t = useTranslations("listen");
  const [consent, setConsent] = useLocalStorage(CONSENT_KEY);
  const [asked, setAsked] = useState(false);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<VideoResult | null>(null);

  const consented = consent === "1";
  const videoId = video.kind === "found" ? video.videoId : result?.ok ? result.videoId : null;
  const playable = enabled && (video.kind === "found" || (video.kind === "unknown" && canSearch));
  const error = result && !result.ok ? result.reason : null;
  const listenable = playable && !error;
  const showing = playable && asked && consented && videoId !== null;
  const { frame, broken } = useBrokenPlayer(showing);

  async function load() {
    if (videoId) return;
    setResult(null);
    setPending(true);
    try {
      setResult(await requestVideo(songId));
    } catch {
      setResult({ ok: false, reason: "failed" });
    }
    setPending(false);
  }

  function toggle() {
    setAsked(!asked);
    if (!asked && consented) void load();
  }

  const musicLink = (
    <a href={musicUrl} target="_blank" rel="noopener noreferrer" className={`${QUIET} -mx-3`}>
      <ExternalLink aria-hidden="true" className="size-5" />
      {t("musicLink")}
    </a>
  );

  return (
    <>
      {/* En rem : texte agrandi, les cases passent à la ligne au lieu de déborder. */}
      <div className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(4.5rem,1fr))] gap-2">
        {listenable ? (
          <button type="button" aria-expanded={asked} onClick={toggle} className={TILE}>
            <Headphones aria-hidden="true" className="size-5" />
            {t("button")}
          </button>
        ) : (
          <a href={musicUrl} target="_blank" rel="noopener noreferrer" aria-label={t("musicLink")} className={TILE}>
            <ExternalLink aria-hidden="true" className="size-5" />
            {t("musicShort")}
          </a>
        )}
        {children}
      </div>

      {listenable && asked && !consented ? (
        <div className="mt-3 flex flex-col items-start gap-3 rounded-lg bg-well p-4">
          <p className="text-sm text-ink">
            {t.rich("consent", {
              terms: outside("https://www.youtube.com/t/terms"),
              google: outside("https://policies.google.com/privacy"),
              privacy: (chunks) => (
                <Link href="/a-propos/confidentialite#conf-youtube" className={TEXT_LINK}>
                  {chunks}
                </Link>
              ),
            })}
          </p>
          <button
            type="button"
            autoFocus
            onClick={() => {
              setConsent("1");
              void load();
            }}
            className={BUTTON_PRIMARY}
          >
            {t("accept")}
          </button>
          {musicLink}
        </div>
      ) : null}

      <div role="status">
        {pending ? <p className="mt-3 text-sm text-ink-2">{t("searching")}</p> : null}
        {error ? (
          <p className="mt-3 text-sm text-ink-2">
            {error === "signin"
              ? t.rich("signin", {
                  link: (chunks) => (
                    <Link href={signInHref(`/chanson/${songId}`)} className={TEXT_LINK}>
                      {chunks}
                    </Link>
                  ),
                })
              : t(error)}
          </p>
        ) : null}
      </div>
      {error === "failed" ? (
        <button type="button" onClick={() => void load()} className={`${QUIET} -ms-3`}>
          {t("retry")}
        </button>
      ) : null}

      {showing && videoId ? (
        <div className="mt-3">
          {/* min-h-50 : 200 px, le minimum de YouTube, qu'un 16/9 seul ne tient pas sur un petit écran. */}
          <iframe
            ref={frame}
            src={embedUrl(videoId)}
            title={t("frameTitle", { title })}
            allow="encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            className="aspect-video min-h-50 w-full rounded-lg border-0 bg-well"
          />
          <div className="flex flex-wrap gap-x-5">
            {broken ? musicLink : null}
            <button
              type="button"
              onClick={() => {
                setConsent(null);
                setAsked(false);
              }}
              className={`${QUIET} -mx-3`}
            >
              {t("withdraw")}
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}

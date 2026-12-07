"use client";

import { ExternalLink, Play } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { requestVideo } from "@/app/actions/video";
import { BUTTON_PRIMARY, BUTTON_SECONDARY } from "@/components/ui/styles";
import { signInHref } from "@/lib/auth/returnPath";
import { useLocalStorage } from "@/lib/useLocalStorage";
import { embedUrl } from "@/lib/video/link";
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

/**
 * « Écouter » (spec lecteur YouTube §3) : rien n'est chargé depuis Google avant le clic et l'accord.
 * Le lien YouTube Music reste dans tous les cas.
 */
export function SongListen({
  songId,
  title,
  musicUrl,
  video,
  enabled,
  canSearch,
}: {
  songId: string;
  title: string;
  musicUrl: string;
  video: VideoState;
  /** Faux sans configuration : seul le lien s'affiche. */
  enabled: boolean;
  canSearch: boolean;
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

  async function load() {
    if (video.kind === "found") return;
    setResult(null);
    setPending(true);
    try {
      setResult(await requestVideo(songId));
    } catch {
      setResult({ ok: false, reason: "failed" });
    }
    setPending(false);
  }

  function start() {
    setAsked(true);
    if (consented) void load();
  }

  const idle = !asked || (consented && !videoId && !pending && !result);
  const showing = playable && asked && consented && videoId !== null;

  return (
    <div className="mt-4 lg:mt-0">
      {playable && idle ? (
        <button type="button" onClick={start} className={BUTTON_SECONDARY}>
          <Play aria-hidden="true" className="size-5 rtl:-scale-x-100" />
          {t("button")}
        </button>
      ) : null}

      {playable && asked && !consented ? (
        <div className="flex flex-col items-start gap-3 rounded-lg bg-well p-4">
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
        </div>
      ) : null}

      <div role="status">
        {pending ? <p className="text-sm text-ink-2">{t("searching")}</p> : null}
        {error ? (
          <p className="text-sm text-ink-2">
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
        // min-h-50 : 200 px, le minimum de YouTube, qu'un 16/9 seul ne tient pas sur un petit écran.
        <iframe
          src={embedUrl(videoId)}
          title={t("frameTitle", { title })}
          allow="encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          className="aspect-video min-h-50 w-full rounded-lg border-0 bg-well"
        />
      ) : null}

      <div className="-mx-3 flex flex-wrap gap-x-2">
        <a href={musicUrl} target="_blank" rel="noopener noreferrer" className={QUIET}>
          <ExternalLink aria-hidden="true" className="size-5" />
          {t("musicLink")}
        </a>
        {showing ? (
          <button
            type="button"
            onClick={() => {
              setConsent(null);
              setAsked(false);
            }}
            className={QUIET}
          >
            {t("withdraw")}
          </button>
        ) : null}
      </div>
    </div>
  );
}

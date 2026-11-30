import { useTranslations } from "next-intl";
import { Cover } from "@/components/ui/CoverArt";
import { scriptAttrs } from "@/lib/text/scriptAttrs";

/** Chanson suivante, au-dessus des contrôles (spec § 7). Toucher la carte passe à la suivante. */
export function UpNext({
  title,
  position,
  total,
  onNext,
}: {
  title: string;
  position: number;
  total: number;
  onNext: () => void;
}) {
  const t = useTranslations("reader");
  return (
    <button
      type="button"
      onClick={onNext}
      className="mx-auto mb-2 flex w-full max-w-reader items-center gap-3 rounded-lg bg-reader-control px-3 py-2 text-start text-reader-control-ink focus-visible:outline-reader-focus"
    >
      <Cover name={title} size="xs" />
      <span className="min-w-0">
        <span {...scriptAttrs(title)} className="block truncate text-sm font-medium">
          {title}
        </span>
        <span className="block text-xs text-reader-ink-2">
          {t("upNext", { position: String(position), total: String(total) })}
        </span>
      </span>
    </button>
  );
}

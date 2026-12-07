import { Clock, Info, Plus } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { SongListActions } from "@/components/playlist/AddToPlaylist";
import { AddToPlaylistScope } from "@/components/playlist/AddToPlaylistScope";
import { ArtistResultItem } from "@/components/search/ArtistResultItem";
import { DialectFilter } from "@/components/search/DialectFilter";
import { ResultsSkeleton } from "@/components/search/ResultsSkeleton";
import { FieldFilter } from "@/components/search/FieldFilter";
import { LetterSections } from "@/components/search/LetterSections";
import { LiveSearchField } from "@/components/search/LiveSearchField";
import { RecentSearches } from "@/components/search/RecentSearches";
import { SongResultItem } from "@/components/search/SongResultItem";
import { PageHeader } from "@/components/shell/PageHeader";
import { PageMain } from "@/components/shell/PageMain";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { CARD_GRID } from "@/components/ui/styles";
import { clientIp } from "@/lib/ratelimit/clientIp";
import { allowSearch } from "@/lib/ratelimit/searchLimit";
import { MIN_SIGNIFICANT, prepareQuery } from "@/lib/search/query";
import { parseSearchParams, searchHref, type SearchParams } from "@/lib/search/searchParams";
import { searchArtists, searchSongs } from "@/lib/search/searchSongs";
import { PAGE_SIZE, type SongHit } from "@/lib/search/types";
import { getCurrentUser } from "@/lib/session";
import { PREVIEW_PAGE_SIZE, searchPreviewFrom, searchWithSmallPages, type SearchPreview } from "@/mocks/searchPreview";

/** Requêtes d'exemple, quand la barre est vide : la recherche accepte l'arabe comme l'arabizi. */
const EXAMPLES = ["sidi mansour", "3la nar", "سيدي منصور"];

/** Isole un texte de l'utilisateur dans une phrase de l'autre sens d'écriture (FSI … PDI). */
const isolate = (text: string) => `⁨${text}⁩`;

export async function generateMetadata({ searchParams }: PageProps<"/recherche">): Promise<Metadata> {
  const t = await getTranslations("search");
  const { q } = parseSearchParams(await searchParams);
  return { title: q.trim() ? t("metaTitle", { query: q.trim() }) : t("title") };
}

/** Chercher (IA) : la barre avec la requête conservée, le nombre de résultats et le filtre, les résultats, la pagination. */
export default async function SearchPage({ searchParams }: PageProps<"/recherche">) {
  const raw = await searchParams;
  const params = parseSearchParams(raw);
  const preview = searchPreviewFrom(raw.apercu);
  const t = await getTranslations("search");
  const hasQuery = params.q.trim() !== "";

  return (
    <>
      <PageHeader variant="root" />
      <PageMain width="wide">
        <h1 className={hasQuery ? "sr-only" : "mb-4 text-2xl font-medium"}>{t("title")}</h1>
        <LiveSearchField defaultValue={params.q} dialect={params.dialect} field={params.field} />
        {hasQuery ? (
          <FieldFilter current={params.field} hrefFor={(field) => searchHref({ ...params, field, page: 1, preview })} />
        ) : null}
        {preview ? (
          <p lang="fr" dir="ltr" className="mt-2 text-xs text-ink-3">
            Aperçu de développement : {preview === "limite" ? "limite de requêtes simulée" : `pages de ${PREVIEW_PAGE_SIZE} résultats`}.
          </p>
        ) : null}
        {hasQuery ? (
          // La clé remonte la zone à chaque recherche : le squelette s'affiche aussi d'une requête à l'autre.
          <Suspense
            key={searchHref({ ...params, preview })}
            fallback={<ResultsSkeleton label={t("loading")} />}
          >
            <SearchResults params={params} preview={preview} />
          </Suspense>
        ) : (
          <SearchIntro />
        )}
      </PageMain>
    </>
  );
}

async function SearchIntro() {
  const t = await getTranslations("search");
  return (
    <section className="mt-5">
      <p className="text-ink-2">{t("intro")}</p>
      <p className="mt-1 text-sm text-ink-3">{t("hint")}</p>
      <RecentSearches />
      <p className="mt-4 text-sm text-ink-2" id="search-examples">
        {t("examples")}
      </p>
      <ul aria-labelledby="search-examples" className="mt-2 flex flex-wrap gap-2">
        {EXAMPLES.map((example) => {
          const arabic = /\p{Script=Arabic}/u.test(example);
          return (
            <li key={example}>
              <Link
                href={searchHref({ q: example })}
                lang={arabic ? "ar" : undefined}
                dir={arabic ? "rtl" : "ltr"}
                className="inline-flex min-h-11 items-center rounded-full border border-line bg-card px-4 text-ink hover:bg-well"
              >
                {example}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

async function SearchResults({ params, preview }: { params: SearchParams; preview: SearchPreview | null }) {
  const t = await getTranslations();
  const { q, page, dialect, field } = params;
  const locale = await getLocale();

  // Requête trop courte : aucune recherche, donc rien à compter.
  if (prepareQuery(q).significant >= MIN_SIGNIFICANT) {
    // Limite par personne connectée, sinon par adresse IP (voir `searchLimit.ts`). `?apercu=limite` simule l'état en développement.
    const user = await getCurrentUser();
    const allowed = await allowSearch({ userId: user?.id ?? null, ip: clientIp(await headers()) });
    if (!allowed || preview === "limite") return <RateLimited />;
  }

  // Le filtre « Artiste » liste des artistes, qui n'ont pas de dialecte.
  if (field === "artiste") return <ArtistResults params={params} preview={preview} />;

  const smallPages = preview === "pagination";
  const result = smallPages
    ? await searchWithSmallPages(q, { dialect, page })
    : await searchSongs(q, { dialect, field, page, sortLocale: locale });
  const pageSize = smallPages ? PREVIEW_PAGE_SIZE : PAGE_SIZE;

  if (result.tooShort) return <TooShort />;

  const proposeAction = await proposeActionFor(q);
  const filter = (
    <DialectFilter current={dialect} hrefFor={(d) => searchHref({ q, field, dialect: d, preview })} />
  );

  if (result.items.length === 0) {
    // Au-delà de la dernière page, la recherche renvoie un total à 0 : on propose de revenir au début.
    if (page > 1) {
      return (
        <div className="mt-6">
          <EmptyState
            title={t("search.emptyPageTitle")}
            body={t("search.emptyPageBody")}
            action={{ label: t("search.firstPage"), href: searchHref({ q, dialect, field, preview }) }}
          />
        </div>
      );
    }
    if (field) return <NoFieldResults q={q} everywhereHref={searchHref({ q, dialect, preview })} />;
    if (dialect) {
      return (
        <>
          <div className="mt-5 flex justify-end">{filter}</div>
          <div className="mt-3">
            <EmptyState
              title={t("search.noResultsDialectTitle")}
              body={t("search.noResultsDialectBody", { query: isolate(q.trim()), dialect: t(`dialects.${dialect}`) })}
              action={{ label: t("search.allDialects"), href: searchHref({ q, field, preview }) }}
              secondary={proposeAction}
            />
          </div>
        </>
      );
    }
    return (
      <div className="mt-6">
        <EmptyState
          title={t("search.noResultsTitle")}
          body={t("search.noResultsBody", { query: isolate(q.trim()) })}
          action={proposeAction}
        />
      </div>
    );
  }

  const lastPage = Math.max(1, Math.ceil(result.total / pageSize));
  // La page 1 commence par le résultat le plus pertinent ; tout le reste est alphabétique.
  const [best, rest] = page === 1 ? [result.items[0], result.items.slice(1)] : [undefined, result.items];
  const row = (hit: SongHit) => (
    <SongResultItem
      key={hit.id}
      hit={hit}
      query={q}
      actions={<SongListActions song={{ id: hit.id, titleAr: hit.titleAr, titleLatin: hit.titleLatin }} />}
    />
  );

  return (
    <section aria-labelledby="search-count" className="mt-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="search-count" className="text-sm text-ink-2">
          {t("search.results", { count: result.total, n: String(result.total) })}
        </h2>
        {filter}
      </div>
      {/* Une seule feuille « Ajouter à une playlist » pour la page ; après un ajout, la recherche reste affichée. */}
      <AddToPlaylistScope returnTo={searchHref({ q, dialect, field, page, preview })}>
        {best ? (
          <>
            <h3 className="mt-3 px-1 font-semibold text-ink-2">{t("search.best")}</h3>
            <ul className={`mt-2 ${CARD_GRID}`}>{row(best)}</ul>
          </>
        ) : null}
        <LetterSections items={rest} locale={locale} render={row} />
      </AddToPlaylistScope>
      <Pagination page={page} lastPage={lastPage} hrefFor={(p) => searchHref({ q, dialect, field, page: p, preview })} />
    </section>
  );
}

async function ArtistResults({ params, preview }: { params: SearchParams; preview: SearchPreview | null }) {
  const [t, locale] = await Promise.all([getTranslations("search"), getLocale()]);
  const { q, page, dialect, field } = params;
  const result = await searchArtists(q, { page, sortLocale: locale });

  if (result.tooShort) return <TooShort />;
  if (result.items.length === 0) {
    if (page === 1) return <NoFieldResults q={q} everywhereHref={searchHref({ q, dialect, preview })} />;
    return (
      <div className="mt-6">
        <EmptyState
          title={t("emptyPageTitle")}
          body={t("emptyPageBody")}
          action={{ label: t("firstPage"), href: searchHref({ q, dialect, field, preview }) }}
        />
      </div>
    );
  }

  const [best, rest] = page === 1 ? [result.items[0], result.items.slice(1)] : [undefined, result.items];
  return (
    <section aria-labelledby="search-count" className="mt-5">
      <h2 id="search-count" className="text-sm text-ink-2">
        {t("results", { count: result.total, n: String(result.total) })}
      </h2>
      {best ? (
        <>
          <h3 className="mt-3 px-1 font-semibold text-ink-2">{t("best")}</h3>
          <ul className={`mt-2 ${CARD_GRID}`}>
            <ArtistResultItem artist={best} />
          </ul>
        </>
      ) : null}
      <LetterSections
        items={rest.map((artist) => ({ titleAr: artist.nameAr, titleLatin: artist.nameLatin, artist }))}
        locale={locale}
        render={({ artist }) => <ArtistResultItem key={artist.id} artist={artist} />}
      />
      <Pagination
        page={page}
        lastPage={Math.max(1, Math.ceil(result.total / PAGE_SIZE))}
        hrefFor={(p) => searchHref({ q, dialect, field, page: p, preview })}
      />
    </section>
  );
}

async function proposeActionFor(q: string) {
  const t = await getTranslations("search");
  const href = `/contribuer?${new URLSearchParams({ titre: q.trim() }).toString()}`;
  return { label: t("propose"), href, icon: <Plus aria-hidden="true" className="size-4" /> };
}

async function TooShort() {
  const t = await getTranslations("search");
  return (
    <p className="mt-4 flex items-start gap-2 text-ink-2">
      <Info aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
      {t("tooShort")}
    </p>
  );
}

async function NoFieldResults({ q, everywhereHref }: { q: string; everywhereHref: string }) {
  const t = await getTranslations("search");
  return (
    <div className="mt-6">
      <EmptyState
        title={t("field.emptyTitle")}
        body={t("field.emptyBody", { query: isolate(q.trim()) })}
        action={{ label: t("field.everywhere"), href: everywhereHref }}
        secondary={await proposeActionFor(q)}
      />
    </div>
  );
}

async function RateLimited() {
  const t = await getTranslations("search");
  return (
    <div role="alert" className="mt-6 flex items-start gap-3 rounded-lg bg-warning-soft p-4">
      <Clock aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-warning" />
      <div>
        <p className="font-medium text-warning">{t("rateLimitedTitle")}</p>
        <p className="mt-1 text-ink">{t("rateLimitedBody")}</p>
      </div>
    </div>
  );
}

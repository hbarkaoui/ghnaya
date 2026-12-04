import { DeviceFrame } from "./DeviceFrame";

/** Les quatre appareils : une seule image pour les lecteurs d'écran. En dessous de 768 px, le PC est au-dessus des autres. */
export function DeviceScene({ locale, label }: { locale: string; label: string }) {
  return (
    <div role="img" aria-label={label} className="relative mx-auto mt-8 max-w-4xl md:mt-12 md:pb-8">
      <DeviceFrame device="pc" screen="accueil-pc" locale={locale} alt="" sizes="(min-width: 48rem) 560px, 80vw" className="mx-auto w-[86%] md:w-[62%]" />
      <div className="mt-6 flex items-end justify-center gap-[4%] md:contents">
        <DeviceFrame device="ipad" screen="playlist" locale={locale} alt="" sizes="(min-width: 48rem) 210px, 45vw" className="w-[44%] md:absolute md:start-0 md:bottom-0 md:w-[23%]" />
        <DeviceFrame device="iphone" screen="lecteur" locale={locale} alt="" sizes="(min-width: 48rem) 130px, 25vw" className="w-[25%] md:absolute md:end-[13%] md:bottom-0 md:w-[14%]" />
        <DeviceFrame device="android" screen="recherche" locale={locale} alt="" sizes="(min-width: 48rem) 110px, 25vw" className="w-[23%] md:absolute md:end-0 md:bottom-0 md:w-[12%]" />
      </div>
    </div>
  );
}

import Image from "next/image";
import { SCREENS, screenSrc, type ScreenName } from "./screens";

export type Device = "iphone" | "android" | "ipad" | "pc";

/** Cadres dessinés en CSS, sans marque. Rayons et bords en cqw (largeur du conteneur) : ils suivent la taille affichée. */
const FRAME: Record<Device, string> = {
  iphone: "rounded-[16cqw] border-[3.2cqw] border-(--device-frame)",
  android: "rounded-[11cqw] border-[2.8cqw] border-(--device-frame-soft)",
  ipad: "rounded-[8cqw] border-[4.4cqw] border-(--device-frame)",
  pc: "rounded-t-[2.4cqw] border-[1.6cqw] border-b-0 border-(--device-frame)",
};

/** Haut de l'écran d'un téléphone, autour de la caméra : les captures commencent dessous, sans être recouvertes. */
const CAMERA: Partial<Record<Device, { strip: string; lens: string }>> = {
  iphone: { strip: "h-[11cqw]", lens: "mt-[3cqw] h-[7cqw] w-[26cqw]" },
  android: { strip: "h-[7.5cqw]", lens: "mt-[2.5cqw] size-[4cqw]" },
};

/** `screen` garde ses proportions même si l'image manque : rien ne se décale, et sa description se lit en clair sur l'écran sombre. */
export function DeviceFrame({
  device, screen, locale, alt, sizes, preload = false, className = "",
}: {
  device: Device; screen: ScreenName; locale: string; alt: string; sizes: string; preload?: boolean; className?: string;
}) {
  const { width, height } = SCREENS[screen];
  const camera = CAMERA[device];
  const strip = screen.startsWith("lecteur") ? "bg-(image:--device-screen-reader)" : "bg-(--device-screen-light)";
  return (
    <div className={`@container ${className}`}>
      <div className={`overflow-hidden bg-(--device-screen) text-(--device-screen-light) shadow-(--device-shadow) ${FRAME[device]}`}>
        {camera ? (
          <div aria-hidden="true" className={`flex justify-center ${camera.strip} ${strip}`}>
            <div className={`rounded-full bg-black ${camera.lens}`} />
          </div>
        ) : null}
        <div style={{ aspectRatio: `${width} / ${height}` }}>
          <Image src={screenSrc(screen, locale)} width={width} height={height} alt={alt} sizes={sizes} preload={preload} className="block h-auto w-full" />
        </div>
      </div>
      {device === "pc" ? <div aria-hidden="true" className="-mx-[8%] h-[2.2cqw] rounded-b-[2.2cqw] bg-(--device-frame-soft)" /> : null}
    </div>
  );
}

"use client";

import { LogIn } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signInHref } from "@/lib/auth/returnPath";

/**
 * « Se connecter » de l'en-tête : revient ensuite à la page courante (par exemple `/rejoindre/<code>` pour un
 * visiteur venu d'un lien d'invitation). Le chemin passe par `signInHref`, qui ne garde qu'un chemin interne.
 */
export function SignInLink({ label }: { label: string }) {
  const pathname = usePathname();
  return (
    <Link
      href={signInHref(pathname ?? "/")}
      className="-me-2 inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-link hover:bg-well"
    >
      <LogIn aria-hidden="true" className="size-4 rtl:-scale-x-100" />
      {label}
    </Link>
  );
}

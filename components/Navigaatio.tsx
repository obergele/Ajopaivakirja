"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const KOHDAT = [
  { href: "/", nimi: "Kirjaa" },
  { href: "/yksityisajot", nimi: "Yksityisajot" },
  { href: "/tilastot", nimi: "Tilastot" },
] as const;

export default function Navigaatio() {
  const polku = usePathname();

  // The login screen is the one page without the tab bar.
  if (polku === "/kirjaudu") return null;

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-muste/10 bg-paperi"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="mx-auto flex max-w-md">
        {KOHDAT.map(({ href, nimi }) => {
          const aktiivinen =
            href === "/" ? polku === "/" : polku.startsWith(href);
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={aktiivinen ? "page" : undefined}
                className={`relative flex h-14 items-center justify-center px-2 text-[15px] font-medium ${
                  aktiivinen ? "text-viitta" : "text-hiljainen"
                }`}
              >
                {aktiivinen && (
                  <span
                    aria-hidden
                    className="absolute inset-x-4 top-0 h-0.5 bg-viitta"
                  />
                )}
                {nimi}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

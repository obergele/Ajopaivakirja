"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Routes stay Finnish: they are part of what the user sees.
const TABS = [
  { href: "/", label: "Kirjaa" },
  { href: "/yksityisajot", label: "Yksityisajot" },
  { href: "/tilastot", label: "Tilastot" },
  { href: "/historia", label: "Historia" },
] as const;

export default function BottomNav() {
  const pathname = usePathname();

  // The login screen is the one page without the tab bar.
  if (pathname === "/kirjaudu") return null;

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-muste/10 bg-paperi"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="mx-auto flex max-w-md">
        {TABS.map(({ href, label }) => {
          const active =
            href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`relative flex h-14 items-center justify-center px-1 text-[15px] font-medium ${
                  active ? "text-viitta" : "text-hiljainen"
                }`}
              >
                {active && (
                  <span
                    aria-hidden
                    className="absolute inset-x-4 top-0 h-0.5 bg-viitta"
                  />
                )}
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

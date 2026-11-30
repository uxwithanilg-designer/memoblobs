import { Chakra_Petch, Manrope } from "next/font/google";
import { AppShell } from "@/components/layout/AppShell";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { PreviewPlayer } from "@/components/ui/PreviewPlayer";
import { CATEGORIES } from "@/lib/categories";
import { ALL_PLAYABLE, GAMES_3D, NEW_GAMES, inCategory } from "@/lib/lists";

// the site's own type (headings and labels, body text); the game player keeps the brand fonts, so these load on site
// pages only
const chakra = Chakra_Petch({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-chakra", display: "swap" });
const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap" });

/** how many games each menu entry leads to (shown beside it) */
const COUNTS: Record<string, number> = {
  "/games": ALL_PLAYABLE.length,
  "/new": NEW_GAMES.length,
  "/c/3d": GAMES_3D.length,
  ...Object.fromEntries(CATEGORIES.map((c) => [`/c/${c.id}`, inCategory(c.id).length])),
};

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${chakra.variable} ${manrope.variable}`}>
      <AppShell counts={COUNTS}>
        {children}
        <SiteFooter />
        {/* game cards play their gameplay clip on hover / when a phone stops scrolling on them */}
        <PreviewPlayer />
      </AppShell>
    </div>
  );
}

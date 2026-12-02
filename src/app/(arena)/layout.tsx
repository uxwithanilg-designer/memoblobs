import { Chakra_Petch, Manrope } from "next/font/google";

// Pages with the site's look ("arena": navy, Chakra Petch headings, Manrope text) but without the site's menu frame:
// the login page and the admin dashboard.
const chakra = Chakra_Petch({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-chakra", display: "swap" });
const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap" });

export default function ArenaLayout({ children }: { children: React.ReactNode }) {
  return <div className={`app ${chakra.variable} ${manrope.variable}`}>{children}</div>;
}

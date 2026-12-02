"use client";
// A country's flag as a small picture (Windows shows flag emoji as two letters), with the code as its text.
import { countryName, flagUrl } from "@/lib/countries";

export function Flag({ code, size = 18 }: { code: string | null | undefined; size?: number }) {
  const src = flagUrl(code, size > 24 ? 80 : 40);
  if (!src) return <span className="inline-grid shrink-0 place-items-center rounded-[3px] bg-white/10 text-[9px] font-bold text-white/50" style={{ width: size * 1.33, height: size }}>?</span>;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={code ?? ""} title={countryName(code)} width={Math.round(size * 1.33)} height={size} loading="lazy"
      className="inline-block shrink-0 rounded-[3px] object-cover shadow-[0_0_0_1px_rgb(255_255_255/0.12)]" style={{ width: size * 1.33, height: size }} />
  );
}

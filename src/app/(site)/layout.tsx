import { AppShell } from "@/components/layout/AppShell";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { PreviewPlayer } from "@/components/ui/PreviewPlayer";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell>
      {children}
      <SiteFooter />
      {/* game cards play their gameplay clip on hover / when a phone stops scrolling on them */}
      <PreviewPlayer />
    </AppShell>
  );
}

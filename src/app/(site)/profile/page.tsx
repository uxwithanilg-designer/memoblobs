import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/ui/PageHero";
import { ProfileClient } from "@/components/profile/ProfileClient";

export const metadata: Metadata = {
  title: "My Profile",
  description: "Choose your MOMOBLOBS player name and avatar, and see your levels, streaks and stats. Saved only on this device.",
  alternates: { canonical: "/profile" },
  robots: { index: false, follow: true },
};

export default function ProfilePage() {
  return (
    <div className="mx-auto max-w-5xl px-4 pt-5 pb-8 sm:px-6">
      <Breadcrumbs items={[{ name: "Profile", href: "/profile" }]} />
      <ProfileClient />
    </div>
  );
}

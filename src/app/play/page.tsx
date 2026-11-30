import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingSplash } from "@/components/player/LoadingSplash";
import { PlayClient } from "./PlayClient";

export const metadata: Metadata = {
  title: "Play free online",
  description: "Play MOMOBLOBS games free in your browser.",
  robots: { index: false, follow: true },
};

/** until the game is picked from the address, the page shows the same loading animation the player keeps going */
export default function PlayPage() {
  return (
    <Suspense fallback={<LoadingSplash />}>
      <PlayClient />
    </Suspense>
  );
}

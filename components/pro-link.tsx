import Link from "next/link";
import { TrackClick } from "@/components/track-click";
import type { ProSource } from "@/lib/pro";

/** Outlined pointer to the /pro fake door. Clicks count as discover_events click, surface "pro". */
export function ProLink({ from, compact = false }: { from: Exclude<ProSource, "direct">; compact?: boolean }) {
  const href = `/pro?from=${from}`;
  if (compact) {
    return (
      <TrackClick source={`pro:${from}`} className="text-[13px] text-muted-foreground">
        Chasing allocated bourbon?{" "}
        <Link prefetch={false} href={href} className="text-foreground underline underline-offset-4">
          See what Pro would add
        </Link>
      </TrackClick>
    );
  }
  return (
    <TrackClick source={`pro:${from}`}>
      <Link
        prefetch={false}
        href={href}
        className="block space-y-1 rounded-md border border-border px-4 py-4 transition-colors hover:border-primary"
      >
        <span className="kicker block text-muted-foreground">Idea · not built yet</span>
        <span className="block font-display text-2xl leading-tight">Chasing allocated bourbon?</span>
        <span className="block text-[15px] text-muted-foreground">
          Store restock history, more stores and allocated alerts sorted for you. Tell us if you&apos;d pay for it →
        </span>
      </Link>
    </TrackClick>
  );
}

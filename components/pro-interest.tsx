"use client";

import { useState, useTransition } from "react";
import { Check } from "lucide-react";
import { registerProInterest } from "@/app/actions";
import { sendDiscoverEvent, trackingOff, visitorId } from "@/lib/beacon";
import { PRO, PRO_FEATURES, type ProFeature, type ProPlan, type ProSource } from "@/lib/pro";

const filled =
  "inline-flex min-h-12 w-full items-center justify-center rounded-md bg-primary px-5 text-[16px] font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60 sm:w-auto";
const outlined =
  "inline-flex min-h-12 w-full items-center justify-center rounded-md border border-primary px-5 text-[16px] font-semibold text-primary hover:bg-primary hover:text-primary-foreground sm:w-auto";

/**
 * The fake door itself: pick a price you'd pay, then which features you'd use
 * and (signed out) an email. Tapping a price records `pro_tap`; saving records
 * `pro_submit` and a pro_interest row. Nothing is charged.
 */
export function ProInterest({ source, signedInEmail }: { source: ProSource; signedInEmail: string | null }) {
  const [plan, setPlan] = useState<ProPlan | null>(null);
  const [features, setFeatures] = useState<ProFeature[]>([]);
  const [email, setEmail] = useState("");
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function choose(p: ProPlan) {
    setPlan(p);
    sendDiscoverEvent("pro_tap", `pro:${source}`);
  }

  if (done) {
    return (
      <div role="status" className="space-y-2 border-y border-success/40 py-5 text-[16px]">
        <p>
          <strong className="font-medium text-success">Thanks, you&apos;re counted.</strong> Pro isn&apos;t built yet
          and nothing was charged.
        </p>
        <p className="text-muted-foreground">If enough people want it, we&apos;ll email {done} once when it opens.</p>
      </div>
    );
  }

  if (!plan) {
    return (
      <div className="flex flex-col gap-3 sm:flex-row">
        <button type="button" className={filled} onClick={() => choose("yearly")}>
          I&apos;d pay ${PRO.yearly}/year
        </button>
        <button type="button" className={outlined} onClick={() => choose("monthly")}>
          I&apos;d pay ${PRO.monthly}/month
        </button>
      </div>
    );
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        startTransition(async () => {
          const r = await registerProInterest({
            plan,
            features,
            email: signedInEmail ? undefined : email,
            source,
            visitorId: trackingOff() ? null : visitorId(),
          });
          if (r.ok) setDone(r.email);
          else setError(r.error);
        });
      }}
    >
      <fieldset className="space-y-2">
        <legend className="mb-2 text-[16px] font-medium">
          {plan === "yearly" ? `$${PRO.yearly}/year` : `$${PRO.monthly}/month`}. Which of these would you use?
        </legend>
        {PRO_FEATURES.map((f) => {
          const on = features.includes(f.id);
          return (
            <label
              key={f.id}
              className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-md border px-3 py-2 text-[15px] ${
                on ? "border-primary bg-primary/12" : "border-border hover:border-input"
              }`}
            >
              <input
                type="checkbox"
                className="sr-only"
                checked={on}
                onChange={() => setFeatures(on ? features.filter((x) => x !== f.id) : [...features, f.id])}
              />
              <span
                aria-hidden
                className={`flex size-5 shrink-0 items-center justify-center rounded border ${
                  on ? "border-primary bg-primary text-primary-foreground" : "border-input"
                }`}
              >
                {on ? <Check className="size-3.5" /> : null}
              </span>
              {f.title}
            </label>
          );
        })}
      </fieldset>

      {signedInEmail ? (
        <p className="text-sm text-muted-foreground">We&apos;ll note it on your account ({signedInEmail}).</p>
      ) : (
        <div className="space-y-1">
          <label htmlFor="pro-email" className="block text-[15px] font-medium">
            Email
          </label>
          <input
            id="pro-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-12 w-full rounded-md border border-input bg-raised px-3 text-base sm:w-80"
          />
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <button type="submit" className={filled} disabled={pending}>
          Count me in
        </button>
        <button type="button" className="text-sm text-muted-foreground underline underline-offset-4" onClick={() => setPlan(null)}>
          Change price
        </button>
      </div>
      <p className="text-sm text-muted-foreground">Nothing is charged. One email if Pro opens; no other mail.</p>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </form>
  );
}

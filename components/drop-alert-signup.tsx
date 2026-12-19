"use client";

import { useState, useTransition } from "react";
import { Bell, Check, MailCheck } from "lucide-react";
import { toast } from "sonner";
import { requestAlertSignIn, setAlertPrefs } from "@/app/actions";
import { createClient } from "@/lib/supabase/client";
import { confirmRedirect } from "@/lib/auth-next";

/**
 * "Email me the list": the monthly allocated-list alert. Signed-out visitors
 * type an email right here and tap the link we send; the alert is on when
 * they land (app/alerts/confirm), with no second tap.
 */
export function DropAlertSignup({
  signedIn,
  optedIn,
  next = "/drops",
}: {
  signedIn: boolean;
  optedIn: boolean;
  /** Where signed-out visitors land after tapping the link. */
  next?: string;
}) {
  const [on, setOn] = useState(optedIn);
  const [pending, startTransition] = useTransition();
  const button =
    "inline-flex min-h-11 w-full min-w-0 items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-center text-[15px] font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60 sm:w-auto";

  if (!signedIn) return <EmailSignup next={next} button={button} />;

  function toggle(next: boolean) {
    setOn(next);
    startTransition(async () => {
      const result = await setAlertPrefs({ allocatedEmail: next });
      if (!result.ok) {
        setOn(!next);
        toast.error("Couldn't save that. Try again.");
      }
    });
  }

  if (on) {
    return (
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm" role="status">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <Check className="size-4 text-primary" aria-hidden />
          We&apos;ll email you when it posts.
        </span>
        <button
          type="button"
          disabled={pending}
          onClick={() => toggle(false)}
          className="min-h-11 text-brand-muted underline underline-offset-4 hover:text-brand-foreground"
        >
          Turn off
        </button>
      </p>
    );
  }

  return (
    <button type="button" disabled={pending} onClick={() => toggle(true)} className={button}>
      <Bell className="size-4" aria-hidden />
      Email me the list
    </button>
  );
}

/** Signed out: one email field, one link, and the alert is on. */
function EmailSignup({ next, button }: { next: string; button: string }) {
  const [open, setOpen] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (sentTo) {
    return (
      <p role="status" className="flex items-start gap-2 text-sm">
        <MailCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
        <span>
          Check {sentTo}. Tap the link and you&apos;re on the list; it can take a minute, so check spam if it
          doesn&apos;t show.
        </span>
      </p>
    );
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={button}>
        <Bell className="size-4" aria-hidden />
        Email me the list
      </button>
    );
  }

  return (
    <form
      className="w-full space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        const email = String(new FormData(e.currentTarget).get("email") ?? "").trim();
        setError(null);
        startTransition(async () => {
          const saved = await requestAlertSignIn({ email, next });
          if (!saved.ok) {
            setError(saved.error);
            return;
          }
          const { error } = await createClient().auth.signInWithOtp({
            email,
            options: { emailRedirectTo: confirmRedirect(window.location.origin, saved.dest) },
          });
          if (error) setError("Couldn't send the link. Try again in a minute.");
          else setSentTo(email);
        });
      }}
    >
      <label htmlFor="drop-alert-email" className="sr-only">
        Email
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          id="drop-alert-email"
          type="email"
          name="email"
          required
          autoFocus
          autoComplete="email"
          inputMode="email"
          placeholder="you@example.com"
          className="h-11 min-w-0 flex-[1_1_12rem] rounded-md border border-input bg-raised px-3 text-base text-foreground"
        />
        <button type="submit" disabled={pending} className={button}>
          {pending ? "Sending…" : "Send my link"}
        </button>
      </div>
      <p className="text-xs text-brand-muted">One email when the list posts, about once a month. No password.</p>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </form>
  );
}

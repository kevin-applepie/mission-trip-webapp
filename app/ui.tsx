"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import type { Trip } from "./data";
export type Action = (label: string, work: () => Promise<string>, refresh?: () => Promise<void>) => Promise<void>;
export type Context = { user: User | null; admin: boolean; trips: Trip[]; busy: boolean; act: Action; signIn: () => void };


export function Panel({ children }: { children: ReactNode }) {
  return <section className="panel">{children}</section>;
}

export function Submit({ busy, children }: { busy: boolean; children: ReactNode }) {
  return <button className="primary" disabled={busy}>{children}</button>;
}

export function formEvent(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  return new FormData(event.currentTarget);
}

export function Access({ signIn, text }: { signIn: () => void; text: string }) {
  return <Panel><p>{text}</p><button className="primary" onClick={signIn}>Sign in</button></Panel>;
}

export function useLoader(load: () => Promise<void>, identity: unknown) {
  const [state, setState] = useState<{ identity: unknown; error: string } | null>(null);
  const latest = useRef(load);
  latest.current = load;
  useEffect(() => {
    let active = true;
    latest.current().then(() => {
      if (active) setState({ identity, error: "" });
    }).catch((error: Error) => {
      if (active) setState({ identity, error: error.message });
    });
    return () => { active = false; };
  }, [identity]);
  const current = state && state.identity === identity ? state : null;
  return { ready: Boolean(current), error: current?.error ?? "" };
}

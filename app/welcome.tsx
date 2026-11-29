"use client";

import Link from "next/link";
import { useState } from "react";
import { BookLock, HeartHandshake, Plus, Sparkles } from "lucide-react";
import { client, date, input, value, type Journal } from "./data";
import { Access, formEvent, Panel, Submit, useLoader, type Context } from "./ui";

const prompts = [
  {
    kind: "testimony", title: "How Christ has impacted my life",
    prompt: "What has changed in your life through knowing Christ?",
    button: "Save testimony", icon: HeartHandshake
  },
  {
    kind: "thanksgiving", title: "Thanksgiving",
    prompt: "What would you like to thank God for today?",
    button: "Save thanksgiving", icon: Sparkles
  }
] as const;

export function Welcome({ ctx }: { ctx: Context }) {
  const identity = ctx.user?.id;
  const [entries, setEntries] = useState<Journal[]>([]);

  async function load() {
    if (!identity) return;
    const rows = value(await client().from("journals").select("*").eq("user_id", identity)
      .in("entry_kind", ["testimony", "thanksgiving"]).order("created_at", { ascending: false }));
    setEntries((rows ?? []) as Journal[]);
  }

  const loaded = useLoader(load, identity);

  return <div className="shell page welcome-page">
    <div className="page-heading">
      <h1>Welcome to Selah</h1>
      <p>Take a moment to reflect on your faith before planning your first mission trip.</p>
    </div>
    {!identity ? <Access signIn={ctx.signIn} text="Sign in to write and revisit your private reflections."/> : <>
      <p className="row muted"><BookLock size={18}/> Your reflections are private. You can write now or return anytime.</p>
      <div className="welcome-prompts">
        {prompts.map(({ kind, title, prompt, button, icon: Icon }) => {
          const saved = entries.filter(entry => entry.entry_kind === kind);
          return <Panel key={kind}>
            <h2 className="row"><Icon size={22}/>{title}</h2>
            <form className="stack" onSubmit={event => {
              const form = event.currentTarget;
              const data = formEvent(event);
              void ctx.act("Could not save your entry", async () => {
                const body = input(data, "body");
                if (!body) throw new Error("Write a few words before saving.");
                const entry = value(await client().from("journals").insert({
                  user_id: identity, entry_kind: kind, title, body
                }).select("*").single()) as Journal;
                setEntries(previous => [entry, ...previous]);
                form.reset();
                return "Entry saved to your private journal.";
              });
            }}>
              <label>{prompt}<textarea name="body" rows={5} maxLength={10000} required/></label>
              <Submit busy={ctx.busy || !loaded.ready || Boolean(loaded.error)}>{saved.length ? <><Plus size={17}/> Add another entry</> : button}</Submit>
            </form>
            {saved.length > 0 && <details className="profile-disclosure">
              <summary>Previous entries ({saved.length})</summary>
              <ul className="item-list">{saved.map(entry => <li key={entry.id}><small>{date(entry.created_at)}</small><p className="preserve">{entry.body}</p></li>)}</ul>
            </details>}
          </Panel>;
        })}
      </div>
      {loaded.error && <p role="alert">Could not load your entries. {loaded.error}</p>}
      <div className="welcome-next">
        <h2>Set up your traveller profile</h2>
        <p>Start with your personal details. Open the other sections as you’re ready.</p>
        <div className="row wrap"><Link className="primary" href="/profile">Continue to profile</Link><Link className="outline" href="/journal">Open your journal</Link></div>
      </div>
    </>}
  </div>;
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { ArrowUpRight, BookOpen, CalendarDays, ChevronLeft, Clock3, Compass, HandHeart, MapPin, Search, Users, Wallet, X } from "lucide-react";
import { childAgeGroups, client, date, db, demoTrips, duration, input, money, photo, value, type ChildAgeBand, type Family, type Profile, type Trip } from "./data";
import { Admin, Community, JournalView, ProfileView } from "./views";
import { About } from "./about";
import { Welcome } from "./welcome";
import { TripRecommendations } from "./recommendations";

import { Panel, Submit, formEvent, useLoader, type Action, type Context } from "./ui";
type Notice = { type: "success" | "error"; text: string };

const navigation = [["Explore", "/"], ["Community", "/community"], ["Journal", "/journal"], ["Profile", "/profile"], ["About", "/about"]] as const;

export default function Selah({ section, tripId, postId, journalTrip }: { section: string; tripId?: string; postId?: string; journalTrip?: string }) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(!db);
  const [trips, setTrips] = useState<Trip[]>(db ? [] : demoTrips);
  const [catalogueReady, setCatalogueReady] = useState(!db);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [register, setRegister] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const admin = user?.app_metadata.selah_role === "admin";

  useEffect(() => {
    if (!db) return;
    const { data: { subscription } } = db.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setAuthReady(true);

    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!db) return;
    let active = true;
    void db.from("mission_trips").select("*").order("start_date").then(result => {
      if (!active) return;
      setCatalogueReady(true);
      if (result.error) setNotice({ type: "error", text: "Could not load trips. " + result.error.message });
      else setTrips(result.data as Trip[]);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (authOpen) dialog.current?.showModal();
    else dialog.current?.close();
  }, [authOpen]);

  const act: Action = async (label, work, refresh) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setNotice(null);
    try {
      const message = await work();
      try {
        await refresh?.();
        setNotice({ type: "success", text: message });
      } catch (error) {
        setNotice({ type: "error", text: message + " Could not refresh this view. " + (error as Error).message });
      }
    } catch (error) {
      setNotice({ type: "error", text: label + ". " + (error as Error).message });
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  function signIn() {
    setRegister(false);
    setNotice(null);
    setAuthOpen(true);
  }

  function authenticate(event: FormEvent<HTMLFormElement>) {
    const fields = formEvent(event);
    void act(register ? "Could not create account" : "Could not sign in", async () => {
      const credentials = { email: input(fields, "email"), password: String(fields.get("password")) };
      const auth = client().auth;
      const result = value(await (register
        ? auth.signUp({ ...credentials, options: { emailRedirectTo: new URL("/welcome", window.location.origin).href } })
        : auth.signInWithPassword(credentials)));
      setAuthOpen(false);
      if (register && result.session) router.push("/welcome");
      return result.session ? (register ? "Account created." : "Signed in.") : "Check your email to confirm your account.";
    });
  }

  const ctx = { user, admin, trips, busy, act, signIn };
  const trip = trips.find(item => item.id === tripId);
  const feedback = notice && <div className={"notice " + notice.type} role={notice.type === "error" ? "alert" : "status"}>
    <span>{notice.text}</span><button type="button" aria-label="Dismiss message" onClick={() => setNotice(null)}><X size={17}/></button>
  </div>;

  return <>
    <header className="site-header"><div className="shell header-inner">
      <Link href="/" className="brand"><span className="brand-icon"><Compass size={21}/></span>Selah<span className="brand-dot">.</span></Link>
      <nav aria-label="Main navigation">{[...navigation, ...(admin ? [["Admin", "/admin"]] : [])].map(([label, href]) => {
        const active = href === "/" ? section === "explore" || section === "trips" : href === "/" + section;
        return <Link key={href} href={href} aria-current={active ? "page" : undefined}>{label}</Link>;
      })}</nav>
      {user ? <button className="outline auth-button" disabled={busy} onClick={() => void act("Could not sign out", async () => {
        const { error } = await client().auth.signOut();
        if (error) throw error;
        return "Signed out.";
      })}>Sign out</button> : <button className="primary auth-button" disabled={!authReady} onClick={signIn}>Sign in</button>}
    </div></header>
    {!authOpen && feedback && <div className="shell feedback">{feedback}</div>}
    <main>
      {section === "explore" && <Explore trips={trips} loading={!catalogueReady} identity={user?.id}/>}
      {section === "trips" && (trip ? <TripDetail key={trip.id + (user?.id ?? "")} trip={trip} ctx={ctx}/> :
        <div className="shell page"><Panel>{!catalogueReady ? "Loading trip…" : "Trip unavailable."} <Link href="/">Explore trips</Link></Panel></div>)}
      {["community", "journal", "profile", "welcome", "admin"].includes(section) && !authReady && <div className="shell page"><Panel><p role="status">Loading your session…</p></Panel></div>}
      {authReady && section === "community" && <Community key={(user?.id ?? "visitor") + (postId ?? "")} ctx={ctx} postId={postId}/>}
      {authReady && section === "journal" && <JournalView key={(user?.id ?? "visitor") + (journalTrip ?? "")} ctx={ctx} initialTrip={trips.some(item => item.id === journalTrip) ? journalTrip : undefined}/>}
      {authReady && section === "profile" && <ProfileView key={user?.id ?? "visitor"} ctx={ctx}/>}
      {authReady && section === "admin" && <Admin key={String(admin) + user?.id} ctx={ctx}/>}
      {authReady && section === "welcome" && <Welcome key={user?.id ?? "visitor"} ctx={ctx}/>}
      {section === "about" && <About/>}
    </main>
    <footer className="site-footer"><div className="shell"><Link href="/" className="brand"><Compass size={20}/>Selah.</Link><small>© {new Date().getFullYear()} Selah. All rights reserved.</small></div></footer>
    <dialog ref={dialog} onClose={() => setAuthOpen(false)} onCancel={event => { if (busy) event.preventDefault(); }}>
      <div className="row spread"><h2>{register ? "Create an account" : "Sign in to Selah"}</h2><button className="icon" aria-label="Close" disabled={busy} onClick={() => setAuthOpen(false)}><X/></button></div>
      {authOpen && feedback}
      {!db && <p className="muted">Account features require a configured Supabase project. See the local setup guide.</p>}
      <form className="stack" onSubmit={authenticate}>
        <label>Email<input name="email" type="email" autoComplete="email" required /></label>
        <label>Password<input name="password" type="password" minLength={register ? 6 : undefined} required autoComplete={register ? "new-password" : "current-password"}/></label>
        <button className="primary" disabled={busy || !db}>{register ? "Create account" : "Sign in"}</button>
      </form>
      <button className="text-button" disabled={busy} onClick={() => { setNotice(null); setRegister(!register); }}>{register ? "Already have an account? Sign in" : "New to Selah? Create an account"}</button>
    </dialog>
  </>;
}

const emptyFilters = { where: "", from: "", until: "", budget: "" };

function Explore({ trips, loading, identity }: { trips: Trip[]; loading: boolean; identity?: string }) {
  const [filters, setFilters] = useState(emptyFilters);
  const [family, setFamily] = useState(false);
  const [category, setCategory] = useState("");
  const visible = trips.filter(trip =>
    (trip.city + " " + trip.country).toLowerCase().includes(filters.where.toLowerCase())
    && (!filters.from || trip.start_date >= filters.from)
    && (!filters.until || trip.end_date <= filters.until)
    && (!filters.budget || trip.price <= Number(filters.budget))
    && (!family || trip.family_friendly)
    && (!category || trip.mission_type === category));
  return <>
    <section className="hero">
      <div className="shell hero-content">
        <span className="eyebrow"><Compass size={16}/> CHRISTIAN MISSION TRAVEL</span>
        <h1>Find your next<br/>mission trip.</h1>
        <p>Serve alongside local communities and find a trip that fits you and your family.</p>
      </div>
    </section>
    <div className="shell">
      <form className="search-panel" onSubmit={event => {
        const data = formEvent(event);
        setFilters({ where: input(data, "where"), from: input(data, "from"), until: input(data, "until"), budget: input(data, "budget") });
      }}>
        <label><span><MapPin size={17}/> Destination</span><input name="where" placeholder="City or country"/></label>
        <label><span><CalendarDays size={17}/> Earliest departure</span><input name="from" type="date"/></label>
        <label><span><CalendarDays size={17}/> Latest return</span><input name="until" type="date"/></label>
        <label><span><Wallet size={17}/> Budget per person</span><input name="budget" type="number" min="0" placeholder="Any price (SGD)"/></label>
        <button className="primary search-button"><Search size={19}/> Search trips</button>
      </form>
      {identity && <ExploreRecommendations key={identity} identity={identity} trips={trips}/>}
      <section className="catalogue">
        <h2>Explore mission trips</h2>
        <div className="row spread filter-bar"><p className="muted" aria-live="polite">{loading ? "Loading trips…" : visible.length + (visible.length === 1 ? " trip" : " trips")}</p>
          <div className="row filters">
            <label className="check"><input type="checkbox" checked={family} onChange={event => setFamily(event.target.checked)}/> Family friendly</label>
            <select aria-label="Mission type" value={category} onChange={event => setCategory(event.target.value)}><option value="">All mission types</option>{Array.from(new Set(trips.map(trip => trip.mission_type))).map(type => <option key={type}>{type}</option>)}</select>
          </div>
        </div>
        {visible.length ? <div className="trip-grid">{visible.map(trip => <TripCard key={trip.id} trip={trip}/>)}</div> :
          <Panel>{filters.from && filters.until && filters.from > filters.until ? "Choose a return date on or after your earliest departure." : loading ? "Loading catalogue…" : "No trips match these filters."}</Panel>}
      </section>
    </div>
  </>;
}

function ExploreRecommendations({ identity, trips }: { identity: string; trips: Trip[] }) {
  const [preferences, setPreferences] = useState<{ profile: Pick<Profile, "interests" | "budget" | "country"> | null; family: Pick<Family, "child_age_band">[] }>();
  const loaded = useLoader(async () => {
    const api = client();
    const [profile, family] = await Promise.all([
      api.from("profiles").select("interests,budget,country").eq("user_id", identity).maybeSingle(),
      api.from("family_members").select("child_age_band").eq("user_id", identity)
    ]);
    setPreferences({ profile: value(profile), family: (value(family) ?? []) as Pick<Family, "child_age_band">[] });
  }, identity);
  if (loaded.error) return <p className="recommendations muted" role="status">Could not load your trip recommendations.</p>;
  if (!loaded.ready || !preferences) return null;
  return <div className="recommendations"><TripRecommendations trips={trips} {...preferences} explore/></div>;
}

function TripCard({ trip }: { trip: Trip }) {
  return <article className="trip-card">
    <Link href={"/trips/" + trip.id} className="card-picture" aria-label={trip.title} style={{ backgroundImage: `url("${photo(trip)}")` }}>
      <span className="pill">{trip.mission_type}</span>
    </Link>
    <div className="card-body">
      <p className="location"><MapPin size={15}/>{trip.city}, {trip.country}</p>
      <h3><Link href={"/trips/" + trip.id}>{trip.title}</Link></h3>
      <div className="row meta"><span><Clock3 size={16}/>{duration(trip)} days</span>{trip.family_friendly && <span><Users size={16}/> Family friendly</span>}</div>
      <div className="row spread card-foot"><div><strong>{money(trip.price)}</strong><small> / person</small></div>
        <Link className="trip-link" href={"/trips/" + trip.id}>View trip <ArrowUpRight size={16}/></Link></div>
    </div>
  </article>;
}

function TripDetail({ trip, ctx }: { trip: Trip; ctx: Context }) {
  const [family, setFamily] = useState<Family[]>([]);
  const [members, setMembers] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const loaded = useLoader(async () => {
    if (!ctx.user) return;
    const api = client();
    const [group, selection, participants] = await Promise.all([
      api.from("family_members").select("id,name,relationship,child_age_band").order("name"),
      api.from("trip_selections").select("trip_id").eq("trip_id", trip.id).maybeSingle(),
      api.from("trip_participants").select("member_id").eq("trip_id", trip.id)
    ]);
    setFamily(value(group) as Family[]);
    setSaved(Boolean(value(selection)));
    setMembers((value(participants) ?? []).map(row => row.member_id));
  }, ctx.user?.id ?? "visitor");
  return <div className="shell page">
    <Link className="back" href="/"><ChevronLeft size={18}/> Explore trips</Link>
    <div className="detail-picture" style={{ backgroundImage: `url("${photo(trip)}")` }} />
    <div className="detail-grid">
      <div><p className="location"><MapPin size={17}/> {trip.city}, {trip.country}</p><h1>{trip.title}</h1>
        <div className="row meta"><span><HandHeart size={18}/>{trip.mission_type}</span>{trip.family_friendly && <span><Users size={18}/>Family friendly</span>}</div>
        <p>{trip.description}</p><p className="row"><CalendarDays size={18}/>{date(trip.start_date)} – {date(trip.end_date)} · {duration(trip)} days</p>
        {Boolean(trip.child_age_bands?.length) && <p className="row"><Users size={18}/> Child age groups: {trip.child_age_bands.map(band => childAgeGroups[band as ChildAgeBand]).join(", ")}</p>}
        <Link className="outline back" href={"/journal?trip=" + trip.id}><BookOpen size={18}/> Write a reflection</Link>
      </div>
      <Panel><h2>{money(trip.price)} <small>per person</small></h2>
        <p className="muted">Save your interest and choose who would join you. No booking or payment is made.</p>
        {ctx.user ? <form className="stack" onSubmit={event => {
          event.preventDefault();
          void ctx.act("Could not save trip selection", async () => {
            value(await client().rpc("selah_select_trip", { target_trip: trip.id, members }));
            setSaved(true);
            return "Trip selection saved.";
          });
        }}>
          {loaded.error ? <p role="alert">{loaded.error}</p> : <fieldset><legend>Family participants</legend>
            {family.map(person => <label className="check" key={person.id}><input type="checkbox" checked={members.includes(person.id)} onChange={event => {
              setMembers(event.target.checked ? [...members, person.id] : members.filter(id => id !== person.id));
            }}/>{person.name}{person.child_age_band && " · Ages " + childAgeGroups[person.child_age_band]}</label>)}
            {!family.length && <Link href="/profile">Add family members in Profile</Link>}
          </fieldset>}
          <Submit busy={ctx.busy || !loaded.ready || Boolean(loaded.error)}>{saved ? "Update selection" : "Save trip selection"}</Submit>
        </form> : <button className="primary" onClick={ctx.signIn}>Sign in to select</button>}
      </Panel>
    </div>
  </div>;
}

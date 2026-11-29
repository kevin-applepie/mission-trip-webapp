"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { BookLock, Film, Flag, HeartHandshake, ImagePlus, MessageCircle, Star, Users } from "lucide-react";
import { childAgeGroups, client, date, db, input, value, type Comment, type Family, type Journal, type Post, type Prayer, type Profile, type Report } from "./data";
import { Access, formEvent, Panel, Submit, useLoader, type Context } from "./ui";
import { interestList, TripRecommendations } from "./recommendations";
import { readTravellerDetails, TravellerProfile } from "./traveller-profile";
import { CommunityMedia, mediaAccept, mediaBucket, topics, tracks, TrackPreview, uploadCommunityMedia } from "./community-media";
import { CommunityShare } from "./community-share";
import { JournalEntryBody, JournalTemplateFields, readJournalTemplate } from "./journal-template";
import { JournalExtras, JournalExtrasFields, journalExtrasOnlyBody, readJournalSections, removeJournalPhotos, uploadJournalPhotos } from "./journal-extras";
import { applyFaceCovers, type FaceCover } from "./media-redaction";
import { MediaPrivacyEditor, PrivacyReminder } from "./media-privacy-editor";

function Heading({ title, children }: { title: string; children: ReactNode }) {
  return <div className="page-heading"><h1>{title}</h1><p>{children}</p></div>;
}

function checkChanged(rows: unknown[] | null) {
  if (!rows?.length) throw new Error("The record is unavailable or you no longer have permission.");
}

function Delete({ onClick, busy, children = "Delete" }: { onClick: () => void; busy: boolean; children?: ReactNode }) {
  return <button type="button" className="text-button danger" disabled={busy} onClick={() => {
    if (window.confirm("Permanently delete this item?")) onClick();
  }}>{children}</button>;
}

export function ProfileView({ ctx }: { ctx: Context }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [family, setFamily] = useState<Family[]>([]);
  const [selections, setSelections] = useState<string[]>([]);
  const [editing, setEditing] = useState<Family | null>(null);
  const identity = ctx.user?.id;
  async function load() {
    if (!identity) return;
    const api = client();
    const [profileResult, familyResult, selectionResult] = await Promise.all([
      api.from("profiles").select("name,country,interests,budget,traveller_details").eq("user_id", identity).maybeSingle(),
      api.from("family_members").select("id,name,relationship,child_age_band").order("name"),
      api.from("trip_selections").select("trip_id").order("created_at", { ascending: false })
    ]);
    setProfile(value(profileResult) as Profile | null);
    setFamily(value(familyResult) as Family[]);
    setSelections((value(selectionResult) ?? []).map(row => row.trip_id));
  }
  const loaded = useLoader(load, identity);
  return <div className="shell page">
    <Heading title="Your profile">Set your mission trip preferences and see which trips fit your interests, budget and family.</Heading>
    {!identity ? <Access signIn={ctx.signIn} text="Sign in to manage your profile."/> :
      loaded.error ? <Panel><p role="alert">{loaded.error}</p></Panel> : !loaded.ready ? <Panel>Loading profile…</Panel> :
      <div className="detail-grid">
        <div className="stack">
          <Panel><form className="stack profile-form" onInvalid={event => {
            const section = (event.target as HTMLElement).closest("details");
            if (section) section.open = true;
          }} onSubmit={event => {
            const data = formEvent(event);
            void ctx.act("Could not save profile", async () => {
              const budget = input(data, "budget");
              const record = {
                user_id: identity, name: input(data, "name"), country: input(data, "country"),
                interests: input(data, "interests"), budget: budget === "" ? null : Number(budget),
                traveller_details: readTravellerDetails(data)
              };
              value(await client().from("profiles").upsert(record));
              setProfile(record);
              return "Profile and trip preferences saved.";
            });
          }}>
            <h2>Traveller details</h2>
            <p className="muted">Open the sections you want to complete, then save your profile.</p>
            <details className="profile-disclosure" open={!profile?.name}>
              <summary>Personal details</summary>
              <div className="profile-fields">
                <label>Display name<input name="name" defaultValue={profile?.name} required maxLength={100}/><small>Shown with your reviews and comments.</small></label>
                <label>Country of residence<input name="country" autoComplete="country-name" list="trip-countries" defaultValue={profile?.country} maxLength={100}/></label>
                <datalist id="trip-countries">{Array.from(new Set(ctx.trips.map(trip => trip.country))).sort().map(country => <option value={country} key={country}/>)}</datalist>
              </div>
            </details>
            <details className="profile-disclosure">
              <summary>Trip preferences</summary>
              <div className="stack">
                <MissionInterests initial={profile?.interests ?? ""} types={Array.from(new Set(ctx.trips.map(trip => trip.mission_type)))}/>
                <label>Maximum budget per person (SGD)<input name="budget" type="number" min="0" step="1" max="2147483647" placeholder="Any budget" defaultValue={profile?.budget ?? ""}/></label>
                <small>Add your children’s age groups under Family members to find trips suitable for everyone.</small>
              </div>
            </details>
            <TravellerProfile details={profile?.traveller_details}/>
            <div className="row wrap"><Submit busy={ctx.busy}>Save profile</Submit><Link className="text-button" href="/welcome">Welcome reflections</Link></div>
          </form></Panel>
          <Panel><h2>Saved trips</h2>{selections.length ? <ul className="item-list">{selections.map(id => <li key={id}><Link href={"/trips/" + id}>{ctx.trips.find(trip => trip.id === id)?.title ?? id}</Link></li>)}</ul> : <p className="muted">You haven’t saved a trip yet.</p>}</Panel>
        </div>
        <div className="stack">
        <TripRecommendations trips={ctx.trips} profile={profile} family={family}/>
        <Panel><h2 className="row"><Users size={22}/> Family members</h2>
          <ul className="item-list">{family.map(person => <li className="row spread wrap" key={person.id}>
            <span><strong>{person.name}</strong><br/><small>{person.relationship}{person.child_age_band && " · Ages " + childAgeGroups[person.child_age_band]}</small></span>
            <span className="row"><button className="text-button" disabled={ctx.busy} onClick={() => setEditing(person)}>Edit</button>
              <Delete busy={ctx.busy} onClick={() => void ctx.act("Could not remove family member", async () => {
                checkChanged(value(await client().from("family_members").delete().eq("id", person.id).select("id")));
                if (editing?.id === person.id) setEditing(null);
                return "Family member removed.";
              }, load)}>Remove</Delete></span>
          </li>)}</ul>
          <form className="stack" key={editing?.id ?? "add"} onSubmit={event => {
            const form = event.currentTarget;
            const data = formEvent(event);
            void ctx.act("Could not save family member", async () => {
              const fields = { name: input(data, "name"), relationship: input(data, "relationship"), child_age_band: input(data, "child_age_band") || null };
              const table = client().from("family_members");
              if (editing) checkChanged(value(await table.update(fields).eq("id", editing.id).select("id")));
              else value(await table.insert({ ...fields, user_id: identity }));
              form.reset();
              setEditing(null);
              return "Family member saved.";
            }, load);
          }}>
            <label>Name<input name="name" defaultValue={editing?.name} required maxLength={100}/></label>
            <label>Relationship<input name="relationship" defaultValue={editing?.relationship} required maxLength={60}/></label>
            <label>Child age group
              <select name="child_age_band" defaultValue={editing?.child_age_band ?? ""} aria-describedby="child-age-help">
                <option value="">Select an age group (optional)</option>
                {Object.entries(childAgeGroups).map(([band, label]) => <option key={band} value={band}>{label} years old</option>)}
              </select>
            </label>
            <small id="child-age-help">At ages 9 or 12, choose the group that best fits your child.</small>
            <div className="row wrap"><Submit busy={ctx.busy}>{editing ? "Save changes" : "Add family member"}</Submit>
              {editing && <button type="button" disabled={ctx.busy} className="outline" onClick={() => setEditing(null)}>Cancel</button>}</div>
          </form>
        </Panel>
        </div>
      </div>}
  </div>;
}

function MissionInterests({ initial, types }: { initial: string; types: string[] }) {
  const [text, setText] = useState(initial);
  const interests = interestList(text);
  return <div className="stack interest-field">
    <label>Mission interests
      <textarea name="interests" rows={2} value={text} onChange={event => setText(event.target.value)} maxLength={500}
        placeholder="e.g. youth ministry, Cambodia" aria-describedby="interest-help"/>
    </label>
    <small id="interest-help">Separate interests or destinations with commas, or choose a mission type below.</small>
    <div className="row wrap">
      {types.map(type => {
        const selected = interests.some(interest => interest.toLowerCase() === type.toLowerCase());
        const next = selected ? interests.filter(interest => interest.toLowerCase() !== type.toLowerCase()) : [...interests, type];
        const nextText = next.join(", ");
        return <button type="button" className="preference-chip" aria-pressed={selected}
          disabled={nextText.length > 500} key={type} onClick={() => setText(nextText)}>{type}</button>;
      })}
    </div>
  </div>;
}

function TripField({ trips, selected, optional }: { trips: Context["trips"]; selected?: string | null; optional?: boolean }) {
  return <label>Trip<select key={selected ?? ""} name="trip" defaultValue={selected ?? ""} required={!optional}>
    <option value="">{optional ? "No linked trip" : "Choose a trip"}</option>
    {trips.map(trip => <option key={trip.id} value={trip.id}>{trip.title}</option>)}
  </select></label>;
}

export function JournalView({ ctx, initialTrip }: { ctx: Context; initialTrip?: string }) {
  const [entries, setEntries] = useState<Journal[]>([]);
  const [editing, setEditing] = useState<Journal | null>(null);
  const [draftVersion, setDraftVersion] = useState(0);
  const identity = ctx.user?.id;
  async function load() {
    if (identity) setEntries(value(await client().from("journals").select("*").order("created_at", { ascending: false })) as Journal[]);
  }
  const loaded = useLoader(load, identity);
  const guided = !editing || editing.entry_kind === "reflection";
  return <div className="shell page">
    <Heading title="Your journal">A private place to reflect on your mission experiences.</Heading>
    {!identity ? <Access signIn={ctx.signIn} text="Sign in to write and read your private reflections."/> :
      <div className="detail-grid journal-layout">
        <Panel><h2 id="journal-composer">{editing ? "Edit journal entry" : "New journal entry"}</h2>
          <form className="stack" key={editing?.id ?? (initialTrip ?? "new") + draftVersion} onSubmit={event => {
            const data = formEvent(event);
            void ctx.act("Could not save entry", async () => {
              const title = input(data, "title");
              if (!title) throw new Error("Enter a title for your entry.");
              const draftTemplate = guided ? readJournalTemplate(data) : null;
              const template = draftTemplate && Object.keys(draftTemplate).length ? draftTemplate : null;
              const text = guided ? template?.reflections ?? Object.values(template ?? {})[0] : input(data, "body");
              const custom_sections = readJournalSections(data);
              const previousPhotos = editing?.photos ?? [];
              const { photos, uploaded } = await uploadJournalPhotos(data, identity, previousPhotos);
              if (!text && !custom_sections.length && !photos.length) throw new Error("Write in a section or add a photo before saving.");
              const fields = { trip_id: input(data, "trip") || null, title, body: text || journalExtrasOnlyBody, template, custom_sections, photos };
              const table = client().from("journals");
              if (editing) {
                const result = await table.update(fields).eq("id", editing.id).select("id");
                if (result.error?.code || (!result.error && !result.data?.length)) await removeJournalPhotos(uploaded);
                checkChanged(value(result));
                await removeJournalPhotos(previousPhotos.filter(old => !photos.some(photo => photo.path === old.path)).map(photo => photo.path));
              } else {
                const result = await table.insert({ ...fields, user_id: identity });
                if (result.error?.code) await removeJournalPhotos(uploaded);
                value(result);
              }
              setDraftVersion(version => version + 1);
              setEditing(null);
              return "Entry saved privately.";
            }, load);
          }}>
            <TripField trips={ctx.trips} selected={editing ? editing.trip_id : initialTrip} optional/>
            <label>Title<input name="title" defaultValue={editing?.title} maxLength={120} required/></label>
            {guided ? <JournalTemplateFields entry={editing}/> :
              <label>{editing?.entry_kind === "testimony" ? "Testimony" : "Thanksgiving"}<textarea name="body" rows={7} defaultValue={editing?.body} maxLength={10000} required/></label>}
            <JournalExtrasFields entry={editing} busy={ctx.busy}/>
            <div className="row wrap"><Submit busy={ctx.busy}>Save entry</Submit>{editing && <button className="outline" type="button" disabled={ctx.busy} onClick={() => setEditing(null)}>Cancel</button>}</div>
          </form>
        </Panel>
        <section className="stack" aria-label="Saved journal entries">
          <h2>Saved entries</h2>
          {loaded.error && <Panel><p role="alert">{loaded.error}</p></Panel>}
          {!loaded.ready && <Panel>Loading entries…</Panel>}
          {loaded.ready && !loaded.error && !entries.length && <Panel><BookLock size={26}/><p>Your journal entries will appear here.</p></Panel>}
          {entries.map(entry => <Panel key={entry.id}>
            <p className="muted">{date(entry.created_at)}{entry.trip_id && " · " + (ctx.trips.find(trip => trip.id === entry.trip_id)?.city ?? entry.trip_id)}</p>
            <h2>{entry.title}</h2><JournalEntryBody entry={entry}/><JournalExtras entry={entry}/>
            <div className="row"><button className="text-button" disabled={ctx.busy} onClick={() => {
              setEditing(entry);
              document.getElementById("journal-composer")?.scrollIntoView({ block: "start" });
            }}>Edit</button>
              <Delete busy={ctx.busy} onClick={() => void ctx.act("Could not delete entry", async () => {
                checkChanged(value(await client().from("journals").delete().eq("id", entry.id).select("id")));
                await removeJournalPhotos((entry.photos ?? []).map(photo => photo.path));
                if (editing?.id === entry.id) setEditing(null);
                return "Entry deleted.";
              }, load)}/></div>
          </Panel>)}
        </section>
      </div>}
  </div>;
}

export function Community({ ctx, postId }: { ctx: Context; postId?: string }) {
  const [feed, setFeed] = useState<{ posts: Post[]; comments: Comment[]; prayers: Prayer[] }>({ posts: [], comments: [], prayers: [] });
  const [editor, setEditor] = useState<Post | "new" | null>(null);
  const [format, setFormat] = useState<Post["format"]>("post");
  const [music, setMusic] = useState("");
  const [filter, setFilter] = useState<"all" | Post["format"]>("all");
  const [topic, setTopic] = useState("");
  const [linkedTrip, setLinkedTrip] = useState("");
  const [privacyFile, setPrivacyFile] = useState<File | null>(null);
  const [coveredPreview, setCoveredPreview] = useState<File | null>(null);
  const [covers, setCovers] = useState<FaceCover[]>([]);
  const [mediaVersion, setMediaVersion] = useState(0);
  const [comment, setComment] = useState<{ post: string; edit?: Comment } | null>(null);
  const [report, setReport] = useState<string | null>(null);
  const identity = ctx.user?.id;
  async function load() {
    if (!db) return;
    let query = db.from("posts").select("*").eq("status", "visible");
    if (postId) query = query.eq("id", postId);
    else if (identity) query = db.from("posts").select("*").or("status.eq.visible,user_id.eq." + identity);
    const posts = value(await query.order("created_at", { ascending: false })) as Post[];
    const visible = posts.filter(post => post.status === "visible").map(post => post.id);
    if (!visible.length) {
      setFeed({ posts, comments: [], prayers: [] });
      return;
    }
    const [comments, prayers] = await Promise.all([
      db.from("comments").select("*").in("post_id", visible).order("created_at"),
      db.from("prayers").select("post_id,user_id").in("post_id", visible)
    ]);
    setFeed({ posts, comments: value(comments) as Comment[], prayers: value(prayers) as Prayer[] });
  }
  const loaded = useLoader(load, identity ?? "visitor");
  const editing = editor === "new" ? null : editor;
  const visiblePosts = feed.posts.filter(post => (filter === "all" || post.format === filter) && (!topic || post.topic === topic));

  function openEditor(post: Post | "new", nextFormat: Post["format"]) {
    setFormat(nextFormat);
    setMusic(post === "new" ? "" : post.music ?? "");
    setLinkedTrip(post === "new" ? "" : post.trip_id ?? "");
    selectPrivacyFile(null);
    setEditor(post);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function selectPrivacyFile(file: File | null) {
    setPrivacyFile(file);
    setCovers([]);
    setCoveredPreview(null);
    setMediaVersion(version => version + 1);
  }
  async function publicName() {
    const profile = value(await client().from("profiles").select("name").eq("user_id", identity!).maybeSingle());
    return profile?.name || "Selah traveller";
  }
  return <div className="shell page community">
    <div className="row spread wrap"><Heading title="Community">Share trip experiences, encourage travellers and pray for one another.</Heading>
      {postId ? <Link className="outline" href="/community">Back to community</Link> : identity ? <div className="row wrap"><button className="primary" disabled={ctx.busy} onClick={() => openEditor("new", "post")}><ImagePlus size={18}/> New post</button>
        <button className="outline" disabled={ctx.busy} onClick={() => openEditor("new", "reel")}><Film size={18}/> New reel</button></div> :
        <button className="outline" onClick={ctx.signIn}>Sign in to participate</button>}</div>
    {editor && identity && <Panel><h2>{editing ? "Edit " + format : "Create a " + format}</h2>
      <form className="stack" key={editing?.id ?? format} onSubmit={event => {
        const data = formEvent(event);
        void ctx.act("Could not save " + format, async () => {
          const title = input(data, "title");
          const body = input(data, "body");
          if (!title || !body) throw new Error("Enter a title and caption.");
          const author = editing ? editing.author : await publicName();
          const selected = data.get("media");
          const replacement = selected instanceof File && selected.size ? selected : null;
          const original = replacement ?? privacyFile;
          if (covers.length && !original) throw new Error("Choose a file to apply your covers.");
          const file = covers.length && original ? coveredPreview ?? await applyFaceCovers(original, format, covers) : replacement;
          const uploaded = file ? await uploadCommunityMedia(file, format, identity) : null;
          const mediaPath = uploaded ?? editing?.media_path ?? null;
          if (format === "reel" && !mediaPath) throw new Error("Choose a video for your reel.");
          const trip = input(data, "trip");
          const rating = input(data, "rating");
          const fields = {
            trip_id: trip || null, title, body, rating: trip && rating ? Number(rating) : null,
            topic: input(data, "topic") || null, music: format === "reel" ? music || null : null,
            media_path: mediaPath, media_alt: format === "post" && mediaPath ? input(data, "alt") || null : null
          };
          const api = client();
          const table = api.from("posts");
          if (editing) {
            const result = await table.update(fields).eq("id", editing.id).select("id");
            if (uploaded && (result.error?.code || (!result.error && !result.data?.length))) {
              await api.storage.from(mediaBucket).remove([uploaded]);
            }
            checkChanged(value(result));
            if (uploaded && editing.media_path) await api.storage.from(mediaBucket).remove([editing.media_path]);
          } else {
            const result = await table.insert({ ...fields, format, user_id: identity, author });
            if (uploaded && result.error?.code) await api.storage.from(mediaBucket).remove([uploaded]);
            value(result);
          }
          setEditor(null);
          setFilter("all");
          setTopic("");
          return format === "reel" ? (editing ? "Reel updated." : "Reel published.") : (editing ? "Post updated." : "Post published.");
        }, load);
      }}>
        <label>Title<input name="title" maxLength={120} required defaultValue={editing?.title}/></label>
        <label>Caption<textarea name="body" rows={4} maxLength={5000} required defaultValue={editing?.body}/></label>
        <label>Ministry topic<select name="topic" defaultValue={editing?.topic ?? ""}><option value="">No topic</option>
          {topics.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        <label>{format === "reel" ? "Reel video" : "Photo"}{editing?.media_path ? " (optional replacement)" : format === "post" ? " (optional)" : ""}
          <input name="media" type="file" accept={mediaAccept[format]} disabled={ctx.busy} required={format === "reel" && !editing?.media_path}
            onChange={event => selectPrivacyFile(event.target.files?.[0] ?? null)}/>
          <small>{format === "reel" ? "MP4 or WebM" : "JPEG, PNG or WebP"} up to 25 MB.</small>
        </label>
        {editing?.media_path && !privacyFile && <div><button className="outline" type="button" disabled={ctx.busy} onClick={() => {
          const path = editing.media_path;
          if (!path) return;
          void ctx.act("Could not load the current media", async () => {
            const blob = value(await client().storage.from(mediaBucket).download(path));
            if (!blob) throw new Error("The current media was unavailable.");
            selectPrivacyFile(new File([blob], path.split("/").at(-1) ?? "current-media", { type: blob.type }));
            return "Current media loaded for face covering.";
          });
        }}>Cover faces in current media</button></div>}
        {privacyFile && <MediaPrivacyEditor key={mediaVersion} file={privacyFile} reel={format === "reel"} covers={covers}
          onChange={updated => { setCoveredPreview(null); setCovers(updated); }}
          coveredPreview={coveredPreview} busy={ctx.busy} onPreview={() => {
            void ctx.act("Could not prepare a covered preview", async () => {
              setCoveredPreview(await applyFaceCovers(privacyFile, format, covers));
              return "Covered preview ready.";
            });
          }}/>}
        {format === "post" && <label>Photo description (optional)<input name="alt" maxLength={180} defaultValue={editing?.media_alt ?? ""}/></label>}
        {format === "reel" && <label>Background music<select name="music" value={music} onChange={event => setMusic(event.target.value)}>
          <option value="">No added music</option>{tracks.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>}
        {format === "reel" && <TrackPreview track={music}/>}
        <div className="profile-fields">
          <label>Trip (optional)<select name="trip" value={linkedTrip} onChange={event => setLinkedTrip(event.target.value)}>
            <option value="">No linked trip</option>{ctx.trips.map(trip => <option key={trip.id} value={trip.id}>{trip.title}</option>)}
          </select></label>
          {linkedTrip && <label>Rating (optional)<select name="rating" defaultValue={editing?.rating ?? ""}>
            <option value="">No rating</option>{[5,4,3,2,1].map(stars => <option key={stars} value={stars}>{stars} {stars === 1 ? "star" : "stars"}</option>)}
          </select></label>}
        </div>
        <PrivacyReminder/>
        <div className="row wrap"><Submit busy={ctx.busy}>{ctx.busy && covers.length ? "Preparing covered media…" : editing ? "Save changes" : "Publish " + format}</Submit><button className="outline" type="button" disabled={ctx.busy} onClick={() => setEditor(null)}>Cancel</button></div>
      </form>
    </Panel>}
    {!postId && <div className="community-filters">
      <div className="row wrap" role="group" aria-label="Community format">
        {([["all", "All"], ["post", "Posts"], ["reel", "Reels"]] as const).map(([id, label]) =>
          <button key={id} className="preference-chip" aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>)}
      </div>
      <div className="row wrap" role="group" aria-label="Ministry topic">
        <button className="preference-chip" aria-pressed={!topic} onClick={() => setTopic("")}>All topics</button>
        {topics.map(([id, label]) => <button key={id} className="preference-chip" aria-pressed={topic === id}
          onClick={() => setTopic(topic === id ? "" : id)}>{label}</button>)}
      </div>
    </div>}
    <div className="stack feed">
      {loaded.error ? <Panel><p role="alert">{loaded.error}</p></Panel> : !loaded.ready ? <Panel>Loading community posts…</Panel> :
        !visiblePosts.length && <Panel><MessageCircle size={25}/><p>{postId ? "This post or reel is unavailable." : db ? "No posts match these filters yet." : "Community posts are available once Selah is connected to Supabase."}</p></Panel>}
      {visiblePosts.map(post => {
        const comments = feed.comments.filter(item => item.post_id === post.id);
        const prayers = feed.prayers.filter(item => item.post_id === post.id);
        const prayed = prayers.some(item => item.user_id === identity);
        const owns = post.user_id === identity;
        const tag = topics.find(([id]) => id === post.topic);
        return <Panel key={post.id}>
          <div className="row spread wrap community-byline"><div className="row"><span className="community-avatar" aria-hidden="true">{post.author[0]?.toUpperCase()}</span>
            <span><strong>{post.author}</strong><small>{date(post.created_at)}{post.format === "reel" && " · Reel"}</small></span></div>
            {post.rating !== null && <span className="stars" aria-label={post.rating + " out of 5 stars"}>{[1,2,3,4,5].map(star => <Star key={star} size={17} fill={star <= (post.rating ?? 0) ? "currentColor" : "none"}/>)}</span>}</div>
          <CommunityMedia key={post.media_path ?? post.id} post={post}/>
          <h2>{post.title}</h2>{post.trip_id && <Link href={"/trips/" + post.trip_id}>{ctx.trips.find(trip => trip.id === post.trip_id)?.title ?? "View trip"}</Link>}
          <p className="preserve">{post.body}</p>
          {tag && (postId ? <span className="community-tag">{tag[2]}</span> : <button className="text-button community-tag" onClick={() => setTopic(tag[0])}>{tag[2]}</button>)}
          {post.status !== "visible" && <p className="muted">Moderation status · {post.status}</p>}
          <div className="row wrap post-actions">
            {post.status === "visible" && <>
              <button className={prayed ? "primary" : "outline"} aria-pressed={prayed} disabled={ctx.busy} onClick={() => {
                if (!identity) return ctx.signIn();
                void ctx.act("Could not update prayer reaction", async () => {
                  const table = client().from("prayers");
                  if (prayed) checkChanged(value(await table.delete().eq("post_id", post.id).eq("user_id", identity).select("post_id")));
                  else value(await table.insert({ post_id: post.id, user_id: identity }));
                  return prayed ? "Prayer reaction removed." : "Prayer reaction saved.";
                }, load);
              }}><HeartHandshake size={18}/> I prayed · {prayers.length}</button>
              <button className="outline" disabled={ctx.busy} onClick={() => identity ? setComment(comment?.post === post.id ? null : { post: post.id }) : ctx.signIn()}><MessageCircle size={17}/> Comment · {comments.length}</button>
              <button className="text-button" disabled={ctx.busy} onClick={() => identity ? setReport(report === post.id ? null : post.id) : ctx.signIn()}><Flag size={16}/> Report</button>
            </>}
            {owns && <><button className="text-button" disabled={ctx.busy} onClick={() => openEditor(post, post.format)}>Edit {post.format}</button>
              <Delete busy={ctx.busy} onClick={() => void ctx.act("Could not delete " + post.format, async () => {
                checkChanged(value(await client().from("posts").delete().eq("id", post.id).select("id")));
                if (post.media_path) await client().storage.from(mediaBucket).remove([post.media_path]);
                if (editing?.id === post.id) setEditor(null);
                return post.format === "reel" ? "Reel deleted." : "Post deleted.";
              }, load)}/></>}
          </div>
          {post.status === "visible" && <CommunityShare id={post.id} title={post.title}/>}
          {comments.length > 0 && <ul className="item-list">{comments.map(item => <li key={item.id}>
            <strong>{item.author}</strong><p className="preserve">{item.body}</p>
            {item.user_id === identity && <div className="row"><button className="text-button" disabled={ctx.busy} onClick={() => setComment({ post: post.id, edit: item })}>Edit comment</button>
              <Delete busy={ctx.busy} onClick={() => void ctx.act("Could not delete comment", async () => {
                checkChanged(value(await client().from("comments").delete().eq("id", item.id).select("id")));
                if (comment?.edit?.id === item.id) setComment(null);
                return "Comment deleted.";
              }, load)}/></div>}
          </li>)}</ul>}
          {comment?.post === post.id && identity && <form className="stack embedded" key={comment.edit?.id ?? "new-comment"} onSubmit={event => {
            const data = formEvent(event);
            void ctx.act("Could not save comment", async () => {
              const body = input(data, "body");
              const table = client().from("comments");
              if (comment.edit) checkChanged(value(await table.update({ body }).eq("id", comment.edit.id).select("id")));
              else value(await table.insert({ body, post_id: post.id, user_id: identity, author: await publicName() }));
              setComment(null);
              return "Comment saved.";
            }, load);
          }}>
            <label>{comment.edit ? "Edit comment" : "Your comment"}<textarea name="body" maxLength={2000} required defaultValue={comment.edit?.body}/></label>
            <div className="row wrap"><Submit busy={ctx.busy}>Save comment</Submit><button type="button" className="outline" disabled={ctx.busy} onClick={() => setComment(null)}>Cancel</button></div>
          </form>}
          {report === post.id && identity && <form className="stack embedded" onSubmit={event => {
            const data = formEvent(event);
            void ctx.act("Could not submit report", async () => {
              value(await client().from("reports").insert({ post_id: post.id, user_id: identity, reason: input(data, "reason") }));
              setReport(null);
              return "Report sent to the moderation team.";
            });
          }}>
            <label>Reason for reporting<textarea name="reason" required maxLength={1000}/></label>
            <div className="row wrap"><Submit busy={ctx.busy}>Send report</Submit><button type="button" className="outline" disabled={ctx.busy} onClick={() => setReport(null)}>Cancel</button></div>
          </form>}
        </Panel>;
      })}
    </div>
  </div>;
}

export function Admin({ ctx }: { ctx: Context }) {
  const [reports, setReports] = useState<(Report & { posts: Pick<Post, "title" | "body" | "status" | "format" | "media_path" | "media_alt" | "music"> | null })[]>([]);
  async function load() {
    if (!ctx.admin) return;
    setReports(value(await client().from("reports").select("id,post_id,reason,status,created_at,posts(title,body,status,format,media_path,media_alt,music)").order("created_at", { ascending: false })) as unknown as typeof reports);
  }
  const loaded = useLoader(load, String(ctx.admin));
  if (!ctx.admin) return <div className="shell page"><Panel>Administrator access is required.</Panel></div>;
  return <div className="shell page community"><Heading title="Moderation">Review community reports and take action on reported posts.</Heading>
    <div className="stack">
      {loaded.error ? <Panel><p role="alert">{loaded.error}</p></Panel> : !loaded.ready ? <Panel>Loading reports…</Panel> : !reports.length && <Panel>No reports to review.</Panel>}
      {reports.map(item => <Panel key={item.id}>
        <p className="location">{date(item.created_at)} · {item.status}</p>
        <h2>{item.posts?.title ?? "Removed post"}</h2>
        {item.posts?.media_path && <CommunityMedia key={item.posts.media_path} post={item.posts}/>}
        {item.posts && <p className="preserve">{item.posts.body}</p>}
        <p className="preserve"><strong>Report reason</strong><br/>{item.reason}</p>
        {item.status === "open" && <div className="row wrap">{[
          ["dismissed", "Dismiss report"], ["hidden", "Hide post"], ["archived", "Archive post"], ["deleted", "Delete post"]
        ].filter(([decision]) => item.post_id || decision === "dismissed").map(([decision, label]) =>
          <button key={decision} className={"outline " + (decision === "deleted" ? "danger" : "")} disabled={ctx.busy} onClick={() => {
            if (decision === "deleted" && !window.confirm("Permanently delete this post and its interactions?")) return;
            void ctx.act("Could not resolve report", async () => {
              value(await client().rpc("selah_moderate", { target_report: item.id, decision }));
              if (decision === "deleted" && item.posts?.media_path) {
                await client().storage.from(mediaBucket).remove([item.posts.media_path]);
              }
              return "Report resolved.";
            }, load);
          }}>{label}</button>)}</div>}
      </Panel>)}
    </div>
  </div>;
}

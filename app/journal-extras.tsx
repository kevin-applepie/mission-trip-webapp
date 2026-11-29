"use client";

import { useEffect, useState } from "react";
import { Camera, Plus } from "lucide-react";
import { client, value, type Journal } from "./data";

export type JournalPhoto = { path: string; caption: string };
export type JournalSection = { name: string; body: string };

const bucket = "journal-photos";
const extensions: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const maxPhotos = 6;
const maxSections = 12;
export const journalExtrasOnlyBody = "Journal entry";

export function readJournalSections(data: FormData): JournalSection[] {
  const bodies = data.getAll("custom-section-body");
  return data.getAll("custom-section-name").flatMap((item, index) => {
    const name = String(item).trim();
    const body = String(bodies[index] ?? "").trim();
    if (!name && body) throw new Error("Give each custom section a name.");
    return name ? [{ name, body }] : [];
  });
}

export async function uploadJournalPhotos(data: FormData, identity: string, previous: JournalPhoto[]) {
  const files = data.getAll("journal-photo-file");
  const captions = data.getAll("journal-photo-caption");
  const drafts = data.getAll("journal-photo-path").flatMap((item, index) => {
    const path = String(item);
    const file = files[index];
    const caption = String(captions[index] ?? "").trim();
    if (previous.some(photo => photo.path === path)) return [{ path, caption }];
    if (!(file instanceof File) || !file.size) {
      if (caption) throw new Error("Choose a photo for each caption.");
      return [];
    }
    if (!extensions[file.type]) throw new Error("Choose JPEG, PNG, or WebP photos.");
    if (file.size > 8 * 1024 * 1024) throw new Error("Each photo must be 8 MB or smaller.");
    return [{ path: identity + "/" + crypto.randomUUID() + "." + extensions[file.type], caption, file }];
  });

  const uploaded: string[] = [];
  try {
    for (const draft of drafts) {
      if ("file" in draft && draft.file instanceof File) {
        value(await client().storage.from(bucket).upload(draft.path, draft.file, { contentType: draft.file.type, cacheControl: "60" }));
        uploaded.push(draft.path);
      }
    }
    return { photos: drafts.map(({ path, caption }) => ({ path, caption })), uploaded };
  } catch (error) {
    await removeJournalPhotos(uploaded);
    throw error;
  }
}

export async function removeJournalPhotos(paths: string[]) {
  if (paths.length) await client().storage.from(bucket).remove(paths);
}

function JournalPhotoPreview({ path, caption }: JournalPhoto) {
  const [source, setSource] = useState("");
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    void client().storage.from(bucket).createSignedUrl(path, 180).then(result => {
      if (!active) return;
      if (result.error || !result.data) setError(true);
      else setSource(result.data.signedUrl);
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [path]);
  return error ? <small>Photo unavailable.</small> : source ?
    <img src={source} alt={caption || "Journal photo"} loading="lazy" onError={() => setError(true)}/> : <small>Loading photo…</small>;
}

export function JournalExtrasFields({ entry, busy }: { entry: Journal | null; busy: boolean }) {
  const [photos, setPhotos] = useState(() => (entry?.photos ?? []).map(photo => ({ ...photo, key: photo.path })));
  const [sections, setSections] = useState(() => (entry?.custom_sections ?? []).map((section, index) => ({ ...section, key: String(index) })));

  return <>
    <fieldset className="journal-template stack">
      <legend>Photos and captions</legend>
      {photos.map(photo => <div className="journal-extra stack" key={photo.key}>
        <input type="hidden" name="journal-photo-path" value={photo.path}/>
        {photo.path ? <>
          <JournalPhotoPreview path={photo.path} caption={photo.caption}/>
          <input type="hidden" name="journal-photo-file" value=""/>
        </> : <label>Choose photo<input type="file" name="journal-photo-file" accept={Object.keys(extensions).join(",")}/></label>}
        <label>Caption (optional)<input name="journal-photo-caption" maxLength={240} defaultValue={photo.caption}/></label>
        <button type="button" className="text-button danger journal-remove" disabled={busy} onClick={() => setPhotos(photos.filter(item => item.key !== photo.key))}>Remove photo</button>
      </div>)}
      {photos.length < maxPhotos && <button type="button" className="outline journal-add" disabled={busy} onClick={() =>
        setPhotos([...photos, { key: crypto.randomUUID(), path: "", caption: "" }])}><Camera size={17}/> Add photo</button>}
      <small>Up to {maxPhotos} JPEG, PNG, or WebP photos. 8 MB each.</small>
    </fieldset>
    <fieldset className="journal-template stack">
      <legend>Custom sections</legend>
      {sections.map(section => <div className="journal-extra stack" key={section.key}>
        <label>Section name<input name="custom-section-name" maxLength={80} placeholder="e.g. Prayers" defaultValue={section.name}/></label>
        <label>Section notes<textarea name="custom-section-body" rows={3} maxLength={5000} defaultValue={section.body}/></label>
        <button type="button" className="text-button danger journal-remove" disabled={busy} onClick={() => setSections(sections.filter(item => item.key !== section.key))}>Remove section</button>
      </div>)}
      {sections.length < maxSections && <button type="button" className="outline journal-add" disabled={busy} onClick={() =>
        setSections([...sections, { key: crypto.randomUUID(), name: "", body: "" }])}><Plus size={17}/> Add section</button>}
    </fieldset>
  </>;
}

export function JournalExtras({ entry }: { entry: Journal }) {
  return <>
    {!!entry.custom_sections?.length && <dl className="journal-entry-sections">
      {entry.custom_sections.map(({ name, body }, index) => <div key={index}><dt>{name}</dt>{body && <dd className="preserve">{body}</dd>}</div>)}
    </dl>}
    {!!entry.photos?.length && <div className="journal-photo-grid">
      {entry.photos.map(photo => <figure key={photo.path}>
        <JournalPhotoPreview {...photo}/>{photo.caption && <figcaption>{photo.caption}</figcaption>}
      </figure>)}
    </div>}
  </>;
}

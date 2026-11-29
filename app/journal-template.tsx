import type { Journal } from "./data";
import { journalExtrasOnlyBody } from "./journal-extras";

const fields = [
  { key: "goal", label: "Goal", prompt: "What do you want to work toward?", rows: 2, max: 5000 },
  { key: "plan", label: "Plan", prompt: "What steps will you take?", rows: 3, max: 5000 },
  { key: "results", label: "Results", prompt: "What happened? What progress did you see?", rows: 3, max: 5000 },
  { key: "reflections", label: "Reflections", prompt: "What did you learn, and what would you do differently?", rows: 4, max: 10000 },
  { key: "bible_verse", label: "Bible verse", prompt: "Add a verse reference or passage to return to.", rows: 2, max: 5000 }
] as const;

export type JournalTemplate = Partial<Record<(typeof fields)[number]["key"], string>>;

export function readJournalTemplate(data: FormData) {
  const template: JournalTemplate = {};
  for (const { key } of fields) {
    const value = String(data.get(key) ?? "").trim();
    if (value) template[key] = value;
  }
  return template;
}

export function JournalTemplateFields({ entry }: { entry: Journal | null }) {
  const current = entry?.template ?? { reflections: entry?.body === journalExtrasOnlyBody ? undefined : entry?.body };
  return <fieldset className="journal-template stack">
    <legend>Guided entry</legend>
    <small>Start with any section and add to it as your mission progresses.</small>
    {fields.map(({ key, label, prompt, rows, max }) => <label key={key}>
      {label}
      <textarea name={key} rows={rows} maxLength={max} placeholder={prompt} defaultValue={current[key]}/>
    </label>)}
  </fieldset>;
}

export function JournalEntryBody({ entry }: { entry: Journal }) {
  if (!entry.template) return entry.body === journalExtrasOnlyBody && (entry.photos?.length || entry.custom_sections?.length)
    ? null : <p className="preserve">{entry.body}</p>;
  return <dl className="journal-entry-sections">
    {fields.map(({ key, label }) => {
      const content = entry.template?.[key];
      return content && <div key={key}><dt>{label}</dt><dd className="preserve">{content}</dd></div>;
    })}
  </dl>;
}

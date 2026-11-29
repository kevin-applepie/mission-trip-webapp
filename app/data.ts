import { createClient } from "@supabase/supabase-js";
import demo from "./trips.json";
import type { JournalTemplate } from "./journal-template";
import type { JournalPhoto, JournalSection } from "./journal-extras";
import type { TravellerDetails } from "./traveller-profile";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const db = url && key ? createClient(url, key) : null;
export const demoTrips = demo;
export type Trip = (typeof demo)[number];
export const childAgeGroups = { "5-9": "5 to 9", "9-12": "9 to 12", "12-18": "12 to 18" } as const;
export type ChildAgeBand = keyof typeof childAgeGroups;
export type Profile = { name: string; country: string; interests: string; budget: number | null; traveller_details: TravellerDetails };
export type Family = { id: string; name: string; relationship: string; child_age_band: ChildAgeBand | null };
export type Journal = {
  id: string; trip_id: string | null; title: string; body: string; created_at: string;
  entry_kind: "reflection" | "testimony" | "thanksgiving"; template: JournalTemplate | null;
  photos: JournalPhoto[]; custom_sections: JournalSection[];
};
export type Post = {
  id: string; user_id: string; trip_id: string | null; author: string; title: string; body: string;
  rating: number | null; status: string; created_at: string;
  format: "post" | "reel"; topic: string | null; media_path: string | null; media_alt: string | null; music: string | null;
};
export type Comment = { id: string; user_id: string; post_id: string; author: string; body: string };
export type Prayer = { user_id: string; post_id: string };
export type Report = { id: string; post_id: string | null; reason: string; status: string; created_at: string };

export function value<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

export function client() {
  if (!db) throw new Error("Connect a Supabase project to use this feature.");
  return db;
}

export function input(form: FormData, name: string) {
  return String(form.get(name) ?? "").trim();
}

export function date(day: string) {
  return new Intl.DateTimeFormat("en-SG", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(day));
}

export function duration(trip: Trip) {
  return Math.round((Date.parse(trip.end_date) - Date.parse(trip.start_date)) / 86400000) + 1;
}

export function money(amount: number) {
  return "S$" + new Intl.NumberFormat("en-SG").format(amount);
}

export function photo(trip: Trip) {
  return `https://images.unsplash.com/${trip.image}?auto=format&fit=crop&w=1000&q=83`;
}

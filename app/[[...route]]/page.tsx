import Selah from "../selah";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { db } from "../data";

type PageProps = {
  params: Promise<{ route?: string[] }>;
  searchParams: Promise<{ trip?: string | string[] }>;
};

const postIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { route = [] } = await params;
  if (route.length !== 2 || route[0] !== "community" || !postIdPattern.test(route[1]) || !db) return {};

  const { data } = await db.from("posts").select("title,body").eq("id", route[1]).eq("status", "visible").maybeSingle();
  if (!data) return { title: "Community · Selah" };
  const title = data.title + " · Selah";
  const description = data.body.replace(/\s+/g, " ").slice(0, 160);
  return { title, description, openGraph: { title, description, siteName: "Selah", type: "website" } };
}

export default async function Page({ params, searchParams }: PageProps) {
  const { route = [] } = await params;
  const section = route[0] ?? "explore";
  if (!["explore", "trips", "community", "journal", "profile", "about", "welcome", "admin"].includes(section)
    || route.length > (section === "trips" || section === "community" ? 2 : 1)
    || (section === "trips" && !route[1])
    || (section === "community" && route[1] && !postIdPattern.test(route[1]))) notFound();
  const { trip } = section === "journal" ? await searchParams : {};
  return <Selah section={section} tripId={section === "trips" ? route[1] : undefined}
    postId={section === "community" ? route[1] : undefined} journalTrip={typeof trip === "string" ? trip : undefined} />;
}

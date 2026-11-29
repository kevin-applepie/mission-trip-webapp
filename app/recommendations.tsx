import Link from "next/link";
import { useState } from "react";
import { Compass, MapPin } from "lucide-react";
import { money, type Family, type Profile, type Trip } from "./data";
import { Panel } from "./ui";

export function interestList(text: string) {
  return text.split(/[,;\n]+/).map(interest => interest.trim()).filter(Boolean);
}

type Preferences = Pick<Profile, "interests" | "budget" | "country">;
type FamilyAges = Pick<Family, "child_age_band">[];
type Scope = "all" | "local" | "overseas";

export function recommendations(trips: Trip[], preferences: Preferences, family: FamilyAges, scope: Scope = "all") {
  const interests = interestList(preferences.interests).map(interest => interest.toLowerCase());
  const home = preferences.country.trim().toLowerCase();
  const hasFamily = family.length > 0;
  const childBands = family.flatMap(member => member.child_age_band ? [member.child_age_band] : []);
  if (!interests.length && preferences.budget === null && !hasFamily) return [];

  return trips
    .filter(trip => preferences.budget === null || trip.price <= preferences.budget)
    .filter(trip => !childBands.length || (trip.family_friendly && childBands.every(band => trip.child_age_bands?.includes(band))))
    .map(trip => {
      const searchable = [trip.mission_type, trip.title, trip.city, trip.country, trip.description].join(" ").toLowerCase();
      const matchesInterest = interests.some(interest => searchable.includes(interest));
      const fitsFamily = hasFamily && trip.family_friendly;
      const withinBudget = preferences.budget !== null;
      const location = home ? (trip.country.trim().toLowerCase() === home ? "local" : "overseas") : null;
      return { trip, matchesInterest, fitsFamily, withinBudget, location };
    })
    .filter(match => !home || scope === "all" || match.location === scope)
    .filter(match => match.matchesInterest || match.fitsFamily || match.withinBudget)
    .sort((a, b) => Number(b.matchesInterest) - Number(a.matchesInterest)
      || Number(b.fitsFamily) - Number(a.fitsFamily)
      || a.trip.price - b.trip.price)
    .slice(0, 3);
}

export function TripRecommendations({ trips, profile, family, explore = false }: {
  trips: Trip[];
  profile: Preferences | null;
  family: FamilyAges;
  explore?: boolean;
}) {
  const [scope, setScope] = useState<Scope>("all");
  const preferences = profile ?? { interests: "", budget: null, country: "" };
  const hasPreferences = Boolean(interestList(preferences.interests).length || preferences.budget !== null || family.length);
  if (explore && !hasPreferences) return null;

  const matches = recommendations(trips, preferences, family, scope);
  const hasChildAges = family.some(member => member.child_age_band);
  return <Panel>
    <div className="row spread wrap">
      <h2 className="row"><Compass size={22}/> {explore ? "Recommended for you" : "Your trip matches"}</h2>
      {explore && <Link className="text-button" href="/profile">Edit trip preferences</Link>}
    </div>
    {hasPreferences && preferences.country.trim() && <div className="row wrap match-scope" role="group" aria-label="Trip location">
      {([["all", "All locations"], ["local", "Local"], ["overseas", "Overseas"]] as const).map(([choice, label]) =>
        <button type="button" key={choice} className="preference-chip" aria-pressed={scope === choice} onClick={() => setScope(choice)}>{label}</button>)}
    </div>}
    {hasChildAges && <p className="muted">Showing trips that fit every saved child age group.{!preferences.country.trim() && " Set your country of residence to find local or overseas matches."}</p>}
    {hasPreferences && !trips.length ? <p className="muted">Trip matches will appear when the catalogue is available.</p> :
      matches.length ? <ul className={explore ? "match-list match-grid" : "match-list"}>
        {matches.map(({ trip, matchesInterest, fitsFamily, withinBudget, location }) => <li key={trip.id}>
          <div className="row spread"><span className="location"><MapPin size={14}/> {trip.city}, {trip.country}</span><strong>{money(trip.price)}</strong></div>
          <Link href={"/trips/" + trip.id}>{trip.title}</Link>
          <small>{[location === "local" && "Local", location === "overseas" && "Overseas", matchesInterest && "Interest match", fitsFamily && (hasChildAges ? "Fits your child age groups" : "Family friendly"), withinBudget && "Within budget"].filter(Boolean).join(" · ")}</small>
        </li>)}
      </ul> : <p className="muted">{hasPreferences ? "No trips match your current criteria." : "Add mission interests, a budget or a family member to see your matches."}</p>}
  </Panel>;
}

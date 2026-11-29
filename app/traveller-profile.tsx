type TravellerSection = {
  title: string;
  fields: ReadonlyArray<{ name: string; label: string; type?: string; max?: number; hint?: string }>;
};

const travellerSections: readonly TravellerSection[] = [
  {
    title: "Legal name and contact",
    fields: [
      { name: "legal_name", label: "Full legal name", max: 180 },
      { name: "contact_email", label: "Contact email", type: "email", max: 254 },
      { name: "contact_phone", label: "Contact phone", type: "tel", max: 60 },
      { name: "emergency_name", label: "Emergency contact name", max: 180 },
      { name: "emergency_phone", label: "Emergency contact phone", type: "tel", max: 60 }
    ]
  },
  {
    title: "Health, accessibility and comfort",
    fields: [
      { name: "medical_needs", label: "Medical needs and requirements", hint: "Any health conditions, allergies, or medication needs relevant to your trip." },
      { name: "comfort_needs", label: "Comfort and accessibility needs", hint: "Such as dietary needs, sleeping arrangements, transport, or mobility support." },
      { name: "physical_limitations", label: "Physical limitations", hint: "Tasks or conditions you need to avoid or adapt." },
      { name: "physical_capacity", label: "Physical capacity", hint: "Activities you can manage and any limits on walking, standing, lifting, or travel time." }
    ]
  },
  {
    title: "Mission profile and skills",
    fields: [
      { name: "mission_roles", label: "Mission roles you’re interested in", hint: "Examples include youth ministry, outreach, logistics, or practical service." },
      { name: "skill_mapping", label: "Skills and how you could serve", hint: "Pair each skill with a role or task. For example, teaching → children’s programmes." },
      { name: "languages", label: "Languages and proficiency", hint: "List each language with your level, such as English — fluent or Thai — conversational." },
      { name: "trip_experience", label: "Prior mission trip experience", hint: "Include destinations, roles, or lessons you’d bring to your next trip." }
    ]
  },
  {
    title: "Spiritual journey",
    fields: [
      { name: "motivations", label: "Motivations for serving", hint: "What is drawing you to mission work at this point in your life?" },
      { name: "spiritual_gifts", label: "Spiritual gifts", hint: "Gifts you recognize in yourself or that others have affirmed." },
      { name: "growth_areas", label: "Spiritual growth areas", hint: "Where would you like to grow through this experience?" },
      { name: "thrives_in", label: "I thrive in", hint: "Environments, responsibilities, or ways of serving that help you do your best." },
      { name: "struggles_with", label: "I struggle with", hint: "Situations outside your comfort zone and any support that helps." }
    ]
  }
];

export type TravellerDetails = Partial<Record<string, string>>;

export function readTravellerDetails(data: FormData): TravellerDetails {
  return Object.fromEntries(travellerSections.flatMap(section => section.fields)
    .map(({ name }) => [name, String(data.get(name) ?? "").trim()])
    .filter(([, value]) => value !== ""));
}

export function TravellerProfile({ details }: { details?: TravellerDetails }) {
  return <>
    <p className="muted">The details below are optional and private to your account.</p>
    {travellerSections.map(({ title, fields }) => <details className="profile-disclosure" key={title}>
      <summary>{title}</summary>
      <div className="profile-fields">
        {fields.map(({ name, label, type, max, hint }) => <label key={name}>
          {label}
          {hint && <small id={name + "-help"}>{hint}</small>}
          {max ? <input name={name} type={type ?? "text"} maxLength={max} defaultValue={details?.[name]}/> :
            <textarea name={name} rows={3} maxLength={1000} defaultValue={details?.[name]} aria-describedby={name + "-help"}/>}
        </label>)}
      </div>
    </details>)}
  </>;
}

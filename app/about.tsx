const team = [
  { name: "Christine", bio: "" },
  { name: "Kevin", bio: "" },
  { name: "Ping", bio: "" }
];

const socialLinks: { label: string; url: string }[] = [];

export function About() {
  return <div className="shell page about-page">
    <section className="about-intro" aria-labelledby="about-title">
      <h1 id="about-title">About Selah</h1>
      <p>Christian mission trips for individuals and families.</p>
    </section>

    <section className="about-section" aria-labelledby="mission-title">
      <h2 id="mission-title">Our mission</h2>
      <p>Selah helps individuals and families find Christian mission trips where they can serve alongside local communities. We make it easier to choose a trip that fits, reflect on the experience, and support fellow travellers through prayer and encouragement.</p>
    </section>

    <section className="about-section" aria-labelledby="team-title">
      <h2 id="team-title">Core team</h2>
      <ul className="about-team">
        {team.map(member => <li className="panel about-member" key={member.name}>
          <span className="about-initial" aria-hidden="true">{member.name[0]}</span>
          <h3>{member.name}</h3>
          {member.bio && <p>{member.bio}</p>}
        </li>)}
      </ul>
      {team.some(member => !member.bio) && <p className="muted">Team bios are coming soon.</p>}
    </section>

    <section className="about-section about-social" aria-labelledby="social-title">
      <h2 id="social-title">Follow Selah</h2>
      {socialLinks.length ? <ul className="row wrap">{socialLinks.map(({ label, url }) =>
        <li key={url}><a className="outline" href={url}>{label}</a></li>)}</ul> :
        <p className="muted">Official social media links are coming soon.</p>}
    </section>
  </div>;
}

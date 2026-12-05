import { ArrowDownRight, ArrowRight, BookOpen, Compass, GraduationCap, HeartHandshake, Languages, MapPin, ShieldCheck, Sparkles } from "lucide-react";
import "./learnoraatlas.css";

const assurances = [
  { icon: ShieldCheck, text: "Profiles built for clarity" },
  { icon: Languages, text: "Many languages, one community" },
  { icon: HeartHandshake, text: "Free to apply as a tutor" },
  { icon: MapPin, text: "Across states and cities" },
];

const pathways = [
  {
    n: "01",
    label: "FOR STUDENTS & FAMILIES",
    title: "Find a tutor who gets you.",
    icon: GraduationCap,
    href: "#find-a-tutor",
    tone: "apricot",
  },
  {
    n: "02",
    label: "FOR TUTORS & EDUCATORS",
    title: "Teach what you love.",
    icon: Compass,
    href: "#teach",
    tone: "sage",
  },
  {
    n: "03",
    label: "MAKE A REQUEST",
    title: "Say what you need.",
    icon: Sparkles,
    href: "#make-a-request",
    tone: "ochre",
  },
];

export function LearnoraAtlas() {
  return (
    <main className="learnora-atlas">
      <header className="atlas-header">
        <a className="atlas-brand" href="#top" aria-label="Learnora home">
          <span className="atlas-brand-mark"><BookOpen size={19} strokeWidth={1.8} /></span>
          <span>learnora<span className="atlas-period">.</span></span>
        </a>
        <nav className="atlas-nav" aria-label="Main navigation">
          <a href="#find-a-tutor">Find a tutor</a>
          <a href="#teach">Teaching requests</a>
          <a href="#join">Sign in</a>
          <a className="atlas-join" href="#join">Join Learnora <ArrowRight size={15} /></a>
        </nav>
      </header>

      <section className="atlas-hero" id="top">
        <div className="atlas-heading-row">
          <div className="atlas-heading">
            <div className="atlas-kicker"><span /> A learning community across India</div>
            <h1>Find your person.<br /><em>Find your pace.</em></h1>
          </div>
          <div className="atlas-index" aria-label="A learning community across India">
            <span className="atlas-index-no">01 <i>—</i> 03</span>
            <span className="atlas-index-copy">A thoughtful place<br />to begin again.</span>
            <a href="#discover" aria-label="Explore Learnora"><ArrowDownRight size={20} /></a>
          </div>
        </div>

        <div className="atlas-feature">
          <div className="atlas-note-stage">
            <div className="atlas-orbit atlas-orbit-one" />
            <div className="atlas-orbit atlas-orbit-two" />
            <article className="atlas-note">
              <span className="atlas-note-overline">A note to curious minds</span>
              <div className="atlas-note-title">Good things<br /><em>take practice.</em></div>
              <span className="atlas-note-rule" />
              <span className="atlas-note-caption">One question at a time.<br />One great teacher at a time.</span>
              <span className="atlas-note-stamp"><GraduationCap size={21} /><small>LEARN<br />TOGETHER</small></span>
            </article>
            <div className="atlas-language-slip"><BookOpen size={17} /><span><strong>Learn in your language</strong><small>Hindi · Tamil · Bengali · more</small></span></div>
          </div>

          <div className="atlas-intro">
            <span className="atlas-intro-label">A better way to learn, together</span>
            <p>Thoughtful tutoring starts with the right match. Meet educators who understand your goals, your language, and how you learn best.</p>
            <div className="atlas-actions">
              <a className="atlas-primary" href="#find-a-tutor">Explore tutors <ArrowRight size={17} /></a>
              <a className="atlas-text-link" href="#make-a-request">Share what you’re looking for <ArrowRight size={15} /></a>
            </div>
            <div className="atlas-community">
              <div className="atlas-initials" aria-hidden="true"><span>AN</span><span>RK</span><span>MS</span></div>
              <span><strong>…</strong> tutors, rooted in your goals</span>
              <i />
            </div>
          </div>
        </div>
        <div className="atlas-side-note"><span className="atlas-status-dot" /><span><strong>Made for real life</strong><small>Online or in your neighbourhood</small></span></div>
      </section>

      <section className="atlas-assurances" aria-label="Learnora commitments">
        {assurances.map(({ icon: Icon, text }) => (
          <div className="atlas-assurance" key={text}><Icon size={17} strokeWidth={1.8} /><span>{text}</span></div>
        ))}
      </section>

      <section className="atlas-discover" id="discover">
        <div className="atlas-discover-intro">
          <span className="atlas-kicker"><span /> Start where you are</span>
          <h2>Every learning journey<br />has a different beginning.</h2>
          <a href="#find-a-tutor" className="atlas-text-link">Browse all tutors <ArrowRight size={15} /></a>
        </div>
        <div className="atlas-pathways">
          {pathways.map(({ n, label, title, icon: Icon, href, tone }) => (
            <a className={`atlas-pathway ${tone}`} href={href} key={n}>
              <span className="atlas-pathway-n">{n} <i>/</i> {label}</span>
              <span className="atlas-pathway-icon"><Icon size={20} strokeWidth={1.7} /></span>
              <span className="atlas-pathway-title">{title}</span>
              <ArrowRight className="atlas-pathway-arrow" size={18} />
            </a>
          ))}
        </div>
      </section>
      <div className="atlas-bottomline"><span>Learn. Teach. Grow.</span><span>Built for learners across India</span></div>
    </main>
  );
}

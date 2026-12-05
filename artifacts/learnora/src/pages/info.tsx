import { Link } from 'wouter';
import { Bell, BriefcaseBusiness, GraduationCap, HeartHandshake, IndianRupee, LifeBuoy, MessageCircle, Search, ShieldCheck, UserRound } from 'lucide-react';
import { ContactSection, PageHead, Shell } from '@/components/kit';

const steps = [
  { Icon: UserRound, title: 'Create your profile', body: 'Join as a Student, Parent / Guardian or Tutor. Tutors only add their qualifications, experience (if any) and anything else they want to share.' },
  { Icon: Search, title: 'Search or post a requirement', body: 'Students and parents search for tutors. Tutors browse student requirements and apply for free.' },
  { Icon: MessageCircle, title: 'Message and request classes', body: 'Send a message or a class request (including a free demo). Messages and class requests appear in your Profile, and you also get a notification.' },
  { Icon: Bell, title: 'Track everything in one place', body: 'Open My Profile to see class requests, messages, notifications and applications together.' },
  { Icon: LifeBuoy, title: 'Get help any time', body: 'Report a problem from your profile (Help tab) or contact us directly. The Learnora team will look into it.' },
];

export function GuidePage() {
  return (
    <Shell>
      <div className="page-wrap page page-narrow">
        <PageHead title="How Learnora works" sub="Five simple steps for students, parents and tutors." />
        <div className="stack">
          {steps.map(({ Icon, title, body }, i) => (
            <div className="card item" key={title}>
              <span className="role-icon"><Icon size={22} /></span>
              <div className="item-body"><h3>{i + 1}. {title}</h3><p className="muted">{body}</p></div>
            </div>
          ))}
          <div className="card item">
            <span className="role-icon"><IndianRupee size={22} /></span>
            <div className="item-body"><h3>Fees</h3><p className="muted">Applying as a tutor is free. Learnora keeps 5% of each payment and 95% goes to the tutor. Payments are recorded by the Learnora team; there is no online payment gateway yet.</p></div>
          </div>
          <div className="card item">
            <span className="role-icon"><ShieldCheck size={22} /></span>
            <div className="item-body"><h3>Stay safe</h3><p className="muted">Keep personal details private, and never share passwords or sensitive documents in messages.</p></div>
          </div>
          <div className="row">
            <Link href="/sign-up?role=student" className="btn btn-primary"><GraduationCap size={18} />Join as Student</Link>
            <Link href="/sign-up?role=tutor" className="btn btn-ghost"><BriefcaseBusiness size={18} />Join as Tutor</Link>
            <Link href="/sign-up?role=parent" className="btn btn-ghost"><HeartHandshake size={18} />Join as Parent / Guardian</Link>
          </div>
        </div>
      </div>
    </Shell>
  );
}

export function ContactPage() {
  return (
    <Shell>
      <div className="page-wrap page"><PageHead title="Contact us" sub="Call, email, WhatsApp or message us on Instagram. We reply as soon as we can." /></div>
      <ContactSection />
    </Shell>
  );
}

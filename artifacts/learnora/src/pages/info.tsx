import { Link } from 'wouter';
import { Award, Bell, BookOpen, BriefcaseBusiness, CheckCircle2, GraduationCap, HeartHandshake, MessageCircle, Search, ShieldCheck, Star, UserRound } from 'lucide-react';
import { ContactSection, PageHead, Shell } from '@/components/kit';

function GuideStep({ number, title, children }: { number: number; title: string; children: React.ReactNode }) {
  return (
    <div className="card item">
      <span className="role-icon"><b>{number}</b></span>
      <div className="item-body"><h3>{title}</h3><div className="muted">{children}</div></div>
    </div>
  );
}

export function GuidePage() {
  return (
    <Shell>
      <div className="page-wrap page page-narrow">
        <PageHead title="How Learnora works" sub="Simple steps for students, parents and tutors. This guide is open to everyone." />
        <div className="stack">
          <div className="card">
            <div className="row" style={{ alignItems: 'center' }}><GraduationCap size={25} /><h2>For Students & Parents</h2></div>
            <GuideStep number={1} title="Create an account">
              <p>Sign up and choose Student or Parent / Guardian. Complete your profile.</p>
            </GuideStep>
            <GuideStep number={2} title="Find a tutor">
              <p>Search by subject and location, or post your learning requirement with your preferred class details and timing.</p>
            </GuideStep>
            <GuideStep number={3} title="Choose your tutor">
              <p>Check tutor profiles and applications, then choose a suitable tutor.</p>
            </GuideStep>
            <GuideStep number={4} title="Chat and attend classes">
              <ul>
                <li>Use Learnora Messages for all communication.</li>
                <li>Discuss and adjust class timings to suit both parties.</li>
                <li>Attend online classes through Google Meet using the link shared by your tutor.</li>
                <li><strong>Make all class fee payments only through the Learnora app, using the payment options shown there.</strong></li>
              </ul>
            </GuideStep>
            <GuideStep number={5} title="Confirm class attendance">
              <p>After each class, your tutor records the class date, start time, end time and attendance. You or your parent / guardian will receive a confirmation request. Check the details and confirm that the class took place. If confirmation is pending, both you and your tutor will receive reminders. Please contact each other through Learnora Messages if any detail is incorrect.</p>
            </GuideStep>
            <GuideStep number={6} title="Collect stickers">
              <p>Your tutor can award you stickers after classes. Collect all 15 stickers in a collection to unlock the next collection.</p>
            </GuideStep>
            <GuideStep number={7} title="Earn achievements">
              <p>Complete classes to unlock achievement badges. Reach special milestones to earn appreciation certificates. Your earned achievements stay on your profile.</p>
            </GuideStep>
          </div>

          <div className="card">
            <div className="row" style={{ alignItems: 'center' }}><BriefcaseBusiness size={25} /><h2>For Tutors</h2></div>
            <GuideStep number={1} title="Create an account">
              <p>Sign up and choose Tutor. Add your qualifications, subjects and other details. Freshers are welcome!</p>
            </GuideStep>
            <GuideStep number={2} title="Find students">
              <p>Search for student requirements and apply. Get notifications when students post new requirements.</p>
            </GuideStep>
            <GuideStep number={3} title="Chat and teach">
              <ul>
                <li>Use Learnora Messages for all communication with students or parents.</li>
                <li>Discuss and adjust class timings to suit both parties.</li>
                <li>Conduct online classes through Google Meet and share the meeting link.</li>
                <li><strong>Receive all class fee payments only through the Learnora app.</strong></li>
              </ul>
            </GuideStep>
            <GuideStep number={4} title="Take and submit attendance">
              <p>After every class, open the class in your Tutor section and record the class date, start time and end time. The total class duration is calculated automatically. Mark the class as completed or not conducted / student absent, then submit attendance. The student or parent / guardian receives a request to confirm the attendance. You will be notified when it is confirmed. If confirmation is pending, both sides receive reminders. Only confirmed attendance hours count towards your teaching-hour milestones and Experience Certificate.</p>
            </GuideStep>
            <GuideStep number={5} title="Award stickers">
              <p>Find your student by name in the sticker section. Award stickers after classes and help students unlock new collections.</p>
            </GuideStep>
            <GuideStep number={6} title="Earn achievements">
              <p>Earn badges and appreciation certificates as you reach teaching milestones. Become eligible for the Learnora Experience Certificate after 100 verified teaching hours, subject to approval.</p>
            </GuideStep>
            <GuideStep number={7} title="Check your payments">
              <p>View your payment bills in your tutor account and track your teaching hours and progress.</p>
            </GuideStep>
          </div>

          <div className="card item">
            <span className="role-icon"><MessageCircle size={22} /></span>
            <div className="item-body"><h3>A reminder for everyone</h3><p className="muted">Use Learnora Messages for all important communication. Be punctual, communicate clearly and enjoy learning and teaching with Learnora!</p><p><strong>Learnora – Learn. Teach. Grow.</strong></p></div>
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

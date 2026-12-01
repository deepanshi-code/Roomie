import { Link } from 'react-router-dom';
import LegalShell from '../../components/LegalShell.jsx';
import { SITE } from '../../site.js';

const sections = [
  {
    id: 'be-real',
    title: 'Be real',
    body: (
      <>
        <p>People are deciding whether to share a home with you. Give them an honest picture.</p>
        <ul>
          <li>Use your real name and age. You must be 18 or older.</li>
          <li>One account per person. Don't make accounts for friends, or extra accounts after being removed.</li>
          <li>Use recent photos of yourself. No photos of celebrities, cartoons or other people as your main photo.</li>
          <li>Answer the lifestyle questions honestly. A great score built on wrong answers helps nobody.</li>
          <li>Keep your budget, area and move-in date up to date, so you only appear for people who are a real fit.</li>
          <li>Describe your listing honestly: the real rent and deposit, the real room, and photos of that room only. Pause it when the room is taken.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'be-respectful',
    title: 'Be respectful',
    body: (
      <>
        <p>Not everyone will be the right roommate for you, and that is fine. Decline the request politely, or remove the connection.</p>
        <ul>
          <li>No harassment, threats, bullying or repeated messages to someone who has stopped replying.</li>
          <li>No hate speech or abuse based on religion, caste, community, region, language, race, gender, sexual orientation, disability or any similar characteristic.</li>
          <li>No sexual comments or advances, and no using {SITE.name} to look for dates or relationships. It is for finding a room or a roommate, and accounts used for dating may be removed.</li>
        </ul>
        <div className="lg-callout">
          <p>
            <strong>Roommate preferences are allowed.</strong> Preferring a roommate of the same gender, or someone with
            similar food habits or a similar daily routine, is a supported preference. It is not discrimination.
            Being rude or hateful about it, or excluding people with insults about who they are, is not allowed.
          </p>
        </div>
      </>
    ),
  },
  {
    id: 'no-scams',
    title: 'No scams or money requests',
    body: (
      <ul>
        <li>Don't ask for deposits, token amounts, "booking fees" or any other payment through {SITE.name} chat before someone has seen the flat.</li>
        <li>Never ask for OTPs, UPI PINs, bank details or photos of ID documents.</li>
        <li>No selling products or services, chain messages, or links to other sites to collect people's details.</li>
        <li>Money matters between roommates who have met and agreed to live together, such as splitting rent, are of course fine.</li>
      </ul>
    ),
  },
  {
    id: 'no-brokers',
    title: 'No brokers posing as roommates',
    body: (
      <>
        <p>
          {SITE.name} is for people looking for someone to live with. Brokers, agents and landlords must not create profiles that pretend to be a
          roommate in order to promote listings or collect fees.
        </p>
        <p>If you are a tenant with a spare room in your own flat, you are welcome. Say so clearly in your profile.</p>
      </>
    ),
  },
  {
    id: 'no-explicit',
    title: 'No explicit or inappropriate content',
    body: (
      <ul>
        <li>No nudity, sexual content or sexually suggestive photos.</li>
        <li>No violent, graphic or shocking images.</li>
        <li>No content that promotes illegal drugs or other illegal activity.</li>
        <li>Photos should show you clearly. Group photos are fine, as long as it is clear which person is you.</li>
      </ul>
    ),
  },
  {
    id: 'privacy-of-others',
    title: "Protect other people's privacy",
    body: (
      <ul>
        <li>Don't share screenshots of someone's profile, photos or messages outside {SITE.name} without their permission, except to report abuse to the police or the Cyber Crime portal.</li>
        <li>Don't post anyone's phone number, address or other personal details.</li>
        <li>Don't upload photos of other people without their permission.</li>
        <li>Don't try to find out where someone lives or works if they haven't told you.</li>
      </ul>
    ),
  },
  {
    id: 'consequences',
    title: 'When the rules are broken',
    body: (
      <>
        <p>The people running {SITE.name} look at reports and decide what to do based on what happened. Depending on how serious it is, they may:</p>
        <ol className="lg-steps">
          <li><strong>Warn you</strong> and ask you to change your profile or behaviour.</li>
          <li><strong>Remove content</strong>, such as a photo or a bio.</li>
          <li><strong>Suspend or close your account</strong>, for serious or repeated problems. A suspended account can't log in and isn't shown to anyone. Scams, threats and accounts of people under 18 may be suspended or closed straight away.</li>
        </ol>
        <p>If something may be a crime, such as fraud or threats of violence, the person affected should also report it to the police. See the <Link className="link" to="/safety#something-wrong">Safety Centre</Link> for helplines.</p>
      </>
    ),
  },
  {
    id: 'how-to-report',
    title: 'How to report',
    body: (
      <>
        <ul>
          <li>Use <strong>Report</strong> on the person's profile or in the chat menu. Pick the reason that fits best and add any details that will help explain what happened.</li>
          <li>If you report from a chat, a copy of your recent messages with that person (up to the last 50) is kept with the report so it can be reviewed, even if you block them.</li>
          <li>You can block them at the same time, so they can't see or contact you again.</li>
          <li>The person you report is not shown who reported them.</li>
          <li>Please don't make false reports to get someone removed. That is itself a breach of these guidelines.</li>
        </ul>
        <p className="muted small">Reports are reviewed by the people running {SITE.name}. Nobody is notified automatically when you file one, and we can't promise how quickly each report will be looked at, so if you are in danger, contact the police first.</p>
      </>
    ),
  },
];

export default function Guidelines() {
  return (
    <LegalShell
      page="guidelines"
      title="Community Guidelines"
      intro={`How we expect everyone on ${SITE.name} to behave, so that finding a roommate feels safe and respectful.`}
      summary={[
        'Be yourself: real name, real age (18+), recent photos, honest answers.',
        'Be kind, even when saying no. No harassment, hate or sexual advances.',
        'No money requests, scams, or brokers posing as roommates.',
        "Respect other people's privacy.",
        'Report anything that breaks these rules. The people running Roomie may warn, remove content, or suspend or close accounts.',
      ]}
      sections={sections}
    />
  );
}

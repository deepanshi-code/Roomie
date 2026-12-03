import { Link } from 'react-router-dom';
import LegalShell, { OperatorName, SupportContact } from '../../components/LegalShell.jsx';
import { SITE } from '../../site.js';

const sections = [
  {
    id: 'agreement',
    title: 'These terms',
    body: (
      <>
        <p>
          These Terms of Use are an agreement between you and <OperatorName /> ("we", "us") about using {SITE.name}.
          By creating an account you confirm that you have read and accept these terms, the{' '}
          <Link className="link" to="/privacy">Privacy Policy</Link> and the{' '}
          <Link className="link" to="/guidelines">Community Guidelines</Link>.
        </p>
        <p>If you don't agree, please don't use {SITE.name}.</p>
      </>
    ),
  },
  {
    id: 'eligibility',
    title: 'Who can use Roomie',
    body: (
      <ul>
        <li>You must be at least 18 years old.</li>
        <li>You may have only one account, and it must be for yourself.</li>
        <li>The information you give must be true and kept up to date.</li>
        <li>You may not use {SITE.name} if we have previously closed your account for breaking these terms.</li>
        <li>You are responsible for keeping your password private and for what happens on your account.</li>
      </ul>
    ),
  },
  {
    id: 'what-roomie-is',
    title: 'What Roomie is, and is not',
    body: (
      <>
        <p>{SITE.name} is an introduction service. Members post a listing (a room they have, or what they are looking for), browse listings that fit their budget and preferences, and send a request with a short note. Chat opens only if the other person accepts.</p>
        <div className="lg-two">
          <div className="lg-mini">
            <p className="lg-mini-title">{SITE.name} is not</p>
            <ul>
              <li>A broker, landlord or rental agent.</li>
              <li>A party to any rental agreement or arrangement between you and anyone else.</li>
              <li>A dating service.</li>
            </ul>
          </div>
          <div className="lg-mini">
            <p className="lg-mini-title">{SITE.name} does not check</p>
            <ul>
              <li>Landlords, flats or listings.</li>
              <li>Anyone's identity, background or criminal record.</li>
              <li>Anything beyond optional college or work email verification, which only shows someone could read email at that domain.</li>
            </ul>
          </div>
        </div>
        <p>
          <strong>Roommate agreements.</strong> The roommate agreement in {SITE.name} is a shared understanding between you and a connection about how you will live together.
          It is not a legal contract and does not replace a rental agreement with your landlord.
        </p>
        <p>Habit-fit scores are suggestions based on the answers people give. They are not a guarantee of how well you will get along.</p>
      </>
    ),
  },
  {
    id: 'acceptable-use',
    title: 'Acceptable use',
    body: (
      <>
        <p>You agree to follow the <Link className="link" to="/guidelines">Community Guidelines</Link>. In particular, you must not:</p>
        <ul>
          <li>Pretend to be someone else, or create fake or duplicate accounts.</li>
          <li>Harass, threaten, abuse or discriminate against anyone.</li>
          <li>Ask for money, deposits, OTPs, bank details or ID documents, or try to scam anyone.</li>
          <li>Work as a broker, agent or landlord on {SITE.name}, charge any fee for an introduction, or use it for any other commercial purpose. Listing a room in a place you live in, or will share, is allowed.</li>
          <li>Post sexual, violent or illegal content.</li>
          <li>Collect other members' data, for example by scraping, or use automated tools to access {SITE.name}.</li>
          <li>Try to break, overload or get around the security of the service.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'listings',
    title: 'Listings and requests',
    body: (
      <>
        <p>Each member has one listing, about themselves.</p>
        <ul>
          <li>
            <strong>Room available.</strong> Only for a room in a place you live in or will share. The rent, deposit, room details and photos must be true and
            show that place. Pause or update the listing when the room is taken or anything changes.
          </li>
          <li><strong>Looking for a room.</strong> Describe what you want and your real budget.</li>
          <li>
            <strong>Requests.</strong> A request is an introduction with an optional note. Don't use requests or notes to advertise, ask for money or
            personal documents, or pressure anyone. Anyone may decline without giving a reason; after a decline you can't send another request to that
            person for 30 days. There is also a daily limit on requests.
          </li>
          <li>Saving and hiding listings is private: nobody is told.</li>
        </ul>
        <p>
          The people running {SITE.name} may remove or pause listings that break these terms or the{' '}
          <Link className="link" to="/guidelines">Community Guidelines</Link>, for example listings for rooms that don't exist, misleading rent or
          photos, or listings posted by brokers.
        </p>
      </>
    ),
  },
  {
    id: 'your-content',
    title: 'Your content',
    body: (
      <>
        <p>You keep ownership of the photos, text and answers you add to {SITE.name}.</p>
        <p>
          You give us a non-exclusive, royalty-free permission to store, resize and display that content only as needed to run {SITE.name}, for example
          to show your profile to the members described in the <Link className="link" to="/privacy#who-sees-what">Privacy Policy</Link> and in the home page preview described there,
          and to keep a copy of recent chat messages with a report so it can be reviewed.
          This permission ends when you delete the content or your account, except for copies kept with reports, as the Privacy Policy explains.
        </p>
        <p>You confirm you have the right to share what you upload, and that photos of other people are shared with their permission.</p>
      </>
    ),
  },
  {
    id: 'suspension',
    title: 'Suspension and closing accounts',
    body: (
      <>
        <p>
          The people running {SITE.name} may warn you, remove content, suspend your account or close it if you break these terms or the Community
          Guidelines, if they reasonably believe your account puts others at risk, or if the law requires it. For serious problems, such as scams,
          threats or a member under 18, they may act without warning.
        </p>
        <p>
          While your account is suspended you can't log in, your profile isn't shown to anyone, and your listing and conversations are hidden from other members.
          If you think a suspension is a mistake, contact the people running {SITE.name}.
        </p>
        <p>You can stop using {SITE.name} and delete your account at any time from Profile → Privacy & account, or from Account during setup.</p>
      </>
    ),
  },
  {
    id: 'meeting-people',
    title: 'Meeting people and making arrangements',
    body: (
      <>
        <p>
          You are responsible for your own decisions about who you talk to, meet and live with, and about any flat, rent or deposit.
          Please read the <Link className="link" to="/safety">Safety Centre</Link> before meeting anyone or paying any money.
        </p>
        <p>Any dispute about rent, deposits, bills or living arrangements is between you and the other people involved. We can't resolve it for you.</p>
      </>
    ),
  },
  {
    id: 'disclaimers',
    title: 'Disclaimers',
    body: (
      <>
        <p>{SITE.name} is provided "as is". We try to keep it working and safe, but we can't promise that:</p>
        <ul>
          <li>It will always be available or free of errors.</li>
          <li>Information other members give about themselves or a flat is true.</li>
          <li>You will find a room or a roommate, or that a connection will work out.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'liability',
    title: 'Limitation of liability',
    body: (
      <>
        <p>
          To the extent the law allows, we are not responsible for losses that come from what other members do, including scams, unpaid rent, damage to
          property or disputes between roommates, or from arrangements you make outside {SITE.name}.
        </p>
        <p>
          Nothing in these terms limits any responsibility that cannot be limited under Indian law, for example for our own fraud or for rights you
          have as a consumer.
        </p>
      </>
    ),
  },
  {
    id: 'changes',
    title: 'Changes to these terms',
    body: (
      <p>
        We may update these terms as {SITE.name} changes. When we do, we will update this page, the "Last updated" date and the version number.
        Your account records which version you accepted. After a change, you will be asked to review and accept the new version the next time you
        use {SITE.name}.
        This is version {SITE.termsVersion}.
      </p>
    ),
  },
  {
    id: 'law',
    title: 'Governing law',
    body: (
      <p>
        These terms are governed by the laws of India. Any dispute will be handled by the courts at [city to be filled in before launch].
        <span className="muted"> This clause is a template and needs to be completed by whoever runs {SITE.name}.</span>
      </p>
    ),
  },
  {
    id: 'contact',
    title: 'Contact',
    body: (
      <>
        <p><SupportContact /></p>
        <p>For complaints about how your personal data is handled, see the grievance details in the <Link className="link" to="/privacy#contact">Privacy Policy</Link>.</p>
      </>
    ),
  },
];

export default function Terms() {
  return (
    <LegalShell
      page="terms"
      title="Terms of Use"
      intro={`The rules for using ${SITE.name}, and what you can and can't expect from us.`}
      templateNote
      summary={[
        'You must be 18 or older, use one account, and give true information.',
        `${SITE.name} introduces possible roommates through listings and requests. It is not a broker or landlord, and it doesn't check flats or identities.`,
        'List only a room in a place you live in or will share, with true rent, deposit and photos. No brokers and no introduction fees.',
        'Follow the Community Guidelines. The people running Roomie may warn, remove content, suspend or close accounts that break them.',
        'Your decisions about meeting people, flats and money are your own. Read the Safety Centre first.',
        'The in-app roommate agreement is a shared understanding, not a legal contract.',
      ]}
      sections={sections}
    />
  );
}

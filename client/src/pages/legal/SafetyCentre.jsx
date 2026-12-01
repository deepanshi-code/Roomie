import { Link } from 'react-router-dom';
import LegalShell from '../../components/LegalShell.jsx';
import Icon from '../../components/Icon.jsx';
import { SITE } from '../../site.js';

const HELPLINES = [
  { number: '112', label: 'Emergency', text: 'Police, fire or ambulance, anywhere in India.' },
  { number: '1930', label: 'National Cyber Crime Helpline', text: 'If you have lost money to an online scam. Call as soon as you can.' },
  { number: '181', label: 'Women Helpline', text: 'Support for women facing harassment or violence.' },
];

function HelpBox() {
  return (
    <section className="lg-help" aria-labelledby="lg-help-title">
      <div className="lg-help-head">
        <Icon name="alert" size={18} />
        <h2 id="lg-help-title">If you are in danger right now</h2>
      </div>
      <p>Leave the situation if you can and call for help. {SITE.name} cannot send help to you.</p>
      <ul className="lg-help-list">
        {HELPLINES.map((h) => (
          <li key={h.number}>
            <a href={`tel:${h.number}`} className="lg-help-num">{h.number}</a>
            <span><strong>{h.label}</strong><span className="muted small">{h.text}</span></span>
          </li>
        ))}
      </ul>
      <p className="small lg-help-foot">
        Report online fraud at <a className="link" href="https://cybercrime.gov.in" target="_blank" rel="noopener noreferrer">cybercrime.gov.in</a>.
        For anything urgent, contact your local police.
      </p>
    </section>
  );
}

const sections = [
  {
    id: 'before-you-meet',
    title: 'Before you meet',
    body: (
      <>
        <p>Living with someone is a big decision. Take your time getting to know someone before you share personal details, pay anything or make plans.</p>
        <ul>
          <li><strong>Keep the chat in {SITE.name} at first.</strong> Chat only opens when a request is accepted, and you can block or report from inside it. Moving to WhatsApp or a phone call early means losing those tools.</li>
          <li><strong>Have a video call</strong> on an app you're comfortable with. A short call helps you check the person matches their photos and profile, and that they are who they say they are.</li>
          <li><strong>Look for the verified badge, and know what it means.</strong> See <a className="link" href="#tools">your safety tools</a> below.</li>
          <li><strong>Ask the practical questions early.</strong> Rent split, deposit, notice period, guests, cleaning. Our roommate agreement can help you talk these through.</li>
          <li><strong>Keep personal details back.</strong> Your home address, workplace or college timetable can wait until you trust someone.</li>
          <li><strong>Trust your instincts.</strong> If answers keep changing, or someone avoids a video call, it is fine to walk away.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'first-meeting',
    title: 'Meeting for the first time',
    body: (
      <ul>
        <li>Meet somewhere public and busy, such as a café, a mall or your college campus. Not at a home or a flat.</li>
        <li>Tell a friend or family member who you are meeting, where and when. Share your live location with them if you can.</li>
        <li>Arrange your own transport there and back. Don't accept a pick-up from someone you've just met.</li>
        <li>Keep your phone charged and your belongings with you.</li>
        <li>You can leave at any time. You don't owe anyone a second meeting.</li>
      </ul>
    ),
  },
  {
    id: 'visiting-a-flat',
    title: 'Visiting a flat',
    body: (
      <>
        <p>{SITE.name} does not list, inspect or verify flats or landlords. Check these things yourself before agreeing to anything.</p>
        <ul>
          <li>Go in daylight, and take a friend or family member with you.</li>
          <li>Meet the owner or the person who will actually sign the rental agreement, not only the current tenant.</li>
          <li>Ask to see the rental agreement, and check that the name on it matches the owner's ID and a recent electricity or property tax bill.</li>
          <li>Check the basics: water supply, electricity backup, locks on doors and windows, mobile network, and how far the nearest bus stop or metro is.</li>
          <li>Ask the neighbours or the society guard how long the current tenants have lived there.</li>
          <li>Read the full agreement before you sign. Look for the lock-in period, notice period, deposit refund terms and maintenance charges.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'money-and-scams',
    title: 'Money and scams',
    body: (
      <>
        <div className="lg-callout lg-callout-warn">
          <Icon name="wallet" size={18} />
          <p><strong>Never pay a token amount, deposit or "booking fee" before you have seen the flat in person and read the agreement.</strong> Once money is sent by UPI or bank transfer, it is very hard to get back.</p>
        </div>
        <h3>Never share</h3>
        <ul>
          <li>OTPs of any kind, even if someone says they sent one "by mistake".</li>
          <li>Your UPI PIN. You never need a PIN to <em>receive</em> money. A request asking you to enter your PIN is a payment out of your account.</li>
          <li>Bank details, card numbers or net banking passwords.</li>
          <li>Photos of your Aadhaar, PAN or passport, until you are signing a real rental agreement with a landlord you have met.</li>
        </ul>
        <h3>Common scams</h3>
        <dl className="lg-scams">
          <dt>"I'm away, send the deposit and I'll courier the keys"</dt>
          <dd>The "owner" is abroad, posted in another city or in the army, and can't show the flat. They ask for a deposit first. Real owners or their agents can show you the place.</dd>
          <dt>Fake broker listings</dt>
          <dd>Someone posing as a roommate is really a broker, or shares photos of a flat that isn't available, then asks for a "registration" or "visit" fee.</dd>
          <dt>Pressure to decide today</dt>
          <dd>"Three other people want it, pay now to hold it." Pressure to rush is a warning sign on its own. A good flatmate will wait for you to visit.</dd>
          <dt>QR codes and payment links</dt>
          <dd>You are sent a QR code or link "to receive" a refund or token amount. Scanning a QR code and entering your PIN sends money; it never receives it.</dd>
          <dt>Overpayment</dt>
          <dd>Someone "accidentally" sends too much and asks you to return the difference. The original payment is often fake or later reversed.</dd>
        </dl>
        <p>If someone in {SITE.name} asks for money, OTPs or ID documents, please <a className="link" href="#tools">report them</a>.</p>
      </>
    ),
  },
  {
    id: 'tools',
    title: `Your safety tools in ${SITE.name}`,
    body: (
      <>
        <div className="lg-tools">
          <div className="lg-tool">
            <Icon name="ban" size={18} />
            <div><h3>Block</h3><p>Open the menu in a chat and choose Block. You won't see each other's listings again, and the connection and chat are removed.</p></div>
          </div>
          <div className="lg-tool">
            <Icon name="flag" size={18} />
            <div><h3>Report</h3><p>Tell the people running {SITE.name} when someone breaks the <Link className="link" to="/guidelines">Community Guidelines</Link>. You can block them at the same time. Reporting from a chat keeps a copy of your recent messages with the report, so it can be reviewed even after a block.</p></div>
          </div>
          <div className="lg-tool">
            <Icon name="x" size={18} />
            <div><h3>Remove connection</h3><p>Ends the connection and deletes the chat for both of you. Use this when it simply isn't a fit. You can also hide any listing with "Not for me".</p></div>
          </div>
          <div className="lg-tool">
            <Icon name="camera" size={18} />
            <div><h3>Photo visibility</h3><p>Show your personal photos to everyone who can see your profile, or only to people you are connected with. With connections only, your photo links change when you switch and whenever a connection ends. Photo links someone has already opened may stay in their browser for up to an hour.</p></div>
          </div>
          <div className="lg-tool">
            <Icon name="user" size={18} />
            <div><h3>Hide your gender</h3><p>Your gender can still be used for matching (for example, "same gender only"), but it isn't shown on your profile.</p></div>
          </div>
          <div className="lg-tool">
            <Icon name="alert" size={18} />
            <div><h3>Scam warnings in chat</h3><p>Chats show reminders about deposits and personal details, so it's easier to pause before sending money.</p></div>
          </div>
        </div>

        <h3>What the verified badge means</h3>
        <p>
          A badge such as "Verified student · geu.ac.in" means the person entered a code that was sent to an email address at that college or work domain.
          The domain is shown so you can judge it yourself. Their email address is never shown.
        </p>
        <div className="lg-two">
          <div className="lg-mini lg-mini-good">
            <p className="lg-mini-title"><Icon name="check" size={16} />It does show</p>
            <ul><li>They could read email at that domain when they verified.</li></ul>
          </div>
          <div className="lg-mini lg-mini-low">
            <p className="lg-mini-title"><Icon name="x" size={16} />It does not prove</p>
            <ul>
              <li>Their name, age or identity.</li>
              <li>That they still study or work there.</li>
              <li>That a "work" domain is a real company. Anyone can buy a domain.</li>
              <li>That they are safe to live with.</li>
            </ul>
          </div>
        </div>
        <p className="muted small">{SITE.name} does not check government ID, police records, landlords or flats.</p>
      </>
    ),
  },
  {
    id: 'something-wrong',
    title: 'If something goes wrong',
    body: (
      <>
        <ul>
          <li><strong>You feel unsafe:</strong> leave, go to a public place and call <a className="link" href="tel:112">112</a>.</li>
          <li><strong>You paid a scammer:</strong> call <a className="link" href="tel:1930">1930</a> straight away and file a complaint at <a className="link" href="https://cybercrime.gov.in" target="_blank" rel="noopener noreferrer">cybercrime.gov.in</a>. Tell your bank too. Acting quickly gives the best chance of stopping the money.</li>
          <li><strong>You are being harassed:</strong> block and report the person in {SITE.name}. Women can also call the Women Helpline on <a className="link" href="tel:181">181</a>.</li>
          <li><strong>Keep evidence:</strong> blocking removes the chat for you. Reporting from the chat keeps a copy of recent messages with the report, but take your own screenshots of the profile, chat and payment details too, especially if you may go to the police.</li>
        </ul>
        <HelpBox />
      </>
    ),
  },
];

export default function SafetyCentre() {
  return (
    <LegalShell
      page="safety"
      title="Safety Centre"
      intro="Practical advice for finding a roommate and a flat safely in India, and how to use the tools in Roomie."
      summary={[
        'Chat in the app and have a video call before you meet.',
        'Meet in a public place the first time, and tell a friend.',
        'Never pay a deposit or token amount before you have seen the flat and the agreement.',
        'Never share OTPs, your UPI PIN, bank details or ID photos in chat.',
        'Block and report anyone who asks for money or makes you uncomfortable.',
      ]}
      before={(
        <a href="#something-wrong" className="lg-urgent">
          <Icon name="alert" size={16} />
          <span><strong>In an emergency, call 112.</strong> Lost money to a scam? Call 1930.</span>
          <Icon name="chevron" size={16} />
        </a>
      )}
      sections={sections}
    />
  );
}

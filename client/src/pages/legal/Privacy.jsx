import { Link } from 'react-router-dom';
import LegalShell, { OperatorName, SupportContact } from '../../components/LegalShell.jsx';
import { SITE } from '../../site.js';

const PREVIEW_QUESTIONS = 'bedtime, time at home, dirty dishes, shared spaces, guests, noise at home, roommate relationship, smoking, food in the kitchen, cooking and pets';

const VISIBILITY = [
  ['Email address and password', 'Only you. Your password is never stored in readable form.'],
  ['Full name', 'Members who can see your profile. Home page visitors see your first name only.'],
  ['Age, city, area, budget range, housing, occupation', 'Members who can see your profile, and home page visitors.'],
  ['Move-in date, bio, roommate gender preference', 'Members who can see your profile.'],
  ['Hometown, languages, work style, room preference, length of stay, written prompts', 'Members who can see your profile. Never in the public preview.'],
  ['Interests', 'Members who can see your profile. Home page visitors see up to four.'],
  ['Gender', 'Members who can see your profile, unless you hide it. A hidden gender is still used for matching but never sent to others.'],
  ['Your personal photos', 'Members who can see your profile, or only people you are connected with if you choose. Never shown to home page visitors.'],
  ['Your listing: title, description, rent, deposit, flat details, amenities, availability', 'Members who can see your profile. Home page visitors see the title, rent, flat type, room type, furnishing and availability of a live listing, never the description.'],
  ['Photos of your listed room', 'Members who can see your listing. Never shown to home page visitors.'],
  ['Lifestyle answers', `Members who can see your profile, compared side by side with their own answers. Home page visitors see your answers to 11 everyday questions: ${PREVIEW_QUESTIONS}.`],
  ['How much each answer matters to you, and your dealbreakers', 'Only you. They are used to work out habit fit and which listings appear in Browse, but other members are never shown them. If one of your dealbreakers rules someone out, they only see that you are not a fit on one of your must-haves, not which one.'],
  ['Verification', 'Members who can see your profile see the type (student or work) and the domain, e.g. geu.ac.in. Home page visitors see the type only. The email address is only visible to you.'],
  ['Requests you send, and your note', 'The person you send it to. They see your profile, your note and your habit fit, and can accept or decline.'],
  ['Saved and hidden listings', 'Only you. Nobody is told when you save or hide their listing.'],
  ['Messages and roommate agreements', 'You and that connection. If either of you reports the other from the chat, a copy of the recent messages is kept with the report (see Reports below).'],
  ['Blocks', "Only you. The other person isn't told, though they will notice the connection is gone."],
  ['Reports you file', 'The people running Roomie. The person reported is not shown who reported them, and nobody is notified automatically.'],
];

const sections = [
  {
    id: 'who-we-are',
    title: 'Who this policy covers',
    body: (
      <>
        <p>
          This policy explains how {SITE.name}, a roommate-matching service for students and young professionals in India, handles your personal data.
          {' '}{SITE.name} is run by <OperatorName />.
        </p>
        <p>It covers the {SITE.name} website and app. It describes what the software actually does today; if that changes, we will update this page.</p>
      </>
    ),
  },
  {
    id: 'what-we-collect',
    title: 'What we collect and why',
    body: (
      <>
        <div className="lg-table-wrap">
          <table className="lg-table">
            <thead><tr><th scope="col">Information</th><th scope="col">Why we need it</th></tr></thead>
            <tbody>
              <tr><th scope="row">Account: email, name, password</th><td>To create your account and let you log in. Your password is stored only as a bcrypt hash.</td></tr>
              <tr><th scope="row">Profile: age, gender (and whether it is shown), city, area, budget, move-in date, housing situation, occupation, bio, interests, and optionally hometown, languages, work style, room preference, planned length of stay and up to three written prompt answers</th><td>To show your profile to possible roommates and to suggest people in the right place and price range.</td></tr>
              <tr><th scope="row">Lifestyle answers, how much each matters, and dealbreakers</th><td>To calculate compatibility scores and show where you agree and differ.</td></tr>
              <tr><th scope="row">Photos</th><td>To show on your profile. Your browser resizes each photo and re-saves it as a JPEG before upload, which also leaves out hidden details such as camera location data.</td></tr>
              <tr><th scope="row">College or work email (optional)</th><td>To send a verification code and show a verified badge. We keep the address so you can see it; others see only the type and domain.</td></tr>
              <tr><th scope="row">Your listing and photos of the place</th><td>To show what you offer or what you are looking for to people whose budget and preferences fit.</td></tr>
              <tr><th scope="row">Requests, connections, saved and hidden listings</th><td>To deliver requests and their notes, open a chat when a request is accepted, keep your shortlist, and stop showing listings you hid.</td></tr>
              <tr><th scope="row">Messages and roommate agreements</th><td>To deliver your chats and save agreements you work on with a connection.</td></tr>
              <tr><th scope="row">Blocks and reports, including copies of recent chat messages saved with a report</th><td>To keep blocked people apart and to review reports of rule-breaking.</td></tr>
              <tr><th scope="row">Terms acceptance</th><td>The version of the Terms you accepted and when, as a record of your agreement.</td></tr>
            </tbody>
          </table>
        </div>
        <p>We only collect what you type in or upload. We don't read your contacts, your location or other apps.</p>
      </>
    ),
  },
  {
    id: 'who-sees-what',
    title: 'Who can see what',
    body: (
      <>
        <p>
          "Members who can see your profile" means two groups of people who have finished setting up their own profile: members who could be shown
          your listing in Browse (same city, budgets overlap, gender preferences allow it, and neither of you has a dealbreaker that rules the
          other out), and people you are connected with. It never includes anyone you have blocked or who has blocked you, or suspended accounts.
          Other members can't open your full profile.
        </p>
        <p>
          Logged-out visitors to the home page can see a small preview of listings in a city, but only in cities with at least three members.
          Each preview card shows only first name, age, occupation, area, city, budget range, housing, verification type, up to four interests and
          the answers to 11 everyday lifestyle questions, plus the headline of a live listing (title, rent, flat type, room type, furnishing, availability). It never shows photos, full names, bios, listing descriptions or email addresses.
        </p>
        <div className="lg-table-wrap">
          <table className="lg-table">
            <thead><tr><th scope="col">Information</th><th scope="col">Who can see it</th></tr></thead>
            <tbody>
              {VISIBILITY.map(([what, who]) => <tr key={what}><th scope="row">{what}</th><td>{who}</td></tr>)}
            </tbody>
          </table>
        </div>
        <p className="muted small">
          Photo files are served from long, random web addresses that anyone holding the address can open. If you limit personal photos to connections, they are
          only sent to people you are connected with. When you switch to connections only, and whenever a connection with you ends (removed, blocked, a report
          with a block, or the other person deleting their account), your photos are given new addresses and the old ones stop working. Photo links
          someone has already opened may stay in their browser for up to an hour.
        </p>
      </>
    ),
  },
  {
    id: 'reports',
    title: 'Reports',
    body: (
      <>
        <p>
          When you report someone, the report records who filed it, who it is about, the reason and any details you add. If you report from a chat,
          a copy of up to the last 50 messages in that chat, from both of you, is saved with the report before any block takes effect, so it can
          still be reviewed after the chat is gone.
        </p>
        <ul>
          <li>Reports are reviewed by the people running {SITE.name}. Nobody is notified automatically when a report is filed, and we can't promise how quickly a report will be looked at.</li>
          <li>The person you report is not told that you reported them.</li>
          <li>A report and its message copy are kept even if you block the person or they delete their account.</li>
          <li>If you delete your account, the reports you filed and their message copies are deleted with it.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'what-we-dont-do',
    title: "What we don't do",
    body: (
      <ul>
        <li>We don't sell or rent your personal data.</li>
        <li>We don't show ads, and we don't use advertising or analytics trackers.</li>
        <li>We don't set tracking cookies.</li>
        <li>We don't share your email address with other members.</li>
      </ul>
    ),
  },
  {
    id: 'where-stored',
    title: 'Where your data is kept, and other services involved',
    body: (
      <>
        <p>Your account, profile, messages and other data are stored in {SITE.name}'s own database on its server. Photos are stored as files on the same server.</p>
        <p>A few outside services are involved in running the site:</p>
        <ul>
          <li><strong>Hosting.</strong> Whoever hosts the server stores the data on our behalf.</li>
          <li><strong>Email.</strong> If an email provider is set up, verification codes are sent through it, so it sees the address and the code. Without one (for example during development), the email is written to the server's log instead.</li>
          <li><strong>Fonts.</strong> The site's fonts are loaded from Google Fonts, so your browser contacts Google's servers, which see your IP address and browser details.</li>
        </ul>
        <p>We may disclose data if the law requires it, for example in response to a valid request from the police or a court.</p>
      </>
    ),
  },
  {
    id: 'browser-storage',
    title: 'What we store in your browser',
    body: (
      <>
        <p>{SITE.name} itself doesn't use cookies. It uses your browser's local storage for:</p>
        <ul>
          <li>Your login token, which keeps you signed in. It expires after 7 days, and logging out removes it.</li>
          <li>Preferences such as your theme and the "verified only" filter.</li>
          <li>Which guided tours you've seen, and which messages you've read on this device.</li>
        </ul>
        <p>Session storage remembers that you've seen the welcome animation until you close the tab, and, right after you delete your account, that the home page should confirm the deletion. Clearing your browser's site data removes all of this.</p>
      </>
    ),
  },
  {
    id: 'retention',
    title: 'How long we keep it, and deleting your account',
    body: (
      <>
        <p>We keep your data while your account exists. You can remove photos, edit or pause your listing and remove a connection at any time. Removing a connection deletes that chat and agreement for both of you.</p>
        <p>
          You can delete your account from <Link className="link" to="/profile">Profile</Link> → Privacy & account, by entering your password and
          typing DELETE. If you haven't finished setting up your profile, the same controls are under Account at the top of the setup screens.
          When you delete your account:
        </p>
        <ul>
          <li>Your account, profile, answers and photos are deleted, including the photo files.</li>
          <li>Your listing and its photos, requests, connections, saved and hidden listings, messages, roommate agreements, blocks and verification details are deleted. Your former connections lose those chats too.</li>
          <li>The reports you filed, and the message copies saved with them, are deleted.</li>
          <li>Reports other people made about you are kept so that patterns of abuse can still be reviewed, but they no longer point to your account. Any message copies saved with those reports are kept too, and can include messages you wrote.</li>
        </ul>
        <p>While an account is suspended it can't be signed in to, so it can't be downloaded or deleted from the app.</p>
        <p>Deletion is immediate and can't be undone. Copies may remain in server backups, if the people running {SITE.name} keep any, until those backups are replaced.</p>
      </>
    ),
  },
  {
    id: 'your-rights',
    title: 'Your choices and rights',
    body: (
      <ul>
        <li><strong>See your data.</strong> Download a copy from Profile → Privacy & account (or Account during setup). It includes your profile, photos, your listing, requests you sent and received, saved listings, connections, messages you sent, reports you filed and blocks. It doesn't include other people's private data.</li>
        <li><strong>Correct it.</strong> Edit your profile and answers at any time.</li>
        <li><strong>Limit who sees it.</strong> Hide your gender, show personal photos only to connections, pause your listing, remove a connection or block people.</li>
        <li><strong>Delete it.</strong> Delete your account as described above. This also withdraws your consent to us using your data.</li>
        <li><strong>Complain.</strong> Contact us or the grievance officer below.</li>
      </ul>
    ),
  },
  {
    id: 'children',
    title: 'Children',
    body: <p>{SITE.name} is only for people aged 18 and over. You confirm you are 18 or older when you sign up, and profiles can't be saved with an age under 18. We may suspend or close accounts we learn belong to anyone under 18. If you think a child is using {SITE.name}, please report the profile.</p>,
  },
  {
    id: 'security',
    title: 'How we protect your data',
    body: (
      <>
        <ul>
          <li>Passwords are hashed with bcrypt, so they aren't stored in readable form.</li>
          <li>Logins use signed tokens that expire after 7 days.</li>
          <li>Failed logins are limited per network address, per email address, and per address and email together. Sign-ups, messages, reports and wrong passwords when deleting an account are limited too. This slows down password guessing and spam; it doesn't make them impossible.</li>
          <li>Everything you submit is checked on the server, not just in the browser.</li>
          <li>Uploaded photos are checked to be real JPEG, PNG or WebP images, limited to 5 MB, and saved under random file names. They are sent with instructions that shared caches must not store them and that a browser may reuse its copy for at most an hour.</li>
          <li>Verification codes are stored only as a keyed hash, expire after 15 minutes, and allow a limited number of attempts.</li>
        </ul>
        <p>No system is perfectly secure. Your login token is kept in browser storage, which other scripts on a compromised page could read, so keep your browser and device up to date and log out on shared computers. If we learn of a breach that affects you, we will tell you.</p>
      </>
    ),
  },
  {
    id: 'laws',
    title: 'Laws this policy was written with in mind',
    body: <p>This policy was written with India's Digital Personal Data Protection Act, 2023 and the Information Technology Act, 2000 in mind. It has not been checked by a lawyer, and we don't claim that it meets every requirement of those laws.</p>,
  },
  {
    id: 'changes',
    title: 'Changes to this policy',
    body: <p>If we change how we use your data, we will update this page and the "Last updated" date. Each version has a version number; your account records which version you accepted when you signed up. This version is {SITE.termsVersion}.</p>,
  },
  {
    id: 'contact',
    title: 'Contact and grievances',
    body: (
      <>
        <p><strong>Support.</strong> <SupportContact /></p>
        <p>
          <strong>Grievance officer.</strong>{' '}
          {SITE.grievanceOfficer
            ? <>{SITE.grievanceOfficer.name}{SITE.grievanceOfficer.email && <>, <a className="link" href={`mailto:${SITE.grievanceOfficer.email}`}>{SITE.grievanceOfficer.email}</a></>}{SITE.grievanceOfficer.address && <>, {SITE.grievanceOfficer.address}</>}.</>
            : <>A grievance officer hasn't been set up yet for this copy of {SITE.name}.</>}
        </p>
        <p>For reports about another member, please use Report in the app so we have the details we need.</p>
      </>
    ),
  },
];

export default function Privacy() {
  return (
    <LegalShell
      page="privacy"
      title="Privacy Policy"
      intro="What we collect, who can see it, and the choices you have."
      templateNote
      summary={[
        'We collect what you give us: your account, profile, lifestyle answers, photos, and your activity in the app.',
        'Other members never see your email, password, dealbreakers or how much each answer matters to you.',
        'Only members who could be shown your listing in Browse, and your connections, can open your full profile.',
        'No ads, no analytics trackers, no selling your data.',
        'You can download your data or delete your account at any time from Profile → Privacy & account.',
      ]}
      sections={sections}
    />
  );
}

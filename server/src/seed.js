/**
 * Resets the database and fills it with demo users so the app is usable immediately.
 * All seeded accounts are LOCAL TEST DATA and share the password below.
 *
 *   Demo login:  demo@roomie.test  /  demo1234
 */
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { UPLOAD_DIR } from './config.js';
import { db, transaction } from './db.js';
import { TERMS_VERSION } from './policy.js';
import { QUESTIONS } from './questions.js';

const SEED_PASSWORD = 'demo1234';

// Deterministic PRNG so every seed run produces the same people.
function mulberry32(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(42);
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const pickMany = (arr, n) => [...arr].sort(() => rand() - 0.5).slice(0, n);

/** Archetypes: base answer index per question + what they care most about. */
const ARCHETYPES = {
  earlyBird: {
    base: { sleep: 0, wake: 0, homeTime: 0, dishes: 0, tidiness: 0, chores: 0, guests: 0, overnight: 0, noise: 0, social: 1, smoking: 0, drinking: 0, diet: 0, cooking: 2, pets: 0, bills: 0, bathroom: 0, deepClean: 0, lateNights: 0, groceries: 1, ac: 0, borrowing: 0 },
    cares: ['dishes', 'tidiness', 'noise', 'smoking', 'sleep'],
    dealbreakers: ['smoking'],
    interests: ['Yoga', 'Running', 'Reading', 'Meditation', 'Cooking', 'Spirituality'],
    bios: ['Up at 5:30 for a run. Quiet evenings, clean kitchen, early nights.', 'I like a calm, tidy home and cook most days. Looking for someone similar.'],
    prompts: [['ideal_sunday', 'Farmers market at 7, then meal prep and an afternoon nap.'], ['house_rule', 'Dishes are done before bed. Always.'], ['cook_for_you', 'Poha and masala chai, ready before 8 am.']],
  },
  nightOwl: {
    base: { sleep: 2, wake: 2, homeTime: 1, dishes: 2, tidiness: 2, chores: 2, guests: 2, overnight: 1, noise: 2, social: 2, smoking: 1, drinking: 2, diet: 3, cooking: 1, pets: 1, bills: 2, bathroom: 1, deepClean: 2, lateNights: 2, groceries: 1, ac: 2, borrowing: 2 },
    cares: ['social', 'guests', 'sleep'],
    dealbreakers: [],
    interests: ['Movies', 'Music', 'Football', 'Travel', 'Board games', 'Dancing'],
    bios: ['Night person, friends over on weekends, always up for a movie.', 'Easygoing and social. I want a roommate who is also a friend.'],
    prompts: [['weekend', 'A movie marathon with friends, then a long Sunday brunch.'], ['get_along', "don't mind a bit of noise until midnight on Fridays."], ['after_work', 'On the sofa with a playlist on, planning the weekend.']],
  },
  balanced: {
    base: { sleep: 1, wake: 1, homeTime: 0, dishes: 1, tidiness: 1, chores: 1, guests: 1, overnight: 1, noise: 1, social: 1, smoking: 1, drinking: 1, diet: 2, cooking: 1, pets: 1, bills: 1, bathroom: 1, deepClean: 1, lateNights: 1, groceries: 1, ac: 1, borrowing: 1 },
    cares: ['dishes', 'bills', 'noise'],
    dealbreakers: [],
    interests: ['Fitness', 'Travel', 'Podcasts', 'Startups', 'Cricket', 'Photography'],
    bios: ['Out at work most of the day. Respectful, splits things fairly, keeps it tidy.', 'Pretty balanced — friendly but value my space. Weekends for treks.'],
    prompts: [['house_rule', 'Whoever finishes the milk buys the next one.'], ['ideal_sunday', 'A short trek, laundry, and a quiet evening in.'], ['get_along', 'like a tidy kitchen and honest conversations.']],
  },
  wfhCreative: {
    base: { sleep: 2, wake: 2, homeTime: 2, dishes: 1, tidiness: 2, chores: 1, guests: 1, overnight: 1, noise: 1, social: 0, smoking: 1, drinking: 1, diet: 2, cooking: 1, pets: 2, bills: 1, bathroom: 1, deepClean: 1, lateNights: 1, groceries: 0, ac: 1, borrowing: 0 },
    cares: ['noise', 'homeTime', 'pets'],
    dealbreakers: ['noise'],
    interests: ['Gaming', 'Coding', 'Art', 'Anime', 'Tech', 'Pets', 'Writing'],
    bios: ['I work from home, so a quiet day-time flat matters. I have a cat.', 'Designer / dev, at home a lot. Headphones on, low drama.'],
    prompts: [['living_room', 'Drawing tablet, too many plants and a very sleepy cat.'], ['pet_peeve', 'Speakerphone calls during my work hours.'], ['get_along', 'are okay with a quiet flat from 10 to 6 on weekdays.']],
  },
  partyStudent: {
    base: { sleep: 3, wake: 3, homeTime: 1, dishes: 3, tidiness: 3, chores: 2, guests: 3, overnight: 2, noise: 3, social: 3, smoking: 2, drinking: 3, diet: 3, cooking: 0, pets: 1, bills: 2, bathroom: 2, deepClean: 3, lateNights: 2, groceries: 2, ac: 2, borrowing: 2 },
    cares: ['social', 'guests'],
    dealbreakers: [],
    interests: ['Music', 'Dancing', 'Gaming', 'Football', 'Fashion', 'Movies'],
    bios: ['College is for living! Friends over a lot, I order in, very chill.', 'Fun, loud, social. Not the person to ask about dish duty'],
    prompts: [['known_for', 'Organising last-minute plans for everyone.'], ['weekend', 'Friends, food and music. Rest is for Monday.'], ['pet_peeve', 'Being too strict about tiny things.']],
  },
};

function answersFor(archetype) {
  const answers = {};
  for (const q of QUESTIONS) {
    let value = archetype.base[q.id];
    if (rand() < 0.3) value += rand() < 0.5 ? -1 : 1; // personal variation
    value = Math.max(0, Math.min(q.options.length - 1, value));
    const cares = archetype.cares.includes(q.id);
    const importance = cares ? (rand() < 0.7 ? 3 : 2) : pick([0, 1, 1, 2, 2]);
    answers[q.id] = { value, importance, dealbreaker: archetype.dealbreakers.includes(q.id) && rand() < 0.7 };
  }
  return answers;
}

const HOMETOWNS = ['Haldwani', 'Rishikesh', 'Haridwar', 'Almora', 'Nainital', 'Roorkee', 'Pauri', 'Saharanpur', 'Meerut', 'Lucknow', 'Delhi', 'Chandigarh', 'Jaipur', 'Patna', 'Kolkata', 'Bhopal'];
const EXTRA_LANGUAGES = ['Garhwali', 'Kumaoni', 'Punjabi', 'Bengali', 'Urdu', 'Nepali'];

/** Optional profile details for a seeded person, in the order of the INSERT columns. */
function detailsFor(archetype, type, occupation) {
  const student = /student|aspirant/i.test(occupation);
  const workStyle = student ? 'student' : type === 'wfhCreative' ? 'wfh' : pick(['office', 'office', 'hybrid', 'shifts']);
  const languages = ['Hindi', 'English', ...(rand() < 0.5 ? [pick(EXTRA_LANGUAGES)] : [])];
  const prompts = pickMany(archetype.prompts, 2).map(([id, answer]) => ({ id, answer }));
  return [pick(HOMETOWNS), JSON.stringify(languages), workStyle, pick(['private', 'private', 'private', 'either', 'shared']),
    pick(['short', 'year', 'year', 'long']), JSON.stringify(prompts)];
}

const DEHRADUN_AREAS = ['Clement Town', 'Bell Road', 'Prem Nagar', 'Rajpur Road', 'Sahastradhara Road', 'Dalanwala', 'Patel Nagar'];
const PEOPLE = [
  // name, gender, age, occupation, city, archetype
  ['Ananya Rawat', 'female', 20, 'B.Tech CSE student', 'Dehradun', 'earlyBird'],
  ['Rohan Negi', 'male', 21, 'B.Tech student', 'Dehradun', 'partyStudent'],
  ['Ishita Bisht', 'female', 22, 'MBA student', 'Dehradun', 'balanced'],
  ['Kabir Malhotra', 'male', 23, 'Software engineer', 'Dehradun', 'wfhCreative'],
  ['Meera Joshi', 'female', 21, 'B.Sc student', 'Dehradun', 'earlyBird'],
  ['Arjun Thapa', 'male', 20, 'BCA student', 'Dehradun', 'nightOwl'],
  ['Sana Qureshi', 'female', 24, 'UX designer', 'Dehradun', 'wfhCreative'],
  ['Vikram Chauhan', 'male', 22, 'B.Tech ME student', 'Dehradun', 'balanced'],
  ['Priya Kandpal', 'female', 23, 'Content writer', 'Dehradun', 'nightOwl'],
  ['Aditya Pant', 'male', 21, 'B.Tech student', 'Dehradun', 'partyStudent'],
  ['Neha Gusain', 'female', 20, 'BBA student', 'Dehradun', 'balanced'],
  ['Sameer Khan', 'male', 25, 'Data analyst', 'Dehradun', 'earlyBird'],
  ['Tara Dobhal', 'non_binary', 22, 'Fine arts student', 'Dehradun', 'wfhCreative'],
  ['Kunal Rana', 'male', 24, 'Bank PO aspirant', 'Dehradun', 'earlyBird'],
  ['Riya Semwal', 'female', 21, 'B.Tech student', 'Dehradun', 'nightOwl'],
  ['Dev Sharma', 'male', 23, 'Startup founder', 'Dehradun', 'balanced'],
  ['Aisha Verma', 'female', 25, 'Product manager', 'Delhi', 'balanced'],
  ['Harsh Gupta', 'male', 26, 'Consultant', 'Delhi', 'nightOwl'],
  ['Simran Kaur', 'female', 24, 'Architect', 'Delhi', 'earlyBird'],
  ['Nikhil Iyer', 'male', 27, 'Backend developer', 'Bengaluru', 'wfhCreative'],
  ['Pooja Reddy', 'female', 25, 'QA engineer', 'Bengaluru', 'balanced'],
  ['Rahul Menon', 'male', 26, 'Data scientist', 'Bengaluru', 'earlyBird'],
];
const BUDGETS = { Dehradun: [[4000, 8000], [5000, 9000], [6000, 11000], [7000, 12000]], Delhi: [[10000, 18000], [12000, 22000]], Bengaluru: [[12000, 20000], [15000, 25000]] };
const AREAS = { Dehradun: DEHRADUN_AREAS, Delhi: ['Hauz Khas', 'Lajpat Nagar', 'Saket'], Bengaluru: ['Koramangala', 'HSR Layout', 'Indiranagar'] };

function moveInDate(offsetDays) {
  const d = new Date('2026-11-14T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

const hash = bcrypt.hashSync(SEED_PASSWORD, 10);

const ids = transaction(() => {
  for (const { filename } of db.prepare('SELECT filename FROM photos').all()) {
    fs.rmSync(path.join(UPLOAD_DIR, filename), { force: true });
  }
  db.exec(`DELETE FROM report_evidence; DELETE FROM reports; DELETE FROM photos; DELETE FROM email_verifications; DELETE FROM agreements; DELETE FROM messages; DELETE FROM matches; DELETE FROM swipes; DELETE FROM listing_photos; DELETE FROM saved_listings; DELETE FROM hidden_listings; DELETE FROM requests; DELETE FROM listings; DELETE FROM blocks; DELETE FROM users;
           DELETE FROM sqlite_sequence;`);
  const insert = db.prepare(`
    INSERT INTO users (email, password_hash, name, age, gender, city, area, budget_min, budget_max, move_in,
                       housing, gender_pref, occupation, bio, interests, answers, hometown, languages, work_style, room_type,
                       stay_length, prompts, onboarded,
                       terms_version, terms_accepted_at, photo_visibility)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, '${TERMS_VERSION}', strftime('%Y-%m-%dT%H:%M:%fZ','now'), 'everyone')
  `);

  // The demo account: a balanced-ish student in Dehradun.
  const demoAnswers = answersFor(ARCHETYPES.balanced);
  const demoId = Number(insert.run(
    'demo@roomie.test', hash, 'Demo User', 21, 'female', 'Dehradun', 'Clement Town', 5000, 10000,
    moveInDate(30), 'either', 'any', 'B.Tech student',
    'Trying out Roomie! Tidy-ish, out at college most of the day, like a calm flat with the occasional movie night.',
    JSON.stringify(['Music', 'Coding', 'Trekking', 'Movies', 'Cooking']), JSON.stringify(demoAnswers),
    'Haldwani', JSON.stringify(['Hindi', 'English', 'Kumaoni']), 'student', 'private', 'year',
    JSON.stringify([
      { id: 'house_rule', answer: 'Clean as you go, so nobody ever argues about dishes.' },
      { id: 'ideal_sunday', answer: 'Cooking something new, a long call home and an early night.' },
    ]),
  ).lastInsertRowid);

  const others = PEOPLE.map(([name, gender, age, occupation, city, type]) => {
    const a = ARCHETYPES[type];
    const [min, max] = pick(BUDGETS[city]);
    const email = `${name.split(' ')[0].toLowerCase()}@roomie.test`;
    return Number(insert.run(
      email, hash, name, age, gender, city, pick(AREAS[city]), min, max, moveInDate(Math.floor(rand() * 75)),
      pick(['have_room', 'need_room', 'either']), rand() < 0.25 ? 'same' : 'any', occupation, pick(a.bios),
      JSON.stringify(pickMany(a.interests, 3 + Math.floor(rand() * 3))), JSON.stringify(answersFor(a)),
      ...detailsFor(a, type, occupation),
    ).lastInsertRowid);
  });

  // Every member has a listing: a room they offer, or themselves looking for a room.
  const addListing = db.prepare(`
    INSERT INTO listings (user_id, kind, title, description, rent, deposit, flat_type, furnishing, household,
                          flatmates, room_type, available_from, amenities, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')
  `);
  const FLATS = { '1bhk': '1 BHK', '2bhk': '2 BHK', '3bhk': '3 BHK' };
  const AMENITY_POOL = ['wifi', 'washing_machine', 'fridge', 'kitchen', 'attached_bath', 'balcony', 'power_backup', 'water_purifier', 'parking', 'ac', 'cook', 'housekeeping'];
  const ROOM_TEXT = [
    'Bright room with a window and a wardrobe. The flat is in a quiet lane, 10 minutes from the main road.',
    'Spacious room in a well-kept flat. Society has 24-hour water and a guard. Market and bus stop nearby.',
    'Calm flat with good light. Looking for someone tidy who splits chores and bills fairly.',
  ];
  const SEEK_TEXT = [
    'Looking for a room in a calm flat with people who keep the kitchen clean. Can move in quickly.',
    'Want to share a 2 or 3 BHK with one or two people. Happy to look at flats together.',
    'Looking for a long-term place with a friendly but respectful household.',
  ];
  const round500 = (n) => Math.round(n / 500) * 500;
  const users = db.prepare('SELECT id, name, gender, area, city, budget_min, budget_max, move_in, housing FROM users').all();
  for (const u of users) {
    const kind = u.housing === 'have_room' ? 'room' : 'seeking';
    const place = u.area || u.city;
    const household = rand() < 0.35 ? 'mixed' : u.gender === 'male' ? 'male' : u.gender === 'female' ? 'female' : 'mixed';
    if (kind === 'room') {
      const flat = pick(['2bhk', '2bhk', '3bhk', '1bhk']);
      const roomType = flat === '1bhk' ? 'shared' : rand() < 0.85 ? 'private' : 'shared';
      const rent = round500((u.budget_min + u.budget_max) / 2);
      addListing.run(u.id, 'room', `${roomType === 'private' ? 'Private room' : 'Shared room'} in a ${FLATS[flat]}, ${place}`,
        pick(ROOM_TEXT), rent, rent * 2, flat, pick(['furnished', 'semi', 'semi', 'unfurnished']), household,
        flat === '1bhk' ? 1 : 1 + Math.floor(rand() * 2), roomType, u.move_in, JSON.stringify(pickMany(AMENITY_POOL, 4 + Math.floor(rand() * 3))));
    } else {
      addListing.run(u.id, 'seeking', `Looking for a room near ${place}`, pick(SEEK_TEXT), null, null, null, null, household,
        null, rand() < 0.8 ? 'private' : 'shared', u.move_in, '[]');
    }
  }
  // The demo account's own listing, written by hand so it reads well in screenshots.
  db.prepare(`UPDATE listings SET title = ?, description = ?, household = 'female', room_type = 'private' WHERE user_id = ?`).run(
    'Looking for a room near Clement Town',
    'Second-year B.Tech student, at college most of the day. Looking for a private room in a calm, tidy flat from next month. Happy to split chores on a rota and settle bills monthly.',
    demoId,
  );

  const listingOf = (userId) => db.prepare('SELECT id FROM listings WHERE user_id = ?').get(userId).id;
  const request = db.prepare('INSERT INTO requests (from_id, to_id, listing_id, note, status, created_at, responded_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
  const ago = (hours) => new Date(Date.now() - hours * 3600 * 1000).toISOString();

  // A few Dehradun people have sent the demo user a connection request, so "Requests" isn't empty.
  // They must be able to see the demo user, so their roommate gender preference is "any".
  const anyGender = db.prepare("UPDATE users SET gender_pref = 'any' WHERE id = ?");
  const NOTES = [
    'Hi! Your listing sounds like my routine. I have a 2 BHK with a free room from next month. Want to have a look this weekend?',
    'Hello, I am also looking near Clement Town and keep a quiet, tidy place. Would you like to look for a flat together?',
    'Hi, saw we both prefer a calm flat. Happy to share details about rent and the area if you are interested.',
  ];
  // (Ishita, Meera and Sana are already connected below, so they don't also have a pending request.)
  const connectedLater = new Set([others[2], others[4], others[6]]);
  others.slice(0, 16).filter((id, i) => i % 3 === 0 && !connectedLater.has(id)).forEach((id, n) => {
    anyGender.run(id);
    request.run(id, demoId, listingOf(demoId), NOTES[n % NOTES.length], 'pending', ago(3 + n * 5), null);
  });

  // About half the demo users get a verified badge. The domains use the reserved ".example" TLD so
  // fictional people are never shown as verified at a real college or company.
  const verify = db.prepare(`UPDATE users SET verified_email = ?, verified_type = ?, verified_org = ?,
                             verified_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?`);
  others.forEach((id, i) => {
    if (i % 2 !== 0) return;
    const [name, , , occupation] = PEOPLE[i];
    const student = /student|aspirant/i.test(occupation);
    const org = student ? 'university.example' : 'company.example';
    verify.run(`${name.split(' ')[0].toLowerCase()}@${org}`, student ? 'student' : 'work', org, id);
  });

  // One existing connection with a short conversation, so Messages isn't empty.
  const friend = others[2]; // Ishita
  request.run(demoId, friend, listingOf(friend), null, 'accepted', ago(50), ago(49));
  const [ua, ub] = demoId < friend ? [demoId, friend] : [friend, demoId];
  const matchId = Number(db.prepare('INSERT INTO matches (user_a, user_b) VALUES (?, ?)').run(ua, ub).lastInsertRowid);
  const msg = db.prepare('INSERT INTO messages (match_id, sender_id, body) VALUES (?, ?, ?)');
  msg.run(matchId, friend, 'Hey! Thanks for the request. Looks like we both want a tidy place. Are you still looking near Clement Town?');
  msg.run(matchId, demoId, 'Hi Ishita! Yes — ideally a 2BHK from next month. What budget are you thinking?');
  msg.run(matchId, friend, 'Around 8–9k each. Want to meet at a café this weekend and then check a couple of flats?');

  // A quieter, older conversation and a brand-new connection, so the inbox shows read, unread and new states.
  const pair = (other) => (demoId < other ? [demoId, other] : [other, demoId]);
  const addMatch = (other, createdAt) => {
    request.run(other, demoId, listingOf(demoId), null, 'accepted', createdAt, createdAt);
    return Number(db.prepare('INSERT INTO matches (user_a, user_b, created_at) VALUES (?, ?, ?)').run(...pair(other), createdAt).lastInsertRowid);
  };
  const meera = others[4];
  const older = addMatch(meera, ago(30));
  const oldMsg = db.prepare('INSERT INTO messages (match_id, sender_id, body, created_at) VALUES (?, ?, ?, ?)');
  oldMsg.run(older, meera, 'Hi! I wake up early too. Do you cook at home or mostly order in?', ago(27));
  oldMsg.run(older, demoId, 'Mostly cook! Simple veg stuff on weekdays.', ago(26.98));
  oldMsg.run(older, demoId, "I'll check the agreement draft tonight and get back to you.", ago(26.97));
  addMatch(others[6], ago(1)); // Sana: connected an hour ago, no messages yet

  return { demoId, count: others.length + 1 };
});

console.log(`Seeded ${ids.count} users. Demo login: demo@roomie.test / ${SEED_PASSWORD}`);

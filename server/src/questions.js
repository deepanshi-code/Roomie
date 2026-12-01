/**
 * The lifestyle questionnaire. Every question is ORDINAL: options are ordered
 * from one extreme to the other, so "distance" between two answers is meaningful.
 * That ordering is what the matching engine relies on — keep it when editing.
 *
 * Where possible, questions describe a concrete behaviour/scenario rather than
 * asking people to rate themselves ("I am clean: 1–5"), because self-ratings
 * are notoriously optimistic.
 */

export const CATEGORIES = [
  { id: 'schedule', label: 'Schedule' },
  { id: 'cleanliness', label: 'Cleanliness' },
  { id: 'social', label: 'Social life' },
  { id: 'habits', label: 'Habits & food' },
  { id: 'home', label: 'Home & money' },
];

export const QUESTIONS = [
  // Schedule
  {
    id: 'sleep', category: 'schedule', short: 'Bedtime',
    text: 'When do you usually go to sleep?',
    options: ['Before 10 pm', '10 pm – midnight', 'Midnight – 2 am', 'After 2 am'],
  },
  {
    id: 'wake', category: 'schedule', short: 'Wake-up time',
    text: 'When do you usually wake up?',
    options: ['Before 6 am', '6 – 8 am', '8 – 10 am', 'After 10 am'],
  },
  {
    id: 'homeTime', category: 'schedule', short: 'Time at home',
    text: 'How much of the day are you at home?',
    options: ['Rarely — out all day', 'Some days', 'Most days (WFH / online classes)'],
  },
  {
    id: 'bathroom', category: 'schedule', short: 'Morning bathroom',
    text: 'How long do you need the bathroom on a weekday morning?',
    options: ['Under 10 minutes', '10–20 minutes', 'Over 20 minutes'],
  },

  // Cleanliness
  {
    id: 'dishes', category: 'cleanliness', short: 'Dirty dishes',
    text: 'Your dishes have been in the sink since lunch. You…',
    options: ['Already washed them', 'Wash them by night', 'Get to them in a day or two', 'Wait until someone says something'],
  },
  {
    id: 'tidiness', category: 'cleanliness', short: 'Shared spaces',
    text: 'How do shared spaces (living room, kitchen) usually look when you live there?',
    options: ['Spotless', 'Mostly tidy', 'Lived-in', 'Chaotic, but I know where things are'],
  },
  {
    id: 'chores', category: 'cleanliness', short: 'Chores',
    text: 'How should chores be divided?',
    options: ['Fixed rota, written down', 'Take turns loosely', 'Whoever notices does it'],
  },
  {
    id: 'deepClean', category: 'cleanliness', short: 'Deep cleaning',
    text: 'How often should the flat get a proper clean (floors, bathroom, kitchen)?',
    options: ['Every day or two', 'Every week', 'Every couple of weeks', 'When it clearly needs it'],
  },

  // Social
  {
    id: 'guests', category: 'social', short: 'Guests',
    text: 'How often do you have friends over?',
    options: ['Rarely', 'A few times a month', 'Every week', 'Several times a week'],
  },
  {
    id: 'overnight', category: 'social', short: 'Overnight guests',
    text: 'Overnight guests (friends or partner)?',
    options: ['Never', 'Occasionally, with notice', 'Often'],
  },
  {
    id: 'noise', category: 'social', short: 'Noise at home',
    text: 'What noise level is normal for you at home?',
    options: ['Library quiet', 'Quiet, with headphones / soft calls', 'Music, calls and TV are normal', 'Loud is fine'],
  },
  {
    id: 'social', category: 'social', short: 'Roommate relationship',
    text: 'What kind of relationship do you want with your roommate?',
    options: ['Polite, we keep to ourselves', 'Friendly chats now and then', 'Hang out often', 'Basically best friends'],
  },
  {
    id: 'lateNights', category: 'social', short: 'Coming home late',
    text: 'How often do you get home after midnight?',
    options: ['Almost never', 'Sometimes, on weekends', 'Several nights a week'],
  },

  // Habits & food
  {
    id: 'smoking', category: 'habits', short: 'Smoking',
    text: 'Smoking?',
    options: ["I don't smoke and want no smoke around", "I don't smoke, fine if it's outside", 'I smoke, but only outside', 'I smoke indoors'],
  },
  {
    id: 'drinking', category: 'habits', short: 'Alcohol',
    text: 'Alcohol at home?',
    options: ['Prefer an alcohol-free home', "Don't drink, don't mind others", 'Occasionally', 'Regularly'],
  },
  {
    id: 'diet', category: 'habits', short: 'Food in the kitchen',
    text: 'Food in the shared kitchen?',
    options: ['Strictly vegetarian kitchen', "I'm veg, fine if others cook non-veg", 'I eat non-veg sometimes', 'I cook non-veg regularly'],
  },
  {
    id: 'cooking', category: 'habits', short: 'Cooking',
    text: 'How often do you cook?',
    options: ['Never — order in / mess', 'A few times a week', 'Daily'],
  },
  {
    id: 'groceries', category: 'habits', short: 'Sharing groceries',
    text: 'Sharing groceries and kitchen staples?',
    options: ['Everything separate', 'Share the basics (milk, oil, spices)', 'Shop and cook together'],
  },

  // Home & money
  {
    id: 'pets', category: 'home', short: 'Pets',
    text: 'Pets?',
    options: ['No pets, please', 'Fine with pets', 'I have or want a pet'],
  },
  {
    id: 'bills', category: 'home', short: 'Splitting expenses',
    text: 'Splitting shared expenses (groceries, Wi-Fi, help)?',
    options: ['Track every rupee in an app', 'Split roughly, settle monthly', "Easygoing — it'll even out"],
  },
  {
    id: 'ac', category: 'home', short: 'AC at night',
    text: 'In summer, the AC or cooler at night?',
    options: ['Off, a fan is enough', 'On for a few hours', 'On all night'],
  },
  {
    id: 'borrowing', category: 'home', short: 'Borrowing things',
    text: "Using each other's things (charger, utensils, snacks)?",
    options: ['Ask first, every time', 'Small things are fine', "What's mine is yours"],
  },
];

export const QUESTION_MAP = Object.fromEntries(QUESTIONS.map((q) => [q.id, q]));

export const IMPORTANCE_LABELS = ["Doesn't matter", 'A little', 'Somewhat', 'Very important'];

export const GENDERS = [
  { id: 'female', label: 'Female' },
  { id: 'male', label: 'Male' },
  { id: 'non_binary', label: 'Non-binary' },
  { id: 'prefer_not', label: 'Prefer not to say' },
];

export const HOUSING = [
  { id: 'have_room', label: 'I have a place, need a roommate' },
  { id: 'need_room', label: 'Looking for a place together' },
  { id: 'either', label: 'Either works' },
];

export const GENDER_PREFS = [
  { id: 'any', label: 'Any gender' },
  { id: 'same', label: 'Same gender only' },
];

export const WORK_STYLES = [
  { id: 'student', label: 'Student, at college most days' },
  { id: 'office', label: 'Office job' },
  { id: 'hybrid', label: 'Hybrid: some days from home' },
  { id: 'wfh', label: 'Work from home' },
  { id: 'shifts', label: 'Shifts or night work' },
];

export const ROOM_TYPES = [
  { id: 'private', label: 'My own room' },
  { id: 'shared', label: 'Sharing a room is fine' },
  { id: 'either', label: 'Either works' },
];

export const STAY_LENGTHS = [
  { id: 'short', label: 'Under 6 months' },
  { id: 'year', label: 'About a year' },
  { id: 'long', label: 'More than a year' },
];

export const LANGUAGES = [
  'English', 'Hindi', 'Garhwali', 'Kumaoni', 'Punjabi', 'Bengali', 'Marathi', 'Gujarati',
  'Tamil', 'Telugu', 'Kannada', 'Malayalam', 'Urdu', 'Odia', 'Assamese', 'Nepali',
];

/** Written prompts people can answer in their own words (up to MAX_PROMPTS, MAX_PROMPT_LENGTH each). */
export const PROMPTS = [
  { id: 'ideal_sunday', label: 'My ideal Sunday at home' },
  { id: 'house_rule', label: 'A house rule I swear by' },
  { id: 'pet_peeve', label: 'My biggest pet peeve at home' },
  { id: 'cook_for_you', label: 'Something I can cook for us' },
  { id: 'after_work', label: 'After work or class, you will find me' },
  { id: 'get_along', label: "We'll get along if you" },
  { id: 'living_room', label: 'In the living room, you will find my' },
  { id: 'best_roommate', label: 'The best roommate I ever had' },
  { id: 'weekend', label: 'A typical weekend for me' },
  { id: 'known_for', label: 'My friends know me for' },
];
export const MAX_PROMPTS = 3;
export const MAX_PROMPT_LENGTH = 160;

export const SUGGESTED_INTERESTS = [
  'Fitness', 'Yoga', 'Running', 'Cricket', 'Football', 'Gaming', 'Movies', 'Anime',
  'Music', 'Guitar', 'Reading', 'Writing', 'Coding', 'Startups', 'Photography', 'Art',
  'Cooking', 'Baking', 'Travel', 'Trekking', 'Cycling', 'Dancing', 'Board games',
  'Podcasts', 'Meditation', 'Volunteering', 'Fashion', 'Tech', 'Pets', 'Spirituality',
];

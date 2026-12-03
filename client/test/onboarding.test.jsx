// Onboarding: first-time setup (mode="setup", a brand-new account) and editing later (mode="edit").
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test } from 'vitest';
import Onboarding from '../src/pages/Onboarding.jsx';
import { callsTo, copy, currentPath, mockApi, renderPage } from './helpers.jsx';
import me from './fixtures/me.json';
import meNew from './fixtures/me-new.json';
import meta from './fixtures/meta.json';

const STEP_COUNT = 2 + meta.categories.length + 1; // basics, about, one per category, review

/** A fake server for the profile: PUT /me returns the saved user, like the real API. */
function profileServer(startUser, overrides = {}) {
  return mockApi({
    'GET /me': () => ({ user: startUser }),
    'PUT /me': (req) => ({ user: { ...startUser, ...req.body, onboarded: true } }),
    ...overrides,
  });
}

const openSetup = () => renderPage(<Onboarding mode="setup" />, { path: '/setup' });
const openEdit = () => renderPage(<Onboarding mode="edit" />, { path: '/profile/edit' });
const stepHeading = () => screen.getByRole('heading', { level: 2 }).textContent;
const continueBtn = () => screen.getByRole('button', { name: /^Continue/ });
const alertText = () => screen.queryByRole('alert')?.textContent ?? '';
const pick = (name) => userEvent.click(screen.getByRole('button', { name }));
/** Pick an option inside one labelled field, e.g. pickIn('Housing situation', 'Either works'). */
function pickIn(fieldLabel, option) {
  const label = screen.getAllByText((_, el) => el?.classList?.contains('field-label') && el.firstChild?.textContent === fieldLabel)[0];
  return userEvent.click(within(label.closest('.field')).getByRole('button', { name: option }));
}

async function fillBasics() {
  await userEvent.type(screen.getByLabelText('Age'), '21');
  await pickIn('Gender', 'Female');
  await userEvent.type(screen.getByLabelText('City'), 'Dehradun');
  await userEvent.type(screen.getByLabelText('Budget from'), '6000');
  await userEvent.type(screen.getByLabelText('Budget up to'), '10000');
  await pickIn('Housing situation', 'Either works');
}

/** Answer every question on the current category step with its first option. */
async function answerCategory(categoryId) {
  for (const q of meta.questions.filter((x) => x.category === categoryId)) {
    const block = document.getElementById(`q-${q.id}`);
    await userEvent.click(within(block).getByRole('button', { name: q.options[0] }));
  }
}

describe('First-time setup', () => {
  test('basics are checked one by one, in order, before moving on', async () => {
    const { calls } = profileServer(meNew.user);
    await openSetup();
    expect(stepHeading()).toBe('The basics');
    expect(screen.getByText(`Step 1 of ${STEP_COUNT}`)).toBeInTheDocument();

    await userEvent.click(continueBtn());
    expect(alertText()).toBe('You must be 18 or older');
    await userEvent.type(screen.getByLabelText('Age'), '17');
    await userEvent.click(continueBtn());
    expect(alertText()).toBe('You must be 18 or older');

    await userEvent.clear(screen.getByLabelText('Age'));
    await userEvent.type(screen.getByLabelText('Age'), '21');
    await userEvent.click(continueBtn());
    expect(alertText()).toBe('Select your gender');

    await pickIn('Gender', 'Female');
    await userEvent.click(continueBtn());
    expect(alertText()).toBe('Enter your city');

    await userEvent.type(screen.getByLabelText('City'), '   ');
    await userEvent.click(continueBtn());
    expect(alertText()).toBe('Enter your city');
    await userEvent.type(screen.getByLabelText('City'), 'Dehradun');
    await userEvent.click(continueBtn());
    expect(alertText()).toBe('Enter your budget range');

    await userEvent.type(screen.getByLabelText('Budget from'), '9000');
    await userEvent.type(screen.getByLabelText('Budget up to'), '6000');
    await userEvent.click(continueBtn());
    expect(alertText()).toBe('Your minimum budget is more than your maximum');

    await userEvent.clear(screen.getByLabelText('Budget up to'));
    await userEvent.type(screen.getByLabelText('Budget up to'), '10000');
    await userEvent.click(continueBtn());
    expect(alertText()).toBe('Tell us your housing situation');

    await pickIn('Housing situation', 'Either works');
    await userEvent.click(continueBtn());
    expect(stepHeading()).toBe('About you');
    expect(alertText()).toBe('');
    expect(callsTo(calls, 'PUT', '/me')).toHaveLength(0);
  });

  test('later steps stay locked until reached; earlier ones can be revisited', async () => {
    profileServer(meNew.user);
    await openSetup();
    const steps = within(screen.getByRole('list', { name: 'Steps' })).getAllByRole('button');
    expect(steps).toHaveLength(STEP_COUNT);
    expect(steps.slice(1).every((b) => b.disabled)).toBe(true);
    expect(screen.getByRole('button', { name: /Back/ })).toBeDisabled();

    await fillBasics();
    await userEvent.click(continueBtn());
    await userEvent.click(continueBtn()); // "About you" has nothing required
    expect(stepHeading()).toBe(meta.categories[0].label);
    const now = within(screen.getByRole('list', { name: 'Steps' })).getAllByRole('button');
    expect(now.slice(0, 3).every((b) => !b.disabled)).toBe(true);
    expect(now.slice(3).every((b) => b.disabled)).toBe(true);

    await userEvent.click(now[0]);
    expect(stepHeading()).toBe('The basics');
    expect(screen.getByLabelText('City')).toHaveValue('Dehradun');
  });

  test('a lifestyle step lists unanswered questions; answering shows importance and dealbreaker', async () => {
    profileServer(meNew.user);
    await openSetup();
    await fillBasics();
    await userEvent.click(continueBtn());
    await userEvent.click(continueBtn());

    const qs = meta.questions.filter((q) => q.category === meta.categories[0].id);
    await userEvent.click(continueBtn());
    expect(alertText()).toBe(`Still to answer: ${qs.map((q) => q.short.toLowerCase()).join(', ')}`);

    const block = document.getElementById(`q-${qs[0].id}`);
    expect(within(block).queryByRole('group', { name: 'How much it matters' })).not.toBeInTheDocument();
    await userEvent.click(within(block).getByRole('button', { name: qs[0].options[1] }));
    expect(alertText()).toBe('');
    const importance = within(block).getByRole('group', { name: 'How much it matters' });
    expect(within(importance).getByRole('button', { name: meta.importanceLabels[2] })).toHaveAttribute('aria-pressed', 'true');
    expect(within(block).getByRole('button', { name: qs[0].options[1] })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(`1 of ${qs.length} answered`, { selector: '.ob2-count' })).toBeInTheDocument();

    await userEvent.click(continueBtn());
    expect(alertText()).toBe(`Still to answer: ${qs.slice(1).map((q) => q.short.toLowerCase()).join(', ')}`);
  });

  test('interests are limited to 10', async () => {
    profileServer(meNew.user);
    await openSetup();
    await fillBasics();
    await userEvent.click(continueBtn());

    for (const interest of meta.interests.slice(0, 10)) await pick(interest);
    expect(screen.getByText('· 10/10')).toBeInTheDocument();
    await pick(meta.interests[10]);
    expect(alertText()).toBe('Pick up to 10 interests');
    expect(screen.getByRole('button', { name: meta.interests[10] })).toHaveAttribute('aria-pressed', 'false');

    await pick(meta.interests[0]); // removing one is always allowed
    expect(alertText()).toBe('');
    expect(screen.getByText('· 9/10')).toBeInTheDocument();
  });

  test('the whole setup sends one complete profile and opens My listing', async () => {
    const { calls } = profileServer(meNew.user);
    await openSetup();

    await fillBasics();
    await userEvent.click(continueBtn());
    await userEvent.type(screen.getByLabelText(/Short bio/), '  Final-year student, tidy, up early.  ');
    for (const interest of meta.interests.slice(0, 3)) await pick(interest);
    await userEvent.click(continueBtn());

    for (const [i, cat] of meta.categories.entries()) {
      expect(stepHeading()).toBe(cat.label);
      await answerCategory(cat.id);
      if (i === 0) {
        // Make the first question very important and a dealbreaker.
        const block = document.getElementById(`q-${meta.questions[0].id}`);
        await userEvent.click(within(block).getByRole('button', { name: meta.importanceLabels[3] }));
        await userEvent.click(within(block).getByLabelText('Dealbreaker'));
      }
      await userEvent.click(continueBtn());
    }

    expect(stepHeading()).toBe('Review');
    expect(screen.getByText(`All ${meta.questions.length} lifestyle questions answered`)).toBeInTheDocument();
    expect(screen.getByText(`Dealbreakers: ${meta.questions[0].short.toLowerCase()}.`)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Find roommates' }));

    await waitFor(() => expect(currentPath()).toBe('/listing'));
    const puts = callsTo(calls, 'PUT', '/me');
    expect(puts).toHaveLength(1);
    const body = puts[0].body;
    expect(body).toMatchObject({
      age: 21, gender: 'female', city: 'Dehradun', budgetMin: 6000, budgetMax: 10000, housing: 'either', genderPref: 'any',
      interests: meta.interests.slice(0, 3), workStyle: null, roomType: null, stayLength: null, hometown: null, prompts: [],
    });
    expect(typeof body.age).toBe('number');
    expect(Object.keys(body.answers)).toHaveLength(meta.questions.length);
    expect(body.answers[meta.questions[0].id]).toEqual({ value: 0, importance: 3, dealbreaker: true });
    expect(body.answers[meta.questions[1].id]).toEqual({ value: 0, importance: 2, dealbreaker: false });
  });

  test('if saving fails, the reason shows and nothing is lost', async () => {
    profileServer(meNew.user, { 'PUT /me': () => ({ status: 400, body: { error: 'Budget must be between ₹1,000 and ₹2,00,000' } }) });
    await openSetup();
    await fillBasics();
    await userEvent.click(continueBtn());
    await userEvent.click(continueBtn());
    for (const cat of meta.categories) {
      await answerCategory(cat.id);
      await userEvent.click(continueBtn());
    }

    await userEvent.click(screen.getByRole('button', { name: 'Find roommates' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Budget must be between');
    expect(stepHeading()).toBe('Review');
    expect(currentPath()).toBe('/setup');
    expect(screen.getByRole('button', { name: 'Find roommates' })).toBeEnabled();
  });
});

describe('Editing a profile', () => {
  test('every step is open, and Save works from any step', async () => {
    const { calls } = profileServer(me.user);
    await openEdit();
    expect(screen.getByRole('heading', { name: 'Edit profile' })).toBeInTheDocument();
    const steps = within(screen.getByRole('list', { name: 'Steps' })).getAllByRole('button');
    expect(steps.every((b) => !b.disabled)).toBe(true);
    expect(screen.getByLabelText('City')).toHaveValue(me.user.city);

    await userEvent.click(steps[3]);
    expect(stepHeading()).toBe(meta.categories[1].label);
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(currentPath()).toBe('/profile'));
    expect(callsTo(calls, 'PUT', '/me')).toHaveLength(1);
    expect(callsTo(calls, 'PUT', '/me')[0].body.city).toBe(me.user.city);
  });

  test('saving with a problem on another step jumps to that step', async () => {
    const { calls } = profileServer(me.user);
    await openEdit();
    await userEvent.clear(screen.getByLabelText('City'));
    await userEvent.click(within(screen.getByRole('list', { name: 'Steps' })).getAllByRole('button')[2]);

    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(stepHeading()).toBe('The basics');
    expect(alertText()).toBe('Enter your city');
    expect(callsTo(calls, 'PUT', '/me')).toHaveLength(0);
  });

  test('Cancel leaves without saving', async () => {
    const changed = copy(me.user);
    const { calls } = profileServer(changed);
    await openEdit();
    await userEvent.type(screen.getByLabelText('City'), ' changed');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(currentPath()).toBe('/profile');
    expect(callsTo(calls, 'PUT', '/me')).toHaveLength(0);
  });
});

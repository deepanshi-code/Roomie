// Roommate agreement: reading, agreeing, editing (versioned saves), adding/removing rules, live updates.
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import Agreement from '../src/pages/Agreement.jsx';
import { callsTo, copy, mockApi, renderPage, serverEmits } from './helpers.jsx';
import agreementFixture from './fixtures/agreement-1.json';
import match1 from './fixtures/match-1.json';
import me from './fixtures/me.json';

const base = agreementFixture.agreement;
const them = match1.user.name.split(' ')[0];

/**
 * A fake agreement API that behaves like the real one: saving needs the current version and makes a
 * new version (clearing both agreements); agreeing records you. Returns the request log and state.
 */
function agreementServer(overrides = {}) {
  const state = { agreement: copy(base) };
  const stale = (req) => req.body.version !== state.agreement.version
    && { status: 409, body: { error: 'Someone changed the agreement. Here is the latest version.' } };
  const api = mockApi({
    'GET /matches/:id': () => match1,
    'GET /matches/:id/agreement': () => ({ agreement: state.agreement }),
    'PUT /matches/:id/agreement': (req) => stale(req) || (() => {
      state.agreement = {
        ...state.agreement, version: state.agreement.version + 1, agreedByMe: null, agreedByThem: null,
        clauses: req.body.clauses.map((c, i) => {
          const old = state.agreement.clauses.find((x) => x.id === c.id);
          return old ? { ...old, ...c, edited: old.text !== c.text || old.title !== c.title }
            : { ...c, id: `custom-${i}`, topic: 'Your own rules', status: 'custom', basis: [] };
        }),
      };
      return { agreement: state.agreement };
    })(),
    'POST /matches/:id/agreement/agree': (req) => stale(req) || (() => {
      state.agreement = { ...state.agreement, agreedByMe: '2026-12-03T10:00:00.000Z' };
      return { agreement: state.agreement };
    })(),
    ...overrides,
  });
  return { ...api, state };
}

const openAgreement = async () => {
  await renderPage(<Agreement />, { path: '/agreement/1', route: '/agreement/:matchId' });
  await screen.findByRole('heading', { name: 'House rules' });
};
const clause = (title) => screen.getAllByRole('listitem').find((li) => li.classList.contains('ag-clause') && within(li).queryByRole('heading', { name: title }));
const firstButton = (name) => screen.getAllByRole('button', { name })[0]; // the phone bar repeats the main actions

describe('Agreement', () => {
  test('shows the rules grouped by topic and numbered in reading order, with the status', async () => {
    agreementServer();
    await openAgreement();

    expect(screen.getByText(`Roommate agreement · Version ${base.version}`)).toBeInTheDocument();
    expect(screen.getByText((_, el) => el?.classList?.contains('ag-parties') && el.textContent === `Between ${me.user.name} and ${match1.user.name}`)).toBeInTheDocument();

    const topics = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(topics.slice(0, 6)).toEqual(['Schedule', 'Cleanliness', 'Social life', 'Habits', 'Home', 'Money']);
    // "Home" rules sit together under one heading, even though a Money rule comes between them in the data.
    const order = [...document.querySelectorAll('.ag-clause')].map((li) => [li.querySelector('.ag-num').textContent, li.querySelector('h3').textContent]);
    expect(order.map(([n]) => n)).toEqual(base.clauses.map((_, i) => `${i + 1}.`));
    expect(order.slice(7, 11).map(([, t]) => t)).toEqual(['Pets', 'Privacy & borrowing', 'Raising problems', 'Moving out']);
    expect(order.slice(11).map(([, t]) => t)).toEqual(['Shared expenses', 'Rent & deposit']);

    expect(within(clause('Smoking')).getByText('Discuss')).toBeInTheDocument();
    expect(within(clause('Dishes')).getByText('Same')).toBeInTheDocument();
    expect(screen.getByText('Neither of you has agreed yet.')).toBeInTheDocument();
    expect(screen.getAllByText('0 of 2')[0]).toBeInTheDocument();
  });

  test('"Before you agree" lists the rules to talk about and the blanks to fill in', async () => {
    agreementServer();
    await openAgreement();
    const panel = screen.getByText('Before you agree').closest('.ag-panel');
    const items = within(panel).getAllByRole('button').map((b) => b.textContent);
    const toTalk = base.clauses.filter((c) => c.status === 'discuss' || c.status === 'compromise');
    expect(items).toEqual([...toTalk.map((c) => `${c.status === 'discuss' ? 'Discuss' : 'Compromise'}${c.title}`), 'Fill inRent & deposit']);
    expect(within(panel).getByText(/already agree on \(5\)/)).toBeInTheDocument();
  });

  test('"Why this rule" shows both people\'s answers', async () => {
    agreementServer();
    await openAgreement();
    const why = within(clause('Smoking')).getByText('Why this rule').closest('details');
    const basis = base.clauses.find((c) => c.id === 'smoking').basis[0];
    expect(why).toHaveTextContent(basis.question);
    for (const a of basis.answers) expect(why).toHaveTextContent(`${a.userId === me.user.id ? 'You' : them}: ${a.answer}`);
  });

  test('agreeing sends the version you read and updates the status', async () => {
    const { calls } = agreementServer();
    await openAgreement();

    await userEvent.click(screen.getByRole('button', { name: 'I agree to these rules' }));

    expect(await screen.findByText(`You agreed. Waiting for ${them}.`)).toBeInTheDocument();
    expect(callsTo(calls, 'POST', '/matches/1/agreement/agree')[0].body).toEqual({ version: base.version });
    expect(screen.queryByRole('button', { name: 'I agree to these rules' })).not.toBeInTheDocument();
    expect(screen.getAllByText('1 of 2')[0]).toBeInTheDocument();
  });

  test('editing a rule: unsaved changes can be discarded, or saved as a new version', async () => {
    const { calls } = agreementServer();
    await openAgreement();

    await userEvent.click(screen.getByRole('button', { name: 'Edit rule: Dishes' }));
    const text = screen.getByRole('textbox', { name: 'Rule text' });
    await userEvent.clear(text);
    await userEvent.type(text, 'Dishes are washed within an hour of eating.');
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();

    await userEvent.click(firstButton('Discard'));
    expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument();
    expect(within(clause('Dishes')).getByText(base.clauses.find((c) => c.id === 'dishes').text)).toBeInTheDocument();
    expect(callsTo(calls, 'PUT', '/matches/1/agreement')).toHaveLength(0);

    await userEvent.click(screen.getByRole('button', { name: 'Edit rule: Dishes' }));
    await userEvent.clear(screen.getByRole('textbox', { name: 'Rule text' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Rule text' }), 'Dishes are washed within an hour of eating.');
    await userEvent.click(firstButton('Save changes'));

    expect(await screen.findByText(`Roommate agreement · Version ${base.version + 1}`)).toBeInTheDocument();
    const put = callsTo(calls, 'PUT', '/matches/1/agreement')[0].body;
    expect(put.version).toBe(base.version);
    expect(put.clauses).toHaveLength(base.clauses.length);
    expect(put.clauses.find((c) => c.id === 'dishes')).toEqual({ id: 'dishes', title: 'Dishes', text: 'Dishes are washed within an hour of eating.' });
    expect(within(clause('Dishes')).getByText('Edited')).toBeInTheDocument();
  });

  test('a rule without a title or text can\'t be saved', async () => {
    agreementServer();
    await openAgreement();
    await userEvent.click(screen.getByRole('button', { name: 'Edit rule: Guests' }));
    await userEvent.clear(screen.getByRole('textbox', { name: 'Rule title' }));

    expect(screen.getByText('Every rule needs a title and text before you can save.')).toBeInTheDocument();
    for (const b of screen.getAllByRole('button', { name: 'Save changes' })) expect(b).toBeDisabled();
  });

  test('your own rules are added, and rules can be removed', async () => {
    const { calls } = agreementServer();
    await openAgreement();

    await userEvent.click(screen.getByRole('button', { name: 'Add your own rule' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Rule title' }), 'Plants');
    await userEvent.type(screen.getByRole('textbox', { name: 'Rule text' }), 'We take turns watering the balcony plants.');
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByRole('heading', { name: 'Your own rules' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Edit rule: Pets' }));
    await userEvent.click(screen.getByRole('button', { name: 'Remove rule' }));
    await userEvent.click(firstButton('Save changes'));

    await screen.findByText(`Roommate agreement · Version ${base.version + 1}`);
    const sent = callsTo(calls, 'PUT', '/matches/1/agreement')[0].body.clauses;
    expect(sent).toHaveLength(base.clauses.length); // one removed, one added
    expect(sent.find((c) => c.id === 'pets')).toBeUndefined();
    expect(sent.at(-1)).toEqual({ id: null, title: 'Plants', text: 'We take turns watering the balcony plants.' });
    expect(clause('Plants')).toBeTruthy();
  });

  test('if the other person saved first, the error shows and their version is loaded', async () => {
    const { calls, state } = agreementServer();
    await openAgreement();
    // Meanwhile, the other person saves version 2.
    state.agreement = { ...state.agreement, version: 2, clauses: state.agreement.clauses.map((c) => (c.id === 'guests' ? { ...c, text: 'Guests are welcome until 10 pm.' } : c)) };

    await userEvent.click(screen.getByRole('button', { name: 'I agree to these rules' }));

    expect(await screen.findByText('Someone changed the agreement. Here is the latest version.')).toBeInTheDocument();
    expect(await screen.findByText('Roommate agreement · Version 2')).toBeInTheDocument();
    expect(within(clause('Guests')).getByText('Guests are welcome until 10 pm.')).toBeInTheDocument();
    expect(callsTo(calls, 'GET', '/matches/1/agreement').length).toBe(2);
    expect(screen.getByRole('button', { name: 'I agree to these rules' })).toBeEnabled();
  });

  test('live update: their edit is loaded when you have no unsaved changes', async () => {
    const { state } = agreementServer();
    await openAgreement();
    state.agreement = { ...state.agreement, version: 2, clauses: state.agreement.clauses.map((c) => (c.id === 'smoking' ? { ...c, text: 'No smoking anywhere in the flat.' } : c)) };

    await serverEmits('agreement:updated', { matchId: 1 });

    expect(await screen.findByText(`${them} edited the agreement. Earlier agreements were cleared.`)).toBeInTheDocument();
    expect(within(clause('Smoking')).getByText('No smoking anywhere in the flat.')).toBeInTheDocument();
  });

  test('live update: when they only agreed, that is what you are told', async () => {
    const { state } = agreementServer();
    await openAgreement();
    state.agreement = { ...state.agreement, agreedByThem: '2026-12-03T09:00:00.000Z' };

    await serverEmits('agreement:updated', { matchId: 1 });

    expect(await screen.findByText(`${them} agreed to the rules.`)).toBeInTheDocument();
    expect(screen.getByText(`${them} agreed. Read it through, then agree to make it official.`)).toBeInTheDocument();
  });

  test("live update: changes to another chat's agreement are ignored", async () => {
    const { calls } = agreementServer();
    await openAgreement();
    const getsBefore = callsTo(calls, 'GET', '/matches/1/agreement').length;

    await serverEmits('agreement:updated', { matchId: 99 });

    expect(callsTo(calls, 'GET', '/matches/1/agreement')).toHaveLength(getsBefore);
    expect(document.querySelector('.info-box')).toBeNull();
  });

  test('live update: your unsaved edits are never overwritten', async () => {
    const { calls, state } = agreementServer();
    await openAgreement();
    await userEvent.click(screen.getByRole('button', { name: 'Edit rule: Dishes' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Rule text' }), ' My edit.');
    state.agreement = { ...state.agreement, version: 2 };
    const getsBefore = callsTo(calls, 'GET', '/matches/1/agreement').length;

    await serverEmits('agreement:updated', { matchId: 1 });
    await serverEmits('agreement:updated', { matchId: 99 }); // another agreement: ignored

    expect(screen.getByText(`${match1.user.name} just changed the agreement. Save or discard your edits to see their version.`)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Rule text' })).toHaveValue(`${base.clauses.find((c) => c.id === 'dishes').text} My edit.`);
    expect(callsTo(calls, 'GET', '/matches/1/agreement')).toHaveLength(getsBefore);
  });

  test('rebuilding from answers asks first', async () => {
    const { calls } = agreementServer({ 'POST /matches/:id/agreement/regenerate': () => ({ agreement: { ...copy(base), version: 2 } }) });
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    await openAgreement();

    await userEvent.click(screen.getByRole('button', { name: 'Rebuild from answers' }));
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('All edits and agreements will be lost'));
    expect(callsTo(calls, 'POST', '/matches/1/agreement/regenerate')).toHaveLength(0);

    await userEvent.click(screen.getByRole('button', { name: 'Rebuild from answers' }));
    await waitFor(() => expect(callsTo(calls, 'POST', '/matches/1/agreement/regenerate')).toHaveLength(1));
    expect(callsTo(calls, 'POST', '/matches/1/agreement/regenerate')[0].body).toEqual({ version: base.version });
  });
});

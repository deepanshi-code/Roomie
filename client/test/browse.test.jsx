// Browse: listing grid, tabs, filters (kept in the URL and sent to the API), save/unsave, empty states.
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test } from 'vitest';
import Browse from '../src/pages/Browse.jsx';
import { callsTo, copy, currentPath, mockApi, renderPage } from './helpers.jsx';
import browse from './fixtures/browse.json';
import me from './fixtures/me.json';
import myListing from './fixtures/my-listing.json';

const openBrowse = (path = '/browse') => renderPage(<Browse />, { path, route: '/browse' });
const cards = () => screen.queryAllByRole('article');
const cardOf = (ownerFirstName) => cards().find((c) => within(c).queryByText(new RegExp(`^${ownerFirstName},`)));
const lastListingsQuery = (calls) => callsTo(calls, 'GET', '/listings').at(-1).query;

beforeEach(() => {
  // The first-visit tour needs real layout (jsdom has none), so mark it as already seen.
  localStorage.setItem(`roomie_tour_done_${me.user.id}`, '1');
});

describe('Browse', () => {
  test('shows every listing with price, person, habit fit and relationship', async () => {
    mockApi({ 'GET /listings': () => browse, 'GET /me/listing': () => myListing });
    await openBrowse();

    expect(await screen.findByText(`${browse.total} listings in ${me.user.city} that fit your budget and preferences`)).toBeInTheDocument();
    expect(cards()).toHaveLength(browse.results.length);

    const kabir = cardOf('Kabir');
    expect(within(kabir).getByText('₹8,500 / month')).toBeInTheDocument();
    expect(within(kabir).getByText('Room available')).toBeInTheDocument();
    expect(within(kabir).getByText('Sent you a request')).toBeInTheDocument();
    expect(within(kabir).getByText('75% habit fit')).toBeInTheDocument();
    expect(within(kabir).getAllByRole('link')[0]).toHaveAttribute('href', '/listings/5');

    expect(within(cardOf('Ishita')).getByText('Connected')).toBeInTheDocument();
    expect(within(cardOf('Vikram')).getByText(/^Budget ₹6,000–₹11,000$/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Your listing/ })).toHaveTextContent('Live: others can find you');
  });

  test('tabs ask the API for that kind of listing and keep it in the URL', async () => {
    const { calls } = mockApi({
      'GET /listings': (req) => ({ ...browse, results: browse.results.filter((r) => !req.query.get('kind') || r.listing.kind === req.query.get('kind')) }),
      'GET /me/listing': () => myListing,
    });
    await openBrowse();
    await screen.findAllByRole('article');

    await userEvent.click(screen.getByRole('button', { name: 'Rooms' }));

    await waitFor(() => expect(lastListingsQuery(calls).get('kind')).toBe('room'));
    expect(currentPath()).toBe('/browse?tab=room');
    expect(screen.getByRole('button', { name: 'Rooms' })).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(cards()).toHaveLength(browse.results.filter((r) => r.listing.kind === 'room').length));
  });

  test('filters and sorting are sent to the API, counted, and cleared together', async () => {
    const { calls } = mockApi({ 'GET /listings': () => browse, 'GET /me/listing': () => myListing });
    await openBrowse();
    await screen.findAllByRole('article');

    await userEvent.selectOptions(screen.getByLabelText('Budget up to'), '8000');
    await userEvent.selectOptions(screen.getByLabelText('Household'), 'female');
    await userEvent.click(screen.getByLabelText('Verified only'));
    await userEvent.selectOptions(screen.getByLabelText('Sort'), 'rent');

    await waitFor(() => {
      const q = lastListingsQuery(calls);
      expect(Object.fromEntries(q)).toEqual({ maxRent: '8000', household: 'female', verifiedOnly: '1', sort: 'rent' });
    });
    expect(currentPath()).toContain('maxRent=8000');
    // Sorting isn't a filter, so it isn't counted.
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters (3)' }));

    // Back to the defaults: only the default sort (best habit fit) is sent.
    await waitFor(() => expect(Object.fromEntries(lastListingsQuery(calls))).toEqual({ sort: 'fit' }));
    expect(currentPath()).toBe('/browse');
    expect(screen.queryByRole('button', { name: /Clear filters/ })).not.toBeInTheDocument();
  });

  test('clearing filters keeps the tab you are on', async () => {
    const { calls } = mockApi({ 'GET /listings': () => browse, 'GET /me/listing': () => myListing });
    await openBrowse('/browse?tab=room&maxRent=8000');
    await screen.findAllByRole('article');

    await userEvent.click(screen.getByRole('button', { name: 'Clear filters (1)' }));

    await waitFor(() => expect(Object.fromEntries(lastListingsQuery(calls))).toEqual({ kind: 'room', sort: 'fit' }));
    expect(currentPath()).toBe('/browse?tab=room');
    expect(screen.getByRole('button', { name: 'Rooms' })).toHaveAttribute('aria-pressed', 'true');
  });

  test('filters in the URL are applied when the page opens', async () => {
    const { calls } = mockApi({ 'GET /listings': () => browse, 'GET /me/listing': () => myListing });
    await openBrowse('/browse?tab=seeking&roomType=private');
    await screen.findAllByRole('article');

    expect(Object.fromEntries(lastListingsQuery(calls))).toEqual({ kind: 'seeking', roomType: 'private', sort: 'fit' });
    expect(screen.getByLabelText('Room')).toHaveValue('private');
  });

  test('saving a listing updates the card straight away and tells the server', async () => {
    const { calls } = mockApi({
      'GET /listings': () => browse, 'GET /me/listing': () => myListing,
      'POST /listings/:id/save': () => ({ ok: true }),
      'DELETE /listings/:id/save': () => ({ ok: true }),
    });
    await openBrowse();
    await screen.findAllByRole('article');

    const save = within(cardOf('Neha')).getByRole('button', { name: 'Save listing' });
    await userEvent.click(save);
    expect(within(cardOf('Neha')).getByRole('button', { name: 'Remove from saved' })).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(callsTo(calls, 'POST', '/listings/12/save')).toHaveLength(1));

    await userEvent.click(within(cardOf('Neha')).getByRole('button', { name: 'Remove from saved' }));
    await waitFor(() => expect(callsTo(calls, 'DELETE', '/listings/12/save')).toHaveLength(1));
    expect(within(cardOf('Neha')).getByRole('button', { name: 'Save listing' })).toBeInTheDocument();
  });

  test('if saving fails, the error shows and the list is reloaded from the server', async () => {
    const { calls } = mockApi({
      'GET /listings': () => browse, 'GET /me/listing': () => myListing,
      'POST /listings/:id/save': () => ({ status: 404, body: { error: 'Listing not found' } }),
    });
    await openBrowse();
    await screen.findAllByRole('article');

    await userEvent.click(within(cardOf('Neha')).getByRole('button', { name: 'Save listing' }));

    expect(await screen.findByText('Listing not found')).toBeInTheDocument();
    await waitFor(() => expect(callsTo(calls, 'GET', '/listings').length).toBeGreaterThanOrEqual(2));
    await waitFor(() => expect(within(cardOf('Neha')).getByRole('button', { name: 'Save listing' })).toBeInTheDocument());
  });

  test('Saved tab: lists saved listings; unsaving removes the card', async () => {
    const saved = { results: copy(browse.results.slice(3, 5)).map((r) => ({ ...r, saved: true })) };
    const { calls } = mockApi({
      'GET /listings': () => browse, 'GET /me/listing': () => myListing,
      'GET /saved': () => saved,
      'DELETE /listings/:id/save': () => ({ ok: true }),
    });
    await openBrowse('/browse?tab=saved');

    await waitFor(() => expect(cards()).toHaveLength(2));
    expect(screen.getByText(`2 saved in ${me.user.city}`)).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Filters' })).not.toBeInTheDocument();
    expect(callsTo(calls, 'GET', '/listings')).toHaveLength(0);

    await userEvent.click(within(cardOf('Neha')).getByRole('button', { name: 'Remove from saved' }));
    await waitFor(() => expect(cards()).toHaveLength(1));
    expect(callsTo(calls, 'DELETE', '/listings/12/save')).toHaveLength(1);
  });

  test('empty results: with filters, suggest loosening them; without, link to preferences', async () => {
    mockApi({ 'GET /listings': () => ({ results: [], total: 0 }), 'GET /me/listing': () => myListing, 'GET /saved': () => ({ results: [] }) });
    await openBrowse('/browse?maxRent=5000');
    expect(await screen.findByRole('heading', { name: 'No listings match' })).toBeInTheDocument();
    expect(screen.getByText('Try removing a filter or raising your budget.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Clear filters (1)' }));
    expect(await screen.findByRole('link', { name: 'Edit preferences' })).toHaveAttribute('href', '/profile/edit');

    await userEvent.click(screen.getByRole('button', { name: 'Saved' }));
    expect(await screen.findByRole('heading', { name: 'Nothing saved yet' })).toBeInTheDocument();
  });

  test('a paused listing of your own is pointed out', async () => {
    mockApi({ 'GET /listings': () => browse, 'GET /me/listing': () => ({ listing: { ...myListing.listing, status: 'paused' } }) });
    await openBrowse();
    expect(await screen.findByRole('link', { name: /Your listing/ })).toHaveTextContent('Paused: finish it to go live');
  });

  test('a loading error is shown', async () => {
    mockApi({ 'GET /listings': () => ({ status: 400, body: { error: 'Complete your profile first' } }), 'GET /me/listing': () => myListing });
    await openBrowse();
    expect(await screen.findByText('Complete your profile first')).toBeInTheDocument();
  });
});

// Request flow: answering requests (Requests page) and sending one (the panel on a listing page).
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import ListingPage from '../src/pages/ListingPage.jsx';
import Requests from '../src/pages/Requests.jsx';
import { callsTo, copy, currentPath, mockApi, renderPage, serverEmits } from './helpers.jsx';
import listingNone from './fixtures/listing-none.json';
import requestsFixture from './fixtures/requests.json';

const cardFor = (name) => screen.getByText((_, el) => el?.classList?.contains('rq-name') && el.textContent.includes(name)).closest('article');

describe('Requests page', () => {
  test('lists received requests with the note, fit and a count of pending ones', async () => {
    mockApi({ 'GET /requests': () => requestsFixture });
    await renderPage(<Requests />, { path: '/requests' });

    const kabir = await screen.findByText((_, el) => el?.classList?.contains('rq-name') && el.textContent.includes('Kabir'));
    const card = kabir.closest('article');
    expect(within(card).getByText('75% habit fit')).toBeInTheDocument();
    expect(within(card).getByText(/I am also looking near Clement Town/)).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: 'Accept' })).toBeEnabled();
    expect(within(card).getByRole('button', { name: 'Decline' })).toBeEnabled();

    const tab = screen.getByRole('button', { name: /Received/ });
    expect(tab).toHaveTextContent(String(requestsFixture.pendingReceived));
    expect(screen.getAllByRole('button', { name: 'Accept' })).toHaveLength(requestsFixture.pendingReceived);
  });

  test('accepting calls the API, refreshes the top-bar badge and opens the new chat', async () => {
    const { calls } = mockApi({
      'GET /requests': () => requestsFixture,
      'POST /requests/:id/accept': () => ({ ok: true, matchId: 42 }),
    });
    const badgeRefresh = vi.fn();
    window.addEventListener('roomie:requests-changed', badgeRefresh);
    await renderPage(<Requests />, { path: '/requests' });
    await screen.findAllByRole('button', { name: 'Accept' });

    await userEvent.click(within(cardFor('Kabir')).getByRole('button', { name: 'Accept' }));

    await waitFor(() => expect(currentPath()).toBe('/messages/42'));
    expect(callsTo(calls, 'POST', '/requests/2/accept')).toHaveLength(1);
    expect(badgeRefresh).toHaveBeenCalledTimes(1);
    window.removeEventListener('roomie:requests-changed', badgeRefresh);
  });

  test('declining asks first; cancelling sends nothing, confirming declines and reloads', async () => {
    const data = copy(requestsFixture);
    const { calls } = mockApi({
      'GET /requests': () => data,
      'POST /requests/:id/decline': (req) => {
        const r = data.received.find((x) => x.id === Number(req.params.id));
        r.status = 'declined';
        data.pendingReceived -= 1;
        return { ok: true };
      },
    });
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    await renderPage(<Requests />, { path: '/requests' });
    await screen.findAllByRole('button', { name: 'Accept' });

    await userEvent.click(within(cardFor('Aditya')).getByRole('button', { name: 'Decline' }));
    expect(confirm).toHaveBeenLastCalledWith(expect.stringContaining("Decline Aditya's request"));
    expect(callsTo(calls, 'POST', /decline$/)).toHaveLength(0);

    await userEvent.click(within(cardFor('Aditya')).getByRole('button', { name: 'Decline' }));
    await waitFor(() => expect(within(cardFor('Aditya')).getByText('You declined')).toBeInTheDocument());
    expect(callsTo(calls, 'POST', '/requests/3/decline')).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Accept' })).toHaveLength(requestsFixture.pendingReceived - 1);
  });

  test('a server error is shown and the buttons work again', async () => {
    mockApi({
      'GET /requests': () => requestsFixture,
      'POST /requests/:id/accept': () => ({ status: 409, body: { error: 'This request has already been answered' } }),
    });
    await renderPage(<Requests />, { path: '/requests' });
    await screen.findAllByRole('button', { name: 'Accept' });

    await userEvent.click(within(cardFor('Tara')).getByRole('button', { name: 'Accept' }));

    expect(await screen.findByText('This request has already been answered')).toBeInTheDocument();
    expect(currentPath()).toBe('/requests');
    expect(within(cardFor('Tara')).getByRole('button', { name: 'Accept' })).toBeEnabled();
  });

  test('sent tab: a pending request can be withdrawn', async () => {
    const data = copy(requestsFixture);
    data.sent.unshift({ ...copy(data.received[0]), id: 99, direction: 'sent', status: 'pending', user: copy(data.received[0].user) });
    const { calls } = mockApi({
      'GET /requests': () => data,
      'POST /requests/:id/withdraw': () => { data.sent = data.sent.filter((r) => r.id !== 99); return { ok: true }; },
    });
    await renderPage(<Requests />, { path: '/requests?tab=sent', route: '/requests' });

    const card = await screen.findByText('Waiting for a reply');
    await userEvent.click(within(card.closest('article')).getByRole('button', { name: 'Withdraw' }));

    await waitFor(() => expect(screen.queryByText('Waiting for a reply')).not.toBeInTheDocument());
    expect(callsTo(calls, 'POST', '/requests/99/withdraw')).toHaveLength(1);
  });

  test('a new request arriving over the socket appears without a reload', async () => {
    const data = copy(requestsFixture);
    mockApi({ 'GET /requests': () => data });
    await renderPage(<Requests />, { path: '/requests' });
    await screen.findAllByRole('button', { name: 'Accept' });

    data.received.unshift({ ...copy(data.received[0]), id: 50, note: 'Brand new request note', user: { ...copy(data.received[0].user), name: 'Riya Negi' } });
    data.pendingReceived += 1;
    await serverEmits('request:new', data.received[0]);

    expect(await screen.findByText('Brand new request note')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Accept' })).toHaveLength(requestsFixture.pendingReceived + 1);
  });

  test('empty states point to the next step', async () => {
    mockApi({ 'GET /requests': () => ({ received: [], sent: [], pendingReceived: 0 }) });
    await renderPage(<Requests />, { path: '/requests' });
    expect(await screen.findByRole('heading', { name: 'No requests yet' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Improve your listing' })).toHaveAttribute('href', '/listing');
  });
});

describe('Sending a request from a listing', () => {
  const first = listingNone.owner.name.split(' ')[0];

  test('the note is sent with the listing id, then the panel shows the waiting state', async () => {
    let listing = copy(listingNone);
    const { calls } = mockApi({
      'GET /listings/:id': () => listing,
      'POST /requests': () => {
        listing = { ...listing, relation: { status: 'requested', requestId: 77 } };
        return { status: 201, body: { request: { id: 77 } } };
      },
    });
    await renderPage(<ListingPage />, { path: `/listings/${listingNone.listing.id}`, route: '/listings/:id' });

    const note = await screen.findByLabelText(new RegExp(`Introduce yourself to ${first}`));
    const text = 'Hi! I work nearby and keep things tidy.';
    await userEvent.type(note, text);
    expect(screen.getByText(`${text.length}/300`)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }));

    expect(await screen.findByText(`Request sent. Waiting for ${first} to reply.`)).toBeInTheDocument();
    const posts = callsTo(calls, 'POST', '/requests');
    expect(posts).toHaveLength(1);
    expect(posts[0].body).toEqual({ listingId: listingNone.listing.id, note: 'Hi! I work nearby and keep things tidy.' });
    expect(posts[0].headers.Authorization).toBe('Bearer test-token');
  });

  test('the note is limited to the length the server allows', async () => {
    mockApi({ 'GET /listings/:id': () => listingNone });
    await renderPage(<ListingPage />, { path: `/listings/${listingNone.listing.id}`, route: '/listings/:id' });
    expect(await screen.findByLabelText(new RegExp(`Introduce yourself to ${first}`))).toHaveAttribute('maxLength', '300');
  });

  test('a refused request shows the reason and keeps the note', async () => {
    mockApi({
      'GET /listings/:id': () => listingNone,
      'POST /requests': () => ({ status: 409, body: { error: 'They declined your last request. You can try again after 30 days.' } }),
    });
    await renderPage(<ListingPage />, { path: `/listings/${listingNone.listing.id}`, route: '/listings/:id' });

    const note = await screen.findByLabelText(new RegExp(`Introduce yourself to ${first}`));
    await userEvent.type(note, 'Trying again');
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }));

    expect(await screen.findByText(/try again after 30 days/)).toBeInTheDocument();
    expect(note).toHaveValue('Trying again');
    expect(screen.getByRole('button', { name: 'Send request' })).toBeEnabled();
  });

  test('a waiting request can be withdrawn from the listing', async () => {
    let listing = { ...copy(listingNone), relation: { status: 'requested', requestId: 77 } };
    const { calls } = mockApi({
      'GET /listings/:id': () => listing,
      'POST /requests/:id/withdraw': () => { listing = { ...listing, relation: { status: 'none' } }; return { ok: true }; },
    });
    await renderPage(<ListingPage />, { path: `/listings/${listingNone.listing.id}`, route: '/listings/:id' });

    await userEvent.click(await screen.findByRole('button', { name: 'Withdraw request' }));

    expect(await screen.findByRole('button', { name: 'Send request' })).toBeInTheDocument();
    expect(callsTo(calls, 'POST', '/requests/77/withdraw')).toHaveLength(1);
  });

  test('once connected, the panel links to the chat instead of offering a request', async () => {
    mockApi({ 'GET /listings/:id': () => ({ ...copy(listingNone), relation: { status: 'connected', matchId: 9 } }) });
    await renderPage(<ListingPage />, { path: `/listings/${listingNone.listing.id}`, route: '/listings/:id' });

    expect(await screen.findByRole('link', { name: `Message ${first}` })).toHaveAttribute('href', '/messages/9');
    expect(screen.queryByRole('button', { name: 'Send request' })).not.toBeInTheDocument();
  });
});

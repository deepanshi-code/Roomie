// Chat flow: the Messages inbox with an open conversation (/messages/:matchId).
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import Matches from '../src/pages/Matches.jsx';
import { fakeSocket } from './fakeSocket.js';
import { callsTo, copy, currentPath, mockApi, renderPage, serverEmits } from './helpers.jsx';
import match1 from './fixtures/match-1.json';
import messages1 from './fixtures/match-1-messages.json';
import matches from './fixtures/matches.json';
import me from './fixtures/me.json';

const ME = me.user.id;
const THEM = match1.user.id;
const first = match1.user.name.split(' ')[0];

/** A fake server for one open conversation (match 1). Returns the request log and the message list. */
function chatServer(overrides = {}) {
  const msgs = copy(messages1.messages);
  let nextId = 1000;
  const api = mockApi({
    'GET /matches': () => matches,
    'GET /matches/:id': () => match1,
    'GET /matches/:id/messages': () => ({ messages: msgs }),
    'GET /matches/:id/agreement': () => ({ status: 404, body: { error: 'No agreement yet' } }),
    'POST /matches/:id/messages': (req) => {
      const m = { id: nextId++, matchId: 1, senderId: ME, body: req.body.body, createdAt: new Date().toISOString() };
      msgs.push(m);
      return { status: 201, body: { message: m } };
    },
    ...overrides,
  });
  return { ...api, msgs };
}

const openChat = () => renderPage(<Matches />, { path: '/messages/1', route: '/messages/:matchId' });
const chatPane = () => screen.getByRole('region', { name: `Chat with ${first}` });
const bubbles = () => [...chatPane().querySelectorAll('.bubble:not(.typing)')];
const bubbleWith = (text) => bubbles().find((b) => b.textContent.includes(text));
const messageBox = () => screen.getByRole('textbox', { name: 'Message' });

describe('Chat', () => {
  test('shows the conversation, with your messages and theirs told apart', async () => {
    chatServer();
    await openChat();
    await screen.findByRole('region', { name: `Chat with ${first}` });

    await waitFor(() => expect(bubbles()).toHaveLength(messages1.messages.length));
    for (const m of messages1.messages) {
      const b = bubbleWith(m.body);
      expect(b, m.body).toBeTruthy();
      expect(b).toHaveClass(m.senderId === ME ? 'mine' : 'theirs');
    }
    expect(screen.getByText(`${match1.compatibility.score}% habit fit · ${match1.user.occupation}`)).toBeInTheDocument();
  });

  test('Enter sends the message and clears the box; Shift+Enter adds a new line', async () => {
    const { calls } = chatServer();
    await openChat();
    await screen.findByRole('region', { name: `Chat with ${first}` });

    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
    await userEvent.type(messageBox(), 'First line{Shift>}{Enter}{/Shift}second line');
    expect(messageBox()).toHaveValue('First line\nsecond line');
    expect(callsTo(calls, 'POST', '/matches/1/messages')).toHaveLength(0);

    await userEvent.type(messageBox(), '{Enter}');

    await waitFor(() => expect(bubbleWith('second line')).toHaveClass('mine'));
    expect(messageBox()).toHaveValue('');
    const posts = callsTo(calls, 'POST', '/matches/1/messages');
    expect(posts).toHaveLength(1);
    expect(posts[0].body).toEqual({ body: 'First line\nsecond line' });
  });

  test('only spaces are never sent', async () => {
    const { calls } = chatServer();
    await openChat();
    await screen.findByRole('region', { name: `Chat with ${first}` });

    await userEvent.type(messageBox(), '   {Enter}');
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
    expect(callsTo(calls, 'POST', '/matches/1/messages')).toHaveLength(0);
  });

  test('if sending fails, the error shows and the text is put back', async () => {
    chatServer({ 'POST /matches/:id/messages': () => ({ status: 429, body: { error: 'Too many attempts. Please wait a few minutes and try again.' } }) });
    await openChat();
    await screen.findByRole('region', { name: `Chat with ${first}` });

    await userEvent.type(messageBox(), 'Are you free on Saturday?{Enter}');

    expect(await screen.findByText(/Too many attempts/)).toBeInTheDocument();
    expect(messageBox()).toHaveValue('Are you free on Saturday?');
    expect(bubbleWith('Are you free on Saturday?')).toBeUndefined();
  });

  test('a message arriving over the socket appears once; other chats\' messages do not', async () => {
    chatServer();
    await openChat();
    await screen.findByRole('region', { name: `Chat with ${first}` });
    await waitFor(() => expect(bubbles()).toHaveLength(messages1.messages.length));

    const incoming = { id: 500, matchId: 1, senderId: THEM, body: 'Saturday works for me!', createdAt: new Date().toISOString() };
    await serverEmits('message:new', incoming);
    await serverEmits('message:new', incoming); // delivered twice (e.g. reconnect): still shown once
    await serverEmits('message:new', { ...incoming, id: 501, matchId: 2, body: 'Message in a different chat' });

    expect(bubbleWith('Saturday works for me!')).toHaveClass('theirs');
    expect(bubbles().filter((b) => b.textContent.includes('Saturday works for me!'))).toHaveLength(1);
    expect(bubbleWith('Message in a different chat')).toBeUndefined();
  });

  test('typing: yours is sent to the server, theirs shows until their message arrives', async () => {
    chatServer();
    await openChat();
    await screen.findByRole('region', { name: `Chat with ${first}` });

    await userEvent.type(messageBox(), 'Hel');
    expect(fakeSocket().emitted).toContainEqual({ event: 'typing', payload: { matchId: 1 } });
    // Typing events are throttled, not sent for every key press.
    expect(fakeSocket().emitted.filter((e) => e.event === 'typing')).toHaveLength(1);

    await serverEmits('typing', { matchId: 1, userId: THEM });
    expect(screen.getByLabelText(`${first} is typing`)).toBeInTheDocument();
    expect(within(chatPane()).getByText('typing…')).toBeInTheDocument();

    await serverEmits('message:new', { id: 600, matchId: 1, senderId: THEM, body: 'Done typing', createdAt: new Date().toISOString() });
    expect(screen.queryByLabelText(`${first} is typing`)).not.toBeInTheDocument();
  });

  test('a scam warning appears under their message asking for money, never under yours', async () => {
    chatServer();
    await openChat();
    await screen.findByRole('region', { name: `Chat with ${first}` });
    await waitFor(() => expect(bubbles()).toHaveLength(messages1.messages.length));
    expect(screen.queryByRole('note')).not.toBeInTheDocument();

    await serverEmits('message:new', { id: 700, matchId: 1, senderId: THEM, body: 'Please send the deposit by UPI today', createdAt: new Date().toISOString() });
    const warning = await screen.findByRole('note');
    expect(warning).toHaveTextContent('Never send money, OTPs or ID documents');

    await serverEmits('message:new', { id: 701, matchId: 1, senderId: ME, body: 'I will pay the deposit after the visit', createdAt: new Date().toISOString() });
    expect(screen.getAllByRole('note')).toHaveLength(1);
  });

  test('removing the connection asks first, then deletes it and leaves the chat', async () => {
    const { calls } = chatServer({ 'DELETE /matches/:id': () => ({ ok: true }) });
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    await openChat();
    await screen.findByRole('region', { name: `Chat with ${first}` });

    await userEvent.click(screen.getByRole('button', { name: 'More options' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Remove connection' }));
    expect(confirm).toHaveBeenLastCalledWith(expect.stringContaining(`Remove your connection with ${match1.user.name}?`));
    expect(callsTo(calls, 'DELETE', '/matches/1')).toHaveLength(0);
    expect(currentPath()).toBe('/messages/1');

    await userEvent.click(screen.getByRole('button', { name: 'More options' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Remove connection' }));

    await waitFor(() => expect(currentPath()).toBe('/messages'));
    expect(callsTo(calls, 'DELETE', '/matches/1')).toHaveLength(1);
  });

  test('if the other person ends the connection, the chat closes', async () => {
    chatServer();
    await openChat();
    await screen.findByRole('region', { name: `Chat with ${first}` });

    await serverEmits('match:removed', { matchId: 1 });

    await waitFor(() => expect(currentPath()).toBe('/messages'));
  });

  test('a chat that no longer exists shows the server\'s message', async () => {
    chatServer({ 'GET /matches/:id': () => ({ status: 404, body: { error: 'Match not found' } }) });
    await openChat();
    expect(await screen.findByText('Match not found')).toBeInTheDocument();
  });
});

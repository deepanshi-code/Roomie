import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocketEvent } from '../context/SocketContext.jsx';
import Icon from '../components/Icon.jsx';
import InboxList from '../components/InboxList.jsx';
import { markSeen, readSeen } from '../seen.js';
import Chat from './Chat.jsx';

/**
 * The inbox, used for both /messages and /messages/:matchId.
 * Wide screens: list | chat | details side by side. Phones: the list and the chat are separate screens.
 */
export default function Matches() {
  const { matchId } = useParams();
  const activeId = matchId ? Number(matchId) : null;
  const { user } = useAuth();
  const [matches, setMatches] = useState(null);
  const [error, setError] = useState('');
  const [seen, setSeen] = useState(() => readSeen(user.id));

  const load = useCallback(() => {
    api('/matches').then((d) => setMatches(d.matches)).catch((e) => setError(e.message));
  }, []);
  useEffect(() => { load(); }, [load]);
  useSocketEvent('message:new', load);
  useSocketEvent('match:new', load);
  useSocketEvent('match:removed', load);

  // Drop a chat from the list straight away after unmatch, block or report-and-block, then
  // re-fetch to be sure, rather than waiting for the match:removed socket event.
  const onRemoved = useCallback((id) => {
    setMatches((list) => (list ? list.filter((m) => m.id !== id) : list));
    load();
  }, [load]);

  const onSeen = useCallback((id, createdAt) => setSeen(markSeen(user.id, id, createdAt)), [user.id]);

  if (!matches) return <div className="center-pad">{error ? <p className="error-box">{error}</p> : <div className="spinner" />}</div>;

  if (matches.length === 0 && !activeId) {
    return (
      <div className="card empty fade-up">
        <span className="icon-badge big"><Icon name="users" size={30} /></span>
        <h2>No conversations yet</h2>
        <p className="muted">When someone accepts your request, or you accept theirs, the conversation shows up here.</p>
        <Link className="btn btn-primary" to="/browse">Browse listings</Link>
      </div>
    );
  }

  return (
    <div className={`inbox${activeId ? ' in-chat' : ''}`}>
      <InboxList matches={matches} userId={user.id} seen={seen} activeId={activeId} />
      {activeId ? (
        <Chat key={activeId} id={activeId} onSeen={onSeen} onRemoved={onRemoved} />
      ) : (
        <section className="chat-pane card inbox-placeholder">
          <span className="icon-badge big"><Icon name="chat" size={30} /></span>
          <h2>Pick a conversation</h2>
          <p className="muted">Choose someone on the left to chat. Each chat shows where your habits agree, what to talk about first, and your house agreement.</p>
          <Link to="/browse" className="btn btn-ghost btn-sm">Browse listings</Link>
        </section>
      )}
    </div>
  );
}

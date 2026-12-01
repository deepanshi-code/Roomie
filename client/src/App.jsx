import { useState } from 'react';
import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';
import { SocketProvider } from './context/SocketContext.jsx';
import Layout from './components/Layout.jsx';
import Welcome from './pages/Welcome.jsx';
import Landing from './pages/Landing.jsx';
import Onboarding from './pages/Onboarding.jsx';
import Browse from './pages/Browse.jsx';
import ListingPage from './pages/ListingPage.jsx';
import MyListing from './pages/MyListing.jsx';
import Requests from './pages/Requests.jsx';
import Matches from './pages/Matches.jsx';
import Profile from './pages/Profile.jsx';
import UserProfile from './pages/UserProfile.jsx';
import Agreement from './pages/Agreement.jsx';
import Terms from './pages/legal/Terms.jsx';
import Privacy from './pages/legal/Privacy.jsx';
import Guidelines from './pages/legal/Guidelines.jsx';
import SafetyCentre from './pages/legal/SafetyCentre.jsx';

// Policy and safety pages work for everyone: logged out, mid-setup, or logged in.
function OldChat() {
  const { matchId } = useParams();
  return <Navigate to={`/messages/${matchId}`} replace />;
}

const legalRoutes = (
  <>
    <Route path="/terms" element={<Terms />} />
    <Route path="/privacy" element={<Privacy />} />
    <Route path="/guidelines" element={<Guidelines />} />
    <Route path="/safety" element={<SafetyCentre />} />
  </>
);

// The "hello" animation plays once per visit (per browser tab session) for logged-out visitors.
// sessionStorage resets when the tab is closed, so every new visit sees it again.
const WELCOME_KEY = 'roomie_welcomed';
const seenWelcome = () => { try { return sessionStorage.getItem(WELCOME_KEY) === '1'; } catch { return true; } };
// Set by the delete-account flow just before logging out (cleared by the landing page once shown).
const ACCOUNT_DELETED_KEY = 'roomie_account_deleted';
const justDeleted = () => { try { return sessionStorage.getItem(ACCOUNT_DELETED_KEY) === '1'; } catch { return false; } };

export default function App() {
  const { user, loading, error } = useAuth();
  const [welcomed, setWelcomed] = useState(seenWelcome);
  const [startAuth, setStartAuth] = useState(null); // 'register' | 'login' | null, chosen on the welcome steps

  if (loading) return <div className="center-screen"><div className="spinner" /></div>;
  if (error) return <div className="center-screen"><p className="error-box">{error}</p></div>;

  const onLegalPage = ['/terms', '/privacy', '/guidelines', '/safety'].includes(window.location.pathname);

  if (!user) {
    // Straight after deleting an account, go to the landing page (which says it worked) instead of the hello.
    if (!welcomed && justDeleted()) {
      try { sessionStorage.setItem(WELCOME_KEY, '1'); } catch { /* ignore */ }
      setWelcomed(true);
      return null;
    }
    if (!welcomed && !onLegalPage) {
      return (
        <Welcome onDone={(mode) => {
          try { sessionStorage.setItem(WELCOME_KEY, '1'); } catch { /* ignore */ }
          setStartAuth(mode);
          setWelcomed(true);
        }} />
      );
    }
    return (
      <Routes>
        {legalRoutes}
        <Route path="*" element={<Landing initialAuth={startAuth} onReplayWelcome={() => { setStartAuth(null); setWelcomed(false); }} />} />
      </Routes>
    );
  }
  if (!user.onboarded) return <Routes>{legalRoutes}<Route path="*" element={<Onboarding mode="setup" />} /></Routes>;

  return (
    <SocketProvider>
      <Layout>
        <Routes>
          <Route path="/browse" element={<Browse />} />
          <Route path="/listings/:id" element={<ListingPage />} />
          <Route path="/listing" element={<MyListing />} />
          <Route path="/requests" element={<Requests />} />
          <Route path="/messages" element={<Matches />} />
          <Route path="/messages/:matchId" element={<Matches />} />
          {/* Old addresses from before listings and requests. */}
          <Route path="/discover" element={<Navigate to="/browse" replace />} />
          <Route path="/matches" element={<Navigate to="/messages" replace />} />
          <Route path="/chat/:matchId" element={<OldChat />} />
          <Route path="/agreement/:matchId" element={<Agreement />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/profile/edit" element={<Onboarding mode="edit" />} />
          <Route path="/users/:id" element={<UserProfile />} />
          {legalRoutes}
          <Route path="*" element={<Navigate to="/browse" replace />} />
        </Routes>
      </Layout>
    </SocketProvider>
  );
}

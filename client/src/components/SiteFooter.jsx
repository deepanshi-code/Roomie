import { createContext, useContext } from 'react';
import { Link } from 'react-router-dom';
import { SITE } from '../site.js';

// The logged-in Layout already draws a footer. Pages rendered inside it (e.g. the policy pages)
// may also render <SiteFooter />; this context makes those extra copies render nothing.
const ShellFooter = createContext(false);
export const ShellFooterProvider = ShellFooter.Provider;

const LINKS = [
  { to: '/safety', label: 'Safety Centre' },
  { to: '/guidelines', label: 'Community Guidelines' },
  { to: '/terms', label: 'Terms' },
  { to: '/privacy', label: 'Privacy' },
];

/** Policy links, copyright and what Roomie is (and isn't). */
export default function SiteFooter({ shell = false, className = '' }) {
  const insideShell = useContext(ShellFooter);
  if (insideShell && !shell) return null;
  const year = new Date().getFullYear();
  return (
    <footer className={`ts-footer${className ? ` ${className}` : ''}`}>
      <nav className="ts-footer-links" aria-label="Policies and safety">
        {LINKS.map((l) => <Link key={l.to} to={l.to}>{l.label}</Link>)}
      </nav>
      <p className="ts-footer-note">
        {SITE.name} introduces people looking for roommates. We are not a broker or landlord.
      </p>
      <p className="ts-footer-copy">© {year} {SITE.name}</p>
    </footer>
  );
}

import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { SITE } from '../site.js';
import Icon from './Icon.jsx';
import SiteFooter from './SiteFooter.jsx';

/** The four policy and safety pages, in the order they appear in the page switcher. */
export const LEGAL_PAGES = [
  { key: 'safety', to: '/safety', label: 'Safety Centre', icon: 'shield' },
  { key: 'guidelines', to: '/guidelines', label: 'Community Guidelines', icon: 'users' },
  { key: 'privacy', to: '/privacy', label: 'Privacy Policy', icon: 'lock' },
  { key: 'terms', to: '/terms', label: 'Terms of Use', icon: 'doc' },
];

/**
 * Contact line used by several pages. SITE values are deliberately empty until someone
 * fills them in, so this says so instead of showing made-up details.
 */
export function SupportContact() {
  if (SITE.supportEmail) {
    return <>Email <a className="link" href={`mailto:${SITE.supportEmail}`}>{SITE.supportEmail}</a>.</>;
  }
  return <>A support email address hasn't been set up yet for this copy of {SITE.name}.</>;
}

export function OperatorName() {
  return SITE.operator
    ? <>{SITE.operator}</>
    : <>the people running this copy of {SITE.name} (their details haven't been set up yet)</>;
}

/**
 * Shared layout for the policy pages: a readable document column, a table of contents
 * (sticky sidebar on wide screens, a collapsible list on phones), numbered sections with
 * anchors, links between the four pages, and the site footer.
 *
 * props:
 *  page: 'terms' | 'privacy' | 'guidelines' | 'safety'
 *  title, intro: page heading and one-line description
 *  summary: array of short strings for "The short version"
 *  sections: [{ id, title, body }]
 *  templateNote: show the "not reviewed by a lawyer" note
 *  before: optional node shown above the summary (e.g. an emergency help box)
 */
export default function LegalShell({ page, title, intro, summary = [], sections = [], templateNote = false, before = null }) {
  const { user } = useAuth();
  const location = useLocation();
  const [active, setActive] = useState(sections[0]?.id);
  // Inside the app layout only once setup is finished; before that, App renders these pages bare.
  const inApp = !!user?.onboarded;
  const sectionIds = sections.map((s) => s.id).join(',');

  useEffect(() => { document.title = `${title} · ${SITE.name}`; }, [title]);

  // Arriving with #section (e.g. from another page): scroll after render. Otherwise start at the top.
  useEffect(() => {
    const id = location.hash.slice(1);
    const el = id && document.getElementById(id);
    if (el) el.scrollIntoView({ block: 'start' });
    else window.scrollTo(0, 0);
  }, [location.pathname, location.hash]);

  // Highlight the section currently being read in the sidebar.
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined;
    const els = sectionIds.split(',').map((id) => document.getElementById(id)).filter(Boolean);
    const obs = new IntersectionObserver((entries) => {
      const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (visible[0]) setActive(visible[0].target.id);
    }, { rootMargin: '-90px 0px -60% 0px' });
    els.forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, [sectionIds]);

  const tocList = (
    <ol className="lg-toc-list">
      {sections.map((s, i) => (
        <li key={s.id}>
          <a href={`#${s.id}`} className={active === s.id ? 'active' : ''}>
            <span className="lg-toc-num">{i + 1}</span>{s.title}
          </a>
        </li>
      ))}
    </ol>
  );

  return (
    <div className={`lg-root ${inApp ? 'lg-in-app' : 'lg-standalone'}`}>
      {!inApp && (
        <header className="lg-bar">
          <Link to="/" className="brand">
            <span className="brand-mark"><Icon name="home" size={20} /></span>
            <span>{SITE.name}</span>
          </Link>
          <Link to="/" className="btn btn-ghost btn-sm lg-bar-btn">{user ? 'Back to setup' : 'Log in'}</Link>
        </header>
      )}

      <div className="lg-wrap">
        <nav className="lg-pages" aria-label="Policies and safety">
          {LEGAL_PAGES.map((p) => (
            <Link key={p.key} to={p.to} className={`lg-page-tab${p.key === page ? ' active' : ''}`} aria-current={p.key === page ? 'page' : undefined}>
              <Icon name={p.icon} size={16} /><span>{p.label}</span>
            </Link>
          ))}
        </nav>

        <div className="lg-grid">
          <aside className="lg-toc" aria-label="On this page">
            <p className="lg-toc-title">On this page</p>
            {tocList}
          </aside>

          <article className="lg-doc">
            <header className="lg-head">
              <p className="lg-kicker">{SITE.name}</p>
              <h1>{title}</h1>
              {intro && <p className="lg-intro">{intro}</p>}
              <p className="lg-updated"><Icon name="calendar" size={14} />Last updated {SITE.lastUpdated}</p>
            </header>

            {templateNote && (
              <p className="lg-template-note">
                <Icon name="info" size={16} />
                <span>This is a template written for a student project and has not been reviewed by a lawyer. Have it reviewed before a public launch.</span>
              </p>
            )}

            {before}

            {summary.length > 0 && (
              <section className="lg-summary" aria-label="The short version">
                <h2>The short version</h2>
                <ul>{summary.map((s, i) => <li key={i}><Icon name="check" size={16} /><span>{s}</span></li>)}</ul>
              </section>
            )}

            <details className="lg-toc-mobile">
              <summary><span>On this page</span><Icon name="chevron" size={16} /></summary>
              {tocList}
            </details>

            {sections.map((s, i) => (
              <section key={s.id} id={s.id} className="lg-section">
                <h2><a href={`#${s.id}`} className="lg-anchor"><span className="lg-num">{i + 1}</span>{s.title}</a></h2>
                {s.body}
              </section>
            ))}

            <nav className="lg-related" aria-label="Related pages">
              <p className="lg-related-title">Related</p>
              <div className="lg-related-grid">
                {LEGAL_PAGES.filter((p) => p.key !== page).map((p) => (
                  <Link key={p.key} to={p.to} className="lg-related-card">
                    <Icon name={p.icon} size={18} />
                    <span>{p.label}</span>
                    <Icon name="chevron" size={16} className="lg-related-go" />
                  </Link>
                ))}
              </div>
            </nav>
          </article>
        </div>
      </div>

      <SiteFooter />
    </div>
  );
}

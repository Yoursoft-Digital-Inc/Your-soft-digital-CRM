import { useEffect, useState, type ReactNode } from 'react';
import { CalendarDays, ChevronDown, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import StaticLandingPage from '@/pages/StaticLandingPage';
import './public-legal.css';

type LegalSection = { id: string; title: string; content: ReactNode };
type Props = {
  title: string;
  description: string;
  updatedLabel: string;
  sections: LegalSection[];
  introduction?: ReactNode;
  privacy?: boolean;
};

export function PublicLegalPage(props: Props) {
  return <StaticLandingPage fileName="index.html" legalTitle={props.title}>
    <LegalContent {...props} />
  </StaticLandingPage>;
}

function LegalContent({ title, description, updatedLabel, sections, introduction, privacy }: Props) {
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 820px)').matches);
  const [open, setOpen] = useState(sections[0].id);
  const [navOpen, setNavOpen] = useState(false);
  const [active, setActive] = useState(sections[0].id);

  useEffect(() => {
    const query = window.matchMedia('(max-width: 820px)');
    const update = () => setMobile(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (mobile) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const headerBottom = document.querySelector('.navbar-container')?.getBoundingClientRect().bottom || 0;
      const readingLine = Math.max(96, headerBottom + 24);
      let current = sections[0].id;
      for (const section of sections) {
        const element = document.getElementById(section.id);
        // Scroll positions are rounded by the browser; section bounds can retain fractions.
        if (element && element.getBoundingClientRect().top <= readingLine + 1) current = section.id;
      }
      setActive(current);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    schedule();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [mobile, sections]);

  const goTo = (id: string) => {
    setOpen(id);
    setActive(id);
    setNavOpen(false);
    requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }));
  };

  useEffect(() => {
    const openHash = () => {
      const id = window.location.hash.slice(1);
      if (sections.some(section => section.id === id)) goTo(id);
    };
    openHash();
    window.addEventListener('hashchange', openHash);
    return () => window.removeEventListener('hashchange', openHash);
  }, [sections]);

  return <main className="public-legal" onClick={event => {
    const href = event.target instanceof Element ? event.target.closest('a')?.getAttribute('href') : null;
    if (href?.startsWith('#') && sections.some(section => section.id === href.slice(1))) {
      event.preventDefault();
      event.stopPropagation();
      goTo(href.slice(1));
    }
  }}>
    <div className="public-legal-container">
      <section className="public-legal-hero" aria-labelledby="legal-title">
        <div className="public-legal-copy">
          <nav aria-label="Breadcrumb" className="public-legal-breadcrumb">
            <ol><li><Link to="/">Home</Link></li><li><ChevronRight aria-hidden="true" /><span>Company</span></li><li aria-current="page"><ChevronRight aria-hidden="true" /><span>{title}</span></li></ol>
          </nav>
          <span className="public-legal-badge">Legal</span>
          <h1 id="legal-title">{privacy ? <>Privacy <span>Policy</span></> : <>Terms of <span>Service</span></>}</h1>
          <p>{description}</p>
          <div className="public-legal-date"><CalendarDays aria-hidden="true" size={20} />{updatedLabel}</div>
        </div>
        <div className={`public-legal-visual ${privacy ? '' : 'public-legal-visual--terms'}`} aria-hidden="true">
          {!privacy && <div className="public-legal-document"><span /><i /><i /><i /><i /><i /><span /></div>}
          <img src={privacy ? '/landing/shieldprivacylock.svg' : '/landing/shieldterms.svg'} alt="" />
        </div>
      </section>
      <div className="public-legal-grid">
        <aside className="public-legal-sidebar">
          {mobile && <button type="button" className="public-legal-nav-toggle" aria-expanded={navOpen} aria-controls="legal-navigation" onClick={() => setNavOpen(!navOpen)}>{privacy ? 'Privacy' : 'Terms'} navigation<ChevronDown size={18} /></button>}
          <nav id="legal-navigation" aria-label="Legal section navigation" hidden={mobile && !navOpen}>
            {sections.map((section, index) => <a key={section.id} href={`#${section.id}`} aria-current={active === section.id ? 'location' : undefined} onClick={event => { event.preventDefault(); event.stopPropagation(); goTo(section.id); }}>
              <span>{index + 1}.</span>{section.title.replace(/^\d+\.\s*/, '')}
            </a>)}
          </nav>
          <div className="public-legal-support"><img src="/landing/headphoneblue.svg" alt="" /><strong>Questions about {privacy ? 'privacy' : 'these terms'}?</strong><p>We're here to help.</p><Link to="/contact">Contact us</Link></div>
        </aside>
        <article className="public-legal-content">
          {introduction && <div className="public-legal-introduction">{introduction}</div>}
          {sections.map(section => <section key={section.id} id={section.id} className="public-legal-section" data-active={active === section.id} aria-labelledby={`${section.id}-heading`}>
            <h2 id={`${section.id}-heading`}>{mobile ? <button type="button" aria-expanded={open === section.id} aria-controls={`${section.id}-content`} onClick={() => { setOpen(open === section.id ? '' : section.id); setActive(section.id); }}>{section.title}<ChevronDown size={18} aria-hidden="true" /></button> : section.title}</h2>
            <div id={`${section.id}-content`} className="public-legal-section-content" hidden={mobile && open !== section.id}>{section.content}</div>
          </section>)}
        </article>
      </div>
    </div>
  </main>;
}

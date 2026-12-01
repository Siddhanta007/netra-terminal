import type { CSSProperties, ReactNode } from 'react';
import { PageGraphics } from '../UI/PageGraphics';
import Footer from './Footer';
import './tool-page.css';

export function ToolPageIntro({ label, title, children, onOpen, buttonLabel = 'Open Terminal' }: {
  label: string;
  title: ReactNode;
  children: ReactNode;
  onOpen: () => void;
  buttonLabel?: string;
}) {
  return <section className="tool-page-intro">
    <div><span className="tool-page-label">{label}</span><h2>{title}</h2></div>
    <div className="tool-page-intro-copy">{children}<button type="button" className="tool-page-primary" onClick={onOpen}>{buttonLabel}<span aria-hidden="true">↗</span></button></div>
  </section>;
}

export default function ToolPageShell({ title, description, accent, background = '#f2f3f1', graphic, className = '', onBack, children }: {
  title: string;
  description: string;
  accent: string;
  background?: string;
  graphic: 'profile' | 'model-trishul';
  className?: string;
  onBack: () => void;
  children: ReactNode;
}) {
  return <div className={`tool-page ${className}`} style={{ '--tool-accent': accent, '--platform-accent': accent, '--tool-background': background } as CSSProperties}>
    <PageGraphics variant={graphic} accent={accent} opacity={0.72} />
    <main className="tool-page-inner">
      <button type="button" className="tool-page-back" onClick={onBack}><span aria-hidden="true">‹</span> Back</button>
      <header className="tool-page-heading"><h1>{title}</h1><p>{description}</p></header>
      <div className="tool-page-content">{children}</div>
    </main>
    <Footer accentColor={accent} />
  </div>;
}

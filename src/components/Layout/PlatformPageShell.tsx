import type { CSSProperties, ReactNode } from 'react';
import { PageGraphics } from '../UI/PageGraphics';
import Footer from './Footer';

type GraphicVariant = 'portfolio' | 'profile';

interface PlatformPageShellProps {
  variant: GraphicVariant;
  accent: string;
  eyebrow: string;
  title: string;
  description: string;
  meta?: ReactNode;
  children: ReactNode;
}

export default function PlatformPageShell({
  variant,
  accent,
  eyebrow,
  title,
  description,
  meta,
  children,
}: PlatformPageShellProps) {
  return (
    <div className={`platform-page platform-page-${variant}`} style={{ '--platform-accent': accent } as CSSProperties}>
      <PageGraphics variant={variant} opacity={0.96} />
      <main className="platform-page-inner">
        <header className="platform-page-hero">
          <div className="platform-page-heading">
            <span className="platform-page-eyebrow">{eyebrow}</span>
            <h1>{title}</h1>
          </div>
          <div className="platform-page-intro">
            <p>{description}</p>
            {meta && <div className="platform-page-meta">{meta}</div>}
          </div>
        </header>
        <div className="platform-page-content">{children}</div>
      </main>
      <Footer accentColor={accent} />
    </div>
  );
}


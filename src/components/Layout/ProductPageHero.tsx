import type { ReactNode } from 'react';
import './product-landing.css';

interface Props {
  name: string;
  description: string;
  image: string;
  eyebrow: string;
  heading: ReactNode;
  body: string;
  onBack: () => void;
  action: ReactNode;
  footer?: ReactNode;
}

export default function ProductPageHero({ name, description, image, eyebrow, heading, body, onBack, action, footer }: Props) {
  return <>
    <header className="product-masthead">
      <button className="product-back" type="button" onClick={onBack}><span aria-hidden="true">‹</span> Back</button><h1>{name}</h1>
      <p>{description}</p>
    </header>
    <section className="product-hero" aria-label={`${name} overview`}>
      <div className="product-hero-image"><img src={image} alt="" loading="eager" /></div>
      <div className="product-hero-copy"><span className="product-eyebrow">{eyebrow}</span><h2>{heading}</h2><p>{body}</p>{action && <div className="product-hero-action">{action}</div>}{footer && <div className="product-hero-footer">{footer}</div>}</div>
    </section>
  </>;
}

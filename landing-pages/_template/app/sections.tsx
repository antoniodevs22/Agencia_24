// Renderer genérico das seções da LP (ADR-0013). Mapeia cada seção do content-spec para HTML
// usando as CSS custom properties do theme.css. Genérico: cobre as 17 seções resolvendo
// headline/corpo/listas — variações finas de layout ficam para iterações futuras.
import { text, list } from '../lib/content';
import type { SpecSection } from '../lib/content';

function Heading({ children }: { children: string }) {
  if (!children) return null;
  return <h2 className="section-heading">{children}</h2>;
}

function List({ items }: { items: string[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="section-list">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}

export function SectionBlock({ section }: { section: SpecSection }) {
  const t = section.text;
  const headline = text(t['headline'] ?? t['companyName']);
  const body = text(t['body'] ?? t['subheadline']);
  const cta = text(t['ctaLabel'] ?? t['submitLabel']);

  // Junta todos os campos de lista da seção numa lista achatada (benefits.items, faq.questions…).
  const listItems = Object.entries(t)
    .filter(([, ref]) => Array.isArray(ref))
    .flatMap(([, ref]) => list(ref));

  return (
    <section className={`lp-section lp-${section.type}`}>
      <div className="lp-container">
        <Heading>{headline}</Heading>
        {body && <p className="section-body">{body}</p>}
        <List items={listItems} />
        {cta && (
          <a className="lp-cta" href="#offer">
            {cta}
          </a>
        )}
      </div>
    </section>
  );
}

import { orderedSections } from '../lib/content';
import { SectionBlock } from './sections';

export default function LandingPage() {
  const sections = orderedSections();
  return (
    <main>
      {sections.map((section) => (
        <SectionBlock key={`${section.type}-${section.position}`} section={section} />
      ))}
    </main>
  );
}

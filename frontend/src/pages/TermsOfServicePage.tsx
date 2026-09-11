import { PublicLegalPage } from "@/components/public-v2/PublicLegalPage";
import { trustPages } from "@/data/trustContent";

const content = trustPages["terms-of-service"];
const sections = content.sections.map((section, index) => ({
  id: section.title.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
  title: `${index + 1}. ${section.title}`,
  content: <><p>{section.body}</p>{section.bullets?.length ? <ul>{section.bullets.map(bullet => <li key={bullet}>{bullet}</li>)}</ul> : null}</>,
}));

export default function TermsOfServicePage() {
  return <PublicLegalPage
    title={content.title}
    description={content.description}
    updatedLabel={content.updatedLabel}
    sections={sections}
    introduction={<><p>{content.summary}</p><ul>{content.highlights.map(highlight => <li key={highlight}>{highlight}</li>)}</ul></>}
  />;
}

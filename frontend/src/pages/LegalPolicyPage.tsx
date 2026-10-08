import { useEffect } from "react";
import StaticLandingPage from "@/pages/StaticLandingPage";
import pages from "@/data/legal-pages.json";

type Policy = keyof typeof pages;
function PolicyContent({ policy }: { policy: Policy }) {
  const page = pages[policy];
  useEffect(() => { document.title = `${page.title} | ${page.name}`; }, [page]);
  return <div dangerouslySetInnerHTML={{ __html: page.main }} />;
}
export default function LegalPolicyPage({ policy }: { policy: Policy }) {
  return <StaticLandingPage fileName="index.html"><PolicyContent policy={policy} /></StaticLandingPage>;
}

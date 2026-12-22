import SitePage from "@/demo/ui/SitePage";
import { seed } from "@/demo/data";
import { siteLabel, slug as toSlug } from "@/demo/logic";

export const generateStaticParams = () => seed.sites.map((s) => ({ slug: toSlug(s.code) }));
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const s = seed.sites.find((x) => toSlug(x.code) === slug);
  return { title: s ? siteLabel(s) : "Test Site" };
}
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  return <SitePage code={(await params).slug} />;
}

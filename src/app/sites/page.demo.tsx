import { Suspense } from "react";
import Sites, { SiteList } from "@/demo/ui/Sites";
import { Page as Wrap } from "@/demo/ui/Frame";
export const metadata = { title: "Test Sites" };
export default function Page() {
  return (
    <Suspense fallback={<Wrap title="Test Sites"><SiteList /></Wrap>}>
      <Sites />
    </Suspense>
  );
}

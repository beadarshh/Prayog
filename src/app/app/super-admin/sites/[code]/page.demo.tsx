"use client";
import { use } from "react";
import { Dash } from "@/demo/ui/Frame";
import SiteEditor from "@/demo/ui/SiteEditor";
export default function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  return (
    <Dash title="Site Data Entry" roles={["superadmin"]}>
      <SiteEditor code={code} />
    </Dash>
  );
}

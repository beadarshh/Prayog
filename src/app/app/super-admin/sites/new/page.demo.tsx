"use client";
import { Dash } from "@/demo/ui/Frame";
import { NewSite } from "@/demo/ui/SiteEditor";
export default function Page() {
  return (
    <Dash title="Add Site" roles={["superadmin"]}>
      <NewSite />
    </Dash>
  );
}

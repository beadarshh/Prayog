"use client";
import { Dash } from "@/demo/ui/Frame";
import { Settings } from "@/demo/ui/Admin";
export default function Page() {
  return (
    <Dash title="Settings" roles={["superadmin"]}>
      <Settings />
    </Dash>
  );
}

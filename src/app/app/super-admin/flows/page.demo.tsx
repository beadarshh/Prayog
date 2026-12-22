"use client";
import { Dash } from "@/demo/ui/Frame";
import { Flows } from "@/demo/ui/Admin";
export default function Page() {
  return (
    <Dash title="Approval Flows" roles={["superadmin"]}>
      <Flows />
    </Dash>
  );
}

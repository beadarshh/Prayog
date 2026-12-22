"use client";
import { Dash } from "@/demo/ui/Frame";
import { Reports } from "@/demo/ui/Admin";
export default function Page() {
  return (
    <Dash title="Reports" roles={["superadmin"]}>
      <Reports />
    </Dash>
  );
}

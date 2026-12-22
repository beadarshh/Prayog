"use client";
import { Dash } from "@/demo/ui/Frame";
import { SafetyAdmin } from "@/demo/ui/Admin";
export default function Page() {
  return (
    <Dash title="Safety and SOPs" roles={["superadmin"]}>
      <SafetyAdmin />
    </Dash>
  );
}

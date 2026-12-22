"use client";
import { Dash } from "@/demo/ui/Frame";
import { SuperDashboard } from "@/demo/ui/Admin";
export default function Page() {
  return (
    <Dash title="Super Admin Dashboard" roles={["superadmin"]}>
      <SuperDashboard />
    </Dash>
  );
}

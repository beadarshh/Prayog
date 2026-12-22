"use client";
import { Dash } from "@/demo/ui/Frame";
import { LogTable } from "@/demo/ui/Admin";
export default function Page() {
  return (
    <Dash title="Activity Log" roles={["superadmin"]}>
      <LogTable />
    </Dash>
  );
}

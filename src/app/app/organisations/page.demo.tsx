"use client";
import { Dash } from "@/demo/ui/Frame";
import { Organisations } from "@/demo/ui/Account";
export default function Page() {
  return (
    <Dash title="Organisations" roles={["admin", "superadmin"]}>
      <Organisations />
    </Dash>
  );
}

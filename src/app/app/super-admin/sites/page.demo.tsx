"use client";
import { Dash } from "@/demo/ui/Frame";
import { Sites } from "@/demo/ui/Admin";
export default function Page() {
  return (
    <Dash title="Sites" roles={["superadmin"]}>
      <Sites />
    </Dash>
  );
}

"use client";
import { Dash } from "@/demo/ui/Frame";
import { Collaborators } from "@/demo/ui/Admin";
export default function Page() {
  return (
    <Dash title="Collaborators" roles={["superadmin"]}>
      <Collaborators />
    </Dash>
  );
}

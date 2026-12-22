"use client";
import { Dash } from "@/demo/ui/Frame";
import { Users } from "@/demo/ui/Admin";
export default function Page() {
  return (
    <Dash title="Users and Roles" roles={["superadmin"]}>
      <Users />
    </Dash>
  );
}

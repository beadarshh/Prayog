"use client";
import { Dash } from "@/demo/ui/Frame";
import { Organisation } from "@/demo/ui/Account";
export default function Page() {
  return (
    <Dash title="Organisation Profile" roles={["applicant", "authority"]}>
      <Organisation />
    </Dash>
  );
}

"use client";
import { Dash } from "@/demo/ui/Frame";
import { Systems } from "@/demo/ui/Account";
export default function Page() {
  return (
    <Dash title="Systems" roles={["applicant"]}>
      <Systems />
    </Dash>
  );
}

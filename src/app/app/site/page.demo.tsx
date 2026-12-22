"use client";
import { Dash } from "@/demo/ui/Frame";
import MySites from "@/demo/ui/Authority";
export default function Page() {
  return (
    <Dash title="My Test Sites" roles={["authority"]}>
      <MySites />
    </Dash>
  );
}

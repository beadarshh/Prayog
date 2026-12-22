"use client";
import { Dash } from "@/demo/ui/Frame";
import { ItemRates } from "@/demo/ui/Admin";
export default function Page() {
  return (
    <Dash title="Items and Rates" roles={["superadmin"]}>
      <ItemRates />
    </Dash>
  );
}

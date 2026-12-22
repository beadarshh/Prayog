"use client";
import { Dash } from "@/demo/ui/Frame";
import { Suspense } from "react";
import Book from "@/demo/ui/Book";
export default function Page() {
  return (
    <Dash title="New Application" roles={["applicant"]}>
      <Suspense><Book /></Suspense>
    </Dash>
  );
}

"use client";
import { use } from "react";
import { Dash } from "@/demo/ui/Frame";
import { BookingDetail } from "@/demo/ui/Bookings";
export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <Dash title="Booking">
      <BookingDetail reference={id} />
    </Dash>
  );
}

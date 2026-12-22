"use client";
import { Dash } from "@/demo/ui/Frame";
import { BookingList } from "@/demo/ui/Bookings";
export default function Page() {
  return (
    <Dash title="Bookings">
      <BookingList />
    </Dash>
  );
}

// Central settings for the portal's name, header text and navigation.

export const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === "true";

export const site = {
  name: "Prayog",
  nameHi: "प्रयोग",
  tagline: "Booking Portal for Unmanned Systems Testing Facilities",
  browserTitle: "Prayog, Drone Federation India",
};

export type NavLink = { label: string; href: string };
export type NavItem = NavLink & { children?: NavLink[] };

export const mainNav: NavItem[] = [
  {
    label: "About",
    href: "/about",
    children: [
      { label: "About Prayog", href: "/about" },
      { label: "Booking Procedure", href: "/how-it-works" },
    ],
  },
  { label: "Test Sites", href: "/sites" },
  ...(DEMO_MODE ? [{ label: "Safety and SOPs", href: "/safety" }] : []),
  { label: "Help", href: "/help" },
];

export const authNav: NavLink[] = [
  { label: "Login", href: "/login" },
  { label: "Register", href: "/register" },
];

export const footerLinks: NavLink[] = [
  { label: "About Prayog", href: "/about" },
  { label: "Booking Procedure", href: "/how-it-works" },
  { label: "Test Sites", href: "/sites" },
  ...(DEMO_MODE ? [{ label: "Safety and SOPs", href: "/safety" }] : []),
  { label: "Help", href: "/help" },
];

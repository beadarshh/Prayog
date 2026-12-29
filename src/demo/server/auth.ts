import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

// The only way the app reaches the database and file storage: the project URL, the anon key and the user's session.
export async function authClient() {
  const store = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // A page cannot set cookies while it renders; src/proxy.demo.ts keeps the session fresh.
        }
      },
    },
  });
}

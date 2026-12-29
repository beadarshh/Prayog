import { DataProvider } from "@/demo/store";
import { loadData } from "@/demo/server/load";
import RootLayout from "./layout";

export { metadata } from "./layout";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const initial = await loadData();
  return (
    <RootLayout>
      <DataProvider {...initial}>{children}</DataProvider>
    </RootLayout>
  );
}

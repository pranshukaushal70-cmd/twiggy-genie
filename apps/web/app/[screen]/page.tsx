import { notFound } from "next/navigation";
import Workspace from "../genie/workspace";

const screens = ["restaurants", "orders", "cart", "profile", "signup", "login"] as const;
export default async function OrderingPage({ params }: { params: Promise<{ screen: string }> }) {
  const { screen } = await params;
  const view = screens.find(value => value === screen);
  if (!view) notFound();
  return <Workspace screen={view}/>;
}

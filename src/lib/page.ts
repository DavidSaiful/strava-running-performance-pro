import "server-only";
import { redirect } from "next/navigation";
import { getSessionAthleteId } from "./session";
import { loadDashboard } from "./data";

export async function requireDashboard() {
  const id = getSessionAthleteId();
  if (!id) redirect("/login");
  const d = await loadDashboard(id);
  if (!d) redirect("/login");
  return d;
}

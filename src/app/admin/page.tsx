import { redirect } from "next/navigation";

// Admins land on All Clubs.
export default function AdminHomePage() {
  redirect("/admin/clubs");
}

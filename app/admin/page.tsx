import { redirect } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import AdminPanel from "@/components/admin/AdminPanel";
import { createServerSupabase } from "@/lib/supabase-server";

export const metadata = { title: "Yönetim | Kaç Puan", robots: { index: false } };

// Yetki sunucuda kontrol edilir; verileri ayrıca RLS ve admin fonksiyonları korur
async function AdminGate() {
await connection();
  const supabase = await createServerSupabase();
  const { data: isAdmin } = await supabase.rpc("is_admin");
  if (isAdmin !== true) redirect("/");
  return <AdminPanel />;
}

export default function AdminPage() {
  return (
    <Suspense fallback={<p className="p-4">Yetki kontrol ediliyor…</p>}>
      <AdminGate />
    </Suspense>
  );
}

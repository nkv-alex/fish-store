import type { Metadata } from "next";
import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { StoreHeader } from "@/components/store-header";
import { authOptions } from "@/lib/auth";
import { getPrisma } from "@/lib/prisma";
import DeartexConnections from "./deartex-connections";

export const metadata: Metadata = {
  title: "Conexiones Deartex | Pezcado",
  description: "Administra las direcciones IP permitidas por Deartex.",
};

export const dynamic = "force-dynamic";

export default async function AdminDeartexPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user.id) redirect("/account");

  const currentUser = await getPrisma().user.findUnique({
    where: { id: session.user.id },
    select: { role: true, isActive: true },
  });
  if (!currentUser?.isActive || currentUser.role !== "ADMIN") redirect("/account");

  return (
    <>
      <StoreHeader />
      <main className="admin-page">
        <div className="admin-heading">
          <div>
            <p className="eyebrow">ADMINISTRACIÓN · DEARTEX</p>
            <h1>Conexiones.</h1>
            <p>Permite direcciones IP de confianza y administra su acceso.</p>
          </div>
          <Link className="admin-back-link" href="/admin/accounts">Volver a cuentas</Link>
        </div>
        <DeartexConnections />
      </main>
    </>
  );
}

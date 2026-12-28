import { isIP } from "node:net";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { z } from "zod";
import { authOptions } from "@/lib/auth";
import { getPrisma } from "@/lib/prisma";

const connectionSchema = z.object({
  ip: z.string().trim().min(1).max(45).refine((ip) => isIP(ip) !== 0),
  label: z.string().trim().max(80).optional(),
});

const updateSchema = z.object({
  id: z.cuid(),
  isActive: z.boolean(),
});

const deleteSchema = z.object({ id: z.cuid() });

type AdminAuthorization =
  | { ok: true }
  | { ok: false; response: NextResponse };

async function authorizeAdmin(): Promise<AdminAuthorization> {
  const session = await getServerSession(authOptions);
  if (!session?.user.id) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Inicia sesión para acceder al panel." },
        { status: 401 },
      ),
    };
  }

  const currentUser = await getPrisma().user.findUnique({
    where: { id: session.user.id },
    select: { role: true, isActive: true },
  });
  if (!currentUser?.isActive || currentUser.role !== "ADMIN") {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "No tienes permisos de administrador." },
        { status: 403 },
      ),
    };
  }
  return { ok: true };
}

async function readJson(request: Request): Promise<unknown | null> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export async function GET(): Promise<NextResponse> {
  try {
    const authorization = await authorizeAdmin();
    if (!authorization.ok) return authorization.response;

    const connections = await getPrisma().deartexConnection.findMany({
      orderBy: { createdAt: "desc" },
      select: { id: true, ip: true, label: true, isActive: true, createdAt: true },
    });
    return NextResponse.json(
      { connections },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Unable to load Deartex connections:", error);
    return NextResponse.json(
      { error: "No se pudieron cargar las conexiones de Deartex." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const authorization = await authorizeAdmin();
    if (!authorization.ok) return authorization.response;

    const body = await readJson(request);
    if (body === null) {
      return NextResponse.json({ error: "Solicitud JSON no válida." }, { status: 400 });
    }
    const parsed = connectionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Introduce una dirección IP válida y una etiqueta de hasta 80 caracteres." },
        { status: 400 },
      );
    }

    const connection = await getPrisma().deartexConnection.create({
      data: {
        ip: parsed.data.ip,
        label: parsed.data.label || null,
      },
      select: { id: true, ip: true, label: true, isActive: true, createdAt: true },
    });
    return NextResponse.json({ connection }, { status: 201 });
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "Esa dirección IP ya está registrada." },
        { status: 409 },
      );
    }
    console.error("Unable to add Deartex connection:", error);
    return NextResponse.json(
      { error: "No se pudo añadir la conexión." },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request): Promise<NextResponse> {
  try {
    const authorization = await authorizeAdmin();
    if (!authorization.ok) return authorization.response;

    const body = await readJson(request);
    if (body === null) {
      return NextResponse.json({ error: "Solicitud JSON no válida." }, { status: 400 });
    }
    const parsed = updateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Datos de conexión no válidos." }, { status: 400 });
    }

    const result = await getPrisma().deartexConnection.updateMany({
      where: { id: parsed.data.id },
      data: { isActive: parsed.data.isActive },
    });
    if (result.count === 0) {
      return NextResponse.json({ error: "La conexión no existe." }, { status: 404 });
    }
    return NextResponse.json({ updated: true });
  } catch (error) {
    console.error("Unable to update Deartex connection:", error);
    return NextResponse.json(
      { error: "No se pudo actualizar la conexión." },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request): Promise<NextResponse> {
  try {
    const authorization = await authorizeAdmin();
    if (!authorization.ok) return authorization.response;

    const body = await readJson(request);
    if (body === null) {
      return NextResponse.json({ error: "Solicitud JSON no válida." }, { status: 400 });
    }
    const parsed = deleteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Conexión no válida." }, { status: 400 });
    }

    const result = await getPrisma().deartexConnection.deleteMany({
      where: { id: parsed.data.id },
    });
    if (result.count === 0) {
      return NextResponse.json({ error: "La conexión no existe." }, { status: 404 });
    }
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("Unable to delete Deartex connection:", error);
    return NextResponse.json(
      { error: "No se pudo eliminar la conexión." },
      { status: 500 },
    );
  }
}

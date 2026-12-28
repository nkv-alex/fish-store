import { beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE, GET, PATCH, POST } from "./route";

const {
  getSession,
  findAdmin,
  findMany,
  createConnection,
  updateConnections,
  deleteConnections,
} = vi.hoisted(() => ({
  getSession: vi.fn(),
  findAdmin: vi.fn(),
  findMany: vi.fn(),
  createConnection: vi.fn(),
  updateConnections: vi.fn(),
  deleteConnections: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  getPrisma: () => ({
    user: { findUnique: findAdmin },
    deartexConnection: {
      findMany,
      create: createConnection,
      updateMany: updateConnections,
      deleteMany: deleteConnections,
    },
  }),
}));

vi.mock("@/lib/auth", () => ({ authOptions: {} }));
vi.mock("next-auth", () => ({
  getServerSession: () => getSession(),
}));

const connectionId = "cm1abcde00000000000000000";

describe("Deartex connection administration API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getSession.mockResolvedValue({ user: { id: "admin-1" } });
    findAdmin.mockResolvedValue({ role: "ADMIN", isActive: true });
    findMany.mockResolvedValue([]);
    createConnection.mockResolvedValue({
      id: connectionId,
      ip: "203.0.113.8",
      label: "Office",
      isActive: true,
      createdAt: new Date("2026-12-28T00:00:00Z"),
    });
    updateConnections.mockResolvedValue({ count: 1 });
    deleteConnections.mockResolvedValue({ count: 1 });
  });

  it("denies listing to non-admin accounts", async () => {
    findAdmin.mockResolvedValue({ role: "USER", isActive: true });

    const response = await GET();

    expect(response.status).toBe(403);
    expect(findMany).not.toHaveBeenCalled();
  });

  it("rejects malformed IPs without writing to the database", async () => {
    const response = await POST(
      new Request("http://localhost/api/admin/deartex-connections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ip: "not-an-ip", label: "Office" }),
      }),
    );

    expect(response.status).toBe(400);
    expect(createConnection).not.toHaveBeenCalled();
  });

  it("creates an active allowlisted IP", async () => {
    const response = await POST(
      new Request("http://localhost/api/admin/deartex-connections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ip: " 203.0.113.8 ", label: " Office " }),
      }),
    );

    expect(response.status).toBe(201);
    expect(createConnection).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { ip: "203.0.113.8", label: "Office" },
      }),
    );
  });

  it("can deactivate and delete a connection", async () => {
    const patchResponse = await PATCH(
      new Request("http://localhost/api/admin/deartex-connections", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: connectionId, isActive: false }),
      }),
    );
    const deleteResponse = await DELETE(
      new Request("http://localhost/api/admin/deartex-connections", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: connectionId }),
      }),
    );

    expect(patchResponse.status).toBe(200);
    expect(updateConnections).toHaveBeenCalledWith({
      where: { id: connectionId },
      data: { isActive: false },
    });
    expect(deleteResponse.status).toBe(200);
    expect(deleteConnections).toHaveBeenCalledWith({
      where: { id: connectionId },
    });
  });
});

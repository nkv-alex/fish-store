"use client";

import { useEffect, useState, type FormEvent } from "react";

type ConnectionRow = {
  id: string;
  ip: string;
  label: string | null;
  isActive: boolean;
  createdAt: string;
};

type ErrorResponse = { error?: string };

export default function DeartexConnections() {
  const [ip, setIp] = useState("");
  const [label, setLabel] = useState("");
  const [connections, setConnections] = useState<ConnectionRow[]>([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [pendingId, setPendingId] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");

    void (async () => {
      try {
        const response = await fetch("/api/admin/deartex-connections", {
          signal: controller.signal,
          cache: "no-store",
        });
        const result = (await response.json()) as {
          connections?: ConnectionRow[];
        } & ErrorResponse;
        if (!response.ok) {
          throw new Error(result.error ?? "No se pudieron cargar las conexiones.");
        }
        setConnections(result.connections ?? []);
      } catch (requestError) {
        if (controller.signal.aborted) return;
        setError(
          requestError instanceof Error
            ? requestError.message
            : "No se pudieron cargar las conexiones.",
        );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();

    return () => controller.abort();
  }, [refreshKey]);

  async function addConnection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const response = await fetch("/api/admin/deartex-connections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ip, label }),
      });
      const result = (await response.json()) as ErrorResponse;
      if (!response.ok) {
        throw new Error(result.error ?? "No se pudo añadir la conexión.");
      }
      setIp("");
      setLabel("");
      setSuccess("Conexión añadida y permitida.");
      setRefreshKey((current) => current + 1);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "No se pudo añadir la conexión.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function updateConnection(
    connection: ConnectionRow,
    action: "toggle" | "delete",
  ) {
    setPendingId(connection.id);
    setError("");
    setSuccess("");
    try {
      const response = await fetch("/api/admin/deartex-connections", {
        method: action === "delete" ? "DELETE" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          action === "delete"
            ? { id: connection.id }
            : { id: connection.id, isActive: !connection.isActive },
        ),
      });
      const result = (await response.json()) as ErrorResponse;
      if (!response.ok) {
        throw new Error(result.error ?? "No se pudo actualizar la conexión.");
      }
      setSuccess(
        action === "delete"
          ? "Conexión eliminada."
          : connection.isActive
            ? "Conexión desactivada."
            : "Conexión activada.",
      );
      setRefreshKey((current) => current + 1);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "No se pudo actualizar la conexión.",
      );
    } finally {
      setPendingId("");
    }
  }

  return (
    <section className="admin-account-panel" aria-label="Gestión de conexiones Deartex">
      <form className="admin-search deartex-connection-form" onSubmit={addConnection}>
        <label htmlFor="deartex-ip">Añadir una IP de confianza</label>
        <div>
          <input
            id="deartex-ip"
            type="text"
            inputMode="text"
            autoComplete="off"
            maxLength={45}
            required
            value={ip}
            onChange={(event) => setIp(event.currentTarget.value)}
            placeholder="203.0.113.10 o 2001:db8::1"
          />
          <input
            aria-label="Etiqueta opcional"
            type="text"
            maxLength={80}
            value={label}
            onChange={(event) => setLabel(event.currentTarget.value)}
            placeholder="Etiqueta (opcional)"
          />
          <button type="submit" disabled={saving}>
            {saving ? "Guardando…" : "Permitir IP"}
          </button>
        </div>
      </form>

      <div className="admin-account-summary" aria-live="polite">
        {loading ? "Cargando conexiones…" : `${connections.length} conexiones`}
      </div>
      {error && <p className="account-error" role="alert">{error}</p>}
      {success && <p className="account-success" role="status">{success}</p>}

      <div className="admin-table-scroll">
        <table className="admin-account-table">
          <thead>
            <tr>
              <th scope="col">Dirección IP</th>
              <th scope="col">Etiqueta</th>
              <th scope="col">Añadida</th>
              <th scope="col">Acceso</th>
              <th scope="col">Gestión</th>
            </tr>
          </thead>
          <tbody>
            {connections.map((connection) => {
              const isPending = pendingId === connection.id;
              return (
                <tr key={connection.id}>
                  <td>{connection.ip}</td>
                  <td>{connection.label || "—"}</td>
                  <td>
                    {new Intl.DateTimeFormat("es", { dateStyle: "medium" }).format(
                      new Date(connection.createdAt),
                    )}
                  </td>
                  <td>
                    <button
                      className={`admin-status-button${connection.isActive ? " active" : ""}`}
                      type="button"
                      disabled={isPending}
                      onClick={() => void updateConnection(connection, "toggle")}
                    >
                      {isPending
                        ? "Guardando…"
                        : connection.isActive
                          ? "Permitida · Desactivar"
                          : "Desactivada · Activar"}
                    </button>
                  </td>
                  <td>
                    <button
                      className="admin-status-button"
                      type="button"
                      disabled={isPending}
                      onClick={() => void updateConnection(connection, "delete")}
                    >
                      Eliminar
                    </button>
                  </td>
                </tr>
              );
            })}
            {!loading && connections.length === 0 && (
              <tr>
                <td className="admin-empty" colSpan={5}>
                  Todavía no hay direcciones IP permitidas.
                </td>
              </tr>
            )}
            {loading && connections.length === 0 && (
              <tr>
                <td className="admin-empty" colSpan={5}>Cargando conexiones…</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

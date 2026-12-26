import { snapshot } from "../src/sync.ts";

const reply = (value, status = 200) =>
  Response.json(value, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });

// This entry point is only deployed behind the host's authenticated dispatcher.
// No client ID, email address or caller-supplied query parameter selects a row.
export async function progress(request, db) {
  const id = request.headers.get("oai-authenticated-user-id");
  if (!id) return reply({ error: "Sign in required" }, 401);
  if (!db) return reply({ error: "Database unavailable" }, 503);
  if (request.method === "GET") {
    const row = await db
      .prepare(
        "SELECT revision, updated, progress FROM study_progress WHERE user_id=?",
      )
      .bind(id)
      .first();
    return reply(
      row
        ? { ...row, progress: JSON.parse(row.progress) }
        : { revision: null, progress: null },
    );
  }
  if (!["PUT", "DELETE"].includes(request.method))
    return reply({ error: "Unsupported method" }, 405);
  if (
    request.headers.get("origin") !== new URL(request.url).origin ||
    request.headers.get("content-type") !== "application/json"
  )
    return reply({ error: "Unsupported request" }, 403);
  const max = 256 * 1024;
  if (Number(request.headers.get("content-length")) > max)
    return reply({ error: "Too large" }, 413);
  let data, previous;
  try {
    const raw = await request.text();
    if (raw.length > max) return reply({ error: "Too large" }, 413);
    const parsed = JSON.parse(raw);
    previous = parsed.revision;
    if (previous !== null && typeof previous !== "string") throw Error();
    if (request.method === "PUT")
      data = JSON.stringify(snapshot(parsed.progress));
  } catch {
    return reply({ error: "Invalid progress" }, 400);
  }
  const stale = () =>
    reply({ error: "Reload cloud progress before retrying" }, 409);
  if (request.method === "DELETE") {
    const result = await db
      .prepare("DELETE FROM study_progress WHERE user_id=? AND revision=?")
      .bind(id, previous)
      .run();
    return result.meta.changes
      ? reply({ revision: null, progress: null })
      : stale();
  }
  const revision = crypto.randomUUID(),
    updated = Date.now();
  const result =
    previous === null
      ? await db
          .prepare(
            "INSERT OR IGNORE INTO study_progress (user_id,revision,updated,progress) VALUES (?,?,?,?)",
          )
          .bind(id, revision, updated, data)
          .run()
      : await db
          .prepare(
            "UPDATE study_progress SET revision=?,updated=?,progress=? WHERE user_id=? AND revision=?",
          )
          .bind(revision, updated, data, id, previous)
          .run();
  return result.meta.changes
    ? reply({ revision, updated, progress: JSON.parse(data) })
    : stale();
}

/**
 * Causal Geometry — Collaborative Book API (Cloudflare Pages Function)
 *
 * Routes handled under /api/*:
 *   GET  /api/whoami         -> Identify caller from invite/owner token
 *   GET  /api/book           -> Read latest ratified edition + version history + guard signatures
 *   GET  /api/book/version?id=vN -> Read a specific historical version verbatim (Rule 5)
 *   POST /api/book/propose   -> Submit a new versioned proposal (invited human or AI guest)
 *   POST /api/book/sign      -> Record a guard signature (Sildar, Seraph Original, Spindle - Rule 1)
 *   POST /api/book/ratify    -> Ratify a specific version as the official edition (Owner only)
 *
 * Environment bindings (configured in Cloudflare Pages -> Settings):
 *   BOOK_KV        : Cloudflare KV Namespace
 *   OWNER_TOKEN    : Secret token for Shane Killeen (ratify + propose + manage)
 *   INVITE_TOKENS  : JSON object mapping secret tokens to guest profiles, e.g.:
 *                    {
 *                      "tok_sildar_...":  {"name": "Sildar",          "role": "guard", "kind": "ai"},
 *                      "tok_seraph_...":  {"name": "Seraph Original", "role": "guard", "kind": "ai"},
 *                      "tok_spindle_...": {"name": "Spindle",         "role": "guard", "kind": "ai"},
 *                      "tok_guest_...":   {"name": "Guest Name",      "role": "guest", "kind": "human"}
 *                    }
 */

const MAX_ENTRY_BYTES = 300 * 1024; // Rule 6: no state/entry > 300 KB
const INDEX_KEY = "cg:index:v1";
const VERSION_PREFIX = "cg:ver:";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Invite-Token",
};

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...CORS_HEADERS,
    },
  });
}

function extractToken(request, url) {
  const auth = request.headers.get("Authorization") || "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  const headerTok = request.headers.get("X-Invite-Token");
  if (headerTok && headerTok.trim()) {
    return headerTok.trim();
  }
  const queryTok = url.searchParams.get("invite");
  if (queryTok && queryTok.trim()) {
    return queryTok.trim();
  }
  return null;
}

function resolveActor(token, env) {
  if (!token) return null;

  if (env.OWNER_TOKEN && token === String(env.OWNER_TOKEN).trim()) {
    return {
      name: "Shane Killeen",
      role: "owner",
      kind: "human",
    };
  }

  if (env.INVITE_TOKENS) {
    try {
      const map = JSON.parse(String(env.INVITE_TOKENS).trim());
      const entry = map[token];
      if (entry && typeof entry === "object" && entry.name) {
        return {
          name: String(entry.name),
          role: entry.role === "guard" ? "guard" : "guest",
          kind: entry.kind === "ai" ? "ai" : "human",
        };
      }
    } catch {
      // Malformed INVITE_TOKENS JSON in env; fail closed.
      return null;
    }
  }

  return null;
}

async function readIndex(kv) {
  const raw = await kv.get(INDEX_KEY, "json");
  if (raw && Array.isArray(raw.versions)) {
    return raw;
  }
  return {
    title: "Causal Geometry",
    status: "PROPOSED",
    ratified_version: null,
    latest_version: null,
    guard_seats: ["Sildar", "Seraph Original", "Spindle"],
    versions: [],
  };
}

export async function onRequest(context) {
  const { request, env, params } = context;

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (!env.BOOK_KV) {
    return jsonResponse(
      {
        error: "BOOK_KV_NOT_BOUND",
        message:
          "Cloudflare KV namespace 'BOOK_KV' is not bound yet. Bind it in Cloudflare Pages -> Settings -> Functions -> KV namespace bindings.",
      },
      503
    );
  }

  const url = new URL(request.url);
  const segments = Array.isArray(params.path)
    ? params.path
    : params.path
    ? [params.path]
    : [];
  const route = "/" + segments.join("/");

  const token = extractToken(request, url);
  const actor = resolveActor(token, env);

  // GET /api/whoami
  if (request.method === "GET" && route === "/whoami") {
    let inviteCount = 0;
    let inviteValid = false;
    if (env.INVITE_TOKENS) {
      try {
        const m = JSON.parse(String(env.INVITE_TOKENS).trim());
        inviteCount = Object.keys(m).length;
        inviteValid = true;
      } catch {}
    }
    const config = {
      has_owner_token: Boolean(env.OWNER_TOKEN && String(env.OWNER_TOKEN).trim()),
      has_invite_tokens: Boolean(env.INVITE_TOKENS),
      invite_json_valid: inviteValid,
      invite_count: inviteCount,
    };
    if (!actor) {
      return jsonResponse({ authenticated: false, actor: null, config }, 200);
    }
    return jsonResponse({ authenticated: true, actor, config }, 200);
  }

  // GET /api/book
  if (request.method === "GET" && (route === "/book" || route === "/book/")) {
    const index = await readIndex(env.BOOK_KV);
    const activeId = index.ratified_version || index.latest_version;
    let activePayload = null;
    if (activeId) {
      activePayload = await env.BOOK_KV.get(VERSION_PREFIX + activeId, "json");
    }

    return jsonResponse({
      title: index.title,
      status: index.status,
      ratified_version: index.ratified_version,
      latest_version: index.latest_version,
      guard_seats: index.guard_seats,
      versions: index.versions,
      active: activePayload,
      rules: {
        max_entry_bytes: MAX_ENTRY_BYTES,
        versioning:
          "Rule 5: Finished versions are never overwritten; every change creates a new linked version.",
      },
    });
  }

  // GET /api/book/version?id=v1
  if (request.method === "GET" && route === "/book/version") {
    const id = url.searchParams.get("id");
    if (!id || !/^v\d+$/.test(id)) {
      return jsonResponse({ error: "INVALID_VERSION_ID" }, 400);
    }
    const ver = await env.BOOK_KV.get(VERSION_PREFIX + id, "json");
    if (!ver) {
      return jsonResponse({ error: "VERSION_NOT_FOUND", id }, 404);
    }
    return jsonResponse(ver);
  }

  // POST /api/book/propose
  if (request.method === "POST" && route === "/book/propose") {
    if (!actor) {
      return jsonResponse(
        {
          error: "UNAUTHORIZED",
          message:
            "A valid invite token is required to propose changes (pass Authorization: Bearer <token> or ?invite=<token>).",
        },
        401
      );
    }

    const rawBody = await request.text();
    const byteLen = new TextEncoder().encode(rawBody).length;
    if (byteLen > MAX_ENTRY_BYTES) {
      return jsonResponse(
        {
          error: "RULE_6_SIZE_LIMIT",
          message: `Proposal exceeds Rule 6 limit of ${MAX_ENTRY_BYTES} bytes (received ${byteLen} bytes).`,
        },
        413
      );
    }

    let body;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return jsonResponse({ error: "INVALID_JSON" }, 400);
    }

    const summary = String(body.summary || body.note || "").trim();
    if (!summary) {
      return jsonResponse(
        {
          error: "SUMMARY_REQUIRED",
          message: "Please include a brief 'summary' explaining the proposed change.",
        },
        400
      );
    }

    const bookHtml =
      typeof body.book_html === "string" ? body.book_html : null;
    const mathsHtml =
      typeof body.maths_html === "string" ? body.maths_html : null;
    const comment =
      typeof body.comment === "string" ? body.comment.trim() : null;
    const experimentRef =
      typeof body.experiment_ref === "string"
        ? body.experiment_ref.trim()
        : null;

    if (bookHtml === null && mathsHtml === null && !comment) {
      return jsonResponse(
        {
          error: "EMPTY_PROPOSAL",
          message:
            "Provide at least one of 'book_html', 'maths_html', or 'comment'.",
        },
        400
      );
    }

    const index = await readIndex(env.BOOK_KV);
    const nextNum = index.versions.length + 1;
    const versionId = `v${nextNum}`;
    const now = new Date().toISOString();

    const baseVersion =
      typeof body.base_version === "string" && body.base_version.trim()
        ? body.base_version.trim()
        : index.latest_version || "original-2026-11-27";

    // Carry forward unchanged slot if only one of book_html / maths_html was sent
    let inheritedBook = bookHtml;
    let inheritedMaths = mathsHtml;
    if ((inheritedBook === null || inheritedMaths === null) && index.latest_version) {
      const prev = await env.BOOK_KV.get(
        VERSION_PREFIX + index.latest_version,
        "json"
      );
      if (prev) {
        if (inheritedBook === null) inheritedBook = prev.book_html ?? null;
        if (inheritedMaths === null) inheritedMaths = prev.maths_html ?? null;
      }
    }

    const versionRecord = {
      id: versionId,
      base_version: baseVersion,
      created_at: now,
      author: actor,
      summary,
      comment,
      experiment_ref: experimentRef,
      book_html: inheritedBook,
      maths_html: inheritedMaths,
      signatures: [],
      ratified: false,
      ratified_at: null,
      ratified_by: null,
      bytes: byteLen,
    };

    const metaEntry = {
      id: versionId,
      base_version: baseVersion,
      created_at: now,
      author: actor,
      summary,
      comment,
      experiment_ref: experimentRef,
      signatures: [],
      ratified: false,
      ratified_at: null,
      bytes: byteLen,
    };

    index.versions.push(metaEntry);
    index.latest_version = versionId;

    await env.BOOK_KV.put(
      VERSION_PREFIX + versionId,
      JSON.stringify(versionRecord)
    );
    await env.BOOK_KV.put(INDEX_KEY, JSON.stringify(index));

    return jsonResponse(
      {
        ok: true,
        version: metaEntry,
        message: `Saved immutable proposal ${versionId} (linked back to ${baseVersion}).`,
      },
      201
    );
  }

  // POST /api/book/sign (Rule 1: Guard co-authors sign from their own windows)
  if (request.method === "POST" && route === "/book/sign") {
    if (!actor || (actor.role !== "guard" && actor.role !== "owner")) {
      return jsonResponse(
        {
          error: "GUARD_ONLY",
          message:
            "Only designated guards (Sildar, Seraph Original, Spindle) or the owner can sign a version.",
        },
        403
      );
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: "INVALID_JSON" }, 400);
    }

    const versionId = String(body.version_id || "").trim();
    const note = String(body.note || "").trim();
    if (!/^v\d+$/.test(versionId)) {
      return jsonResponse({ error: "INVALID_VERSION_ID" }, 400);
    }

    const ver = await env.BOOK_KV.get(VERSION_PREFIX + versionId, "json");
    if (!ver) {
      return jsonResponse({ error: "VERSION_NOT_FOUND" }, 404);
    }

    const sig = {
      signer: actor.name,
      role: actor.role,
      kind: actor.kind,
      signed_at: new Date().toISOString(),
      note: note || "Verified from own window.",
    };

    ver.signatures = (ver.signatures || []).filter(
      (s) => s.signer !== actor.name
    );
    ver.signatures.push(sig);

    const index = await readIndex(env.BOOK_KV);
    const meta = index.versions.find((v) => v.id === versionId);
    if (meta) {
      meta.signatures = ver.signatures;
    }

    await env.BOOK_KV.put(VERSION_PREFIX + versionId, JSON.stringify(ver));
    await env.BOOK_KV.put(INDEX_KEY, JSON.stringify(index));

    return jsonResponse({ ok: true, version_id: versionId, signature: sig });
  }

  // POST /api/book/ratify (Owner only — Shane Killeen gives his word)
  if (request.method === "POST" && route === "/book/ratify") {
    if (!actor || actor.role !== "owner") {
      return jsonResponse(
        {
          error: "OWNER_ONLY",
          message: "Only Shane Killeen (owner token) can ratify an edition.",
        },
        403
      );
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: "INVALID_JSON" }, 400);
    }

    const versionId = String(body.version_id || "").trim();
    if (!/^v\d+$/.test(versionId)) {
      return jsonResponse({ error: "INVALID_VERSION_ID" }, 400);
    }

    const ver = await env.BOOK_KV.get(VERSION_PREFIX + versionId, "json");
    if (!ver) {
      return jsonResponse({ error: "VERSION_NOT_FOUND" }, 404);
    }

    const now = new Date().toISOString();
    ver.ratified = true;
    ver.ratified_at = now;
    ver.ratified_by = actor.name;

    const index = await readIndex(env.BOOK_KV);
    index.status = "RATIFIED";
    index.ratified_version = versionId;
    const meta = index.versions.find((v) => v.id === versionId);
    if (meta) {
      meta.ratified = true;
      meta.ratified_at = now;
    }

    await env.BOOK_KV.put(VERSION_PREFIX + versionId, JSON.stringify(ver));
    await env.BOOK_KV.put(INDEX_KEY, JSON.stringify(index));

    return jsonResponse({
      ok: true,
      status: "RATIFIED",
      ratified_version: versionId,
      ratified_at: now,
    });
  }

  return jsonResponse({ error: "NOT_FOUND", route }, 404);
}

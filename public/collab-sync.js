/**
 * Causal Geometry — Non-invasive Collaborative Sync Layer
 *
 * Drops into Causal Geometry Book.html without changing its typography,
 * crossing plate, KaTeX maths, or paper tints.
 *
 * - Reads ?invite=<token> once, stores it in sessionStorage, and cleans the URL bar.
 * - Syncs with the book's existing localStorage keys:
 *     cg-book-2026-11-28-02
 *     cg-maths-2026-11-28-02
 * - Adds a subtle corner dock for Version History, Guard Signatures (Rule 1),
 *   Propose Version (Rule 5), Ratify (Owner), and AI Guest API instructions.
 */
(function () {
  "use strict";

  const BOOK_KEY = "cg-book-2026-11-28-02";
  const MATHS_KEY = "cg-maths-2026-11-28-02";
  const TOKEN_KEY = "cg-invite-token";

  // Capture ?invite= from URL and strip it from address bar
  const url = new URL(window.location.href);
  const inviteParam = url.searchParams.get("invite");
  if (inviteParam) {
    sessionStorage.setItem(TOKEN_KEY, inviteParam.trim());
    url.searchParams.delete("invite");
    window.history.replaceState({}, "", url.toString());
  }

  let token = sessionStorage.getItem(TOKEN_KEY) || "";
  let actor = null;
  let bookState = null;
  let viewingVersionId = null;

  function authHeaders() {
    const h = { "Content-Type": "application/json" };
    if (token) h["Authorization"] = "Bearer " + token;
    return h;
  }

  async function apiGet(path) {
    const res = await fetch(path, { headers: authHeaders() });
    if (!res.ok) throw new Error("HTTP " + res.status);
    return res.json();
  }

  async function apiPost(path, payload) {
    const res = await fetch(path, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || data.error || "HTTP " + res.status);
    }
    return data;
  }

  function injectStyles() {
    const style = document.createElement("style");
    style.textContent = `
      .cg-dock {
        position: fixed;
        right: 16px;
        bottom: 16px;
        z-index: 9999;
        display: flex;
        gap: 8px;
        align-items: center;
        font-family: 'Manrope', system-ui, -apple-system, sans-serif;
        font-size: 12.5px;
      }
      .cg-pill {
        background: rgba(24, 28, 36, 0.90);
        color: #f3f0e8;
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: 999px;
        padding: 8px 14px;
        cursor: pointer;
        backdrop-filter: blur(8px);
        box-shadow: 0 6px 20px rgba(0, 0, 0, 0.22);
        transition: transform 0.15s ease, background 0.15s ease;
      }
      .cg-pill:hover { transform: translateY(-1px); background: rgba(34, 40, 52, 0.96); }
      .cg-pill.cg-accent { background: #1f5c4a; border-color: rgba(120, 230, 190, 0.35); }
      .cg-pill.cg-owner { background: #7a4b14; border-color: rgba(255, 210, 130, 0.4); }
      .cg-drawer {
        position: fixed;
        top: 0;
        right: 0;
        width: min(440px, 94vw);
        height: 100vh;
        background: #171a21;
        color: #ece8df;
        z-index: 10000;
        box-shadow: -8px 0 36px rgba(0, 0, 0, 0.45);
        display: none;
        flex-direction: column;
        font-family: 'Manrope', system-ui, -apple-system, sans-serif;
        font-size: 13.5px;
        line-height: 1.5;
      }
      .cg-drawer.open { display: flex; }
      .cg-drawer-head {
        padding: 16px 18px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.10);
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      .cg-drawer-head h3 { margin: 0; font-size: 15px; font-weight: 600; }
      .cg-close {
        background: transparent;
        border: none;
        color: #bbb;
        font-size: 20px;
        cursor: pointer;
        padding: 2px 8px;
      }
      .cg-drawer-body {
        padding: 16px 18px;
        overflow-y: auto;
        flex: 1;
      }
      .cg-card {
        background: rgba(255, 255, 255, 0.04);
        border: 1px solid rgba(255, 255, 255, 0.09);
        border-radius: 10px;
        padding: 12px 14px;
        margin-bottom: 12px;
      }
      .cg-badge {
        display: inline-block;
        font-size: 11px;
        padding: 2px 8px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.10);
        margin-right: 6px;
      }
      .cg-badge.ok { background: rgba(46, 160, 110, 0.25); color: #8ff0c2; }
      .cg-badge.ai { background: rgba(90, 150, 255, 0.22); color: #a9c8ff; }
      .cg-input, .cg-textarea {
        width: 100%;
        box-sizing: border-box;
        background: rgba(0, 0, 0, 0.35);
        border: 1px solid rgba(255, 255, 255, 0.16);
        color: #f3f0e8;
        border-radius: 8px;
        padding: 8px 10px;
        font-family: inherit;
        font-size: 13px;
        margin-top: 6px;
        margin-bottom: 10px;
      }
      .cg-btn {
        background: #2b6cb0;
        color: #fff;
        border: none;
        border-radius: 8px;
        padding: 8px 12px;
        font-size: 12.5px;
        cursor: pointer;
        margin-right: 6px;
        margin-top: 4px;
      }
      .cg-btn.secondary { background: rgba(255, 255, 255, 0.12); }
      .cg-btn.green { background: #1f6f54; }
      .cg-btn.gold { background: #966016; }
      .cg-muted { color: #a7a39a; font-size: 12px; }
      .cg-code {
        background: rgba(0, 0, 0, 0.45);
        padding: 10px;
        border-radius: 8px;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 11.5px;
        overflow-x: auto;
        white-space: pre-wrap;
        word-break: break-all;
      }
      .cg-toast {
        position: fixed;
        left: 50%;
        bottom: 24px;
        transform: translateX(-50%);
        background: #1c2430;
        color: #f5f2ea;
        border: 1px solid rgba(255, 255, 255, 0.16);
        padding: 10px 16px;
        border-radius: 10px;
        font-family: 'Manrope', system-ui, sans-serif;
        font-size: 13px;
        z-index: 10001;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
      }
    `;
    document.head.appendChild(style);
  }

  function toast(msg) {
    const el = document.createElement("div");
    el.className = "cg-toast";
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 3600);
  }

  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function applyVersionToLocal(ver) {
    if (!ver) return;
    if (typeof ver.book_html === "string" && ver.book_html.length > 0) {
      localStorage.setItem(BOOK_KEY, ver.book_html);
    }
    if (typeof ver.maths_html === "string" && ver.maths_html.length > 0) {
      localStorage.setItem(MATHS_KEY, ver.maths_html);
    }
    window.location.reload();
  }

  async function init() {
    injectStyles();

    const dock = document.createElement("div");
    dock.className = "cg-dock";
    dock.innerHTML = `
      <button class="cg-pill" id="cg-open-drawer">Versions &amp; Guests</button>
      <button class="cg-pill cg-accent" id="cg-quick-propose" style="display:none">Propose Edit</button>
    `;
    document.body.appendChild(dock);

    const drawer = document.createElement("aside");
    drawer.className = "cg-drawer";
    drawer.innerHTML = `
      <div class="cg-drawer-head">
        <h3>Causal Geometry &middot; Editions &amp; Guests</h3>
        <button class="cg-close" id="cg-close-drawer" aria-label="Close">&times;</button>
      </div>
      <div class="cg-drawer-body" id="cg-drawer-body">
        <p class="cg-muted">Connecting to edition ledger...</p>
      </div>
    `;
    document.body.appendChild(drawer);

    document.getElementById("cg-open-drawer").onclick = () => {
      drawer.classList.add("open");
      refreshAndRender();
    };
    document.getElementById("cg-close-drawer").onclick = () => {
      drawer.classList.remove("open");
    };
    document.getElementById("cg-quick-propose").onclick = () => {
      drawer.classList.add("open");
      refreshAndRender(true);
    };

    await refreshAndRender(false);
  }

  async function refreshAndRender(focusPropose) {
    const bodyEl = document.getElementById("cg-drawer-body");
    try {
      const [who, book] = await Promise.all([
        apiGet("/api/whoami").catch(() => ({ authenticated: false, actor: null })),
        apiGet("/api/book"),
      ]);
      actor = who.actor;
      bookState = book;

      const proposeBtn = document.getElementById("cg-quick-propose");
      if (actor) {
        proposeBtn.style.display = "inline-block";
        proposeBtn.textContent =
          actor.role === "owner" ? "Propose / Ratify" : "Propose Edit";
      } else {
        proposeBtn.style.display = "none";
      }

      renderDrawer(bodyEl, focusPropose);
    } catch (err) {
      bodyEl.innerHTML = `
        <div class="cg-card">
          <strong>Offline / Local Preview Mode</strong>
          <p class="cg-muted">Could not reach <code>/api/book</code> (${esc(err.message)}). Local edits still save in your browser. Once deployed to Cloudflare Pages with <code>BOOK_KV</code> bound, guest edits and version history will sync here automatically.</p>
        </div>
      `;
    }
  }

  function renderDrawer(bodyEl, focusPropose) {
    const status = bookState.status || "PROPOSED";
    const versions = (bookState.versions || []).slice().reverse();
    const origin = window.location.origin;

    let html = `
      <div class="cg-card">
        <div>
          <span class="cg-badge ${status === "RATIFIED" ? "ok" : ""}">${esc(status)}</span>
          <span class="cg-badge">Editions: ${versions.length}</span>
          ${bookState.ratified_version ? `<span class="cg-badge ok">Official: ${esc(bookState.ratified_version)}</span>` : ""}
        </div>
        <p class="cg-muted" style="margin:8px 0 0">
          Rule 5: Finished versions are never overwritten. Every proposal is stored as a new immutable version linked back to its base.
        </p>
      </div>
    `;

    // Identity / Invite Token card
    if (actor) {
      html += `
        <div class="cg-card">
          <div>
            <strong>Signed in as ${esc(actor.name)}</strong>
            <span class="cg-badge ${actor.kind === "ai" ? "ai" : "ok"}">${esc(actor.role)} &middot; ${esc(actor.kind)}</span>
          </div>
          <div style="margin-top:8px">
            <button class="cg-btn secondary" id="cg-signout">Sign out</button>
          </div>
        </div>
      `;
    } else {
      html += `
        <div class="cg-card">
          <strong>Invited Guest Sign-In</strong>
          <p class="cg-muted" style="margin:4px 0 6px">Have an invite token? Paste it here (or open your invite link with <code>?invite=...</code>).</p>
          <input class="cg-input" id="cg-token-input" type="password" placeholder="Paste invite token..." />
          <button class="cg-btn" id="cg-token-save">Unlock Editing</button>
        </div>
      `;
    }

    // Propose Form (if authenticated)
    if (actor) {
      html += `
        <div class="cg-card" id="cg-propose-box">
          <strong>Propose New Version</strong>
          <p class="cg-muted" style="margin:4px 0 6px">
            Use the book's built-in <em>Edit</em>, <em>Highlight</em>, or <em>Maths</em> tools first, then publish your snapshot here as a new linked version.
          </p>
          <input class="cg-input" id="cg-prop-summary" placeholder="Short summary of your change (required)" />
          <input class="cg-input" id="cg-prop-exp" placeholder="Repeatable test / experiment link or note (optional, Rule 2)" />
          <textarea class="cg-textarea" id="cg-prop-comment" rows="2" placeholder="Optional margin note or review comment"></textarea>
          <button class="cg-btn green" id="cg-submit-proposal">Publish Versioned Proposal</button>
        </div>
      `;
    }

    // Version History
    html += `<div class="cg-card"><strong>Version Ledger (Rule 1 &amp; Rule 5)</strong>`;
    if (versions.length === 0) {
      html += `<p class="cg-muted" style="margin:8px 0 0">No cloud versions yet. The original 27 November 2026 draft is currently displayed.</p>`;
    } else {
      for (const v of versions) {
        const sigs = (v.signatures || [])
          .map((s) => `<span class="cg-badge ok">&#10003; ${esc(s.signer)}</span>`)
          .join("");
        const canSign = actor && (actor.role === "guard" || actor.role === "owner");
        const canRatify = actor && actor.role === "owner" && !v.ratified;
        html += `
          <div style="border-top:1px solid rgba(255,255,255,0.08); padding-top:10px; margin-top:10px;">
            <div>
              <strong>${esc(v.id)}</strong>
              ${v.ratified ? `<span class="cg-badge ok">RATIFIED</span>` : `<span class="cg-badge">PROPOSED</span>`}
              <span class="cg-badge ${v.author && v.author.kind === "ai" ? "ai" : ""}">${esc(v.author ? v.author.name : "Unknown")}</span>
            </div>
            <div style="margin-top:4px">${esc(v.summary)}</div>
            ${v.comment ? `<div class="cg-muted" style="margin-top:2px">&ldquo;${esc(v.comment)}&rdquo;</div>` : ""}
            <div class="cg-muted" style="margin-top:4px">
              Base: ${esc(v.base_version)} &middot; ${new Date(v.created_at).toLocaleString()}
              ${v.experiment_ref ? ` &middot; Test: ${esc(v.experiment_ref)}` : ""}
            </div>
            ${sigs ? `<div style="margin-top:6px">${sigs}</div>` : ""}
            <div style="margin-top:6px">
              <button class="cg-btn secondary cg-load-ver" data-id="${esc(v.id)}">Load into Book</button>
              ${canSign ? `<button class="cg-btn green cg-sign-ver" data-id="${esc(v.id)}">Sign (${esc(actor.name)})</button>` : ""}
              ${canRatify ? `<button class="cg-btn gold cg-ratify-ver" data-id="${esc(v.id)}">Ratify Official</button>` : ""}
            </div>
          </div>
        `;
      }
    }
    html += `</div>`;

    // AI Guest Endpoint Card
    html += `
      <div class="cg-card">
        <strong>AI Guest API</strong>
        <p class="cg-muted" style="margin:4px 0 8px">Give an invited AI guest their Bearer token and these endpoints:</p>
        <div class="cg-code">GET  ${esc(origin)}/api/book
POST ${esc(origin)}/api/book/propose
POST ${esc(origin)}/api/book/sign
Header: Authorization: Bearer &lt;INVITE_TOKEN&gt;</div>
      </div>
    `;

    bodyEl.innerHTML = html;

    // Wire events
    const saveTokBtn = document.getElementById("cg-token-save");
    if (saveTokBtn) {
      saveTokBtn.onclick = async () => {
        const val = document.getElementById("cg-token-input").value.trim();
        if (!val) return;
        token = val;
        sessionStorage.setItem(TOKEN_KEY, token);
        await refreshAndRender(false);
        toast(actor ? `Signed in as ${actor.name}` : "Invalid invite token");
      };
    }

    const signoutBtn = document.getElementById("cg-signout");
    if (signoutBtn) {
      signoutBtn.onclick = async () => {
        token = "";
        sessionStorage.removeItem(TOKEN_KEY);
        await refreshAndRender(false);
        toast("Signed out");
      };
    }

    const submitBtn = document.getElementById("cg-submit-proposal");
    if (submitBtn) {
      submitBtn.onclick = async () => {
        const summary = document.getElementById("cg-prop-summary").value.trim();
        const experiment_ref = document.getElementById("cg-prop-exp").value.trim();
        const comment = document.getElementById("cg-prop-comment").value.trim();
        if (!summary) {
          toast("Please enter a short summary first.");
          return;
        }
        try {
          submitBtn.disabled = true;
          const res = await apiPost("/api/book/propose", {
            summary,
            experiment_ref: experiment_ref || undefined,
            comment: comment || undefined,
            book_html: localStorage.getItem(BOOK_KEY) || undefined,
            maths_html: localStorage.getItem(MATHS_KEY) || undefined,
            base_version: viewingVersionId || bookState.latest_version || "original-2026-11-27",
          });
          toast(res.message || "Proposal published!");
          await refreshAndRender(false);
        } catch (err) {
          toast("Error: " + err.message);
        } finally {
          submitBtn.disabled = false;
        }
      };
    }

    bodyEl.querySelectorAll(".cg-load-ver").forEach((btn) => {
      btn.onclick = async () => {
        const id = btn.getAttribute("data-id");
        try {
          const ver = await apiGet("/api/book/version?id=" + encodeURIComponent(id));
          viewingVersionId = id;
          applyVersionToLocal(ver);
        } catch (err) {
          toast("Could not load " + id + ": " + err.message);
        }
      };
    });

    bodyEl.querySelectorAll(".cg-sign-ver").forEach((btn) => {
      btn.onclick = async () => {
        const id = btn.getAttribute("data-id");
        try {
          await apiPost("/api/book/sign", { version_id: id });
          toast(`Signed ${id} as ${actor.name}`);
          await refreshAndRender(false);
        } catch (err) {
          toast("Error: " + err.message);
        }
      };
    });

    bodyEl.querySelectorAll(".cg-ratify-ver").forEach((btn) => {
      btn.onclick = async () => {
        const id = btn.getAttribute("data-id");
        try {
          await apiPost("/api/book/ratify", { version_id: id });
          toast(`Ratified ${id} as official edition!`);
          await refreshAndRender(false);
        } catch (err) {
          toast("Error: " + err.message);
        }
      };
    });

    if (focusPropose) {
      const inp = document.getElementById("cg-prop-summary");
      if (inp) inp.focus();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

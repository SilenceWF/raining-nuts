"use client";
import { useCallback, useEffect, useState } from "react";
import SnowBackdrop from "@/components/SnowBackdrop";
import { Face } from "@/components/Leaderboard";
import type { Entry } from "@/lib/client";

interface Settings { prizeOn: boolean; prizeEn: string; prizeEl: string }
interface State {
  user: string; configured: boolean; authed: boolean; persistent: boolean;
  players?: Entry[]; total?: number; settings?: Settings;
}

async function api<T = Record<string, unknown>>(action: string, body: Record<string, unknown> = {}): Promise<{ ok: boolean; status: number; data: T & { error?: string } }> {
  const r = await fetch("/api/admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...body }) });
  return { ok: r.ok, status: r.status, data: await r.json().catch(() => ({})) };
}

export default function AdminPage() {
  const [st, setSt] = useState<State | null>(null);
  const [fatal, setFatal] = useState("");
  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/admin", { cache: "no-store" });
      if (!r.ok) throw new Error(String(r.status));
      setSt(await r.json());
    } catch { setFatal("Couldn't reach the server."); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  return (
    <>
      <div className="bg" />
      <SnowBackdrop />
      <main className="admin">
        <h1 className="display">🎅 Admin</h1>
        {fatal && <div className="card err">{fatal}</div>}
        {!st && !fatal && <div className="card">Loading…</div>}
        {st && !st.configured && <PasswordForm mode="setup" user={st.user} onDone={load} />}
        {st && st.configured && !st.authed && <PasswordForm mode="login" user={st.user} onDone={load} />}
        {st && st.authed && <Dashboard st={st} reload={load} />}
      </main>
    </>
  );
}

function PasswordForm({ mode, user, onDone }: { mode: "setup" | "login"; user: string; onDone: () => void }) {
  const [pw, setPw] = useState(""), [pw2, setPw2] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const setup = mode === "setup";
  const submit = async () => {
    setErr("");
    if (setup && pw !== pw2) { setErr("The two passwords don't match."); return; }
    setBusy(true);
    const r = await api(setup ? "setup" : "login", { password: pw });
    setBusy(false);
    if (r.ok) onDone(); else setErr(r.data.error ?? "Something went wrong.");
  };
  return (
    <form className="card adminbox" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <h2 className="display">{setup ? "Create the admin password" : "Sign in"}</h2>
      <p>{setup ? <>First time here! Choose a password for <b>{user}</b>. You'll need it every time you open this page. Do this now – whoever sets it first owns the dashboard.</> : <>Admin account: <b>{user}</b></>}</p>
      <div className="field">
        <label htmlFor="pw">Password</label>
        <input id="pw" type="password" autoComplete={setup ? "new-password" : "current-password"} value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
      </div>
      {setup && (
        <div className="field">
          <label htmlFor="pw2">Repeat password</label>
          <input id="pw2" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
        </div>
      )}
      <div className="err">{err}</div>
      <button className="btn gold" disabled={busy || !pw} type="submit">{setup ? "Save password & enter" : "Enter"}</button>
    </form>
  );
}

function Dashboard({ st, reload }: { st: State; reload: () => void }) {
  const players = st.players ?? [];
  const [q, setQ] = useState("");
  const [prize, setPrize] = useState<Settings>(st.settings!);
  const [msg, setMsg] = useState("");
  const [del, setDel] = useState<string | null>(null);
  const [confirm, setConfirm] = useState("");
  const [cur, setCur] = useState(""), [next, setNext] = useState(""), [pwMsg, setPwMsg] = useState("");
  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(""), 2500); };

  const savePrize = async (p: Settings) => {
    const r = await api("saveSettings", { settings: p });
    flash(r.ok ? "Saved ✓" : r.data.error ?? "Couldn't save");
    if (r.ok) reload();
  };
  const shown = players.filter((p) => p.nick.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <>
      <div className="adminbar">
        <span>Signed in as <b>{st.user}</b></span>
        <button className="btn ghost small" onClick={async () => { await api("logout"); reload(); }}>Log out</button>
      </div>
      {msg && <div className="toast">{msg}</div>}

      {!st.persistent && <div className="card warnbox">⚠ Leaderboard storage (Upstash Redis) isn't connected – scores and these settings will be lost on the next restart. Connect it in Vercel → Storage, then redeploy.</div>}

      <div className="stats3">
        <div className="card stat"><b className="display">{st.total ?? 0}</b><span>players</span></div>
        <div className="card stat"><b className="display">{players[0]?.score ?? 0}</b><span>top score</span></div>
        <div className="card stat"><b className="display">{st.persistent ? "✔" : "✖"}</b><span>permanent storage</span></div>
      </div>

      <section className="card">
        <h2 className="display">🎁 Prizes line</h2>
        <p>Shows a line on the home screen and on the TV page when switched on.</p>
        <label className="switch">
          <input type="checkbox" checked={prize.prizeOn} onChange={(e) => { const p = { ...prize, prizeOn: e.target.checked }; setPrize(p); void savePrize(p); }} />
          <span className="knob" /> <b>{prize.prizeOn ? "ON – guests see it" : "OFF – hidden"}</b>
        </label>
        <div className="field"><label htmlFor="pe">English text</label><input id="pe" value={prize.prizeEn} maxLength={120} onChange={(e) => setPrize({ ...prize, prizeEn: e.target.value })} /></div>
        <div className="field"><label htmlFor="pg">Greek text</label><input id="pg" value={prize.prizeEl} maxLength={120} onChange={(e) => setPrize({ ...prize, prizeEl: e.target.value })} /></div>
        <button className="btn green small" onClick={() => savePrize(prize)}>Save texts</button>
      </section>

      <section className="card">
        <h2 className="display">👥 Players ({players.length}{st.total && st.total > players.length ? ` of ${st.total}` : ""})</h2>
        <div className="field"><input placeholder="Search nickname…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <ul className="plist">
          {shown.map((p) => (
            <li key={p.key}>
              <span className="rk">{p.rank}</span>
              <Face e={p} />
              <span className="nm">{p.nick}</span>
              <span className="sc">{p.score}</span>
              {del === p.key
                ? <><button className="btn small" onClick={async () => { await api("deletePlayer", { key: p.key }); setDel(null); flash("Removed"); reload(); }}>Delete</button><button className="btn ghost small" onClick={() => setDel(null)}>No</button></>
                : <button className="btn ghost small" aria-label={`Remove ${p.nick}`} onClick={() => setDel(p.key)}>🗑</button>}
            </li>
          ))}
          {!shown.length && <li className="empty"><span className="nm">No players{q ? " match" : " yet"}.</span></li>}
        </ul>
      </section>

      <section className="card danger">
        <h2 className="display">🧹 Reset leaderboard</h2>
        <p>Deletes <b>every</b> score and profile (test games, everything). The admin password and settings stay. Type <b>RESET</b> to confirm.</p>
        <div className="field"><input value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="RESET" autoCapitalize="characters" /></div>
        <button className="btn small" disabled={confirm !== "RESET"} onClick={async () => { const r = await api("resetBoard", { confirm }); setConfirm(""); flash(r.ok ? "Leaderboard cleared" : r.data.error ?? "Failed"); reload(); }}>Reset everything</button>
      </section>

      <section className="card">
        <h2 className="display">🔑 Change password</h2>
        <div className="field"><label htmlFor="cp">Current password</label><input id="cp" type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} /></div>
        <div className="field"><label htmlFor="np">New password</label><input id="np" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} /></div>
        <div className="err">{pwMsg}</div>
        <button className="btn ghost small" disabled={!cur || !next} onClick={async () => { const r = await api("changePassword", { current: cur, next }); setPwMsg(r.ok ? "Password changed ✓" : r.data.error ?? "Failed"); if (r.ok) { setCur(""); setNext(""); } }}>Change password</button>
      </section>
      <p className="hint">Forgot the password? In the Upstash console delete the key <code>nc:admin</code>, then open this page again to set a new one.</p>
    </>
  );
}

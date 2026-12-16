"use client";
import { useCallback, useEffect, useState } from "react";
import SnowBackdrop from "@/components/SnowBackdrop";
import { Face } from "@/components/Leaderboard";
import { TEAMS } from "@/game/teams";
import type { AdminPlayer, Comp, Phase } from "@/lib/server/competition";
import type { Entry, Group } from "@/lib/client";

interface Settings { prizeOn: boolean; prizeEn: string; prizeEl: string }
interface State {
  user: string; configured: boolean; authed: boolean; persistent: boolean;
  players?: AdminPlayer[]; total?: number; settings?: Settings; comp?: Comp; preview?: Record<Group, Entry[]>;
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

const PHASE_LABEL: Record<Phase, string> = { open: "Warm-up (teams open)", qualifying: "Part 1 · Qualifying", final: "Part 2 · The Final", finished: "Finished" };
const STEPS: Phase[] = ["open", "qualifying", "final", "finished"];

function Dashboard({ st, reload }: { st: State; reload: () => void }) {
  const players = st.players ?? [];
  const comp = st.comp!;
  const preview = st.preview ?? { nuts: [], fruits: [] };
  const [q, setQ] = useState("");
  const [prize, setPrize] = useState<Settings>(st.settings!);
  const [caps, setCaps] = useState({ runsQual: String(comp.runsQual), runsFinal: String(comp.runsFinal), perGroup: String(comp.perGroup) });
  const [msg, setMsg] = useState("");
  const [issued, setIssued] = useState<{ nick: string; pin: string } | null>(null);
  const [ask, setAsk] = useState<string | null>(null);      // which dangerous button is waiting for its second tap
  const [fresh, setFresh] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [cur, setCur] = useState(""), [next, setNext] = useState(""), [pwMsg, setPwMsg] = useState("");
  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(""), 3000); };

  const savePrize = async (p: Settings) => {
    const r = await api("saveSettings", { settings: p });
    flash(r.ok ? "Saved ✓" : r.data.error ?? "Couldn't save");
    if (r.ok) reload();
  };
  const doAction = async (action: string, body: Record<string, unknown> = {}, okMsg = "Done ✓") => {
    const r = await api(action, body);
    setAsk(null);
    flash(r.ok ? okMsg : r.data.error ?? "Failed");
    reload();
    return r.ok;
  };
  const resetPin = async (key: string, nick: string) => {
    const r = await api("resetPin", { key });
    setAsk(null);
    if (r.ok && typeof r.data.pin === "string") { setIssued({ nick, pin: r.data.pin }); reload(); } else flash(r.data.error ?? "Failed");
  };
  const saveCaps = () => doAction("saveCompetition", { comp: { runsQual: Number(caps.runsQual), runsFinal: Number(caps.runsFinal), perGroup: Number(caps.perGroup) } }, "Saved ✓");
  const shown = players.filter((p) => p.nick.toLowerCase().includes(q.trim().toLowerCase()));
  const count = (g: Group) => players.filter((p) => p.group === g).length;
  const played = (g: Group) => players.filter((p) => p.group === g && p.score !== null).length;
  const finalistCount = players.filter((p) => p.finalist).length;
  const stepIdx = STEPS.indexOf(comp.phase);
  const confirmBtn = (id: string, label: string, run: () => void, cls = "btn gold") =>
    ask === id
      ? <span className="askrow"><b>Sure?</b><button className={cls + " small"} onClick={run}>Yes, do it</button><button className="btn ghost small" onClick={() => setAsk(null)}>No</button></span>
      : <button className={cls} onClick={() => setAsk(id)}>{label}</button>;

  return (
    <>
      <div className="adminbar">
        <span>Signed in as <b>{st.user}</b></span>
        <button className="btn ghost small" onClick={async () => { await api("logout"); reload(); }}>Log out</button>
      </div>
      {msg && <div className="toast">{msg}</div>}

      {!st.persistent && <div className="card warnbox">⚠ Leaderboard storage (Upstash Redis) isn't connected – scores, teams and these settings will be lost on the next restart. Connect it in Vercel → Storage, then redeploy.</div>}

      <div className="stats3">
        <div className="card stat"><b className="display">{st.total ?? 0}</b><span>players</span></div>
        <div className="card stat"><b className="display">{players.find((p) => p.score !== null)?.score ?? 0}</b><span>top score</span></div>
        <div className="card stat"><b className="display">{st.persistent ? "✔" : "✖"}</b><span>permanent storage</span></div>
      </div>

      <section className="card comp">
        <h2 className="display">🏁 Competition</h2>
        <ol className="steps">
          {STEPS.map((p, i) => <li key={p} className={i === stepIdx ? "now" : i < stepIdx ? "done" : ""}><b>{i + 1}</b><span>{PHASE_LABEL[p]}</span></li>)}
        </ol>

        <div className="teamcounts">
          {(["nuts", "fruits"] as Group[]).map((g) => (
            <div key={g} className={`tc t-${g}`}><span className="te">{TEAMS[g].emoji}</span><b className="display">{count(g)}</b><small>{TEAMS[g].name.en} · {played(g)} played</small></div>
          ))}
        </div>

        {comp.phase === "open" && (
          <>
            <p>Teams are <b>open</b>: players can still switch in their profile. Existing players already have a random team. Scores so far count as part 1.</p>
            <div className="btnrow">
              {confirmBtn("start", "▶ Start competition (lock teams)", () => doAction("startCompetition", {}, "Competition started – teams locked"))}
              {confirmBtn("shuffle", "🔀 Re-shuffle all teams evenly", () => doAction("shuffleTeams", {}, "Teams shuffled"), "btn ghost")}
            </div>
          </>
        )}
        {comp.phase === "qualifying" && (
          <>
            <p>Part 1 is running: teams are <b>locked</b>, each team plays its own items. When you're ready, start the final – the top {comp.perGroup} of each team qualify.</p>
            <div className="preview">
              {(["nuts", "fruits"] as Group[]).map((g) => (
                <div key={g} className={`t-${g}`}>
                  <b>{TEAMS[g].emoji} Would qualify ({preview[g].length})</b>
                  <ol>{preview[g].map((e) => <li key={e.key}><span>{e.rank}.</span> {e.nick} <i>{e.score}</i></li>)}{!preview[g].length && <li>—</li>}</ol>
                </div>
              ))}
            </div>
            {finalistCount > 0 && <label className="check"><input type="checkbox" checked={fresh} onChange={(e) => setFresh(e.target.checked)} /> Re-pick the finalists now (clears the final board). Otherwise the {finalistCount} finalists from before are reused.</label>}
            <div className="btnrow">{confirmBtn("final", "🏆 Start the final", () => doAction("startFinal", { fresh: fresh || finalistCount === 0 }, "The final has started!"))}</div>
          </>
        )}
        {comp.phase === "final" && (
          <>
            <p>The final is <b>live</b> – only the {finalistCount} finalists can play, with every item mixed. Scores here start from zero. The /tv page shows the live final board.</p>
            <div className="btnrow">{confirmBtn("end", "🎉 End the final & show winners", () => doAction("endFinal", {}, "Final finished – winners on the TV"))}</div>
          </>
        )}
        {comp.phase === "finished" && <p>🎉 The final is over. The TV page shows the winners. You can still go back a step if you ended too early.</p>}
        {comp.phase !== "open" && <div className="btnrow">{confirmBtn("back", "↩ Back one step", () => doAction("backPhase", {}, "Moved back"), "btn ghost")}</div>}

        <h3>Rules</h3>
        <div className="caps">
          <div className="field"><label htmlFor="rq">Part 1 runs per player (0 = unlimited)</label><input id="rq" type="number" min={0} max={99} value={caps.runsQual} onChange={(e) => setCaps({ ...caps, runsQual: e.target.value })} /></div>
          <div className="field"><label htmlFor="rf">Final runs per finalist (0 = unlimited)</label><input id="rf" type="number" min={0} max={99} value={caps.runsFinal} onChange={(e) => setCaps({ ...caps, runsFinal: e.target.value })} /></div>
          <div className="field"><label htmlFor="pg">Finalists per team</label><input id="pg" type="number" min={1} max={50} value={caps.perGroup} disabled={comp.phase === "final" || comp.phase === "finished"} onChange={(e) => setCaps({ ...caps, perGroup: e.target.value })} /></div>
        </div>
        <button className="btn green small" onClick={saveCaps}>Save rules</button>
      </section>

      <section className="card">
        <h2 className="display">🎁 Prizes line</h2>
        <p>Shows a line on the home screen and on the TV page when switched on. Prizes go to the <b>final top 3</b>.</p>
        <label className="switch">
          <input type="checkbox" checked={prize.prizeOn} onChange={(e) => { const p = { ...prize, prizeOn: e.target.checked }; setPrize(p); void savePrize(p); }} />
          <span className="knob" /> <b>{prize.prizeOn ? "ON – guests see it" : "OFF – hidden"}</b>
        </label>
        <div className="field"><label htmlFor="pe">English text</label><input id="pe" value={prize.prizeEn} maxLength={120} onChange={(e) => setPrize({ ...prize, prizeEn: e.target.value })} /></div>
        <div className="field"><label htmlFor="pg2">Greek text</label><input id="pg2" value={prize.prizeEl} maxLength={120} onChange={(e) => setPrize({ ...prize, prizeEl: e.target.value })} /></div>
        <button className="btn green small" onClick={() => savePrize(prize)}>Save texts</button>
      </section>

      <section className="card">
        <h2 className="display">👥 Players ({players.length}{st.total && st.total > players.length ? ` of ${st.total}` : ""})</h2>
        <div className="field"><input placeholder="Search nickname…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        {issued && (
          <div className="pinissued">
            🔑 New PIN for <b>{issued.nick}</b>: <span className="pinbig-sm">#{issued.pin}</span> – tell it to the player (it is not shown again).
            <button className="btn ghost small" onClick={() => setIssued(null)}>OK</button>
          </div>
        )}
        <ul className="plist">
          {shown.map((p) => (
            <li key={p.key}>
              <Face e={{ rank: 0, key: p.key, nick: p.nick, avatar: p.avatar, score: p.score ?? 0, group: p.group }} />
              <span className="nm">{p.nick}{p.finalist ? " ⭐" : ""}</span>
              <button className={`tsel t-${p.group ?? "nuts"}`} aria-label={`Switch ${p.nick}'s team`} title="Switch team"
                onClick={() => doAction("setGroup", { key: p.key, group: p.group === "fruits" ? "nuts" : "fruits" }, "Team changed")}>{p.group ? TEAMS[p.group].emoji : "?"}</button>
              <span className="sc" title="part 1 best">{p.score ?? "–"}</span>
              {comp.phase !== "open" && comp.phase !== "qualifying" && <span className="sc fin" title="final best">{p.finalist ? (p.finalScore ?? "–") : ""}</span>}
              <span className="runs" title="runs used (part 1 / final)">{p.runsQ}{p.finalist ? `/${p.runsF}` : ""}</span>
              {ask === "pin:" + p.key
                ? <><button className="btn small" onClick={() => resetPin(p.key, p.nick)}>New PIN</button><button className="btn ghost small" onClick={() => setAsk(null)}>No</button></>
                : <button className="btn ghost small" aria-label={`Reset ${p.nick}'s PIN`} title={p.hasPin ? "Has a PIN – tap to issue a new one" : "No PIN yet (not claimed) – tap to issue one"} onClick={() => setAsk("pin:" + p.key)}>{p.hasPin ? "🔑" : "🔓"}</button>}
              {ask === "del:" + p.key
                ? <><button className="btn small" onClick={() => doAction("deletePlayer", { key: p.key }, "Removed")}>Delete</button><button className="btn ghost small" onClick={() => setAsk(null)}>No</button></>
                : <button className="btn ghost small" aria-label={`Remove ${p.nick}`} onClick={() => setAsk("del:" + p.key)}>🗑</button>}
            </li>
          ))}
          {!shown.length && <li className="empty"><span className="nm">No players{q ? " match" : " yet"}.</span></li>}
        </ul>
        <p className="hint">🔑 = protected by a PIN · 🔓 = not claimed yet (claimed on the player's next visit) – tap to issue a new PIN. Team button = switch that player's team (admin can do this any time). Numbers: part 1 best · final best · runs used.</p>
      </section>

      <section className="card danger">
        <h2 className="display">🧹 Reset</h2>
        <p>Type <b>RESET</b> to enable the buttons. <b>Reset scores</b> clears every score, run counter and finalist and returns to the warm-up – players and teams stay (perfect after a dry run). <b>Reset everything</b> also deletes all players. The admin password and prize settings always stay.</p>
        <div className="field"><input value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="RESET" autoCapitalize="characters" /></div>
        <div className="btnrow">
          <button className="btn small" disabled={confirm !== "RESET"} onClick={async () => { await doAction("resetScores", { confirm }, "Scores cleared – back to warm-up"); setConfirm(""); }}>Reset scores</button>
          <button className="btn small" disabled={confirm !== "RESET"} onClick={async () => { await doAction("resetBoard", { confirm }, "Everything cleared"); setConfirm(""); }}>Reset everything</button>
        </div>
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

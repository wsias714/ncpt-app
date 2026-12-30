import type { Who } from "../lib/who.ts";

export function WhoIsThis({ onPick }: { onPick: (w: Who) => void }) {
  return (
    <main className="who">
      <div className="mark">NCPT Books</div>
      <div><h1 className="t-section">Who is this?</h1>
        <div className="names">{(["Julie", "Wade"] as Who[]).map((w) => <button key={w} type="button" onClick={() => onPick(w)}>{w}</button>)}</div></div>
      <p className="quiet">You share one Google sign-in. Your name is saved on this device and stamped on every change.</p>
    </main>
  );
}

export function SignIn({ who, busy, error, configured, onSignIn, onOther }: { who: Who; busy: boolean; error: string; configured: boolean; onSignIn: () => void; onOther: () => void }) {
  return (
    <main className="who">
      <div className="mark">NCPT Books</div>
      <div className="hello">
        <h1 className="t-lead">Hi {who}.</h1>
        <p className="say">Sign in with the NCPT Google account to read the books.</p>
        {!configured && <p className="late">Google client ID is not configured (VITE_GOOGLE_CLIENT_ID).</p>}
        {error && <p className="late" role="alert">{error}</p>}
        <button type="button" className="solid" onClick={onSignIn} disabled={busy || !configured}>{busy ? "Loading..." : "Sign in with Google"}</button>
      </div>
      <div><button type="button" className="line" onClick={onOther}>Not {who}?</button></div>
    </main>
  );
}

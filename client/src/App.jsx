import { useCallback, useState } from "react";

const EMPTY_FIX = {
  title: "",
  errorMessage: "",
  solution: "",
  tags: "",
  deadEnds: ""
};

async function request(path, { token, ...options } = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers
    }
  });

  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Error(result.error || `Request failed (${response.status})`);
  }
  return response.status === 204 ? null : response.json();
}

function toFixPayload(form) {
  return {
    title: form.title.trim(),
    errorMessage: form.errorMessage.trim(),
    solution: form.solution.trim(),
    tags: form.tags.split(",").map((tag) => tag.trim()).filter(Boolean),
    deadEnds: form.deadEnds.split("\n").map((deadEnd) => deadEnd.trim()).filter(Boolean)
  };
}

function HighlightedText({ text, words = [] }) {
  if (!words.length) return text;
  const escapedWords = words
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!escapedWords.length) return text;
  const matcher = new RegExp(`(${escapedWords.join("|")})`, "gi");
  return text.split(matcher).map((part, index) =>
    words.some((word) => word.toLowerCase() === part.toLowerCase())
      ? <mark key={`${part}-${index}`}>{part}</mark>
      : part
  );
}

function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await request(`/api/auth/${mode === "login" ? "login" : "register"}`, {
        method: "POST",
        body: JSON.stringify({ email, password })
      });
      onAuthenticated(result);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <a className="wordmark" href="/" aria-label="FixDiary home"><span className="brand-icon">f.</span> fixdiary</a>
      <section className="auth-card">
        <div className="eyebrow"><span className="eyebrow-dot" /> YOUR TEAM'S DEBUGGING MEMORY</div>
        <h1>{mode === "login" ? "Welcome back." : "Start your diary."}</h1>
        <p className="auth-intro">
          {mode === "login"
            ? "Pick up where you left off. Your team's fixes are waiting."
            : "Keep every hard-won fix somewhere your whole team can find it."}
        </p>
        <form className="stack-form" onSubmit={submit}>
          <label htmlFor="auth-email">Email address</label>
          <input id="auth-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@company.com" />
          <label htmlFor="auth-password">Password</label>
          <input id="auth-password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" />
          {error && <p className="message error-message" role="alert">{error}</p>}
          <button className="button button-primary auth-submit" disabled={busy}>
            {busy ? "One moment…" : mode === "login" ? "Log in" : "Create account"}
            {!busy && <span aria-hidden="true">→</span>}
          </button>
        </form>
        <p className="auth-switch">
          {mode === "login" ? "New to FixDiary?" : "Already have an account?"}{" "}
          <button className="text-button" onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); }}>
            {mode === "login" ? "Create an account" : "Log in"}
          </button>
        </p>
      </section>
      <p className="auth-footer">A little less debugging déjà vu.</p>
    </main>
  );
}

function FixForm({ initialFix, onSave, onCancel, saving }) {
  const [form, setForm] = useState(() => initialFix ? {
    title: initialFix.title ?? "",
    errorMessage: initialFix.errorMessage ?? "",
    solution: initialFix.solution ?? "",
    tags: (initialFix.tags ?? []).join(", "),
    deadEnds: (initialFix.deadEnds ?? []).join("\n")
  } : EMPTY_FIX);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  return (
    <form className="fix-form" onSubmit={(event) => { event.preventDefault(); onSave(toFixPayload(form)); }}>
      <div className="form-heading">
        <div><span className="eyebrow">FIX ENTRY</span><h2>{initialFix ? "Edit this fix" : "Save a fix"}</h2></div>
        <button className="icon-button" type="button" onClick={onCancel} aria-label="Close form">×</button>
      </div>
      <label htmlFor="fix-title">Title</label>
      <input id="fix-title" value={form.title} onChange={(event) => update("title", event.target.value)} placeholder="A short name for this fix" required maxLength={200} />
      <label htmlFor="fix-error">Error message</label>
      <textarea id="fix-error" value={form.errorMessage} onChange={(event) => update("errorMessage", event.target.value)} placeholder="Paste the error and stack trace here…" rows={5} required maxLength={10000} />
      <label htmlFor="fix-dead-ends">Dead ends <span className="label-hint">one per line</span></label>
      <textarea id="fix-dead-ends" value={form.deadEnds} onChange={(event) => update("deadEnds", event.target.value)} placeholder="What didn't help? Save someone else the detour." rows={3} />
      <label htmlFor="fix-solution">What worked</label>
      <textarea id="fix-solution" value={form.solution} onChange={(event) => update("solution", event.target.value)} placeholder="The steps or code that fixed it…" rows={4} required maxLength={20000} />
      <label htmlFor="fix-tags">Tags <span className="label-hint">comma separated</span></label>
      <input id="fix-tags" value={form.tags} onChange={(event) => update("tags", event.target.value)} placeholder="node, database, deployment" />
      <div className="form-actions">
        <button className="button button-quiet" type="button" onClick={onCancel}>Cancel</button>
        <button className="button button-primary" disabled={saving}>{saving ? "Saving…" : initialFix ? "Save changes" : "Add to FixDiary"}</button>
      </div>
    </form>
  );
}

function FixCard({ fix, own, onEdit, onDelete, onFeedback, feedbackBusy }) {
  return (
    <article className="fix-card">
      <div className="card-topline">
        <span className={`match-label ${fix.exactMatch ? "match-exact" : "match-similar"}`}>
          <span className="match-dot" />{fix.exactMatch ? "Exact match" : "Similar"}
        </span>
        <span className="card-date">{new Date(fix.updatedAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</span>
      </div>
      <h3>{fix.title}</h3>
      {fix.matchingWords?.length > 0 && (
        <div className="matching-words" aria-label="Matching words">
          {fix.matchingWords.map((word) => <span className="word-chip" key={word}>{word}</span>)}
        </div>
      )}
      <div className="error-quote">
        <span className="section-kicker">ERROR</span>
        <pre><HighlightedText text={fix.errorMessage} words={fix.matchingWords} /></pre>
      </div>
      {fix.tags?.length > 0 && <div className="tags">{fix.tags.map((tag) => <span className="tag" key={tag}>{tag}</span>)}</div>}
      {fix.deadEnds?.length > 0 && (
        <section className="card-section dead-ends">
          <h4><span className="section-icon dead-icon">↘</span> Dead ends</h4>
          <ul>{fix.deadEnds.map((deadEnd, index) => <li key={`${deadEnd}-${index}`}>{deadEnd}</li>)}</ul>
        </section>
      )}
      <section className="card-section solution">
        <h4><span className="section-icon solution-icon">✓</span> What worked</h4>
        <p className="solution-text">{fix.solution}</p>
      </section>
      <div className="card-bottom">
        <div className="feedback-group" aria-label="Was this fix helpful?">
          <span className="feedback-prompt">Did this help?</span>
          <button className={`feedback-button ${fix.myFeedback === "worked" ? "is-selected" : ""}`} onClick={() => onFeedback(fix, fix.myFeedback === "worked" ? null : "worked")} disabled={feedbackBusy} aria-pressed={fix.myFeedback === "worked"}>
            <span aria-hidden="true">↑</span> Worked <span className="feedback-count">{fix.feedbackSummary?.worked ?? 0}</span>
          </button>
          <button className={`feedback-button ${fix.myFeedback === "didntWork" ? "is-selected is-negative" : ""}`} onClick={() => onFeedback(fix, fix.myFeedback === "didntWork" ? null : "didntWork")} disabled={feedbackBusy} aria-pressed={fix.myFeedback === "didntWork"}>
            <span aria-hidden="true">↓</span> Didn't work <span className="feedback-count">{fix.feedbackSummary?.didntWork ?? 0}</span>
          </button>
        </div>
        {own && <div className="owner-actions">
          <button className="small-action" onClick={() => onEdit(fix)}>Edit</button>
          <button className="small-action delete-action" onClick={() => onDelete(fix)}>Delete</button>
        </div>}
      </div>
    </article>
  );
}

function Dashboard({ session, onLogout }) {
  const [query, setQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [fixes, setFixes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [pageError, setPageError] = useState("");
  const [formFix, setFormFix] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyIds, setBusyIds] = useState([]);
  const [notice, setNotice] = useState("");

  const search = useCallback(async (value) => {
    const trimmed = value.trim();
    setSubmittedQuery(trimmed);
    setPageError("");
    if (!trimmed) {
      setFixes([]);
      return;
    }
    setLoading(true);
    try {
      const result = await request(`/api/fixes/search?q=${encodeURIComponent(trimmed)}`, { token: session.token });
      setFixes(result.fixes ?? []);
    } catch (error) {
      setPageError(error.message);
      setFixes([]);
    } finally {
      setLoading(false);
    }
  }, [session.token]);

  async function saveFix(payload) {
    setSaving(true);
    setPageError("");
    try {
      if (formFix) {
        await request(`/api/fixes/${formFix._id}`, { token: session.token, method: "PATCH", body: JSON.stringify(payload) });
        setNotice("Your fix was updated.");
      } else {
        await request("/api/fixes", { token: session.token, method: "POST", body: JSON.stringify(payload) });
        setNotice("Fix saved to your diary.");
      }
      setFormOpen(false);
      setFormFix(null);
      if (submittedQuery) await search(submittedQuery);
      else if (payload.errorMessage) {
        setQuery(payload.errorMessage);
        await search(payload.errorMessage);
      }
    } catch (error) {
      setPageError(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function deleteFix(fix) {
    if (!window.confirm(`Delete "${fix.title}"? This can't be undone.`)) return;
    setPageError("");
    try {
      await request(`/api/fixes/${fix._id}`, { token: session.token, method: "DELETE" });
      setFixes((current) => current.filter((entry) => entry._id !== fix._id));
      setNotice("Fix deleted.");
    } catch (error) {
      setPageError(error.message);
    }
  }

  async function submitFeedback(fix, value) {
    setBusyIds((current) => [...current, fix._id]);
    setPageError("");
    try {
      const result = await request(`/api/fixes/${fix._id}/feedback`, {
        token: session.token,
        method: "PUT",
        body: JSON.stringify({ value })
      });
      setFixes((current) => current
        .map((entry) => {
          if (entry._id !== fix._id) return entry;
          const worked = result.fix.feedbackSummary.worked;
          const didntWork = result.fix.feedbackSummary.didntWork;
          return {
            ...entry,
            myFeedback: result.fix.myFeedback,
            feedbackSummary: result.fix.feedbackSummary,
            netFeedback: worked - didntWork
          };
        })
        .sort((a, b) =>
          Number(b.exactMatch) - Number(a.exactMatch) ||
          b.matchingWords.length - a.matchingWords.length ||
          b.netFeedback - a.netFeedback ||
          new Date(b.updatedAt) - new Date(a.updatedAt)
        ));
    } catch (error) {
      setPageError(error.message);
    } finally {
      setBusyIds((current) => current.filter((id) => id !== fix._id));
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="wordmark" href="/" aria-label="FixDiary home"><span className="brand-icon">f.</span> fixdiary</a>
        <div className="topbar-right">
          <span className="user-email">{session.user.email}</span>
          <button className="logout-button" onClick={onLogout}><span aria-hidden="true">↗</span> Log out</button>
        </div>
      </header>
      <main className="dashboard">
        <section className="hero">
          <div className="eyebrow"><span className="eyebrow-dot" /> YOUR TEAM'S DEBUGGING MEMORY</div>
          <h1>Make the next fix <em>faster.</em></h1>
          <p>Paste an error. Find what worked, what didn't, and get back to building.</p>
        </section>
        <section className="search-panel" aria-label="Search FixDiary">
          <div className="search-title"><span className="search-icon" aria-hidden="true">⌕</span><div><h2>Find a fix</h2><p>Paste the error message or stack trace</p></div></div>
          <form onSubmit={(event) => { event.preventDefault(); search(query); }}>
            <label className="sr-only" htmlFor="error-search">Paste an error to search</label>
            <textarea id="error-search" rows={3} value={query} onChange={(event) => setQuery(event.target.value)} placeholder={"e.g. TypeError: Cannot read properties of undefined…"} />
            <div className="search-actions">
              <span className="search-helper">The more of the error you include, the better.</span>
              <button className="button button-primary" disabled={loading || !query.trim()}>{loading ? "Searching…" : "Search fixes"} <span aria-hidden="true">→</span></button>
            </div>
          </form>
        </section>
        <div className="content-toolbar">
          <div><span className="eyebrow">YOUR KNOWLEDGE BASE</span><h2>{submittedQuery ? "Search results" : "Fixes from your team"}</h2></div>
          <button className="button button-secondary" onClick={() => { setFormFix(null); setFormOpen(true); setNotice(""); }}><span aria-hidden="true">＋</span> Add a fix</button>
        </div>
        {notice && <div className="notice" role="status"><span>✓</span> {notice}<button onClick={() => setNotice("")} aria-label="Dismiss message">×</button></div>}
        {pageError && <div className="message error-message page-error" role="alert"><span>Something went wrong:</span> {pageError}<button onClick={() => setPageError("")} aria-label="Dismiss error">×</button></div>}
        {formOpen && <FixForm key={formFix?._id ?? "new-fix"} initialFix={formFix} saving={saving} onSave={saveFix} onCancel={() => { setFormOpen(false); setFormFix(null); }} />}
        {loading ? (
          <div className="state-card loading-state" role="status"><span className="spinner" /> Looking through the diary…</div>
        ) : fixes.length ? (
          <div className="results-list">
            <div className="results-count">{fixes.length} {fixes.length === 1 ? "fix" : "fixes"} found{submittedQuery && <span> for your error</span>}</div>
            {fixes.map((fix) => (
              <FixCard key={fix._id} fix={fix} own={fix.isOwner === true} onEdit={(entry) => { setFormFix(entry); setFormOpen(true); setNotice(""); }} onDelete={deleteFix} onFeedback={submitFeedback} feedbackBusy={busyIds.includes(fix._id)} />
            ))}
          </div>
        ) : submittedQuery ? (
          <div className="state-card empty-state">
            <span className="empty-icon">⌕</span><h3>No matching fixes yet</h3>
            <p>Nothing in the diary matches this error. Add what you learn so the next person has a head start.</p>
            <button className="button button-secondary" onClick={() => { setFormFix({ ...EMPTY_FIX, errorMessage: submittedQuery }); setFormOpen(true); }}>Save this as a new fix</button>
          </div>
        ) : (
          <div className="state-card empty-state">
            <span className="empty-icon">✳</span><h3>Your team's knowledge starts here</h3>
            <p>Search for an error you’ve seen, or save the first fix your team discovers.</p>
            <button className="button button-secondary" onClick={() => { setFormFix(null); setFormOpen(true); }}>Add your first fix</button>
          </div>
        )}
        <footer className="dashboard-footer"><span>fixdiary</span><span>Less déjà vu. More done.</span></footer>
      </main>
    </div>
  );
}

export default function App() {
  const [session, setSession] = useState(() => {
    try {
      const saved = sessionStorage.getItem("fixdiary-session");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  function authenticate(result) {
    const nextSession = { token: result.token, user: result.user };
    sessionStorage.setItem("fixdiary-session", JSON.stringify(nextSession));
    setSession(nextSession);
  }

  function logout() {
    sessionStorage.removeItem("fixdiary-session");
    setSession(null);
  }

  return session?.token && session?.user
    ? <Dashboard session={session} onLogout={logout} />
    : <AuthScreen onAuthenticated={authenticate} />;
}

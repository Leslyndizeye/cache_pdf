import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowRight,
  faArrowRightFromBracket,
  faArrowUpRightFromSquare,
  faBars,
  faCircleCheck,
  faClock,
  faCloudArrowUp,
  faDownload,
  faFileLines,
  faFolderOpen,
  faHouse,
  faMagnifyingGlass,
  faShieldHalved,
  faTriangleExclamation,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";

type Role = "admin" | "user";
type User = { name: string; role: Role };
type StatusCounts = Record<string, number>;
type DocumentItem = { id: number; file: string; status: string };
type SearchResult = { file: string; page: number; number: string | null; match: string; id: number };
type PageName = "overview" | "documents" | "archive";
type ReviewDraft = { display_name: string; upi: string };

function FinderMark({ compact = false }: { compact?: boolean }) {
  return (
    <span className={`finder-mark${compact ? " finder-mark-compact" : ""}`} aria-label="Finder">
      <span aria-hidden="true">F</span>
      <FontAwesomeIcon className="finder-mark-glass" icon={faMagnifyingGlass} aria-hidden="true" />
      <span aria-hidden="true">NDER</span>
    </span>
  );
}

function Brand({ light = false }: { light?: boolean }) {
  return <span className={`brand${light ? " brand-light" : ""}`}><span className="brand-name"><FinderMark /></span></span>;
}

function LoginScreen({ onLogin }: { onLogin: (name: string, password: string) => Promise<string | null> }) {
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const message = await onLogin(name.trim(), password);
    if (message) setError(message);
    setBusy(false);
  }

  return (
    <main className="signin-page">
      <header className="signin-page-header"><a className="signin-page-brand" href="/"><Brand light /></a><a href="/" className="back-home"><FontAwesomeIcon icon={faArrowRight} /> Back to Finder</a></header>
      <section className="signin-page-body">
        <div className="signin-page-intro"><span className="signin-page-kicker"><span /> FINDER WORKSPACE</span><h1>Welcome<br />back.</h1><p>Sign in to search, review, and open the records in your workspace.</p><div className="signin-page-detail"><FontAwesomeIcon icon={faShieldHalved} /><span>Access is protected by your Finder account.</span></div></div>
        <form className="signin-card signin-page-card" onSubmit={submit}>
          <div className="signin-card-heading"><span className="signin-icon"><FontAwesomeIcon icon={faMagnifyingGlass} /></span><div><span className="eyebrow">WELCOME BACK</span><h2>Sign in to Finder</h2></div></div>
          <label htmlFor="finder-username">Username</label>
          <input id="finder-username" autoComplete="username" value={name} onChange={(event) => setName(event.target.value)} required placeholder="Enter your username" autoFocus />
          <label htmlFor="finder-password">Password</label>
          <input id="finder-password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required placeholder="Enter your password" />
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="signin-button" type="submit" disabled={busy}>{busy ? "Signing inâ€¦" : "Sign in"}<FontAwesomeIcon icon={faArrowRight} /></button>
          <p className="signin-note"><FontAwesomeIcon icon={faShieldHalved} /> Your session is protected and private.</p>
        </form>
      </section>
      <footer className="signin-page-footer"><span>FINDER - DOCUMENT WORKSPACE</span><span>New to Finder? <a href="/register">Create a user account</a></span></footer>
    </main>
  );
}

function RegistrationScreen({ onRegister }: { onRegister: (name: string, password: string) => Promise<string | null> }) {
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    const message = await onRegister(name.trim(), password);
    if (message?.startsWith("Registration request received")) setNotice(message);
    else if (message) setError(message);
    setBusy(false);
  }
  return <main className="signin-page">
    <header className="signin-page-header"><a className="signin-page-brand" href="/"><Brand light /></a><a href="/" className="back-home"><FontAwesomeIcon icon={faArrowRight} /> Back to Finder</a></header>
    <section className="signin-page-body">
      <div className="signin-page-intro"><span className="signin-page-kicker"><span /> JOIN FINDER</span><h1>Find your<br />next record.</h1><p>Create a user account to search, open, and download documents in the Finder workspace.</p><div className="signin-page-detail"><FontAwesomeIcon icon={faShieldHalved} /><span>New accounts can search and view documents. Admin access is assigned separately.</span></div></div>
      <form className="signin-card signin-page-card" onSubmit={submit}>
        <div className="signin-card-heading"><span className="signin-icon"><FontAwesomeIcon icon={faMagnifyingGlass} /></span><div><span className="eyebrow">GET STARTED</span><h2>Create your account</h2></div></div>
        <label htmlFor="register-username">Username</label><input id="register-username" autoComplete="username" minLength={3} maxLength={32} pattern="[A-Za-z0-9_.-]+" title="Use 3-32 letters, numbers, dots, hyphens, or underscores." value={name} onChange={(event) => setName(event.target.value)} required placeholder="Choose a username" autoFocus />
        <label htmlFor="register-password">Password</label><input id="register-password" type="password" autoComplete="new-password" minLength={12} value={password} onChange={(event) => setPassword(event.target.value)} required placeholder="At least 12 characters" />
        {error && <p className="form-error" role="alert">{error}</p>}
        {notice && <p className="signin-note" role="status">{notice}</p>}
        <button className="signin-button" type="submit" disabled={busy}>{busy ? "Submitting request..." : "Request account"}<FontAwesomeIcon icon={faArrowRight} /></button><p className="signin-note"><FontAwesomeIcon icon={faShieldHalved} /> Access begins after administrator approval.</p>
      </form>
    </section>
    <footer className="signin-page-footer"><span>FINDER - DOCUMENT WORKSPACE</span><span>Already registered? <a href="/login">Sign in</a></span></footer>
  </main>;
}

function LandingPage() {
  return <main className="landing-page">
    <header className="landing-header"><a className="landing-brand" href="/" aria-label="Finder home"><Brand /></a><nav className="landing-nav" aria-label="Main navigation"><a href="#how-it-works">How it works</a><a href="#capabilities">Capabilities</a></nav><div className="landing-account-links"><a className="landing-register" href="/register">Create account</a><a className="landing-signin" href="/login">Sign in <FontAwesomeIcon icon={faArrowRight} /></a></div></header>
    <section className="landing-hero" id="home">
      <div className="landing-hero-copy"><span className="landing-kicker"><span /> DOCUMENT SEARCH, MADE CLEAR</span><div className="landing-wordmark">F<span><FontAwesomeIcon icon={faMagnifyingGlass} /></span>NDER</div><h1>Find the right record,<br /><em>without the long search.</em></h1><p>Search scanned PDFs by registration number, name, or words on the page. Open the matching document and download it when you need it.</p><div className="landing-actions"><a className="landing-primary" href="/login">Sign in to Finder <FontAwesomeIcon icon={faArrowRight} /></a><a className="landing-secondary" href="/register">Create a user account</a></div><div className="landing-proof"><span><FontAwesomeIcon icon={faMagnifyingGlass} /> Search across scanned pages</span><span><FontAwesomeIcon icon={faShieldHalved} /> Access that follows your role</span></div></div>
      <div className="landing-visual" aria-label="Illustration of searching scanned documents"><div className="archive-sheet sheet-back"><span /><span /><span /></div><div className="archive-sheet sheet-front"><div className="sheet-heading"><FontAwesomeIcon icon={faFileLines} /><span>PROPERTY RECORD</span><small>PDF</small></div><div className="sheet-lines"><i /><i /><i /><i /><i /></div><div className="sheet-highlight"><FontAwesomeIcon icon={faMagnifyingGlass} /><span>Registration number found</span><FontAwesomeIcon icon={faCircleCheck} /></div></div><div className="visual-result"><span className="result-icon"><FontAwesomeIcon icon={faFileLines} /></span><span><strong>Matching record</strong><small>Scanned page - ready to open</small></span><FontAwesomeIcon className="result-check" icon={faCircleCheck} /></div><span className="visual-caption">Search - review - open - download</span></div>
    </section>
    <section className="landing-capabilities" id="capabilities"><div className="landing-section-heading"><span className="eyebrow">A SIMPLE PATH TO THE RIGHT FILE</span><h2>From search to document,<br />in a few clear steps.</h2></div><div className="capability-grid"><article><span className="capability-icon"><FontAwesomeIcon icon={faMagnifyingGlass} /></span><h3>Search the page text</h3><p>Find words and registration details across OCR-processed scans.</p></article><article><span className="capability-icon"><FontAwesomeIcon icon={faFileLines} /></span><h3>Open the source PDF</h3><p>Review the matching page in the built-in document viewer.</p></article><article><span className="capability-icon"><FontAwesomeIcon icon={faDownload} /></span><h3>Download when needed</h3><p>Keep a copy of a document available in your workspace.</p></article></div><div className="discovery-note" id="how-it-works"><span className="eyebrow">READY TO SEARCH?</span><span>Sign in with your account or create a user account to get started.</span><a href="/register">Register for Finder <FontAwesomeIcon icon={faArrowRight} /></a></div></section>
    <footer className="landing-footer"><a className="landing-brand" href="/" aria-label="Finder home"><Brand /></a><span>Search carefully. Find clearly.</span><div><a href="/register">Create account</a><a href="/login">Sign in <FontAwesomeIcon icon={faArrowRight} /></a></div></footer>
  </main>;
}
function App() {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<StatusCounts>({});
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [documentsTotal, setDocumentsTotal] = useState(0);
  const [loadingMoreDocuments, setLoadingMoreDocuments] = useState(false);
  const [page, setPage] = useState<PageName>("overview");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searchMessage, setSearchMessage] = useState("");
  const [searching, setSearching] = useState(false);
  const [toast, setToast] = useState("");
  const [uploadMessage, setUploadMessage] = useState("");
  const [viewer, setViewer] = useState<SearchResult | null>(null);
  const [drafts, setDrafts] = useState<Record<number, ReviewDraft>>({});
  const [loading, setLoading] = useState(true);
  const [mobileNav, setMobileNav] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const meResponse = await fetch("/me");
      if (!meResponse.ok) {
        setUser(null);
        return;
      }
      const me = await meResponse.json() as User;
      setUser(me);
      const [statusResponse, documentsResponse] = await Promise.all([fetch("/status"), fetch("/documents?limit=100")]);
      if (statusResponse.ok) setStatus(await statusResponse.json() as StatusCounts);
      if (documentsResponse.ok) {
        const data = await documentsResponse.json() as { total: number; items: Array<{ id: string | number; title: string; status: string }> };
        setDocuments(data.items.map((item) => ({ id: Number(item.id), file: item.title, status: item.status })));
        setDocumentsTotal(data.total);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadWorkspace(); }, [loadWorkspace]);

  useEffect(() => {
    if (page !== "documents") return;
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setSearchMessage("Enter a UPI, registration number, name, or phrase to search.");
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const response = await fetch(`/search?q=${encodeURIComponent(trimmed)}`, { signal: controller.signal });
        if (!response.ok) throw new Error("Search is unavailable. Try again in a moment.");
        const data = await response.json() as { results: SearchResult[]; message: string };
        setResults(data.results);
        setSearchMessage(data.message);
      } catch (error) {
        if (!controller.signal.aborted) setSearchMessage(error instanceof Error ? error.message : "Search failed.");
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 300);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [page, query]);

  const counts = useMemo(() => {
    const ready = status.done ?? 0;
    const queued = status.queued ?? 0;
    const running = status.running ?? 0;
    const failed = status.failed ?? 0;
    return { total: Object.values(status).reduce((sum, count) => sum + count, 0), ready, queued, running, failed };
  }, [status]);

  async function signIn(name: string, password: string) {
    try {
      const body = new URLSearchParams({ name, password });
      const response = await fetch("/login", { method: "POST", body, redirect: "follow" });
      if (!response.ok || !response.redirected) {
        const data = await response.json().catch(() => ({})) as { detail?: string };
        return data.detail || "That username and password were not accepted. Check them and try again.";
      }
      await loadWorkspace();
      window.history.replaceState(null, "", "/");
      return null;
    } catch {
      return "Could not reach Finder. Check that the app is running and try again.";
    }
  }

  async function register(name: string, password: string) {
    try {
      const body = new URLSearchParams({ name, password });
      const response = await fetch("/register", { method: "POST", body, redirect: "follow" });
      if (response.status === 202) {
        const data = await response.json() as { message?: string };
        return data.message || "Registration request received. An administrator will review it.";
      }
      if (!response.ok) {
        const data = await response.json().catch(() => ({})) as { detail?: string };
        return data.detail || "Could not create the account. Check your details and try again.";
      }
      return "Registration request received. An administrator will review it.";
    } catch {
      return "Could not reach Finder. Check that the app is running and try again.";
    }
  }

  async function signOut() {
    await fetch("/logout", { method: "POST" });
    setUser(null);
    setPage("overview");
    setQuery("");
  }

  function runSearch(value: string) {
    setQuery(value);
    setPage("documents");
    setMobileNav(false);
  }

  async function uploadFiles(files: FileList | File[]) {
    const pdfs = Array.from(files).filter((file) => file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf"));
    if (pdfs.length !== files.length) setUploadMessage("Only PDF files can be uploaded. Convert other files to PDF first.");
    if (pdfs.length === 0) return;
    const body = new FormData();
    for (const file of pdfs) body.append("files", file);
    setUploadMessage(`Uploading ${pdfs.length} PDF${pdfs.length === 1 ? "" : "s"}â€¦`);
    try {
      const response = await fetch("/upload", { method: "POST", body });
      const data = await response.json() as Array<{ file: string; status: string }> | { detail?: string };
      if (!response.ok) throw new Error("detail" in data ? data.detail : "Upload failed. Check your account permission.");
      setUploadMessage((data as Array<{ file: string; status: string }>).map((item) => `${item.file}: ${item.status}`).join(" Â· "));
      await loadWorkspace();
    } catch (error) {
      setUploadMessage(error instanceof Error ? error.message : "Upload failed. Check the server and try again.");
    }
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (event.dataTransfer.files.length) void uploadFiles(event.dataTransfer.files);
  }

  async function loadMoreDocuments() {
    setLoadingMoreDocuments(true);
    try {
      const response = await fetch(`/documents?limit=100&offset=${documents.length}`);
      if (!response.ok) throw new Error("Could not load more documents.");
      const data = await response.json() as { total: number; items: Array<{ id: string | number; title: string; status: string }> };
      setDocuments((current) => [...current, ...data.items.map((item) => ({ id: Number(item.id), file: item.title, status: item.status }))]);
      setDocumentsTotal(data.total);
    } catch (error) {
      setToast(error instanceof Error ? error.message : "Could not load more documents.");
      window.setTimeout(() => setToast(""), 4200);
    } finally {
      setLoadingMoreDocuments(false);
    }
  }

  async function saveReview(document: DocumentItem, draft?: ReviewDraft) {
    const value = draft || drafts[document.id] || { display_name: document.file, upi: "" };
    try {
      const response = await fetch(`/review/${document.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(value),
      });
      const data = await response.json() as { message?: string; detail?: string };
      if (!response.ok) throw new Error(data.detail || "Could not save this review.");
      setToast(`Saved changes for ${document.file}`);
      window.setTimeout(() => setToast(""), 3200);
      const responseAfterSave = await fetch("/documents?limit=100");
      if (responseAfterSave.ok) {
        const refreshed = await responseAfterSave.json() as { total: number; items: Array<{ id: string | number; title: string; status: string }> };
        setDocuments(refreshed.items.map((item) => ({ id: Number(item.id), file: item.title, status: item.status })));
        setDocumentsTotal(refreshed.total);
      }
    } catch (error) {
      setToast(error instanceof Error ? error.message : "Could not save changes.");
      window.setTimeout(() => setToast(""), 4200);
    }
  }

  if (loading) return <div className="app-loading" role="status" aria-live="polite"><div className="finder-loader" aria-hidden="true"><span className="loader-page loader-page-back" /><span className="loader-page loader-page-front"><FontAwesomeIcon icon={faFileLines} /></span><span className="loader-glass"><FontAwesomeIcon icon={faMagnifyingGlass} /></span></div><strong>FINDER</strong><span>Preparing your workspaceâ€¦</span></div>;
  if (!user) {
    if (window.location.pathname === "/login") return <LoginScreen onLogin={signIn} />;
    if (window.location.pathname === "/register") return <RegistrationScreen onRegister={register} />;
    return <LandingPage />;
  }

  return (
    <div className="finder-app">
      <aside className={`sidebar${mobileNav ? " sidebar-open" : ""}`}>
        <div className="sidebar-brand"><Brand /></div>
        <div className="workspace-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          <button className={page === "overview" ? "side-link active" : "side-link"} onClick={() => { setPage("overview"); setMobileNav(false); }}><FontAwesomeIcon icon={faHouse} /> Overview</button>
          <button className={page === "documents" ? "side-link active" : "side-link"} onClick={() => { setPage("documents"); setMobileNav(false); }}><FontAwesomeIcon icon={faFileLines} /> Search documents</button>
          <button className={page === "archive" ? "side-link active" : "side-link"} onClick={() => { setPage("archive"); setMobileNav(false); }}><FontAwesomeIcon icon={faFolderOpen} /> All documents<span className="nav-count">{documents.length}</span></button>
        </nav>
        <div className="sidebar-bottom">
          <div className="storage-card"><span className="storage-icon"><FontAwesomeIcon icon={faShieldHalved} /></span><div><strong>Private workspace</strong><span>Documents are served after sign in.</span></div></div>
          <div className="profile-row"><span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span><span className="profile-copy"><strong>{user.name}</strong><small>{user.role}</small></span><button className="icon-button signout" onClick={() => void signOut()} aria-label="Sign out" title="Sign out"><FontAwesomeIcon icon={faArrowRightFromBracket} /></button></div>
        </div>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <button className="icon-button mobile-menu" onClick={() => setMobileNav(!mobileNav)} aria-label="Toggle menu"><FontAwesomeIcon icon={mobileNav ? faXmark : faBars} /></button>
          <div className="breadcrumb"><span>Finder</span><span className="crumb-slash">/</span><strong>{page === "overview" ? "Overview" : page === "documents" ? "Search" : "All documents"}</strong></div>
          <div className="topbar-actions">
            <div className="top-search"><FontAwesomeIcon icon={faMagnifyingGlass} /><input aria-label="Search documents" placeholder="Search recordsâ€¦" value={query} onChange={(event) => runSearch(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") runSearch(query); }} /></div>
            <span className="topbar-divider" />
            <span className="top-avatar" title={`${user.name} Â· ${user.role}`}>{user.name.slice(0, 1).toUpperCase()}</span>
          </div>
        </header>

        <main className="content-area">
          {page === "overview" && <Overview
            user={user}
            counts={counts}
            documents={documents}
            uploadMessage={uploadMessage}
            onChoose={() => fileInput.current?.click()}
            onDrop={onDrop}
            onSearch={runSearch}
            onNavigate={setPage}
            onOpen={(document) => setViewer({ id: document.id, file: document.file, page: 1, number: null, match: "document" })}
          />}
          {page === "documents" && <DocumentsPage
            query={query}
            results={results}
            message={searchMessage}
            searching={searching}
            onQuery={setQuery}
            onOpen={setViewer}
          />}
          {page === "archive" && <AllDocumentsPage
            documents={documents}
            total={documentsTotal}
            loadingMore={loadingMoreDocuments}
            drafts={drafts}
            canReview={user.role === "admin"}
            onDraft={(id, value) => setDrafts((previous) => ({ ...previous, [id]: { ...previous[id], ...value } }))}
            onSave={(document) => void saveReview(document)}
            onOpen={(document) => setViewer({ id: document.id, file: document.file, page: 1, number: null, match: "document" })}
            onLoadMore={() => void loadMoreDocuments()}
          />}
        </main>
        <footer className="app-footer"><span>FINDER <span className="footer-separator">Â·</span> DOCUMENT WORKSPACE</span><span>Built for careful searching</span></footer>
      </div>

      {viewer && <div className="viewer-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setViewer(null); }}>
        <section className="viewer-modal" role="dialog" aria-modal="true" aria-label={`Viewing ${viewer.file}`}>
          <header className="viewer-toolbar"><div className="viewer-title"><span className="pdf-badge">PDF</span><div><strong>{viewer.file}</strong><small>{viewer.match}{viewer.page > 1 ? ` Â· page ${viewer.page}` : ""}</small></div></div>
            <div className="viewer-actions"><a className="button button-outline" href={`/file/${viewer.id}?download=true`}><FontAwesomeIcon icon={faDownload} /> Download</a><button className="icon-button" aria-label="Close viewer" onClick={() => setViewer(null)}><FontAwesomeIcon icon={faXmark} /></button></div>
          </header>
          <iframe className="pdf-frame" title={viewer.file} src={`/file/${viewer.id}#page=${viewer.page}`} loading="lazy" />
        </section>
      </div>}
      {toast && <div className="toast" role="status"><FontAwesomeIcon icon={toast.startsWith("Saved") ? faCircleCheck : faTriangleExclamation} />{toast}</div>}
      <input ref={fileInput} className="visually-hidden" type="file" accept="application/pdf,.pdf" multiple onChange={(event) => { if (event.target.files) void uploadFiles(event.target.files); event.currentTarget.value = ""; }} />
    </div>
  );
}

function Overview({ user, counts, documents, uploadMessage, onChoose, onDrop, onSearch, onNavigate, onOpen }: {
  user: User;
  counts: { total: number; ready: number; queued: number; running: number; failed: number };
  documents: DocumentItem[];
  uploadMessage: string;
  onChoose: () => void;
  onDrop: (event: DragEvent<HTMLDivElement>) => void;
  onSearch: (query: string) => void;
  onNavigate: (page: PageName) => void;
  onOpen: (document: DocumentItem) => void;
}) {
  const [heroQuery, setHeroQuery] = useState("");
  const processing = counts.queued + counts.running;
  const topDocuments = [...documents].slice(0, 5);

  return <>
    <div className="page-heading"><div><span className="eyebrow">YOUR DOCUMENT WORKSPACE</span><h1>Good to see you, {user.name}.</h1><p>Search a record, review a document, or add a new file.</p></div><div className="heading-date"><span className="live-dot" /> Workspace online</div></div>

    <section className="search-hero">
      <div className="search-hero-glow" />
      <div className="search-hero-copy"><span className="hero-kicker"><FontAwesomeIcon icon={faMagnifyingGlass} /> THE RIGHT RECORD, RIGHT AWAY</span><h2>What are you looking for?</h2><p>Search by UPI, registration number, owner, or any phrase in a document.</p></div>
      <form className="hero-search-form" onSubmit={(event) => { event.preventDefault(); onSearch(heroQuery); }}><FontAwesomeIcon icon={faMagnifyingGlass} /><input value={heroQuery} onChange={(event) => setHeroQuery(event.target.value)} placeholder="Try a number, name, or phraseâ€¦" aria-label="Search the archive" /><button className="button" type="submit">Search <FontAwesomeIcon icon={faArrowRight} /></button></form>
      <div className="hero-hint"><span>Smart matching</span><span>UPI and ORG numbers</span><span>Scanned PDF text</span></div>
    </section>

    <section className="stat-grid" aria-label="Document status">
      <StatCard icon={faFileLines} label="Total documents" value={counts.total} tone="green" detail="In your archive" />
      <StatCard icon={faCircleCheck} label="Ready to search" value={counts.ready} tone="mint" detail="OCR complete" />
      <StatCard icon={faClock} label="In the queue" value={processing} tone="amber" detail={counts.running ? `${counts.running} processing now` : `${counts.queued} waiting`} />
      <StatCard icon={faTriangleExclamation} label="Needs attention" value={counts.failed} tone="rose" detail={counts.failed ? "OCR needs a retry" : "All clear"} />
    </section>

    <section className="dashboard-grid">
      <div className="panel recent-panel">
        <div className="panel-heading"><div><span className="eyebrow">YOUR ARCHIVE</span><h2>Recent documents</h2></div><button className="text-link" onClick={() => onNavigate("archive")}>Browse all <FontAwesomeIcon icon={faArrowRight} /></button></div>
        {topDocuments.length ? <div className="recent-list">{topDocuments.map((document) => <button className="recent-document" key={document.id} onClick={() => onOpen(document)}><span className="document-icon"><FontAwesomeIcon icon={faFileLines} /></span><span className="recent-document-name"><strong>{document.file}</strong><small>{document.status}</small></span><span className="ready-tag"><FontAwesomeIcon icon={faCircleCheck} /> {document.status}</span><FontAwesomeIcon className="row-arrow" icon={faArrowUpRightFromSquare} /></button>)}</div> : <EmptyState title="Your archive is ready" text="Upload a fake PDF to see it appear here after OCR." />}
      </div>
      <div className="dashboard-side-stack">
        {user.role === "admin" && <div className="panel upload-panel"><div className="panel-heading"><div><span className="eyebrow">ADD TO FINDER</span><h2>Upload documents</h2></div><span className="upload-icon"><FontAwesomeIcon icon={faCloudArrowUp} /></span></div><p className="muted-copy"><strong>Need a PDF from Word?</strong> In Word, choose File, then Save As, then select PDF before uploading.</p><div className="dropzone" onDragOver={(event) => event.preventDefault()} onDrop={onDrop}><span className="dropzone-icon"><FontAwesomeIcon icon={faCloudArrowUp} /></span><strong>Drop your PDFs here</strong><span>or choose files from your computer</span><button className="button button-outline" onClick={onChoose}>Choose PDFs</button><small>PDF files only Â· Multiple files supported</small></div>{uploadMessage && <p className="upload-feedback" role="status">{uploadMessage}</p>}</div>}
        <div className="panel archive-panel"><div className="panel-heading"><div><span className="eyebrow">YOUR ARCHIVE</span><h2>All documents</h2></div><button className="icon-button subtle" aria-label="Browse all documents" onClick={() => onNavigate("archive")}><FontAwesomeIcon icon={faArrowUpRightFromSquare} /></button></div>
          <p className="muted-copy">Browse uploaded files and open the document you need.</p>
          <button className="button button-outline" onClick={() => onNavigate("archive")}>View {documents.length} documents</button>
        </div>
      </div>
    </section>
  </>;
}

function StatCard({ icon, label, value, tone, detail }: { icon: typeof faFileLines; label: string; value: number; tone: string; detail: string }) {
  return <article className="stat-card"><span className={`stat-icon stat-${tone}`}><FontAwesomeIcon icon={icon} /></span><span className="stat-label">{label}</span><strong className="stat-value">{value.toLocaleString()}</strong><span className="stat-detail">{detail}</span></article>;
}

function DocumentsPage({ query, results, message, searching, onQuery, onOpen }: { query: string; results: SearchResult[]; message: string; searching: boolean; onQuery: (value: string) => void; onOpen: (result: SearchResult) => void }) {
  return <>
    <div className="page-heading"><div><span className="eyebrow">SEARCH YOUR ARCHIVE</span><h1>Find a document.</h1><p>Search text inside scanned PDFs, UPI numbers, and registration records.</p></div><span className="result-count">{results.length} {results.length === 1 ? "result" : "results"}</span></div>
    <section className="search-workspace"><div className="document-search"><FontAwesomeIcon icon={faMagnifyingGlass} /><input autoFocus value={query} onChange={(event) => onQuery(event.target.value)} placeholder="Enter a UPI, name, registration number, or phraseâ€¦" /><kbd>Search as you type</kbd></div>
      <div className="search-status">{searching ? <><span className="small-spinner" /> Searching the archiveâ€¦</> : message}</div>
      {results.length > 0 && <div className="result-list">{results.map((result) => <article className="result-card" key={`${result.id}-${result.page}-${result.match}`}><span className="result-file-icon"><FontAwesomeIcon icon={faFileLines} /></span><div className="result-main"><strong>{result.file}</strong><span>Page {result.page}{result.number ? ` Â· ${result.number}` : ""}</span></div><span className={`match-pill ${result.match === "exact" ? "match-exact" : ""}`}>{result.match}</span><div className="result-actions"><button className="button button-outline" onClick={() => onOpen(result)}><FontAwesomeIcon icon={faArrowUpRightFromSquare} /> Open</button><a className="button button-quiet" href={`/file/${result.id}?download=true`}><FontAwesomeIcon icon={faDownload} /> Download</a></div></article>)}</div>}
      {!searching && query.trim().length >= 3 && results.length === 0 && <EmptyState title="No matches yet" text="Try another spelling, a shorter phrase, or a UPI without separators." />}
    </section>
  </>;
}

function AllDocumentsPage({ documents, total, loadingMore, drafts, canReview, onDraft, onSave, onOpen, onLoadMore }: { documents: DocumentItem[]; total: number; loadingMore: boolean; drafts: Record<number, ReviewDraft>; canReview: boolean; onDraft: (id: number, value: Partial<ReviewDraft>) => void; onSave: (document: DocumentItem) => void; onOpen: (document: DocumentItem) => void; onLoadMore: () => void }) {
  return <>
    <div className="page-heading"><div><span className="eyebrow">BROWSE YOUR ARCHIVE</span><h1>All documents.</h1><p>Open a document or, as an admin, correct its display name and missing UPI.</p></div><span className="result-count">{total} documents</span></div>
    {documents.length ? <div className="archive-page-list"><section className="panel archive-group"><div className="archive-documents">{documents.map((document) => {
      const draft = drafts[document.id] || { display_name: document.file, upi: "" };
      return <article className="archive-document" key={document.id}><button className="document-title-link" onClick={() => onOpen(document)}><FontAwesomeIcon icon={faFileLines} />{document.file}<FontAwesomeIcon className="open-icon" icon={faArrowUpRightFromSquare} /></button>
        {canReview ? <div className="review-controls"><input value={draft.display_name} maxLength={80} onChange={(event) => onDraft(document.id, { display_name: event.target.value })} placeholder="Display name" aria-label={`Display name for ${document.file}`} /><input value={draft.upi} onChange={(event) => onDraft(document.id, { upi: event.target.value })} placeholder="Missing UPI (optional)" aria-label={`UPI correction for ${document.file}`} /><button className="button button-outline" onClick={() => onSave(document)}>Save</button></div> : <span className="viewer-note">View only</span>}
      </article>;
    })}</div></section><div className="mt-4 flex items-center justify-between"><span className="muted-copy">Showing {documents.length} of {total}</span>{documents.length < total && <button type="button" className="button button-outline" disabled={loadingMore} onClick={onLoadMore}>{loadingMore ? "Loading…" : "Load more"}</button>}</div></div> : <div className="panel empty-panel"><EmptyState title="No documents yet" text="Documents will appear here after upload and OCR finish." /></div>}
  </>;
}

function EmptyState({ title, text }: { title: string; text: string }) {
  return <div className="empty-state"><span className="empty-state-icon"><FontAwesomeIcon icon={faFolderOpen} /></span><strong>{title}</strong><span>{text}</span></div>;
}

export default App;

"use client";
import { useState, useEffect, useRef } from "react";
import {
  Moon,
  ImagePlus,
  Asterisk,
  ArrowUp,
  ArrowUpRight,
  Plus,
  Trash2,
  History,
  Sun,
  Download,
  LogOut,
} from "lucide-react";
import { preview, filterImage } from "./photo";
import { sample, starters } from "./samples.mjs";

function Ask({ item, send }) {
  if (item.kind === "approval")
    return (
      <div>
        <p>{item.prompt}</p>
        {item.accepted_answers.map((decision) => (
          <button
            key={decision}
            onClick={() => send({ kind: "approval", decision })}
          >
            {decision}
          </button>
        ))}
      </div>
    );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const answers = item.questions.map((q) => ({
          question_id: q.id,
          selected_option_ids: data.getAll(q.id),
          text: data.get("text-" + q.id)?.trim() || undefined,
        }));
        if (answers.some((a) => !a.text && !a.selected_option_ids.length))
          return alert("Answer each question first.");
        send({ kind: "answers", answers });
      }}
    >
      {item.questions.map((q) => (
        <div key={q.id}>
          <p>{q.text}</p>
          {q.options.map((o) => (
            <label key={o.id}>
              <input
                type={q.multiple ? "checkbox" : "radio"}
                name={q.id}
                value={o.id}
              />
              {o.label}
            </label>
          ))}
          {q.allow_text && (
            <input placeholder="Your answer" name={"text-" + q.id} />
          )}
        </div>
      ))}
      <button>Continue</button>
    </form>
  );
}

export default function Studio({ live, reviewer }) {
  const [dark, theme] = useState(false),
    [photo, attach] = useState(""),
    [loading, prepare] = useState(false);
  const [chats, set] = useState([]),
    [active, select] = useState(""),
    [draft, type] = useState(""),
    [busy, lock] = useState(false),
    [drawer, toggle] = useState(false),
    [warning, warn] = useState("");
  const field = useRef(),
    end = useRef(),
    guard = useRef(false);
  const store = live ? "muse-live" : "muse-samples";
  useEffect(() => {
    try {
      const night = localStorage.getItem("night") === "1";
      theme(night);
      document.body.classList.toggle("night", night);
      set(JSON.parse(localStorage.getItem(store) || "[]"));
    } catch {
      warn("History unavailable.");
    }
  }, []);
  const turns = chats.find((c) => c.id === active)?.turns || [];
  const last = turns.at(-1);
  const coolSample = !live && last?.media?.[0]?.url.endsWith("b.svg");
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [last, active]);
  function save(next) {
    set(next);
    try {
      localStorage.setItem(store, JSON.stringify(next));
    } catch {
      warn("Local history could not be saved.");
    }
  }
  function open(id) {
    if (busy) return;
    attach("");
    select(id);
    type("");
    toggle(false);
  }
  async function run(cmd, words) {
    if (guard.current) return;
    guard.current = true;
    lock(true);
    const id = active || crypto.randomUUID();
    select(id);
    const prompt = words || last.prompt;
    const base = words ? turns : turns.slice(0, -1);
    function update(r) {
      save([
        { id, turns: [...base, { prompt, ...r }] },
        ...chats.filter((c) => c.id !== id),
      ]);
    }
    try {
      update({ phase: "Connecting…", retry: cmd });
      if (!live) {
        await new Promise((resolve) => setTimeout(resolve, 600));
        const old = last?.media?.[0]?.url;
        if (cmd.photo)
          update({
            text: "Local preview only • no upload or AI request",
            media: [{ url: cmd.photo }],
          });
        else if (
          old &&
          (old.startsWith("data:") || /monochrome|contrast/i.test(prompt))
        )
          update({
            text: "Local color filter • no AI request",
            media: [{ url: await filterImage(old, prompt) }],
          });
        else update(sample(prompt, last?.media?.[0]));
        return;
      }
      for (let n = 0; n < 120; n++) {
        const response = await fetch("/api/agent", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(cmd),
        });
        if (response.status === 429 && cmd.action === "read") {
          const seconds = Number(response.headers.get("Retry-After")) || 1;
          update({ phase: "Waiting to check again", retry: cmd });
          await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
          continue;
        }
        const r = await response.json();
        if (r.error) {
          if (response.status === 401) {
            update({ ...last, error: r.error, retry: cmd });
            window.location.assign("/");
            return;
          }
          if (["answer", "run-plan"].includes(cmd.action) && [400, 422].includes(response.status)) {
            update({ ...last, error: r.error });
            return;
          }
          if (cmd.action === "answer" && response.status === 409) {
            cmd = { action: "read", id: cmd.id };
            continue;
          }
          update({
            ...r,
            retry: response.status === 403 || (cmd.action === "read" && r.id) ? undefined : cmd,
          });
          return;
        }
        const done =
          r.pending ||
          r.phase === "finished" ||
          ["completed", "failed", "incomplete", "cancelled"].includes(r.status);
        cmd = { action: "read", id: r.id };
        update({ ...r, retry: done ? undefined : cmd });
        if (done) return;
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }
    } catch {
      update({ error: "Connection interrupted.", retry: cmd });
    } finally {
      guard.current = false;
      lock(false);
    }
  }
  function submit(words) {
    if (loading || !words.trim() || busy || last?.pending || last?.retry)
      return;
    if (
      live &&
      photo &&
      !confirm("Upload this image to fal for a potentially paid generation?")
    )
      return;
    attach("");
    type("");
    run(
      {
        action: "create",
        key: crypto.randomUUID(),
        prompt: words.trim(),
        conversation: last?.conversation,
        previous: last?.conversation ? undefined : last?.id,
        photo,
        artifact: photo ? undefined : last?.media?.[0]?.artifact,
      },
      words.trim(),
    );
  }
  return (
    <>
      <header>
        <button className="logo" disabled={busy} onClick={() => open("")}>
          <Asterisk size={35} strokeWidth={3} />
          Muse
        </button>
        <button
          aria-label="Toggle theme"
          onClick={() => {
            document.body.classList.toggle("night", !dark);
            theme(!dark);
            try {
              localStorage.setItem("night", dark ? "0" : "1");
            } catch {}
          }}
        >
          {dark ? <Sun size={17} /> : <Moon size={17} />}
        </button>
        <small>
          {live ? "Live · fal • paid runs" : "Demo · sample artwork"}
        </small>
        <button
          disabled={busy}
          onClick={() => toggle(!drawer)}
          aria-label="History"
        >
          <History size={18} />
          <span>History</span>
        </button>
        <button className="black" disabled={busy} onClick={() => open("")}>
          <Plus size={18} /> New
        </button>
        {reviewer && (
          <form action="/api/reviewer/logout" method="post">
            <button aria-label="Sign out" title="Sign out" disabled={busy}>
              <LogOut size={17} />
            </button>
          </form>
        )}
      </header>
      {drawer && (
        <aside>
          <b>Local history</b>
          {!chats.length && <p>No conversations yet.</p>}
          {chats.map((c) => (
            <div key={c.id}>
              <button onClick={() => open(c.id)}>{c.turns[0].prompt}</button>
              <button
                aria-label="Remove from history"
                onClick={() => {
                  save(chats.filter((a) => a.id !== c.id));
                  if (c.id === active) open("");
                }}
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </aside>
      )}
      <main className={last ? "chat" : ""}>
        {!last ? (
          <>
            <div className="eyebrow">✳　IMAGE STUDIO</div>
            <h1>
              What do you <i>imagine?</i>
            </h1>
          </>
        ) : (
          <section>
            {turns.map((t, i) => (
              <article key={i}>
                <div className="bubble">{t.prompt}</div>
                <b>✳　Muse</b>
                <p aria-live="polite">{t.error || t.text || t.status}</p>
                {t.media?.map((m) => (
                  <div key={m.url}>
                    {m.video ? (
                      <video controls src={m.url} />
                    ) : (
                      <img className="output" src={m.url} alt={t.prompt} />
                    )}
                    <a
                      href={m.url}
                      download
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Download size={15} />{" "}
                      {live ? "Open original" : "Download sample"}
                    </a>
                  </div>
                ))}
                {i === turns.length - 1 &&
                  (busy ? (
                    <p role="status">{t.phase} …</p>
                  ) : t.retry ? (
                    <button onClick={() => run(t.retry)}>Resume request</button>
                  ) : t.pending ? (
                    <Ask
                      item={t.pending}
                      send={(answer) =>
                        run({
                          action: "answer",
                          key: crypto.randomUUID(),
                          id: t.id,
                          request: t.pending.id,
                          answer,
                        })
                      }
                    />
                  ) : t.plan ? (
                    <button onClick={() => run({ action: "run-plan", id: t.id, key: crypto.randomUUID() })}>
                      Review plan for {t.plan.endpoint}
                    </button>
                  ) : t.media?.length > 0 && !t.media[0].video ? (
                    <>
                      <button
                        onClick={() =>
                          submit(
                            coolSample
                              ? "Restore the original warm palette."
                              : "Rework the last image with a cooler color palette.",
                          )
                        }
                      >
                        <Sun size={15} />{" "}
                        {coolSample ? "Restore warm tones" : "Cooler tones"}
                      </button>
                      <button
                        onClick={() =>
                          submit("Make the last image monochrome.")
                        }
                      >
                        Monochrome
                      </button>
                      <button
                        onClick={() =>
                          submit("Increase contrast in the last image.")
                        }
                      >
                        Boost contrast
                      </button>
                    </>
                  ) : null)}
              </article>
            ))}
            <div ref={end} />
          </section>
        )}
        <div className="composer">
          {photo && (
            <div className="ref">
              <img src={photo} alt="Reference preview" />
              <button onClick={() => attach("")}>Remove</button>
            </div>
          )}
          <textarea
            ref={field}
            maxLength={3000}
            aria-label="Prompt"
            value={draft}
            onChange={(e) => type(e.target.value)}
            placeholder={
              last
                ? "Describe your next edit…"
                : "Describe an image you’d like to create…"
            }
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                submit(draft);
              }
            }}
          />
          <footer>
            <label className="attach" title="Attach reference">
              <ImagePlus size={19} />
              <input
                type="file"
                aria-label="Attach image"
                disabled={loading || busy || !!last?.retry || !!last?.pending}
                accept="image/jpeg,image/png,image/webp"
                onChange={async (e) => {
                  const file = e.target.files[0];
                  if (!file) return;
                  e.target.value = "";
                  prepare(true);
                  attach("");
                  try {
                    attach(await preview(file));
                  } catch (err) {
                    alert(err.message);
                  } finally {
                    prepare(false);
                  }
                }}
              />
            </label>
            {live
              ? "fal Agent · generation may cost credits"
              : "Sample mode · no credits used"}
            <button
              aria-label="Send"
              disabled={
                loading ||
                !draft.trim() ||
                busy ||
                !!last?.pending ||
                !!last?.retry
              }
              onClick={() => submit(draft)}
            >
              <ArrowUp />
            </button>
          </footer>
        </div>
        {warning}
        {!last && (
          <>
            <h3>Try a starting point</h3>
            <div className="cards">
              {starters.map(([title, text], i) => (
                <button
                  key={title}
                  onClick={() => {
                    type(text);
                    field.current.focus();
                  }}
                >
                  <img src={"/" + i + ".svg"} alt="" />
                  <div>
                    {title}
                    <ArrowUpRight size={17} />
                  </div>
                </button>
              ))}
            </div>
            <p className="note">
              {live
                ? "Keep this local session private."
                : "Preview the workflow with three illustrated samples. Custom prompts use the closest sample."}
            </p>
          </>
        )}
      </main>
    </>
  );
}

import type { Call, SequencePhase } from "@/lib/types";

export function CallCard({ call, phase }: { call: Call | null; phase: SequencePhase }) {
  if (!call) return null;
  const reply = phase === "reply" || call.kind === "reply";
  const kind = reply ? "Reply" : call.kind === "local" ? "On this machine" : "Request";
  const sending = phase !== "reply";
  const kindClass = reply ? "reply" : call.kind;
  return (
    <section className="call-card" aria-live="polite">
      <div className="call-head">
        <span className={`call-kind ${kindClass}`}>{kind}</span>
        <strong>{call.title}</strong>
      </div>
      <p className="call-route">
        {call.from} <span aria-hidden="true">→</span> {call.to}
      </p>
      <div className="call-grid">
        <div className={`call-pane${sending ? " is-live" : ""}`}>
          <h3>What is sent</h3>
          <p className="call-method">
            {call.request.method} <span>{call.request.path}</span>
          </p>
          <pre>{call.request.body}</pre>
        </div>
        <div className={`call-pane reply${sending ? "" : " is-live"}`}>
          <h3>What comes back</h3>
          <p className="call-method">
            {call.response.method} <span>{call.response.path}</span>
          </p>
          <pre>{call.response.body}</pre>
        </div>
      </div>
      <p className="learned">{call.learned}</p>
    </section>
  );
}

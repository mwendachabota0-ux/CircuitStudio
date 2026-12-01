import { useState } from 'react';
import { Check, CircuitBoard, Send } from 'lucide-react';
import './_group.css';

type Brief = {
  goal: string;
  requirements: string[];
  assumptions: string[];
  openQuestions: string[];
};

const initialBrief: Brief = {
  goal: 'Create a low-voltage status indicator that turns on a green LED when a device is active.',
  requirements: ['9V battery supply', 'Green LED', 'Single-pole toggle switch'],
  assumptions: ['Use a current-limiting resistor sized for the LED.'],
  openQuestions: ['What voltage will the connected device provide?'],
};

function BriefList({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="builder-chat__brief-block">
      <span>{title}</span>
      <ul>{items.map((item) => <li key={item}>{item}</li>)}</ul>
    </div>
  );
}

export function Current() {
  const [brief, setBrief] = useState(initialBrief);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(initialBrief);
  const hasBrief = Boolean(
    brief.goal || brief.requirements.length || brief.assumptions.length || brief.openQuestions.length,
  );

  const beginEdit = () => {
    setDraft({
      goal: brief.goal,
      requirements: [...brief.requirements],
      assumptions: [...brief.assumptions],
      openQuestions: [...brief.openQuestions],
    });
    setEditing(true);
  };

  const save = () => {
    setBrief(draft);
    setEditing(false);
  };

  const updateList = (key: 'requirements' | 'assumptions' | 'openQuestions', value: string) => {
    setDraft((current) => ({
      ...current,
      [key]: value.split('\n').map((item) => item.trim()).filter(Boolean),
    }));
  };

  return (
    <main className="notes-preview">
      <section className="notes-preview__window builder-chat" aria-label="CircuitStudio conversation preview">
        <header className="notes-preview__header">
          <div className="notes-preview__brand">
            <span className="notes-preview__mark"><CircuitBoard size={16} aria-hidden="true" /></span>
            <div className="notes-preview__brand-copy">
              <p className="notes-preview__eyebrow">Studio</p>
              <h2>Build through conversation</h2>
            </div>
          </div>
          <span className="notes-preview__saved"><span aria-hidden="true" />Saved</span>
        </header>

        <div className="builder-chat__mode-row">
          <div className="notes-preview__tabs" aria-label="Builder mode">
            <button type="button" className="is-active">Chat</button>
            <button type="button">Build</button>
          </div>
        </div>

        <div className="builder-chat__body">
          <div className="builder-chat__conversation">
            <div className="builder-chat__thread" role="log" aria-label="Conversation">
              <article className="builder-chat__message">
                <span className="builder-chat__message-label">Studio</span>
                <p>Tell me what you want this circuit to do. We can sort out the details first, then shape an editable draft.</p>
              </article>
              <article className="builder-chat__message is-user">
                <span className="builder-chat__message-label">You</span>
                <p>I need a simple indicator that shows when my device is switched on.</p>
              </article>
              <article className="builder-chat__message">
                <span className="builder-chat__message-label">Studio</span>
                <p>Got it. I’m keeping the supply, indicator, and switch together while we confirm the device voltage.</p>
              </article>
            </div>
            <div className="notes-preview__composer">
              <textarea aria-label="Message" placeholder="Describe what you are trying to make…" />
              <div className="notes-preview__composer-foot">
                <span>Enter to send · Shift+Enter for a new line</span>
                <button type="button"><Send size={12} aria-hidden="true" /> Send</button>
              </div>
            </div>
          </div>

          <aside className="builder-chat__brief" aria-label="Design brief" data-testid="panel-builder-brief">
            <div className="builder-chat__brief-heading">
              <div>
                <p className="builder-chat__eyebrow">Working notes</p>
                <h3>Design brief</h3>
              </div>
              {editing
                ? <button className="builder-chat__text-link" type="button" onClick={() => setEditing(false)}>Cancel</button>
                : <button className="builder-chat__text-link" type="button" onClick={beginEdit}>{hasBrief ? 'Edit' : 'Add notes'}</button>}
            </div>
            <div className="builder-chat__brief-scroll">
              <p className="builder-chat__brief-help">Keep the goal, requirements, assumptions, and open questions together as you refine the circuit.</p>
              {editing ? (
                <div className="builder-chat__brief-editor">
                  <label htmlFor="current-brief-goal">Goal</label>
                  <textarea id="current-brief-goal" value={draft.goal} onChange={(event) => setDraft((current) => ({ ...current, goal: event.target.value }))} />
                  <label htmlFor="current-brief-requirements">Requirements <span>one per line</span></label>
                  <textarea id="current-brief-requirements" value={draft.requirements.join('\n')} onChange={(event) => updateList('requirements', event.target.value)} />
                  <label htmlFor="current-brief-assumptions">Assumptions <span>one per line</span></label>
                  <textarea id="current-brief-assumptions" value={draft.assumptions.join('\n')} onChange={(event) => updateList('assumptions', event.target.value)} />
                  <label htmlFor="current-brief-questions">Open questions <span>one per line</span></label>
                  <textarea id="current-brief-questions" value={draft.openQuestions.join('\n')} onChange={(event) => updateList('openQuestions', event.target.value)} />
                  <button className="builder-chat__brief-save" type="button" onClick={save}><Check size={13} aria-hidden="true" /> Save notes</button>
                </div>
              ) : hasBrief ? (
                <div className="builder-chat__brief-content">
                  {brief.goal && <div className="builder-chat__brief-block"><span>Goal</span><p>{brief.goal}</p></div>}
                  {brief.requirements.length > 0 && <BriefList title="Requirements" items={brief.requirements} />}
                  {brief.assumptions.length > 0 && <BriefList title="Assumptions" items={brief.assumptions} />}
                  {brief.openQuestions.length > 0 && <BriefList title="Open questions" items={brief.openQuestions} />}
                </div>
              ) : (
                <div className="builder-chat__brief-empty">
                  <button type="button" className="builder-chat__text-link" onClick={beginEdit}>Add a starting note</button>
                </div>
              )}
            </div>
            <div className="builder-chat__brief-footer">
              <p>Available on any device you sign in to</p>
            </div>
          </aside>
        </div>
      </section>
    </main>
  );
}

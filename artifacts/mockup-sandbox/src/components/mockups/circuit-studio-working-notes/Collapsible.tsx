import { useEffect, useRef, useState } from 'react';
import { Check, CircuitBoard, ChevronLeft, ChevronRight, Send } from 'lucide-react';
import './_group.css';
import './Collapsible.css';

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

export function WorkingNotesPreview({ initiallyOpen = true }: { initiallyOpen?: boolean }) {
  const [brief, setBrief] = useState(initialBrief);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(initialBrief);
  const [notesOpen, setNotesOpen] = useState(initiallyOpen);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const reopenButtonRef = useRef<HTMLButtonElement>(null);
  const focusTargetRef = useRef<'close' | 'reopen' | null>(null);
  const hasBrief = Boolean(
    brief.goal || brief.requirements.length || brief.assumptions.length || brief.openQuestions.length,
  );

  useEffect(() => {
    const focusTarget = focusTargetRef.current;
    if (!focusTarget) return;
    focusTargetRef.current = null;
    const animationFrame = window.requestAnimationFrame(() => {
      if (focusTarget === 'close') closeButtonRef.current?.focus();
      else reopenButtonRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(animationFrame);
  }, [notesOpen]);

  const collapseNotes = () => {
    focusTargetRef.current = 'reopen';
    setNotesOpen(false);
  };

  const reopenNotes = () => {
    focusTargetRef.current = 'close';
    setNotesOpen(true);
  };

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
    <main className="notes-preview notes-preview--collapsible">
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
          {!notesOpen && (
            <button
              ref={reopenButtonRef}
              className="notes-preview__reopen"
              type="button"
              aria-label="Show Working Notes"
              aria-controls="collapsible-working-notes"
              aria-expanded={notesOpen}
              onClick={reopenNotes}
            >
              <ChevronLeft size={14} aria-hidden="true" />
              <span>Working Notes</span>
            </button>
          )}
        </div>

        <div className={`builder-chat__body${notesOpen ? '' : ' is-notes-closed'}`}>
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

          <aside
            id="collapsible-working-notes"
            className="builder-chat__brief"
            aria-label="Working Notes"
            data-testid="panel-builder-brief"
            hidden={!notesOpen}
          >
            <div className="builder-chat__brief-heading">
              <div>
                <p className="builder-chat__eyebrow">Working notes</p>
                <h3>Design brief</h3>
              </div>
              <div className="builder-chat__brief-actions">
                {editing
                  ? <button className="builder-chat__text-link" type="button" onClick={() => setEditing(false)}>Cancel</button>
                  : <button className="builder-chat__text-link" type="button" onClick={beginEdit}>{hasBrief ? 'Edit' : 'Add notes'}</button>}
                <button
                  ref={closeButtonRef}
                  className="notes-preview__panel-toggle"
                  type="button"
                  aria-label="Collapse Working Notes"
                  title="Collapse Working Notes"
                  aria-controls="collapsible-working-notes"
                  aria-expanded={notesOpen}
                  onClick={collapseNotes}
                >
                  <ChevronRight size={15} aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="builder-chat__brief-scroll">
              <p className="builder-chat__brief-help">Keep the goal, requirements, assumptions, and open questions together as you refine the circuit.</p>
              {editing ? (
                <div className="builder-chat__brief-editor">
                  <label htmlFor="collapsible-brief-goal">Goal</label>
                  <textarea id="collapsible-brief-goal" value={draft.goal} onChange={(event) => setDraft((current) => ({ ...current, goal: event.target.value }))} />
                  <label htmlFor="collapsible-brief-requirements">Requirements <span>one per line</span></label>
                  <textarea id="collapsible-brief-requirements" value={draft.requirements.join('\n')} onChange={(event) => updateList('requirements', event.target.value)} />
                  <label htmlFor="collapsible-brief-assumptions">Assumptions <span>one per line</span></label>
                  <textarea id="collapsible-brief-assumptions" value={draft.assumptions.join('\n')} onChange={(event) => updateList('assumptions', event.target.value)} />
                  <label htmlFor="collapsible-brief-questions">Open questions <span>one per line</span></label>
                  <textarea id="collapsible-brief-questions" value={draft.openQuestions.join('\n')} onChange={(event) => updateList('openQuestions', event.target.value)} />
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

export function Collapsible() {
  return <WorkingNotesPreview />;
}

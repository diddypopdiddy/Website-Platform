import React, { useState } from "react";

const WHAT_IS_AI_BLANKS = [
  {
    id: "blank_1",
    lead: "AI is computer",
    tail: "written and designed by humans.",
    correct: "code",
    options: ["code", "hardware", "magic", "noise"]
  },
  {
    id: "blank_2",
    lead: "AI performs",
    tail: "on a computer that people used to do.",
    correct: "tasks",
    options: ["tasks", "colors", "games", "sounds"]
  },
  {
    id: "blank_3",
    lead: "AI should be treated as a",
    tail: "people direct and evaluate.",
    correct: "tool",
    options: ["tool", "replacement", "teacher", "mystery"]
  },
  {
    id: "blank_4",
    lead: "People still use",
    tail: "to verify AI outputs before relying on them.",
    correct: "judgment",
    options: ["judgment", "guessing", "luck", "silence"]
  }
] as const;

const AI_HISTORY_PERIODS = [
  {
    id: "history_50s_60s",
    label: "Foundations Era (1950s-1960s)",
    milestones: [
      "Alan Turing proposes a test for machine intelligence.",
      "The perceptron helps launch early neural-network research.",
      "ELIZA shows early chatbot-style conversation."
    ]
  },
  {
    id: "history_70s_80s",
    label: "Rebuild Era (1970s-1980s)",
    milestones: [
      "Backpropagation methods improve how neural networks learn from errors.",
      "Two AI winters reduce funding when expectations outpaced results.",
      "Deep-learning work re-energizes neural network progress."
    ]
  },
  {
    id: "history_90s_00s",
    label: "Internet Scale Era (1990s-2000s)",
    milestones: [
      "Internet growth and cheaper computing expand available training data.",
      "IBM Deep Blue defeats world chess champion Garry Kasparov.",
      "Early consumer robotics and navigation tools bring AI into daily life."
    ]
  },
  {
    id: "history_10s",
    label: "Breakthrough Era (2010s)",
    milestones: [
      "Speech and language assistants (Siri, Alexa) become mainstream.",
      "IBM Watson wins Jeopardy!, highlighting language-system progress.",
      "AlphaGo and early GPT releases show major leaps in capability."
    ]
  },
  {
    id: "history_22_now",
    label: "Generative AI Era (2022-Present)",
    milestones: [
      "Public chat-based AI tools bring generative AI to the public at massive scale.",
      "AI tools quickly expand across writing, coding, image, and audio tasks.",
      "Policy, ethics, and responsible-use expectations become central."
    ]
  }
] as const;

const AI_HISTORY_EVENT_GROUPS = [
  {
    id: "history_90s_00s",
    events: AI_HISTORY_PERIODS.find((period) => period.id === "history_90s_00s")?.milestones ?? []
  },
  {
    id: "history_50s_60s",
    events: AI_HISTORY_PERIODS.find((period) => period.id === "history_50s_60s")?.milestones ?? []
  },
  {
    id: "history_22_now",
    events: AI_HISTORY_PERIODS.find((period) => period.id === "history_22_now")?.milestones ?? []
  },
  {
    id: "history_10s",
    events: AI_HISTORY_PERIODS.find((period) => period.id === "history_10s")?.milestones ?? []
  },
  {
    id: "history_70s_80s",
    events: AI_HISTORY_PERIODS.find((period) => period.id === "history_70s_80s")?.milestones ?? []
  }
] as const;

const AI_APPLICATION_MATCHES = [
  { id: "app_voice", technology: "Siri / Alexa", humanTask: "Recognize your voice" },
  { id: "app_recs", technology: "Media recommendations", humanTask: "Know your preferences personally" },
  { id: "app_checkout", technology: "Self-checkout systems", humanTask: "Handle cash at checkout" },
  { id: "app_phone_security", technology: "Phone security", humanTask: "Analyze fingerprints to unlock" },
  { id: "app_fraud", technology: "Bank fraud detection", humanTask: "Review purchase patterns for fraud" },
  { id: "app_gps", technology: "GPS navigation", humanTask: "Read maps and plan routes" },
  { id: "app_chatbots", technology: "Chat-based AI assistants", humanTask: "Produce draft language" }
] as const;

const MINI_TOKENIZER_EXAMPLE_TEXT = "realistically, I can't even begin to start something like that.";
const MINI_TOKENIZER_EXAMPLE_TOKENS = [
  { text: "real", id: 13187 },
  { text: "istically", id: 67862 },
  { text: ",", id: 11 },
  { text: " I", id: 357 },
  { text: " can't", id: 8535 },
  { text: " even", id: 1952 },
  { text: " begin", id: 4252 },
  { text: " to", id: 316 },
  { text: " start", id: 1604 },
  { text: " something", id: 3543 },
  { text: " like", id: 1299 },
  { text: " that", id: 484 },
  { text: ".", id: 13 }
] as const;
const MINI_TOKENIZER_COLORS = ["#cbc1ea", "#bee0c3", "#efd6a6", "#ebb3b3", "#b7d8ea", "#d4c9eb", "#c6e3c8", "#eedcb5"] as const;

const HOW_AI_WORKS_FLOW_STEPS = [
  {
    id: "step_1",
    phase: "Training the model",
    title: "Collect lots of examples",
    detail:
      "Developers train the model on many examples of language patterns so it can learn what kinds of words and phrases tend to go together."
  },
  {
    id: "step_2",
    phase: "Training the model",
    title: "Learn useful patterns",
    detail:
      "During training, the model keeps adjusting itself to improve how well it predicts likely next pieces of text."
  },
  {
    id: "step_3",
    phase: "Using the model",
    title: "You ask a question",
    detail:
      "When you type a prompt, the text is broken into small pieces called tokens so the model can process it."
  },
  {
    id: "step_4",
    phase: "Using the model",
    title: "Predict token by token",
    detail:
      "The model predicts one likely next token at a time, then repeats that step many times to build the full response."
  },
  {
    id: "step_5",
    phase: "Using the model",
    title: "Convert back to readable text",
    detail:
      "Those predicted tokens are turned back into normal language, which is the answer you see on screen."
  }
] as const;

export function WhatIsAiFillBlanksGame() {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);

  const total = WHAT_IS_AI_BLANKS.length;
  const completeCount = WHAT_IS_AI_BLANKS.filter((item) => Boolean(answers[item.id])).length;
  const allAnswered = completeCount === total;
  const correctCount = WHAT_IS_AI_BLANKS.filter((item) => answers[item.id] === item.correct).length;

  return (
    <div className="what-is-ai-inline">
      <p className="what-is-ai-inline-paragraph">
        {WHAT_IS_AI_BLANKS.map((item, idx) => {
          const selected = answers[item.id] ?? "";
          const showFeedback = submitted && Boolean(selected);
          const isCorrect = selected === item.correct;
          return (
            <span key={item.id} className="what-is-ai-inline-sentence">
              {item.lead}{" "}
              <span className="what-is-ai-inline-select-wrap">
                <select
                  className={`what-is-ai-inline-select ${
                    showFeedback ? (isCorrect ? "what-is-ai-inline-select-correct" : "what-is-ai-inline-select-wrong") : ""
                  }`}
                  value={selected}
                  onChange={(event) => {
                    const next = event.target.value;
                    setAnswers((prev) => ({ ...prev, [item.id]: next }));
                    setSubmitted(false);
                  }}
                >
                  <option value="">Choose</option>
                  {item.options.map((option) => (
                    <option key={`${item.id}-${option}`} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </span>{" "}
              {item.tail}
              {idx < WHAT_IS_AI_BLANKS.length - 1 ? " " : ""}
            </span>
          );
        })}
      </p>

      <div className="what-is-ai-inline-actions">
        <button type="button" className="button" disabled={!allAnswered} onClick={() => setSubmitted(true)}>
          Check answers
        </button>
        <button
          type="button"
          className="button button-secondary"
          onClick={() => {
            setAnswers({});
            setSubmitted(false);
          }}
        >
          Reset
        </button>
      </div>

      <p className="muted">Progress: {completeCount}/{total} completed</p>
      {submitted ? <p className="applications-score">Score: {correctCount}/{total}</p> : null}
    </div>
  );
}

export function AiHistoryTimelineGame() {
  const createEmptyAssignments = () =>
    Object.fromEntries(AI_HISTORY_EVENT_GROUPS.map((group) => [group.id, null])) as Record<string, string | null>;

  const [assignments, setAssignments] = useState<Record<string, string | null>>(createEmptyAssignments);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const total = AI_HISTORY_EVENT_GROUPS.length;
  const placedCount = AI_HISTORY_EVENT_GROUPS.filter((group) => Boolean(assignments[group.id])).length;
  const allPlaced = placedCount === total;
  const correctCount = AI_HISTORY_EVENT_GROUPS.filter((group) => assignments[group.id] === group.id).length;

  const placeGroup = (groupId: string, periodId: string | null) => {
    setAssignments((prev) => {
      const next = { ...prev };
      if (periodId) {
        for (const group of AI_HISTORY_EVENT_GROUPS) {
          if (next[group.id] === periodId) next[group.id] = null;
        }
      }
      next[groupId] = periodId;
      return next;
    });
    setSubmitted(false);
  };

  const onDragStartGroup = (event: React.DragEvent<HTMLElement>, groupId: string) => {
    event.dataTransfer.setData("application/x-history-group-id", groupId);
    event.dataTransfer.effectAllowed = "move";
  };

  const onDropPeriod = (event: React.DragEvent<HTMLElement>, periodId: string) => {
    event.preventDefault();
    const groupId = event.dataTransfer.getData("application/x-history-group-id");
    if (!groupId) return;
    placeGroup(groupId, periodId);
    setSelectedGroupId(null);
  };

  const onDropBank = (event: React.DragEvent<HTMLElement>) => {
    event.preventDefault();
    const groupId = event.dataTransfer.getData("application/x-history-group-id");
    if (!groupId) return;
    placeGroup(groupId, null);
    setSelectedGroupId(null);
  };

  const unassignedGroups = AI_HISTORY_EVENT_GROUPS.filter((group) => !assignments[group.id]);

  return (
    <div className="history-game">
      <h5>AI History Timeline Match</h5>

      <div className="card-inset">
        <p className="muted">Keyboard controls: use these selectors to place groups without drag and drop.</p>
        <div className="stack">
          {AI_HISTORY_EVENT_GROUPS.map((group) => (
            <label key={group.id} className="label">
              {group.events[0] ?? group.id}
              <select
                className="input"
                value={assignments[group.id] ?? ""}
                onChange={(event) => {
                  const nextPeriod = event.target.value;
                  placeGroup(group.id, nextPeriod || null);
                  setSelectedGroupId(null);
                }}
              >
                <option value="">Word bank</option>
                {AI_HISTORY_PERIODS.map((period) => (
                  <option key={`${group.id}-${period.id}`} value={period.id}>
                    {period.label}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      </div>

      <div className="history-game-bank" onDragOver={(event) => event.preventDefault()} onDrop={onDropBank}>
        <p className="muted">Milestone groups to sort</p>
        <div className="history-group-list">
          {unassignedGroups.length === 0 ? (
            <p className="muted">All groups placed. Drag one back here to adjust.</p>
          ) : (
            unassignedGroups.map((group) => (
              <button
                key={group.id}
                type="button"
                className={`history-group-card ${selectedGroupId === group.id ? "history-group-card-active" : ""}`}
                draggable
                onClick={() => setSelectedGroupId((current) => (current === group.id ? null : group.id))}
                onDragStart={(event) => onDragStartGroup(event, group.id)}
              >
                <ul>
                  {group.events.map((eventLine) => (
                    <li key={eventLine}>{eventLine}</li>
                  ))}
                </ul>
              </button>
            ))
          )}
        </div>
      </div>

      <div className="history-period-grid">
        {AI_HISTORY_PERIODS.map((period) => {
          const assignedGroup = AI_HISTORY_EVENT_GROUPS.find((group) => assignments[group.id] === period.id) ?? null;
          const isCorrect = assignedGroup ? assignedGroup.id === period.id : false;
          const showFeedback = submitted && Boolean(assignedGroup);
          return (
            <div
              key={period.id}
              className="history-period-zone"
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => onDropPeriod(event, period.id)}
              onClick={() => {
                if (!selectedGroupId) return;
                placeGroup(selectedGroupId, period.id);
                setSelectedGroupId(null);
              }}
            >
              <h6>{period.label}</h6>
              {assignedGroup ? (
                <button
                  type="button"
                  className={`history-group-card history-group-card-placed ${selectedGroupId === assignedGroup.id ? "history-group-card-active" : ""}`}
                  draggable
                  onClick={(event) => {
                    event.stopPropagation();
                    setSelectedGroupId((current) => (current === assignedGroup.id ? null : assignedGroup.id));
                  }}
                  onDragStart={(event) => onDragStartGroup(event, assignedGroup.id)}
                >
                  <ul>
                    {assignedGroup.events.map((eventLine) => (
                      <li key={eventLine}>{eventLine}</li>
                    ))}
                  </ul>
                </button>
              ) : (
                <p className="muted">Drop milestone group here</p>
              )}
              {showFeedback ? (
                <p className={`history-feedback ${isCorrect ? "history-feedback-correct" : "history-feedback-wrong"}`}>
                  {isCorrect ? "Correct match" : "Incorrect match"}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="history-actions">
        <button type="button" className="button" disabled={!allPlaced} onClick={() => setSubmitted(true)}>
          Check your work
        </button>
        <button
          type="button"
          className="button button-secondary"
          onClick={() => {
            setAssignments(createEmptyAssignments());
            setSelectedGroupId(null);
            setSubmitted(false);
          }}
        >
          Reset
        </button>
      </div>
      <p className="muted">Progress: {placedCount}/{total} placed</p>
      {submitted ? <p className="applications-score">Score: {correctCount}/{total}</p> : null}
    </div>
  );
}

export function HowAiWorksProcessWalkthrough() {
  const [activeIndex, setActiveIndex] = useState(0);
  const activeStep = HOW_AI_WORKS_FLOW_STEPS[activeIndex];

  return (
    <div className="how-works-flow">
      <h5>From Question To Answer</h5>
      <p className="muted">Click through the steps to see the full path from training to response.</p>

      <div className="how-works-step-track">
        {HOW_AI_WORKS_FLOW_STEPS.map((step, idx) => (
          <button key={step.id} type="button" className={`how-works-step-card ${activeIndex === idx ? "how-works-step-card-active" : ""}`} onClick={() => setActiveIndex(idx)}>
            <span className="how-works-step-number">{idx + 1}</span>
            <span className="how-works-step-phase">{step.phase}</span>
            <span className="how-works-step-title">{step.title}</span>
          </button>
        ))}
      </div>

      <div className="how-works-detail">
        <p className="how-works-detail-phase">{activeStep.phase}</p>
        <h6>{activeStep.title}</h6>
        <p className="muted">{activeStep.detail}</p>
      </div>

      <div className="how-works-controls">
        <button type="button" className="button button-secondary" onClick={() => setActiveIndex((current) => Math.max(0, current - 1))} disabled={activeIndex === 0}>
          Back
        </button>
        <button
          type="button"
          className="button button-secondary"
          onClick={() => setActiveIndex((current) => Math.min(HOW_AI_WORKS_FLOW_STEPS.length - 1, current + 1))}
          disabled={activeIndex === HOW_AI_WORKS_FLOW_STEPS.length - 1}
        >
          Next
        </button>
      </div>

      <p className="muted how-works-note">
        Some products also connect to tools (like web search), but the core language process is still token-by-token prediction.
      </p>
    </div>
  );
}

export function HowAiWorksTokenizerDemo() {
  const [viewMode, setViewMode] = useState<"text" | "ids">("text");
  const [selectedTokenIndex, setSelectedTokenIndex] = useState<number | null>(null);
  const tokens = MINI_TOKENIZER_EXAMPLE_TOKENS;

  React.useEffect(() => {
    if (selectedTokenIndex === null) return;
    if (selectedTokenIndex >= tokens.length) setSelectedTokenIndex(null);
  }, [tokens.length, selectedTokenIndex]);

  const displayTokenLabel = (token: string) => (token.startsWith(" ") ? `[space]${token.slice(1)}` : token);

  return (
    <div className="tokenizer-demo">
      <h4>Mini Tokenizer Demo</h4>
      <p className="muted">This example is fixed so you can focus on how text is split and mapped to token IDs.</p>

      <div className="tokenizer-fixed-input">{MINI_TOKENIZER_EXAMPLE_TEXT}</div>

      <div className="tokenizer-stats">
        <div className="tokenizer-stat">
          <span className="tokenizer-stat-label">Tokens</span>
          <span className="tokenizer-stat-value">{tokens.length}</span>
        </div>
        <div className="tokenizer-stat">
          <span className="tokenizer-stat-label">Characters</span>
          <span className="tokenizer-stat-value">{MINI_TOKENIZER_EXAMPLE_TEXT.length}</span>
        </div>
      </div>

      <div className="tokenizer-panel">
        {viewMode === "text" ? (
          <div className="tokenizer-colored-line">
            {tokens.map((token, idx) => (
              <button
                key={`${token.text}-${token.id}-${idx}`}
                type="button"
                className={`tokenizer-colored-token ${selectedTokenIndex === idx ? "tokenizer-colored-token-active" : ""}`}
                onClick={() => setSelectedTokenIndex(idx)}
                style={{ backgroundColor: MINI_TOKENIZER_COLORS[idx % MINI_TOKENIZER_COLORS.length] }}
                title={`Token ${idx + 1}: ${token.id}`}
              >
                {token.text}
              </button>
            ))}
          </div>
        ) : (
          <div className="tokenizer-id-view">
            <pre className="tokenizer-id-list">[{tokens.map((token) => token.id).join(", ")}]</pre>
          </div>
        )}

        {selectedTokenIndex !== null && selectedTokenIndex < tokens.length ? (
          <p className="tokenizer-selection">
            Selected token: <strong>{displayTokenLabel(tokens[selectedTokenIndex].text)}</strong> → ID <code>{tokens[selectedTokenIndex].id}</code>
          </p>
        ) : null}
      </div>

      <div className="tokenizer-toggle" role="tablist" aria-label="Tokenizer display mode">
        <button
          type="button"
          role="tab"
          aria-selected={viewMode === "text"}
          className={`tokenizer-toggle-button ${viewMode === "text" ? "tokenizer-toggle-button-active" : ""}`}
          onClick={() => setViewMode("text")}
        >
          Text
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={viewMode === "ids"}
          className={`tokenizer-toggle-button ${viewMode === "ids" ? "tokenizer-toggle-button-active" : ""}`}
          onClick={() => setViewMode("ids")}
        >
          Token IDs
        </button>
      </div>

      <p className="muted tokenizer-note">
        This is a teaching demo. Real models use larger token vocabularies and more complex internal calculations, but the core idea is the same: text
        is split into tokens, then predicted token by token.
      </p>
    </div>
  );
}

export function AiApplicationsMatchingGame() {
  const options = AI_APPLICATION_MATCHES.map((item) => item.humanTask);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);

  const total = AI_APPLICATION_MATCHES.length;
  const completeCount = AI_APPLICATION_MATCHES.filter((item) => Boolean(answers[item.id])).length;
  const allAnswered = completeCount === total;
  const correctCount = AI_APPLICATION_MATCHES.filter((item) => answers[item.id] === item.humanTask).length;

  return (
    <div className="applications-match">
      <h5>AI Applications Matching</h5>
      <p className="muted">Match each technology to the task a human often used to do before this kind of narrow AI.</p>

      <div className="applications-match-grid">
        {AI_APPLICATION_MATCHES.map((item) => {
          const selected = answers[item.id] ?? "";
          const isCorrect = selected === item.humanTask;
          const showFeedback = submitted && Boolean(selected);

          return (
            <div key={item.id} className="applications-match-row">
              <div className="applications-tech">{item.technology}</div>
              <label className="label applications-select-label">
                <select
                  className="input"
                  aria-label={`Match for ${item.technology}`}
                  value={selected}
                  onChange={(event) => {
                    const next = event.target.value;
                    setAnswers((prev) => ({ ...prev, [item.id]: next }));
                    setSubmitted(false);
                  }}
                >
                  <option value="">Select the matching human task</option>
                  {options.map((option) => (
                    <option key={`${item.id}-${option}`} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>
              {showFeedback ? (
                <p className={`applications-feedback ${isCorrect ? "applications-feedback-correct" : "applications-feedback-wrong"}`}>
                  {isCorrect ? "Correct" : "Try again"}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="applications-actions">
        <button type="button" className="button" disabled={!allAnswered} onClick={() => setSubmitted(true)}>
          Check matches
        </button>
        <button
          type="button"
          className="button button-secondary"
          onClick={() => {
            setAnswers({});
            setSubmitted(false);
          }}
        >
          Reset
        </button>
      </div>

      <p className="muted">
        Progress: {completeCount}/{total} matched
      </p>
      {submitted ? (
        <p className="applications-score">
          Score: {correctCount}/{total}
        </p>
      ) : null}
    </div>
  );
}

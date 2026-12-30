"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { callFor } from "@/lib/calls";
import { categories, commandById, commands, matchCommand } from "@/lib/commands";
import { filterCommands } from "@/lib/filter";
import {
  beatFill,
  beatLine,
  INTRO_MS,
  isFinished,
  nextPlaybackState,
  nextStepForward,
  readCommandHash,
  REPLY_MS,
  REQUEST_MS,
  showingReply,
} from "@/lib/playback";
import { applyTheme, currentTheme, getServerTheme, subscribeTheme, THEME_KEY } from "@/lib/theme";
import type { Command, HistoryLine, SequencePhase } from "@/lib/types";
import { CallCard } from "./CallCard";
import { SequenceStage } from "./SequenceDiagram";
import { ThemeToggle } from "./ThemeToggle";

const PRACTICE_CHIPS = [
  "kubectl get pods",
  "kubectl apply -f web-deploy.yaml",
  "kubectl scale deployment/web --replicas=5",
  "kubectl drain node-a --ignore-daemonsets",
  "kubectl logs web-2k4m",
];

const WELCOME: HistoryLine[] = [
  { kind: "muted", text: "Welcome. Type a kubectl command, or pick one below." },
  { kind: "muted", text: "Try: kubectl apply -f web-deploy.yaml" },
];

export function GuideApp() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [commandId, setCommandId] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [history, setHistory] = useState<HistoryLine[]>(WELCOME);
  const [intro, setIntro] = useState(false);
  const [phase, setPhase] = useState<SequencePhase>("request");
  const theme = useSyncExternalStore(subscribeTheme, currentTheme, getServerTheme);
  const [termValue, setTermValue] = useState("");
  const timerRef = useRef<number | null>(null);
  const introTimerRef = useRef<number | null>(null);
  const stageRef = useRef<HTMLElement | null>(null);
  const selectedRef = useRef<HTMLButtonElement | null>(null);
  const revealStageRef = useRef(false);
  const commandIdRef = useRef<string | null>(null);
  const introRef = useRef(false);
  const playingRef = useRef(false);
  const stepRef = useRef(0);
  const phaseRef = useRef<SequencePhase>("request");

  const command = commandById(commandId);
  const list = useMemo(() => filterCommands(commands, query, category), [query, category]);
  const call = command ? callFor(command.id, step) : null;
  const replyVisible = showingReply(call, phase);
  const finished = isFinished(command, step, phase, intro);
  const currentStep = command ? command.steps[step] : null;

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    playingRef.current = false;
    setPlaying(false);
  }, []);

  const clearIntroTimer = useCallback(() => {
    if (introTimerRef.current) {
      window.clearTimeout(introTimerRef.current);
      introTimerRef.current = null;
    }
  }, []);

  const revealOutput = useCallback((active: Command) => {
    setHistory((lines) => {
      if (lines.some((line) => line.forCommand === active.id && line.kind === "ok")) return lines;
      return [...lines, ...active.output.map((text) => ({ kind: "ok" as const, text, forCommand: active.id }))];
    });
  }, []);

  const startPlayback = useCallback(() => {
    const active = commandById(commandIdRef.current);
    if (!active) return;
    if (timerRef.current) window.clearTimeout(timerRef.current);
    playingRef.current = true;
    setPlaying(true);
    const advance = () => {
      const current = commandById(commandIdRef.current);
      if (!current || !playingRef.current) return;
      const next = nextPlaybackState(current, stepRef.current, phaseRef.current);
      stepRef.current = next.step;
      phaseRef.current = next.phase;
      setStep(next.step);
      setPhase(next.phase);
      if (next.done) {
        playingRef.current = false;
        setPlaying(false);
        timerRef.current = null;
        revealOutput(current);
        return;
      }
      timerRef.current = window.setTimeout(advance, next.phase === "reply" ? REPLY_MS : REQUEST_MS);
    };
    timerRef.current = window.setTimeout(advance, phaseRef.current === "reply" ? REPLY_MS : REQUEST_MS);
  }, [revealOutput]);

  const selectCommand = useCallback(
    (next: Command, typed?: string) => {
      stopTimer();
      clearIntroTimer();
      setCommandId(next.id);
      setStep(0);
      setHistory((lines) => [
        ...lines.filter((line) => line.kind === "muted" || line.prompt),
        { kind: "prompt", text: typed || next.example, prompt: true },
        { kind: "muted", text: next.summary },
      ]);
      window.location.hash = `#/command/${next.id}`;
      revealStageRef.current = true;
      setIntro(true);
      setPhase("request");
      stepRef.current = 0;
      phaseRef.current = "request";
      introRef.current = true;
      commandIdRef.current = next.id;
      introTimerRef.current = window.setTimeout(() => {
        if (commandIdRef.current !== next.id || !introRef.current) return;
        setIntro(false);
        setPhase("request");
        startPlayback();
      }, INTRO_MS);
    },
    [clearIntroTimer, startPlayback, stopTimer],
  );

  const runInput = useCallback(
    (raw: string) => {
      const text = raw.trim();
      if (!text) return;
      if (text === "help" || text === "kubectl" || text === "kubectl help") {
        setHistory((lines) => [
          ...lines,
          { kind: "prompt", text, prompt: true },
          { kind: "muted", text: "Pick a command from the list, or type one such as kubectl scale deployment/web --replicas=5" },
        ]);
        return;
      }
      if (text === "clear") {
        setHistory([]);
        return;
      }
      const matched = matchCommand(text);
      if (!matched) {
        setHistory((lines) => [
          ...lines,
          { kind: "prompt", text, prompt: true },
          { kind: "err", text: "I do not have a visual for that yet. Try kubectl get pods or kubectl apply." },
        ]);
        return;
      }
      selectCommand(matched, text);
    },
    [selectCommand],
  );

  useEffect(() => {
    commandIdRef.current = commandId;
    introRef.current = intro;
    playingRef.current = playing;
    stepRef.current = step;
    phaseRef.current = phase;
  }, [commandId, intro, playing, step, phase]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (event: MediaQueryListEvent) => {
      if (localStorage.getItem(THEME_KEY)) return;
      applyTheme(event.matches ? "dark" : "light");
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const readHash = () => {
      const id = readCommandHash(window.location.hash);
      if (!id) return;
      const next = commandById(id);
      if (next && next.id !== commandIdRef.current) selectCommand(next);
    };
    window.addEventListener("hashchange", readHash);
    readHash();
    return () => window.removeEventListener("hashchange", readHash);
  }, [selectCommand]);

  useEffect(() => {
    if (revealStageRef.current) {
      revealStageRef.current = false;
      stageRef.current?.scrollIntoView({ block: "start" });
    }
  }, [commandId]);

  useEffect(() => {
    const selected = selectedRef.current;
    if (!selected) return;
    const listEl = selected.closest(".cmd-list");
    const sidebar = selected.closest(".sidebar");
    const scroller =
      listEl instanceof HTMLElement && listEl.scrollHeight > listEl.clientHeight + 1
        ? listEl
        : sidebar instanceof HTMLElement
          ? sidebar
          : null;
    if (!scroller) return;
    const box = selected.getBoundingClientRect();
    const frame = scroller.getBoundingClientRect();
    if (box.top < frame.top) scroller.scrollTop -= frame.top - box.top + 6;
    else if (box.bottom > frame.bottom) scroller.scrollTop += box.bottom - frame.bottom + 6;
  }, [commandId, list]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      if (introTimerRef.current) window.clearTimeout(introTimerRef.current);
    };
  }, []);

  function toggleTheme() {
    applyTheme(theme === "dark" ? "light" : "dark", true);
  }

  function onPlay() {
    if (!command) return;
    if (playing || intro) {
      stopTimer();
      clearIntroTimer();
      introRef.current = false;
      setIntro(false);
      return;
    }
    introRef.current = false;
    setIntro(false);
    if (step >= command.steps.length - 1 && phase === "reply") {
      stepRef.current = 0;
      phaseRef.current = "request";
      setStep(0);
      setPhase("request");
      window.setTimeout(() => startPlayback(), 0);
    } else {
      startPlayback();
    }
  }

  function onReplay() {
    if (!command) return;
    stopTimer();
    clearIntroTimer();
    setHistory((lines) => lines.filter((line) => line.forCommand !== command.id));
    setIntro(true);
    setStep(0);
    setPhase("request");
    introRef.current = true;
    stepRef.current = 0;
    phaseRef.current = "request";
    introTimerRef.current = window.setTimeout(() => {
      if (commandIdRef.current !== command.id) return;
      introRef.current = false;
      setIntro(false);
      setPhase("request");
      startPlayback();
    }, INTRO_MS);
  }

  function onStepForward() {
    if (!command) return;
    stopTimer();
    const next = nextStepForward(command, step, phase);
    stepRef.current = next.step;
    phaseRef.current = next.phase;
    introRef.current = false;
    setStep(next.step);
    setPhase(next.phase);
    setIntro(false);
    if (next.step === command.steps.length - 1 && next.phase === "reply") revealOutput(command);
  }

  function onBeat(index: number) {
    stopTimer();
    introRef.current = false;
    stepRef.current = index;
    phaseRef.current = "request";
    setIntro(false);
    setStep(index);
    setPhase("request");
  }

  function onSelectMessage(stepIndex: number, nextPhase: SequencePhase) {
    if (!command) return;
    stopTimer();
    introRef.current = false;
    stepRef.current = stepIndex;
    phaseRef.current = nextPhase;
    setIntro(false);
    setStep(stepIndex);
    setPhase(nextPhase);
    if (stepIndex === command.steps.length - 1 && nextPhase === "reply") revealOutput(command);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = termValue;
    setTermValue("");
    runInput(value);
  }

  const applyCommand = commandById("apply");

  return (
    <>
      <a className="skip" href="#main">
        Skip to commands
      </a>
      <div className="shell">
        <header className="topbar">
          <div className="brand">
            <h1>Kubernetes Commands, Visualized</h1>
            <p>A calm guide to kubectl. Type a command and watch the API server, controllers, scheduler, kubelets, and Pods do the work.</p>
          </div>
          <div className="top-actions">
            <ThemeToggle theme={theme} onToggle={toggleTheme} />
            <div className="credit">From @PrashanthOps</div>
          </div>
        </header>

        <section className="terminal" aria-label="Practice commands">
          <div className="terminal-bar">Practice commands. This page does not touch a real cluster.</div>
          <div className="terminal-body">
            {history.slice(-8).map((line, index) =>
              line.prompt ? (
                <div className="term-line" key={`${line.text}-${index}`}>
                  <span className="prompt">Try</span> {line.text}
                </div>
              ) : (
                <div className={`term-line ${line.kind}`} key={`${line.text}-${index}`}>
                  {line.text}
                </div>
              ),
            )}
            <form className="term-form" id="term-form" onSubmit={onSubmit}>
              <label className="prompt" htmlFor="term-input">
                Try
              </label>
              <input
                id="term-input"
                name="command"
                autoComplete="off"
                spellCheck={false}
                placeholder="kubectl get pods"
                value={termValue}
                onChange={(event) => setTermValue(event.target.value)}
              />
            </form>
          </div>
          <div className="chips">
            {PRACTICE_CHIPS.map((item) => (
              <button className="chip" type="button" data-run={item} key={item} onClick={() => runInput(item)}>
                {item}
              </button>
            ))}
          </div>
        </section>

        <main className="layout" id="main">
          <aside className="panel sidebar">
            <input
              className="search"
              id="search"
              type="search"
              placeholder="Search commands"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <div className="cats">
              {categories.map((item) => (
                <button
                  className={`cat${category === item.id ? " is-on" : ""}`}
                  type="button"
                  data-cat={item.id}
                  key={item.id}
                  onClick={() => setCategory(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <p className="count">
              {list.length} command{list.length === 1 ? "" : "s"}
            </p>
            <div className="cmd-list">
              {list.length ? (
                list.map((item) => (
                  <button
                    className={`cmd${command?.id === item.id ? " is-on" : ""}`}
                    type="button"
                    data-id={item.id}
                    key={item.id}
                    ref={command?.id === item.id ? selectedRef : undefined}
                    onClick={() => selectCommand(item)}
                  >
                    <strong>{item.name}</strong>
                    <span>{item.summary}</span>
                  </button>
                ))
              ) : (
                <p className="empty">No commands match that search.</p>
              )}
            </div>
          </aside>

          <section className="panel stage" ref={stageRef}>
            {command && currentStep ? (
              <>
                <p className="kicker">{categories.find((item) => item.id === command.category)?.label ?? ""}</p>
                <h2 className="syntax">{command.syntax}</h2>
                <p className="summary">{command.summary}</p>
                <div className={`player${playing ? " is-playing" : ""}${replyVisible ? " is-reply" : ""}`}>
                  <SequenceStage
                    command={command}
                    step={step}
                    phase={phase}
                    intro={intro}
                    theme={theme}
                    label="Command sequence"
                    onSelectMessage={onSelectMessage}
                  />
                  {intro ? (
                    <div className="intro-card">
                      <p className="kicker">Now playing</p>
                      <strong>{command.example}</strong>
                      <span>{command.summary}</span>
                    </div>
                  ) : null}
                  <div className="video-chrome">
                    <div className="video-meta">
                      <span className="phase-label">
                        {intro ? "Starting" : replyVisible ? "Reply coming back" : "Request going out"}
                      </span>
                      <span className="step-label">
                        Step {step + 1} of {command.steps.length}
                      </span>
                    </div>
                    <p className="scene-banner">{currentStep.scene.banner || ""}</p>
                    <p className="caption">{currentStep.caption}</p>
                    <p className="lower-line">{call ? beatLine(call, replyVisible ? "reply" : phase) : ""}</p>
                  </div>
                </div>
                <div className="timeline" aria-label="Command timeline">
                  {command.steps.map((_, index) => (
                    <button
                      className={`beat${index === step ? " is-on" : ""}${index < step ? " is-done" : ""}`}
                      type="button"
                      data-beat={index}
                      aria-label={`Step ${index + 1}`}
                      key={index}
                      style={{ ["--fill" as string]: beatFill(index, step, phase) }}
                      onClick={() => onBeat(index)}
                    />
                  ))}
                </div>
                <div className="lesson-bar">
                  <div className="controls">
                    <button className="playbtn primary" type="button" data-action="play" onClick={onPlay}>
                      {intro || playing ? "Pause" : "Play"}
                    </button>
                    <button className="playbtn" type="button" data-action="replay" onClick={onReplay}>
                      Replay
                    </button>
                    <button className="playbtn" type="button" data-action="step" onClick={onStepForward}>
                      Step forward
                    </button>
                  </div>
                </div>
                <div className="call-host">
                  <CallCard call={call} phase={replyVisible ? "reply" : phase} />
                </div>
                <div className="meta-grid">
                  <div className="meta">
                    <h3>Example</h3>
                    <div className="example">{command.example}</div>
                  </div>
                  <div className="meta">
                    <h3>Key flags</h3>
                    <ul className="flags">
                      {command.flags.map((flag) => (
                        <li key={flag.flag}>
                          <b>{flag.flag}</b> {flag.text}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
                <div className="result-host">
                  {finished ? (
                    <div className="result">
                      <h3>What the terminal gets back</h3>
                      <pre>{command.output.join("\n")}</pre>
                    </div>
                  ) : (
                    <p className="result-wait">The terminal reply appears here when the last step finishes.</p>
                  )}
                </div>
              </>
            ) : (
              <>
                <p className="kicker">Start here</p>
                <h2>See what kubectl actually does</h2>
                <p className="home-note">
                  Kubernetes is a team of parts. kubectl talks to the API server. etcd stores API data. Controllers watch the API and create the missing objects. The scheduler picks a node and binds the Pod through the API server. The kubelet on that node starts the containers. This practice cluster already has the web app running. Commands such as apply start from an empty cluster so you can watch each request go out and each reply come back.
                </p>
                <p className="home-note">The diagram below is kubectl apply, drawn as a sequence. Time runs downward. Each arrow is one call, and the arrow back is the reply.</p>
                {applyCommand ? (
                  <SequenceStage
                    command={applyCommand}
                    complete
                    theme={theme}
                    className="home-stage"
                    label="Example sequence for kubectl apply"
                  />
                ) : null}
              </>
            )}
          </section>
        </main>
      </div>
    </>
  );
}

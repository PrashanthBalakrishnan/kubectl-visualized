"use client";

import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import {
  LANES,
  lanesFor,
  sequenceGroups,
  shortLabel,
  visibleMessages,
  type LaneId,
} from "@/lib/sequence";
import type { Command, SequencePhase } from "@/lib/types";

function laneColor(id: string): string {
  return `var(--lane-${id}, #1d4f86)`;
}

const SEQ_BG = "var(--seq-bg, #f7fafc)";
const SEQ_LINE = "var(--seq-line, #c5d4e2)";

function SequenceBoard({
  hostRef,
  command,
  step,
  phase,
  intro,
  complete,
  theme,
  onSelectMessage,
}: {
  hostRef: RefObject<HTMLDivElement | null>;
  command: Command;
  step: number;
  phase: SequencePhase;
  intro: boolean;
  complete: boolean;
  theme: string;
  onSelectMessage?: (stepIndex: number, phase: SequencePhase) => void;
}) {
  const [width, setWidth] = useState(640);
  const lanes = useMemo(() => lanesFor(command), [command]);
  const visible = useMemo(
    () => visibleMessages(command, step, phase, intro, complete),
    [command, step, phase, intro, complete],
  );

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const update = () => setWidth(Math.max(host.clientWidth || 640, lanes.length * 108));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(host);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [hostRef, lanes.length]);

  const laneWidth = width / Math.max(lanes.length, 1);
  const top = 30;
  const rowHeight = 40;
  const height = top + Math.max(visible.length, 4) * rowHeight + 28;
  const xOf = (id: string) => lanes.indexOf(id as LaneId) * laneWidth + laneWidth / 2;
  const groups = sequenceGroups(lanes);
  const seqBg = SEQ_BG;
  const seqLine = SEQ_LINE;
  void theme;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const frameId = requestAnimationFrame(() => {
      const current = host.querySelector(".seq-msg.is-current");
      if (!current || !host.isConnected) return;
      const box = current.getBoundingClientRect();
      const frame = host.getBoundingClientRect();
      host.scrollTop += box.top - frame.top - 128;
      host.scrollLeft += box.left - frame.left - 24;
      const sticky = host.querySelector(".seq-sticky")?.getBoundingClientRect();
      if (!sticky) return;
      for (const label of host.querySelectorAll(".seq-msg text")) {
        const rect = label.getBoundingClientRect();
        if (rect.bottom > sticky.top && rect.top < sticky.bottom + 2) {
          host.scrollTop -= sticky.bottom - rect.top + 6;
          break;
        }
      }
    });
    return () => cancelAnimationFrame(frameId);
  }, [hostRef, visible, width, theme, command.id, step, phase, intro, complete]);

  return (
    <div className="sequence-board" style={{ width }}>
      <div className="seq-sticky" style={{ width }}>
        <div className="seq-groups">
          {groups.map((group) => (
            <div
              key={group.name}
              className="seq-group"
              style={{ width: group.ids.length * laneWidth - 12 }}
              title={group.name}
            >
              {group.name}
            </div>
          ))}
        </div>
        <div className="seq-lanes">
          {lanes.map((id) => {
            const meta = LANES[id];
            const last = visible[visible.length - 1];
            const active = Boolean(last && (last.from === id || last.to === id));
            const color = laneColor(id);
            return (
              <div
                key={id}
                className={`seq-lane${active ? " is-active" : ""}`}
                style={{ width: laneWidth - 12, color, borderColor: color }}
                title={meta.label}
              >
                {meta.label}
              </div>
            );
          })}
        </div>
      </div>
      <svg
        className="sequence"
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
        role="img"
        aria-label={`Sequence of calls for ${command.name}`}
      >
        <defs>
          {lanes.map((id) => (
            <marker
              key={id}
              id={`arrow-${command.id}-${id}`}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" fill={laneColor(id)} />
            </marker>
          ))}
        </defs>
        <rect width={width} height={height} fill={seqBg} />
        {lanes.map((id, index) => {
          const x = index * laneWidth + laneWidth / 2;
          return <line key={id} x1={x} y1={0} x2={x} y2={height - 8} stroke={seqLine} strokeWidth="1.4" />;
        })}
        {visible.map((message, index) => {
          const y = top + index * rowHeight;
          const x1 = xOf(message.from);
          const x2 = xOf(message.to);
          const current = !complete && index === visible.length - 1;
          const color = laneColor(message.from);
          const dir = x2 >= x1 ? 1 : -1;
          const start = x1 + dir * 8;
          const end = x2 - dir * 8;
          const mid = (start + end) / 2;
          const label = shortLabel(message.label, 42);
          return (
            <g
              key={`${message.stepIndex}-${message.phase}-${message.from}-${message.to}-${index}`}
              className={`seq-msg${current ? " is-current" : ""}`}
              data-step={message.stepIndex}
              data-phase={message.phase}
              onClick={() => onSelectMessage?.(message.stepIndex, message.phase)}
            >
              <title>{message.label}</title>
              <line
                x1={start}
                y1={y}
                x2={end}
                y2={y}
                stroke={color}
                strokeWidth={current ? 2.6 : 1.7}
                markerEnd={`url(#arrow-${command.id}-${message.from})`}
              />
              <text
                x={mid}
                y={y - 7}
                textAnchor="middle"
                fill={color}
                stroke={seqBg}
                strokeWidth="4"
                paintOrder="stroke"
                fontSize="12"
              >
                {label}
              </text>
              {current ? (
                <circle r="4.5" fill={color}>
                  <animateMotion dur="1.1s" repeatCount="indefinite" path={`M ${start} ${y} L ${end} ${y}`} />
                </circle>
              ) : null}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function SequenceStage({
  command,
  step = 0,
  phase = "request",
  intro = false,
  complete = false,
  theme,
  className,
  label,
  onSelectMessage,
}: {
  command: Command;
  step?: number;
  phase?: SequencePhase;
  intro?: boolean;
  complete?: boolean;
  theme: string;
  className?: string;
  label: string;
  onSelectMessage?: (stepIndex: number, phase: SequencePhase) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  return (
    <div className={`sequence-stage${className ? ` ${className}` : ""}`} aria-label={label} ref={hostRef}>
      <SequenceBoard
        hostRef={hostRef}
        command={command}
        step={step}
        phase={phase}
        intro={intro}
        complete={complete}
        theme={theme}
        onSelectMessage={onSelectMessage}
      />
    </div>
  );
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function activeClass(scene, id, base) {
  return scene.active?.includes(id) ? `${base} is-active` : base;
}

function renderPod(scene, item) {
  const status = item.status.toLowerCase();
  const card = el("div", activeClass(scene, item.id, `pod ${status}`));
  card.dataset.id = item.id;
  card.append(el("b", "", item.name));
  card.append(el("small", "", item.status));
  card.append(el("small", "", item.image));
  card.append(el("small", "", `container ${item.container}`));
  return card;
}

export function renderDiagram(root, scene) {
  root.replaceChildren();

  const you = el("div", activeClass(scene, "you", "you-card"));
  you.dataset.id = "you";
  const youText = el("div");
  youText.append(el("strong", "", "You · kubectl"));
  youText.append(el("div", "muted", scene.you));
  const meta = el("div", "you-meta", `context ${scene.context} · namespace ${scene.namespace}`);
  you.append(youText, meta);
  root.append(you);

  if (scene.contexts) {
    const extras = el("div", "extras");
    for (const context of scene.contexts) {
      const card = el("div", context.current ? "extra is-active" : "extra");
      card.dataset.id = context.current ? "kubeconfig" : "";
      card.append(el("strong", "", context.name));
      card.append(el("div", "muted", context.current ? "current context" : "saved context"));
      extras.append(card);
    }
    root.append(extras);
  }

  const plane = el("div", "plane");
  const parts = [
    ["api", "API server", scene.control.api],
    ["etcd", "etcd", scene.control.etcd],
    ["scheduler", "Scheduler", scene.control.scheduler],
    ["controller", "Controller manager", scene.control.controller],
  ];
  for (const [id, title, detail] of parts) {
    const card = el("div", activeClass(scene, id, "comp"));
    card.dataset.id = id;
    card.append(el("strong", "", title));
    card.append(el("div", "muted", detail));
    plane.append(card);
  }
  root.append(plane);

  if (scene.pending?.length) {
    const pending = el("div", "pending-row");
    pending.append(el("div", "muted", "Pending, not on a node yet"));
    for (const item of scene.pending) pending.append(renderPod(scene, item));
    root.append(pending);
  }

  const nodes = el("div", "nodes");
  for (const item of scene.nodes) {
    const card = el(
      "article",
      activeClass(scene, item.id, `node${item.schedulable ? "" : " is-cordoned"}`),
    );
    card.dataset.id = item.id;
    const header = el("header");
    header.append(el("h3", "", item.name));
    const badge = el("span", item.schedulable ? "badge" : "badge warn", item.schedulable ? item.status : "SchedulingDisabled");
    header.append(badge);
    card.append(header);
    const kubelet = el("div", "kubelet", `kubelet · ${item.kubelet}`);
    kubelet.dataset.id = `kubelet-${item.id}`;
    card.append(kubelet);
    if (item.labels?.length) card.append(el("div", "muted", item.labels.join(" · ")));
    if (item.taints?.length) card.append(el("div", "muted", `taint ${item.taints.join(", ")}`));
    const pods = el("div", "pods");
    if (!item.pods.length) pods.append(el("div", "muted", "No Pods"));
    for (const entry of item.pods) pods.append(renderPod(scene, entry));
    card.append(pods);
    nodes.append(card);
  }
  root.append(nodes);

  if (scene.extras?.length) {
    const extras = el("div", "extras");
    for (const extra of scene.extras) {
      const card = el("div", activeClass(scene, extra.id, "extra"));
      card.dataset.id = extra.id;
      card.append(el("strong", "", extra.title));
      card.append(el("div", "muted", extra.detail));
      extras.append(card);
    }
    root.append(extras);
  }

  if (scene.banner) root.append(el("p", "banner", scene.banner));

  const legend = el("div", "legend");
  legend.append(el("span", "legend-item request", "Request moving out"));
  legend.append(el("span", "legend-item reply", "Reply coming back"));
  root.append(legend);
}

function box(container, id) {
  const target = container.querySelector(`[data-id="${CSS.escape(id)}"]`);
  if (!target) return null;
  const origin = container.getBoundingClientRect();
  const rect = target.getBoundingClientRect();
  return {
    left: rect.left - origin.left,
    top: rect.top - origin.top,
    right: rect.right - origin.left,
    bottom: rect.bottom - origin.top,
    cx: rect.left - origin.left + rect.width / 2,
    cy: rect.top - origin.top + rect.height / 2,
  };
}

function edgePoint(from, to) {
  const dx = to.cx - from.cx;
  const dy = to.cy - from.cy;
  if (Math.abs(dy) >= Math.abs(dx)) {
    return dy >= 0
      ? { x: from.cx, y: from.bottom + 16 }
      : { x: from.cx, y: from.top - 16 };
  }
  return dx >= 0
    ? { x: from.right + 2, y: from.cy }
    : { x: from.left - 2, y: from.cy };
}

function curve(from, to) {
  const start = edgePoint(from, to);
  const end = edgePoint(to, from);
  const midY = (start.y + end.y) / 2;
  const midX = (start.x + end.x) / 2;
  const vertical = Math.abs(end.y - start.y) >= Math.abs(end.x - start.x);
  const d = vertical
    ? `M ${start.x} ${start.y} C ${start.x} ${midY}, ${end.x} ${midY}, ${end.x} ${end.y}`
    : `M ${start.x} ${start.y} C ${midX} ${start.y}, ${midX} ${end.y}, ${end.x} ${end.y}`;
  return { d, labelX: midX, labelY: midY };
}

function shortLabel(link, call) {
  if (call?.request?.method) {
    const method = call.request.method;
    if (link.reply || call.kind === "reply") return call.response?.method || "reply";
    return method;
  }
  return link.label || "call";
}

export function drawLinks(wrap, scene, call, phase = "request") {
  const old = wrap.querySelector("svg.wires");
  if (old) old.remove();
  const links = scene.links?.length ? scene.links : [];
  if (!links.length) return;

  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.classList.add("wires");
  svg.setAttribute("aria-hidden", "true");
  const width = wrap.clientWidth;
  const height = wrap.clientHeight;
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);

  const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
  defs.innerHTML = `
    <marker id="arrow-request" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 0 0 L 10 5 L 0 10 z" fill="#7dd3fc"></path>
    </marker>
    <marker id="arrow-reply" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 0 0 L 10 5 L 0 10 z" fill="#2dd4bf"></path>
    </marker>
  `;
  svg.append(defs);

  links.forEach((link, index) => {
    const alreadyReply = Boolean(link.reply || call?.kind === "reply");
    const reverse = phase === "reply" && !alreadyReply;
    const from = box(wrap, reverse ? link.to : link.from);
    const to = box(wrap, reverse ? link.from : link.to);
    if (!from || !to) return;
    const reply = alreadyReply || reverse;
    const { d, labelX, labelY } = curve(from, to);

    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    path.setAttribute("marker-end", reply ? "url(#arrow-reply)" : "url(#arrow-request)");
    if (reply) path.classList.add("reply");
    svg.append(path);

    const label = shortLabel(link, index === 0 ? call : null);

    const packet = document.createElementNS("http://www.w3.org/2000/svg", "g");
    packet.classList.add("packet-group");
    const chip = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    chip.setAttribute("x", "-26");
    chip.setAttribute("y", "-10");
    chip.setAttribute("width", "52");
    chip.setAttribute("height", "20");
    chip.setAttribute("rx", "10");
    chip.classList.add("packet-chip");
    if (reply) chip.classList.add("reply");
    const chipText = document.createElementNS("http://www.w3.org/2000/svg", "text");
    chipText.setAttribute("text-anchor", "middle");
    chipText.setAttribute("y", "4");
    chipText.classList.add("packet-text");
    chipText.textContent = label.length > 10 ? label.slice(0, 9) : label;
    packet.append(chip, chipText);

    const motion = document.createElementNS("http://www.w3.org/2000/svg", "animateMotion");
    motion.setAttribute("dur", "1.8s");
    motion.setAttribute("repeatCount", "indefinite");
    motion.setAttribute("path", d);
    motion.setAttribute("begin", `${index * 0.2}s`);
    packet.append(motion);
    svg.append(packet);
  });

  wrap.prepend(svg);
}

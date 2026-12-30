import * as THREE from "three";
import { CSS2DObject, CSS2DRenderer } from "three/examples/jsm/renderers/CSS2DRenderer.js";

const COLORS = {
  navy: 0x07111f,
  box: 0x122844,
  edge: 0x7dd3fc,
  teal: 0x2dd4bf,
};

const PLACES = {
  you: new THREE.Vector3(-6.4, 0.7, 3.5),
  api: new THREE.Vector3(-3.1, 1.5, -0.4),
  etcd: new THREE.Vector3(-0.7, 1.5, -1.8),
  scheduler: new THREE.Vector3(1.8, 1.5, -0.4),
  controller: new THREE.Vector3(4.3, 1.5, -1.8),
  "node-a": new THREE.Vector3(-2.6, 0.35, 3.7),
  "node-b": new THREE.Vector3(2.6, 0.35, 3.7),
  kubeconfig: new THREE.Vector3(-8.3, 0.62, 4.7),
};

const EXTRA_SPOTS = [
  new THREE.Vector3(6.15, 0.9, 1.7),
  new THREE.Vector3(6.15, 0.9, -0.15),
  new THREE.Vector3(5.7, 0.9, 3.35),
  new THREE.Vector3(-6.2, 0.9, -1.5),
];

function label(className = "gl-label") {
  const node = document.createElement("div");
  node.className = className;
  return new CSS2DObject(node);
}

function setLabel(tag, title, detail = "") {
  tag.element.replaceChildren();
  const strong = document.createElement("b");
  strong.textContent = title;
  tag.element.append(strong);
  if (detail) {
    const small = document.createElement("small");
    small.textContent = detail;
    tag.element.append(small);
  }
}

function boxMesh(width, height, depth, color) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    new THREE.MeshStandardMaterial({
      color,
      roughness: 0.45,
      metalness: 0.15,
      emissive: 0x000000,
    }),
  );
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(mesh.geometry),
    new THREE.LineBasicMaterial({ color: COLORS.edge, transparent: true, opacity: 0.55 }),
  );
  mesh.add(edges);
  return mesh;
}

function shortPath(path) {
  if (!path) return "";
  const clean = String(path).split("?")[0];
  const parts = clean.split("/").filter(Boolean);
  if (clean.length <= 22 || parts.length < 2) return clean;
  return `/${parts.slice(-2).join("/")}`;
}

function forget(object) {
  object.traverse((child) => {
    if (child.element) child.element.remove();
  });
}

export function createClusterView(host) {
  const canvas = document.createElement("canvas");
  canvas.className = "cluster-canvas";
  const labelLayer = document.createElement("div");
  labelLayer.className = "label-layer";
  host.append(canvas, labelLayer);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setClearColor(COLORS.navy, 1);

  const labels = new CSS2DRenderer({ element: labelLayer });
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(COLORS.navy, 18, 34);

  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 80);
  camera.position.set(0.2, 8.4, 13.4);
  const look = new THREE.Vector3(0, 0.7, 1.2);
  const camGoal = camera.position.clone();
  const lookGoal = look.clone();
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  scene.add(new THREE.AmbientLight(0x9ec9e8, 0.55));
  const key = new THREE.DirectionalLight(0xd7f3ff, 1.1);
  key.position.set(4, 10, 6);
  scene.add(key);
  const rim = new THREE.PointLight(0x2dd4bf, 18, 28);
  rim.position.set(-4, 4, 2);
  scene.add(rim);

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(13, 48),
    new THREE.MeshStandardMaterial({ color: 0x0b1730, roughness: 0.9 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.02;
  scene.add(floor);

  const grid = new THREE.GridHelper(22, 22, 0x1d4e6b, 0x123044);
  grid.position.y = 0.01;
  scene.add(grid);

  const parts = {};
  function addPart(id, title, position, size) {
    const group = new THREE.Group();
    group.position.copy(position);
    const mesh = boxMesh(size[0], size[1], size[2], COLORS.box);
    group.add(mesh);
    const tag = label(id.startsWith("node-") ? "gl-label node-label" : "gl-label");
    const front = id.startsWith("node-") ? size[2] * 0.62 : 0;
    tag.position.set(0, id.startsWith("node-") ? 0.18 : size[1] * 0.78, front);
    group.add(tag);
    scene.add(group);
    parts[id] = { group, mesh, tag, title };
    setLabel(tag, title);
  }

  addPart("you", "kubectl", PLACES.you, [1.8, 0.7, 1.1]);
  addPart("api", "API server", PLACES.api, [1.7, 1.1, 1.1]);
  addPart("etcd", "etcd", PLACES.etcd, [1.5, 1.1, 1.1]);
  addPart("scheduler", "Scheduler", PLACES.scheduler, [1.7, 1.1, 1.1]);
  addPart("controller", "Controllers", PLACES.controller, [1.8, 1.1, 1.1]);
  addPart("node-a", "node-a", PLACES["node-a"], [3.7, 0.28, 2.6]);
  addPart("node-b", "node-b", PLACES["node-b"], [3.7, 0.28, 2.6]);

  const podMeshes = new Map();
  const extraMeshes = new Map();
  const nodeCounts = new Map();
  const packets = [];
  const clock = new THREE.Clock();
  let frame = 0;
  let disposed = false;
  let framed = false;
  let lastScene = null;
  let lastCall = null;
  let lastPhase = "request";

  function resize() {
    const width = host.clientWidth || 640;
    const height = host.clientHeight || 420;
    renderer.setSize(width, height, false);
    labels.setSize(width, height);
    camera.aspect = width / Math.max(height, 1);
    camera.fov = camera.aspect < 1.15 ? 54 : 40;
    camera.updateProjectionMatrix();
    if (lastScene) frameScene(true);
  }

  function worldOf(id) {
    if (parts[id]) return parts[id].group.position.clone().add(new THREE.Vector3(0, 0.7, 0));
    const pod = podMeshes.get(id);
    if (pod) return (pod.goal || pod.group.position).clone().add(new THREE.Vector3(0, 0.35, 0));
    const extra = extraMeshes.get(id);
    if (extra) return extra.group.position.clone().add(new THREE.Vector3(0, 0.45, 0));
    if (id.startsWith("kubelet-")) return worldOf(id.replace("kubelet-", ""));
    if (id === "kubectl") return worldOf("you");
    return null;
  }

  function setActive(ids) {
    const active = new Set(ids || []);
    for (const [id, part] of Object.entries(parts)) {
      const on = active.has(id) || [...active].some((item) => item === id || podMeshes.get(item)?.nodeId === id);
      part.mesh.material.emissive.setHex(on ? 0x0f766e : 0x000000);
      part.mesh.material.emissiveIntensity = on ? 0.55 : 0;
      part.tag.element.classList.toggle("is-active", on);
    }
    for (const pod of podMeshes.values()) {
      const on = active.has(pod.id);
      pod.mesh.material.emissive.setHex(on ? 0x115e59 : 0x000000);
      pod.tag.element.classList.toggle("is-active", on);
    }
    for (const extra of extraMeshes.values()) {
      const on = active.has(extra.id);
      extra.mesh.material.emissive.setHex(on ? 0x0f766e : 0x000000);
      extra.mesh.material.emissiveIntensity = on ? 0.5 : 0;
      extra.tag.element.classList.toggle("is-active", on);
    }
  }

  function syncPods(sceneState) {
    const seen = new Set();
    const placePod = (item, nodeId, index, pending, count) => {
      seen.add(item.id);
      let pod = podMeshes.get(item.id);
      if (!pod) {
        const group = new THREE.Group();
        const mesh = boxMesh(0.72, 0.46, 0.72, 0x16324f);
        const tag = label("gl-label pod-label");
        tag.position.set(0, 0.58, 0);
        group.add(mesh, tag);
        scene.add(group);
        pod = { id: item.id, group, mesh, tag, nodeId };
        podMeshes.set(item.id, pod);
        group.scale.setScalar(0.2);
        group.position.set(0, 2.4, 1.2);
      }
      pod.nodeId = nodeId;
      const compact = host.clientWidth < 620;
      const lift = pending && compact ? index * 0.55 : compact ? (index % 2) * 0.78 : (index % 2) * 0.34;
      pod.tag.position.set(0, 0.48 + lift, 0);
      setLabel(pod.tag, item.name, host.clientWidth < 620 ? "" : item.status);
      const status = item.status.toLowerCase();
      pod.mesh.material.color.setHex(status === "running" ? 0x134e4a : status === "terminating" ? 0x4c1d2a : 0x3f3a1d);
      const anchor = pending ? new THREE.Vector3(0, 1.35, 2.55) : parts[nodeId].group.position;
      const spread = count > 2 ? 1.05 : 1.2;
      const x = pending ? (index - (count - 1) / 2) * 1.35 : anchor.x + (index - (count - 1) / 2) * spread;
      const y = pending ? 1.35 : 0.64;
      const z = pending ? 2.55 : anchor.z - 0.15;
      pod.goal = new THREE.Vector3(x, y, z);
    };

    sceneState.nodes.forEach((node) => {
      nodeCounts.set(node.id, node.pods.length);
      const detail = host.clientWidth < 620 ? "" : node.schedulable ? node.kubelet : "cordoned";
      setLabel(parts[node.id].tag, node.schedulable ? node.name : `${node.name} · cordoned`, detail);
      parts[node.id].mesh.material.color.setHex(node.schedulable ? COLORS.box : 0x3f3420);
      node.pods.forEach((item, index) => placePod(item, node.id, index, false, node.pods.length));
    });
    (sceneState.pending || []).forEach((item, index, list) => placePod(item, null, index, true, list.length));

    for (const [id, pod] of podMeshes) {
      if (!seen.has(id)) {
        forget(pod.group);
        scene.remove(pod.group);
        podMeshes.delete(id);
      }
    }
  }

  function syncExtras(sceneState, call) {
    const items = [...(sceneState.extras || [])];
    const local = call && (call.kind === "local" || call.from === "kubeconfig" || call.to === "kubeconfig");
    if (sceneState.contexts || local) {
      const current = sceneState.contexts?.find((item) => item.current)?.name || sceneState.context || "local";
      items.unshift({ id: "kubeconfig", title: "kubeconfig", detail: current });
    }
    const seen = new Set();
    items.forEach((item, index) => {
      seen.add(item.id);
      let extra = extraMeshes.get(item.id);
      if (!extra) {
        const group = new THREE.Group();
        const mesh = boxMesh(1.55, 0.62, 0.9, 0x16324f);
        const tag = label("gl-label extra-label");
        tag.position.set(0, 0.58, 0);
        group.add(mesh, tag);
        scene.add(group);
        extra = { id: item.id, group, mesh, tag };
        extraMeshes.set(item.id, extra);
      }
      const spot = item.id === "kubeconfig" ? PLACES.kubeconfig : EXTRA_SPOTS[Math.min(index, EXTRA_SPOTS.length - 1)];
      extra.group.position.copy(spot);
      setLabel(extra.tag, item.title, item.detail || "");
    });
    for (const [id, extra] of extraMeshes) {
      if (!seen.has(id)) {
        forget(extra.group);
        scene.remove(extra.group);
        extraMeshes.delete(id);
      }
    }
  }

  function clearPackets() {
    for (const packet of packets) {
      forget(packet.mesh);
      scene.remove(packet.mesh);
      if (packet.line) scene.remove(packet.line);
    }
    packets.length = 0;
  }

  function linksFor(sceneState, call) {
    if (sceneState.links?.length) return sceneState.links;
    if (!call) return [];
    const local = call.kind === "local" || call.from === "kubeconfig" || call.to === "kubeconfig";
    if (!local) return [];
    const from = call.from === "kubeconfig" ? "kubeconfig" : "you";
    const to = call.to === "kubeconfig" ? "kubeconfig" : "you";
    return [{ from, to, label: call.title, reply: call.from === "kubeconfig" }];
  }

  function packetText(link, call, phase, index) {
    if (index > 0) return link.label || "call";
    if (!call) return link.label || "call";
    const returning = phase === "reply" || link.reply || call.kind === "reply";
    if (returning) return call.response?.method || "reply";
    return call.request?.method || link.label || "call";
  }

  function spawnPackets(sceneState, call, phase) {
    clearPackets();
    const links = linksFor(sceneState, call);
    links.forEach((link, index) => {
      const alreadyReply = Boolean(link.reply || call?.kind === "reply");
      const reverse = phase === "reply" && !alreadyReply;
      const fromId = reverse ? link.to : link.from;
      const toId = reverse ? link.from : link.to;
      const from = worldOf(fromId);
      const to = worldOf(toId);
      if (!from || !to) return;
      const reply = alreadyReply || reverse;
      const mid = from.clone().lerp(to, 0.5);
      mid.y += 1.7;
      const curve = new THREE.QuadraticBezierCurve3(from, mid, to);
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 16, 16),
        new THREE.MeshStandardMaterial({
          color: reply ? COLORS.teal : COLORS.edge,
          emissive: reply ? COLORS.teal : COLORS.edge,
          emissiveIntensity: 0.95,
        }),
      );
      const tag = label(reply ? "gl-label packet-label reply" : "gl-label packet-label");
      const method = packetText(link, call, phase, index);
      const path = index === 0 && call ? shortPath(reply ? call.response?.path : call.request?.path) : link.label;
      setLabel(tag, method, "");
      tag.position.set(0, host.clientWidth < 620 ? 0.78 : 0.46, 0);
      mesh.add(tag);
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(curve.getPoints(28)),
        new THREE.LineBasicMaterial({
          color: reply ? COLORS.teal : COLORS.edge,
          transparent: true,
          opacity: 0.9,
        }),
      );
      scene.add(line);
      scene.add(mesh);
      packets.push({ mesh, line, curve, offset: index * 0.16, reply });
    });
  }

  function frameScene(immediate = false) {
    const points = [];
    const take = (object) => points.push(object.getWorldPosition(new THREE.Vector3()));
    Object.values(parts).forEach((part) => take(part.group));
    podMeshes.forEach((pod) => points.push((pod.goal || pod.group.position).clone()));
    extraMeshes.forEach((extra) => take(extra.group));
    if (!points.length) return;

    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const point of points) {
      minX = Math.min(minX, point.x);
      maxX = Math.max(maxX, point.x);
      minZ = Math.min(minZ, point.z);
      maxZ = Math.max(maxZ, point.z);
    }
    const narrow = camera.aspect < 1.15;
    minX -= narrow ? 1.8 : 1.6;
    maxX += narrow ? 1.8 : 1.6;
    minZ -= narrow ? 1.3 : 1.5;
    maxZ += narrow ? 1.5 : 1.8;

    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const span = Math.max(maxX - minX, (maxZ - minZ) / Math.max(camera.aspect, 0.55), 10);
    const dist = span * (narrow ? 1.08 : 0.92) + (narrow ? 2.2 : 3.4);
    lookGoal.set(cx, narrow ? 0.55 : 0.45, cz);
    camGoal.set(cx, dist * (narrow ? 0.55 : 0.56), cz + dist * (narrow ? 0.72 : 0.82));
    if (immediate || !framed || reduceMotion) {
      camera.position.copy(camGoal);
      look.copy(lookGoal);
      camera.lookAt(look);
      framed = true;
    }
  }

  function setScene(sceneState, call, phase = "request") {
    lastScene = sceneState;
    lastCall = call;
    lastPhase = phase;
    const youDetail = host.clientWidth >= 620 && sceneState.you && sceneState.you.length < 28 ? sceneState.you : "";
    setLabel(parts.you.tag, "kubectl", youDetail);
    setLabel(parts.api.tag, "API server");
    setLabel(parts.etcd.tag, "etcd");
    setLabel(parts.scheduler.tag, "Scheduler");
    setLabel(parts.controller.tag, "Controllers");
    syncPods(sceneState);
    syncExtras(sceneState, call);
    setActive(sceneState.active);
    spawnPackets(sceneState, call, phase);
    frameScene(false);
  }

  function tick() {
    if (disposed) return;
    frame = requestAnimationFrame(tick);
    if (document.hidden) return;
    const t = clock.getElapsedTime();
    const ease = reduceMotion ? 1 : 0.05;
    camera.position.lerp(camGoal, ease);
    look.lerp(lookGoal, reduceMotion ? 1 : 0.07);
    camera.lookAt(look);

    for (const pod of podMeshes.values()) {
      if (pod.goal) pod.group.position.lerp(pod.goal, reduceMotion ? 1 : 0.12);
      pod.group.scale.lerp(new THREE.Vector3(1, 1, 1), reduceMotion ? 1 : 0.12);
    }

    for (const packet of packets) {
      const u = reduceMotion ? 0.55 : (t * 0.42 + packet.offset) % 1;
      packet.mesh.position.copy(packet.curve.getPoint(u));
    }

    renderer.render(scene, camera);
    labels.render(scene, camera);
  }

  resize();
  tick();
  const observer = new ResizeObserver(resize);
  observer.observe(host);

  return {
    setScene,
    resize,
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      clearPackets();
      forget(scene);
      renderer.dispose();
      renderer.forceContextLoss?.();
      host.replaceChildren();
    },
  };
}

export function webglAvailable() {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl") || canvas.getContext("experimental-webgl"));
  } catch {
    return false;
  }
}

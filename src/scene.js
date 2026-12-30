export function pod(id, name, status, image, extra = {}) {
  return {
    id,
    name,
    status,
    image,
    ready: status === "Running",
    container: status === "Running" ? "running" : status === "Pending" ? "waiting" : "stopped",
    ...extra,
  };
}

export function node(id, name, pods, extra = {}) {
  return {
    id,
    name,
    status: "Ready",
    schedulable: true,
    labels: ["node-role=worker"],
    taints: [],
    kubelet: "Watching pods",
    pods,
    ...extra,
  };
}

export function baseScene() {
  return {
    context: "prod",
    namespace: "default",
    you: "Ready to send a command",
    control: {
      api: "Idle",
      etcd: "Cluster state stored",
      scheduler: "Watching for unbound pods",
      controller: "Watching desired state",
    },
    nodes: [
      node("node-a", "node-a", [
        pod("web-2k4m", "web-2k4m", "Running", "nginx:1.27"),
        pod("web-9p1c", "web-9p1c", "Running", "nginx:1.27"),
      ]),
      node("node-b", "node-b", [pod("web-7n3q", "web-7n3q", "Running", "nginx:1.27")]),
    ],
    pending: [],
    links: [],
    active: [],
    extras: [],
    banner: "",
    contexts: null,
  };
}

export function emptyWorkloadScene() {
  const scene = baseScene();
  scene.nodes = [
    node("node-a", "node-a", []),
    node("node-b", "node-b", []),
  ];
  scene.banner = "No web Deployment yet";
  return scene;
}

export function clone(value) {
  return structuredClone(value);
}

export function patch(scene, changes) {
  const next = clone(scene);
  if (changes.context) next.context = changes.context;
  if (changes.namespace) next.namespace = changes.namespace;
  if (changes.you) next.you = changes.you;
  if (changes.banner !== undefined) next.banner = changes.banner;
  if (changes.control) next.control = { ...next.control, ...changes.control };
  if (changes.links) next.links = changes.links;
  if (changes.active) next.active = changes.active;
  if (changes.extras) next.extras = changes.extras;
  if (changes.pending) next.pending = changes.pending;
  if (changes.contexts !== undefined) next.contexts = changes.contexts;
  if (changes.nodes) next.nodes = changes.nodes;
  if (changes.node) {
    next.nodes = next.nodes.map((item) =>
      item.id === changes.node.id ? { ...item, ...changes.node, pods: changes.node.pods ?? item.pods } : item,
    );
  }
  return next;
}

export function setPods(scene, nodeId, pods) {
  return patch(scene, { node: { id: nodeId, pods } });
}

export function findPod(scene, podId) {
  for (const item of scene.nodes) {
    const found = item.pods.find((entry) => entry.id === podId);
    if (found) return { node: item, pod: found };
  }
  return null;
}

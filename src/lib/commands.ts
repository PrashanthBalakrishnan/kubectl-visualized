import { baseScene, emptyWorkloadScene, patch, pod, clone } from "./scene";
import type { Category, Command, CommandStep, Scene, SceneLink, ScenePatch } from "./types";

const running = (): Scene => baseScene();

function withLinks(scene: Scene, links: SceneLink[], active: string[], extras: ScenePatch = {}): Scene {
  return patch(scene, { links, active, ...extras });
}

function step(caption: string, scene: Scene): CommandStep {
  return { caption, scene };
}

function applyStory() {
  const start = emptyWorkloadScene();
  const s1 = withLinks(
    patch(start, { you: "Sending apply", banner: "Reading web-deploy.yaml" }),
    [{ from: "you", to: "api", label: "apply Deployment" }],
    ["you", "api"],
    { control: { api: "Receiving the request" } },
  );
  const s2 = withLinks(
    patch(s1, { you: "Waiting for the API" }),
    [{ from: "api", to: "etcd", label: "store Deployment" }],
    ["api", "etcd"],
    { control: { api: "Authenticated and authorized", etcd: "Writing Deployment web" } },
  );
  const s3 = withLinks(
    patch(s2, { banner: "Deployment web stored, replicas: 3" }),
    [{ from: "etcd", to: "controller", label: "new Deployment" }],
    ["etcd", "controller"],
    { control: { etcd: "Deployment web saved", controller: "Creating a ReplicaSet" } },
  );
  const pending = [
    pod("web-2k4m", "web-2k4m", "Pending", "nginx:1.27"),
    pod("web-9p1c", "web-9p1c", "Pending", "nginx:1.27"),
    pod("web-7n3q", "web-7n3q", "Pending", "nginx:1.27"),
  ];
  const s4 = withLinks(
    patch(s3, { pending, banner: "3 Pods created, waiting for a node" }),
    [{ from: "controller", to: "api", label: "create Pods" }],
    ["controller", "api"],
    { control: { controller: "ReplicaSet asks for 3 Pods", api: "Pods recorded as Pending" } },
  );
  const s5 = withLinks(
    patch(s4, { banner: "Scheduler is choosing nodes" }),
    [{ from: "api", to: "scheduler", label: "unbound Pods" }],
    ["scheduler", "api"],
    { control: { scheduler: "Scoring node-a and node-b" } },
  );
  const placed = patch(s5, {
    pending: [],
    banner: "Pods bound. Kubelets are starting containers.",
    nodes: [
      {
        ...s5.nodes[0],
        kubelet: "Pulling nginx:1.27",
        pods: [
          pod("web-2k4m", "web-2k4m", "Pending", "nginx:1.27", { container: "creating" }),
          pod("web-9p1c", "web-9p1c", "Pending", "nginx:1.27", { container: "creating" }),
        ],
      },
      {
        ...s5.nodes[1],
        kubelet: "Pulling nginx:1.27",
        pods: [pod("web-7n3q", "web-7n3q", "Pending", "nginx:1.27", { container: "creating" })],
      },
    ],
  });
  const s6 = withLinks(
    placed,
    [{ from: "scheduler", to: "api", label: "bind Pods" }],
    ["scheduler", "api", "node-a", "node-b"],
    { control: { scheduler: "Binding through the API server", api: "Node names written on the Pods" } },
  );
  const ready = running();
  const s7 = withLinks(
    patch(ready, {
      you: "Deployment is live",
      banner: "All 3 Pods are Ready",
      nodes: ready.nodes.map((item) => ({ ...item, kubelet: "Containers running" })),
    }),
    [
      { from: "node-a", to: "api", label: "Pod Ready", reply: true },
      { from: "node-b", to: "api", label: "Pod Ready", reply: true },
    ],
    ["node-a", "node-b", "api"],
    { control: { api: "Status updated", controller: "3 of 3 replicas available" } },
  );
  return [
    step("kubectl reads your YAML and sends the Deployment to the API server.", s1),
    step("The API server checks who you are, then stores the Deployment in etcd.", s2),
    step("The deployment controller notices the new object and creates a ReplicaSet.", s3),
    step("The ReplicaSet controller creates 3 Pods. They are Pending until a node is chosen.", s4),
    step("The scheduler watches for Pods with no node, then filters and scores the nodes.", s5),
    step("The scheduler binds each Pod by telling the API server which node it chose. apply has already returned once the Deployment was stored.", s6),
    step("Each kubelet watches the API server, starts its assigned containers, and reports status. Ready means the containers passed their readiness checks.", s7),
  ];
}

function getStory() {
  const start = running();
  const s1 = withLinks(
    patch(start, { you: "Asking for Pods" }),
    [{ from: "you", to: "api", label: "GET pods" }],
    ["you", "api"],
    { control: { api: "Listing Pods in default" } },
  );
  const s2 = withLinks(
    s1,
    [{ from: "api", to: "etcd", label: "read Pods" }],
    ["api", "etcd"],
    { control: { etcd: "Returning Pod records" } },
  );
  const s3 = withLinks(
    patch(s2, { you: "Showing the Pod list", banner: "Read-only. Nothing in the cluster changed." }),
    [{ from: "api", to: "you", label: "pod list", reply: true }],
    ["api", "you"],
    { control: { api: "Reply sent" } },
  );
  return [
    step("kubectl asks the API server for the Pods in the current namespace.", s1),
    step("The API server reads the latest Pod records from etcd.", s2),
    step("The list comes back to your terminal. get never changes the cluster.", s3),
  ];
}

function describeStory() {
  const start = running();
  const s1 = withLinks(
    patch(start, { you: "Describing web-2k4m" }),
    [{ from: "you", to: "api", label: "GET pod + events" }],
    ["you", "api", "web-2k4m"],
    { control: { api: "Gathering Pod details" } },
  );
  const s2 = withLinks(
    patch(s1, {
      banner: "Events: Scheduled, Pulled, Created, Started",
      nodes: start.nodes.map((item) =>
        item.id === "node-a" ? { ...item, kubelet: "Status already stored on the Pod" } : item,
      ),
    }),
    [{ from: "api", to: "etcd", label: "read Events" }],
    ["node-a", "api"],
    { control: { api: "Joining spec, status, and events" } },
  );
  const s3 = withLinks(
    patch(s2, { you: "Reading the full picture" }),
    [{ from: "api", to: "you", label: "describe output", reply: true }],
    ["you", "api"],
  );
  return [
    step("describe asks the API server for one object, not just its name.", s1),
    step("kubectl also reads the Events already stored for that object. describe does not query the kubelet.", s2),
    step("You get a readable report: image, node, restarts, and what happened last.", s3),
  ];
}

function contextsStory() {
  const start = patch(running(), {
    contexts: [
      { name: "dev", current: false },
      { name: "prod", current: true },
    ],
    you: "Reading local kubeconfig",
    banner: "This command stays on your laptop. The cluster is not contacted.",
  });
  return [
    step("kubectl opens your kubeconfig file on this machine.", start),
    step(
      "It lists every saved context and marks the one kubectl will use next.",
      patch(start, { you: "Current context is prod" }),
    ),
  ];
}

function switchContextStory() {
  const start = patch(running(), {
    context: "dev",
    contexts: [
      { name: "dev", current: true },
      { name: "prod", current: false },
    ],
    you: "Currently talking to dev",
    banner: "Commands go to the dev cluster",
  });
  const s1 = patch(start, {
    you: "Switching context",
    banner: "Updating kubeconfig only",
  });
  const s2 = patch(running(), {
    context: "prod",
    contexts: [
      { name: "dev", current: false },
      { name: "prod", current: true },
    ],
    you: "Now talking to prod",
    banner: "Later commands will hit the prod API server",
  });
  return [
    step("use-context edits your local kubeconfig. No Pods move.", s1),
    step("The current context is now prod, so the next kubectl command talks to that cluster.", s2),
  ];
}

function clusterInfoStory() {
  const start = running();
  const s1 = withLinks(
    patch(start, { you: "Asking where the cluster lives" }),
    [{ from: "you", to: "api", label: "cluster-info" }],
    ["you", "api"],
    { control: { api: "Sharing control plane addresses" } },
  );
  const s2 = withLinks(
    patch(s1, { banner: "Control plane is reachable", you: "Cluster answered" }),
    [{ from: "api", to: "you", label: "API and DNS URLs", reply: true }],
    ["api", "you"],
  );
  return [
    step("cluster-info prints the API server address from your kubeconfig, then lists services labeled kubernetes.io/cluster-service=true.", s1),
    step("A reply means kubectl can reach this cluster with your current context.", s2),
  ];
}

function versionStory() {
  const start = running();
  const s1 = withLinks(
    patch(start, { you: "Checking versions" }),
    [{ from: "you", to: "api", label: "GET /version" }],
    ["you", "api"],
    { control: { api: "Reporting server version" } },
  );
  const s2 = withLinks(
    patch(s1, { you: "Client and server versions shown", banner: "Useful before you upgrade or file a bug" }),
    [{ from: "api", to: "you", label: "server version", reply: true }],
    ["you"],
  );
  return [
    step("kubectl prints its own version, then asks the API server for the server version.", s1),
    step("kubectl is supported within one minor version of the API server, older or newer.", s2),
  ];
}

function createDeployStory() {
  const steps = applyStory();
  return [
    step("create deployment builds a Deployment object for you, without a YAML file.", steps[0].scene),
    ...steps.slice(1),
  ];
}

function runStory() {
  const start = emptyWorkloadScene();
  const s1 = withLinks(
    patch(start, { you: "Starting one Pod" }),
    [{ from: "you", to: "api", label: "create Pod nginx" }],
    ["you", "api"],
    { control: { api: "Creating Pod nginx" } },
  );
  const s2 = withLinks(
    patch(s1, {
      pending: [pod("nginx", "nginx", "Pending", "nginx")],
      banner: "A bare Pod, not a Deployment",
    }),
    [{ from: "api", to: "scheduler", label: "unbound Pod" }],
    ["scheduler"],
    { control: { scheduler: "Picking a node", etcd: "Pod nginx stored" } },
  );
  const s3 = withLinks(
    patch(s2, {
      pending: [],
      nodes: [
        { ...s2.nodes[0], kubelet: "Starting nginx", pods: [pod("nginx", "nginx", "Pending", "nginx", { container: "creating" })] },
        s2.nodes[1],
      ],
    }),
    [{ from: "scheduler", to: "api", label: "bind nginx" }],
    ["node-a"],
  );
  const s4 = withLinks(
    patch(s3, {
      banner: "Pod nginx is Running. If it dies, nothing recreates it.",
      nodes: [
        { ...s3.nodes[0], kubelet: "nginx running", pods: [pod("nginx", "nginx", "Running", "nginx")] },
        s3.nodes[1],
      ],
      you: "Pod is up",
    }),
    [{ from: "node-a", to: "api", label: "Running", reply: true }],
    ["node-a", "api"],
  );
  return [
    step("kubectl run asks the API server to create a single Pod.", s1),
    step("The Pod is stored, then the scheduler looks for a node.", s2),
    step("The scheduler binds the Pod through the API server. The kubelet on that node then starts the container.", s3),
    step("The Pod is Running. The default restart policy is Always, so the kubelet restarts the container if it exits. No controller recreates the Pod if the Pod itself is deleted.", s4),
  ];
}

function deleteStory() {
  const start = running();
  const s1 = withLinks(
    patch(start, { you: "Deleting Pod web-7n3q" }),
    [{ from: "you", to: "api", label: "DELETE pod" }],
    ["you", "api", "web-7n3q"],
    { control: { api: "Marking web-7n3q for deletion" } },
  );
  const s2 = withLinks(
    patch(s1, {
      nodes: start.nodes.map((item) =>
        item.id === "node-b"
          ? { ...item, kubelet: "Stopping web-7n3q", pods: [pod("web-7n3q", "web-7n3q", "Terminating", "nginx:1.27")] }
          : item,
      ),
      banner: "The kubelet is shutting the container down",
    }),
    [{ from: "api", to: "node-b", label: "stop Pod" }],
    ["node-b"],
  );
  const s3 = withLinks(
    patch(s2, {
      nodes: s2.nodes.map((item) => (item.id === "node-b" ? { ...item, pods: [], kubelet: "Pod removed" } : item)),
      banner: "ReplicaSet sees only 2 Pods and wants 3",
    }),
    [{ from: "api", to: "controller", label: "Pod gone" }],
    ["controller"],
    { control: { controller: "Creating a replacement Pod" } },
  );
  const s4 = withLinks(
    patch(s3, {
      pending: [pod("web-4h2p", "web-4h2p", "Pending", "nginx:1.27")],
      banner: "Replacement Pod is Pending",
    }),
    [{ from: "controller", to: "api", label: "create replacement" }],
    ["controller", "api"],
  );
  const s5 = withLinks(
    patch(running(), {
      you: "Still 3 Ready Pods",
      banner: "The Deployment replaced the Pod you deleted",
      nodes: [
        start.nodes[0],
        { ...start.nodes[1], pods: [pod("web-4h2p", "web-4h2p", "Running", "nginx:1.27")], kubelet: "Replacement running" },
      ],
    }),
    [{ from: "node-b", to: "api", label: "Ready", reply: true }],
    ["node-b", "controller"],
    { control: { controller: "3 of 3 replicas" } },
  );
  return [
    step("delete asks the API server to remove the Pod. By default kubectl waits until the Pod is gone.", s1),
    step("The kubelet sees the deletion and stops the container. The default grace period is 30 seconds.", s2),
    step("After the Pod is gone, delete can return. A Deployment still wants 3 replicas, so the ReplicaSet controller notices the gap.", s3),
    step("A replacement Pod is created and waits for the scheduler. That replacement is not part of the delete output.", s4),
    step("The new Pod starts. Deleting one Pod does not shrink a Deployment.", s5),
  ];
}

function scaleStory() {
  const start = running();
  const s1 = withLinks(
    patch(start, { you: "Scaling web to 5" }),
    [{ from: "you", to: "api", label: "replicas: 5" }],
    ["you", "api"],
    { control: { api: "Updating Deployment web" } },
  );
  const s2 = withLinks(
    patch(s1, { banner: "Desired replicas saved as 5" }),
    [{ from: "api", to: "etcd", label: "store replicas=5" }],
    ["etcd", "controller"],
    { control: { etcd: "replicas: 5", controller: "3 running, 5 desired" } },
  );
  const s3 = withLinks(
    patch(s2, {
      pending: [
        pod("web-4h2p", "web-4h2p", "Pending", "nginx:1.27"),
        pod("web-8c1d", "web-8c1d", "Pending", "nginx:1.27"),
      ],
      banner: "2 new Pods created",
    }),
    [{ from: "controller", to: "api", label: "create 2 Pods" }],
    ["controller"],
  );
  const s4 = withLinks(
    patch(s3, {
      pending: [],
      nodes: [
        {
          ...s3.nodes[0],
          kubelet: "Starting web-4h2p",
          pods: [...s3.nodes[0].pods, pod("web-4h2p", "web-4h2p", "Pending", "nginx:1.27", { container: "creating" })],
        },
        {
          ...s3.nodes[1],
          kubelet: "Starting web-8c1d",
          pods: [...s3.nodes[1].pods, pod("web-8c1d", "web-8c1d", "Pending", "nginx:1.27", { container: "creating" })],
        },
      ],
    }),
    [{ from: "scheduler", to: "api", label: "bind Pods" }],
    ["scheduler", "api", "node-a", "node-b"],
    { control: { scheduler: "Binding through the API server" } },
  );
  const s5 = withLinks(
    patch(s4, {
      you: "5 Pods Ready",
      banner: "Scale finished",
      nodes: s4.nodes.map((item) => ({
        ...item,
        kubelet: "Containers running",
        pods: item.pods.map((entry) => ({ ...entry, status: "Running", ready: true, container: "running" })),
      })),
    }),
    [{ from: "api", to: "you", label: "scaled", reply: true }],
    ["api", "you"],
    { control: { controller: "5 of 5 replicas" } },
  );
  return [
    step("scale sends a new replica count to the API server.", s1),
    step("etcd stores the new desired size. The controller compares it with reality.", s2),
    step("Two extra Pods are created because the Deployment asked for 5.", s3),
    step("The scheduler binds the new Pods through the API server, and each kubelet starts a container.", s4),
    step("scale already returned when the replica count was saved. The cluster then brings the new Pods to Ready. Scale down removes extra Pods the same way.", s5),
  ];
}

function setImageStory() {
  const start = running();
  const s1 = withLinks(
    patch(start, { you: "Updating the image" }),
    [{ from: "you", to: "api", label: "nginx:1.28" }],
    ["you", "api"],
    { control: { api: "Patching the Pod template" } },
  );
  const s2 = withLinks(
    patch(s1, { banner: "New ReplicaSet created for nginx:1.28" }),
    [{ from: "api", to: "controller", label: "template changed" }],
    ["controller"],
    { control: { controller: "Starting a rolling update", etcd: "New template stored" } },
  );
  const s3 = withLinks(
    patch(s2, {
      pending: [pod("web-n28a", "web-n28a", "Pending", "nginx:1.28")],
      nodes: start.nodes.map((item) =>
        item.id === "node-b"
          ? { ...item, pods: [pod("web-7n3q", "web-7n3q", "Terminating", "nginx:1.27")], kubelet: "Stopping old Pod" }
          : item,
      ),
      banner: "One new Pod up, one old Pod leaving",
    }),
    [{ from: "controller", to: "api", label: "create new Pod" }],
    ["controller", "node-b"],
  );
  const s4 = withLinks(
    patch(s3, {
      pending: [],
      nodes: [
        {
          ...s3.nodes[0],
          kubelet: "Rolling web Pods",
          pods: [
            pod("web-n28b", "web-n28b", "Running", "nginx:1.28"),
            pod("web-9p1c", "web-9p1c", "Terminating", "nginx:1.27"),
          ],
        },
        {
          ...s3.nodes[1],
          kubelet: "nginx:1.28 running",
          pods: [pod("web-n28a", "web-n28a", "Running", "nginx:1.28")],
        },
      ],
    }),
    [{ from: "scheduler", to: "api", label: "bind new Pod" }],
    ["node-a", "node-b"],
  );
  const s5 = withLinks(
    patch(s4, {
      you: "Rollout complete",
      banner: "All Pods now run nginx:1.28",
      nodes: [
        {
          ...s4.nodes[0],
          kubelet: "Containers running",
          pods: [
            pod("web-n28b", "web-n28b", "Running", "nginx:1.28"),
            pod("web-n28c", "web-n28c", "Running", "nginx:1.28"),
          ],
        },
        s4.nodes[1],
      ],
    }),
    [{ from: "controller", to: "api", label: "rollout done", reply: true }],
    ["controller"],
    { control: { controller: "New ReplicaSet has 3 Pods" } },
  );
  return [
    step("set image changes the container image in the Deployment template.", s1),
    step("The deployment controller starts a rolling update with a new ReplicaSet.", s2),
    step("A new Pod starts, then an old Pod is stopped, so the app stays available.", s3),
    step("The roll continues one Pod at a time across the nodes.", s4),
    step("set image returned when the template changed. The rollout then replaces Pods until every replica runs the new image. Use rollout status to wait.", s5),
  ];
}

function rolloutStatusStory() {
  const start = patch(running(), {
    banner: "A rolling update is in progress",
    nodes: [
      {
        ...running().nodes[0],
        pods: [
          pod("web-n28b", "web-n28b", "Running", "nginx:1.28"),
          pod("web-9p1c", "web-9p1c", "Running", "nginx:1.27"),
        ],
      },
      running().nodes[1],
    ],
  });
  const s1 = withLinks(
    patch(start, { you: "Watching the rollout" }),
    [{ from: "you", to: "api", label: "watch Deployment" }],
    ["you", "api", "controller"],
    { control: { api: "Streaming Deployment status", controller: "1 old Pod still running" } },
  );
  const s2 = withLinks(
    patch(s1, {
      banner: "Waiting: 2 of 3 updated",
      nodes: [
        {
          ...start.nodes[0],
          pods: [
            pod("web-n28b", "web-n28b", "Running", "nginx:1.28"),
            pod("web-n28c", "web-n28c", "Pending", "nginx:1.28", { container: "creating" }),
          ],
        },
        start.nodes[1],
      ],
    }),
    [{ from: "controller", to: "api", label: "status update" }],
    ["controller"],
  );
  const done = setImageStory().at(-1)!.scene;
  const s3 = withLinks(
    patch(done, { you: "Rollout finished", banner: "deployment \"web\" successfully rolled out" }),
    [{ from: "api", to: "you", label: "successfully rolled out", reply: true }],
    ["you"],
  );
  return [
    step("rollout status watches the Deployment until the new Pods are Ready.", s1),
    step("kubectl keeps printing progress while the controller replaces old Pods.", s2),
    step("When the new ReplicaSet is fully available, the command exits successfully.", s3),
  ];
}

function rolloutUndoStory() {
  const current = setImageStory().at(-1)!.scene;
  const s1 = withLinks(
    patch(current, { you: "Rolling back", banner: "Current image is nginx:1.28" }),
    [{ from: "you", to: "api", label: "undo rollout" }],
    ["you", "api"],
    { control: { api: "Restoring previous revision" } },
  );
  const s2 = withLinks(
    patch(s1, { banner: "Previous ReplicaSet scaled back up" }),
    [{ from: "api", to: "controller", label: "revision 1" }],
    ["controller"],
    { control: { controller: "Rolling back to nginx:1.27" } },
  );
  const s3 = withLinks(
    patch(running(), {
      you: "Back on nginx:1.27",
      banner: "Undo finished. The earlier ReplicaSet is active again.",
    }),
    [{ from: "controller", to: "api", label: "rollback complete", reply: true }],
    ["controller", "node-a", "node-b"],
    { control: { controller: "Revision 1 is live" } },
  );
  return [
    step("rollout undo asks the API server to restore the previous Deployment revision.", s1),
    step("The controller scales the old ReplicaSet up and the new one down.", s2),
    step("undo returns after the Deployment template is restored. The controller then rolls Pods back to the previous image.", s3),
  ];
}

function rolloutHistoryStory() {
  const start = running();
  const s1 = withLinks(
    patch(start, { you: "Reading revision history" }),
    [{ from: "you", to: "api", label: "GET ReplicaSets" }],
    ["you", "api"],
    { control: { api: "Listing revisions for web" } },
  );
  const s2 = withLinks(
    patch(s1, {
      banner: "Revision 1: nginx:1.27    Revision 2: nginx:1.28",
      you: "History printed",
    }),
    [{ from: "api", to: "you", label: "revision list", reply: true }],
    ["api", "you"],
  );
  return [
    step("rollout history asks for the ReplicaSets kept by this Deployment.", s1),
    step("Each revision is a saved Pod template. undo can return to one of them.", s2),
  ];
}

function rolloutRestartStory() {
  const start = running();
  const s1 = withLinks(
    patch(start, { you: "Restarting web" }),
    [{ from: "you", to: "api", label: "restart annotation" }],
    ["you", "api"],
    { control: { api: "Template annotated for restart" } },
  );
  const s2 = withLinks(
    patch(s1, {
      banner: "Same image, new Pods",
      pending: [pod("web-r1", "web-r1", "Pending", "nginx:1.27")],
      nodes: start.nodes.map((item) =>
        item.id === "node-b"
          ? { ...item, pods: [pod("web-7n3q", "web-7n3q", "Terminating", "nginx:1.27")] }
          : item,
      ),
    }),
    [{ from: "controller", to: "api", label: "create replacement" }],
    ["controller", "api"],
    { control: { controller: "Rolling restart" } },
  );
  const s3 = withLinks(
    patch(running(), {
      you: "Fresh Pods are Ready",
      banner: "Restart finished. Config and image stayed the same.",
      nodes: [
        {
          ...start.nodes[0],
          pods: [
            pod("web-r2", "web-r2", "Running", "nginx:1.27"),
            pod("web-r3", "web-r3", "Running", "nginx:1.27"),
          ],
        },
        { ...start.nodes[1], pods: [pod("web-r1", "web-r1", "Running", "nginx:1.27")] },
      ],
    }),
    [{ from: "api", to: "you", label: "restarted", reply: true }],
    ["node-a", "node-b"],
  );
  return [
    step("rollout restart marks the Pod template so Kubernetes replaces every Pod.", s1),
    step("The controller rolls new Pods out, even though the image did not change.", s2),
    step("restart returns after the template annotation is saved. The rolling replacement then gives you fresh containers, which picks up ConfigMap or Secret values that were set as environment variables.", s3),
  ];
}

function logsStory() {
  const start = running();
  const s1 = withLinks(
    patch(start, { you: "Asking for logs" }),
    [{ from: "you", to: "api", label: "GET logs" }],
    ["you", "api", "web-2k4m"],
    { control: { api: "Finding the node for web-2k4m" } },
  );
  const s2 = withLinks(
    patch(s1, {
      nodes: start.nodes.map((item) => (item.id === "node-a" ? { ...item, kubelet: "Reading container logs" } : item)),
    }),
    [{ from: "api", to: "node-a", label: "fetch logs" }],
    ["api", "node-a"],
  );
  const s3 = withLinks(
    patch(s2, { you: "Log lines arriving", banner: "Logs come from the container on the node" }),
    [{ from: "node-a", to: "you", label: "log stream", reply: true }],
    ["node-a", "you"],
  );
  return [
    step("logs asks the API server for output from a Pod.", s1),
    step("The API server reaches the kubelet on the node that runs that Pod.", s2),
    step("The kubelet reads the container log and streams it back to your terminal.", s3),
  ];
}

function execStory() {
  const start = running();
  const s1 = withLinks(
    patch(start, { you: "Opening a shell in the Pod" }),
    [{ from: "you", to: "api", label: "exec /bin/sh" }],
    ["you", "api", "web-2k4m"],
    { control: { api: "Authorizing exec" } },
  );
  const s2 = withLinks(
    patch(s1, {
      nodes: start.nodes.map((item) => (item.id === "node-a" ? { ...item, kubelet: "Starting exec session" } : item)),
    }),
    [{ from: "api", to: "node-a", label: "exec request" }],
    ["node-a"],
  );
  const s3 = withLinks(
    patch(s2, { you: "Shell is attached", banner: "Commands now run inside the container" }),
    [{ from: "you", to: "node-a", label: "stdin / stdout" }],
    ["you", "web-2k4m"],
  );
  return [
    step("exec asks the API server to run a command in a container.", s1),
    step("The kubelet starts that process inside the Pod's container.", s2),
    step("Your terminal is connected, so you can look around inside the running app.", s3),
  ];
}

function portForwardStory() {
  const start = running();
  const s1 = withLinks(
    patch(start, { you: "Opening localhost:8080" }),
    [{ from: "you", to: "api", label: "port-forward 8080:80" }],
    ["you", "api"],
    { control: { api: "Creating a tunnel" } },
  );
  const s2 = withLinks(
    patch(s1, {
      extras: [{ id: "tunnel", title: "Tunnel", detail: "localhost:8080 → web-2k4m:80" }],
      banner: "Traffic stays on this forwarded connection",
    }),
    [{ from: "api", to: "node-a", label: "tunnel to Pod" }],
    ["api", "node-a", "web-2k4m"],
  );
  const s3 = withLinks(
    patch(s2, { you: "Browsing the Pod locally" }),
    [{ from: "you", to: "web-2k4m", label: "HTTP" }],
    ["you", "web-2k4m"],
  );
  return [
    step("port-forward asks the API server for a tunnel to one Pod.", s1),
    step("The API server and kubelet connect your local port to the Pod port.", s2),
    step("You can open the app on localhost while the tunnel stays up. This is for debugging, not production traffic.", s3),
  ];
}

function topStory() {
  const start = patch(running(), {
    extras: [{ id: "metrics", title: "metrics-server", detail: "Collecting CPU and memory" }],
  });
  const s1 = withLinks(
    patch(start, { you: "Asking for resource usage" }),
    [{ from: "you", to: "api", label: "GET metrics" }],
    ["you", "api", "metrics"],
    { control: { api: "Querying metrics API" } },
  );
  const s2 = withLinks(
    patch(s1, { banner: "web-2k4m  12m CPU  48Mi memory" }),
    [{ from: "metrics", to: "api", label: "usage samples", reply: true }],
    ["metrics"],
  );
  const s3 = withLinks(
    patch(s2, { you: "Usage table printed" }),
    [{ from: "api", to: "you", label: "top output", reply: true }],
    ["you"],
  );
  return [
    step("top asks the metrics API for recent CPU and memory numbers.", s1),
    step("metrics-server has been scraping the kubelets, and returns those samples.", s2),
    step("kubectl prints a small table. If metrics-server is missing, top cannot answer.", s3),
  ];
}

function eventsStory() {
  const start = running();
  const s1 = withLinks(
    patch(start, { you: "Listing recent events" }),
    [{ from: "you", to: "api", label: "GET events" }],
    ["you", "api"],
    { control: { api: "Reading Events" } },
  );
  const s2 = withLinks(
    patch(s1, {
      banner: "Scheduled  Pulled  Created  Started",
      nodes: start.nodes.map((item) => ({ ...item, kubelet: "Events already reported" })),
    }),
    [{ from: "api", to: "etcd", label: "read events" }],
    ["etcd"],
  );
  const s3 = withLinks(
    patch(s2, { you: "Timeline of what happened" }),
    [{ from: "api", to: "you", label: "event list", reply: true }],
    ["you"],
  );
  return [
    step("kubectl events asks the API server for recent Events in the current namespace.", s1),
    step("Controllers and kubelets write Events when they schedule, pull, or fail. The API server keeps them for a limited time, 1 hour by default.", s2),
    step("The list is the fastest way to see why a Pod is stuck. kubectl get events still works, and the dedicated events command is the one the kubectl reference documents.", s3),
  ];
}

function debugStory() {
  const start = running();
  const s1 = withLinks(
    patch(start, { you: "Adding a debug container" }),
    [{ from: "you", to: "api", label: "ephemeral container" }],
    ["you", "api", "web-2k4m"],
    { control: { api: "Updating Pod web-2k4m" } },
  );
  const s2 = withLinks(
    patch(s1, {
      nodes: start.nodes.map((item) =>
        item.id === "node-a"
          ? {
              ...item,
              kubelet: "Starting debugger",
              pods: item.pods.map((entry) =>
                entry.id === "web-2k4m" ? { ...entry, name: "web-2k4m + debugger", image: "nginx + busybox" } : entry,
              ),
            }
          : item,
      ),
      banner: "BusyBox shares the Pod with nginx",
    }),
    [{ from: "api", to: "node-a", label: "start debugger" }],
    ["node-a"],
  );
  const s3 = withLinks(
    patch(s2, { you: "Debugging inside the Pod" }),
    [{ from: "you", to: "web-2k4m", label: "debug shell" }],
    ["you", "web-2k4m"],
  );
  return [
    step("debug asks the API server to add an ephemeral container to the Pod.", s1),
    step("The kubelet starts that helper container beside the app container.", s2),
    step("You get a shell with tools the app image may not include.", s3),
  ];
}

function cpStory() {
  const start = running();
  const s1 = withLinks(
    patch(start, { you: "Copying a file from the Pod" }),
    [{ from: "you", to: "api", label: "cp request" }],
    ["you", "api"],
    { control: { api: "Opening a copy stream" } },
  );
  const s2 = withLinks(
    patch(s1, {
      nodes: start.nodes.map((item) => (item.id === "node-a" ? { ...item, kubelet: "Reading /etc/nginx" } : item)),
    }),
    [{ from: "api", to: "node-a", label: "tar stream" }],
    ["node-a", "web-2k4m"],
  );
  const s3 = withLinks(
    patch(s2, { you: "File saved locally", banner: "cp uses the same kubelet path as exec" }),
    [{ from: "node-a", to: "you", label: "file bytes", reply: true }],
    ["you"],
  );
  return [
    step("cp asks the API server to copy files to or from a Pod.", s1),
    step("The kubelet reads or writes the file inside the container.", s2),
    step("The bytes travel back to your machine, or the other way if you are uploading.", s3),
  ];
}

function exposeStory() {
  const start = running();
  const s1 = withLinks(
    patch(start, { you: "Creating a Service" }),
    [{ from: "you", to: "api", label: "expose deploy/web" }],
    ["you", "api"],
    { control: { api: "Creating Service web" } },
  );
  const s2 = withLinks(
    patch(s1, {
      extras: [{ id: "svc", title: "Service web", detail: "ClusterIP, port 80" }],
      banner: "Service stored. It still needs endpoints.",
    }),
    [{ from: "api", to: "etcd", label: "store Service" }],
    ["etcd", "controller"],
    { control: { etcd: "Service web saved", controller: "Finding matching Pods" } },
  );
  const s3 = withLinks(
    patch(s2, {
      extras: [{ id: "svc", title: "Service web", detail: "EndpointSlice: 3 Ready Pods" }],
      banner: "kube-proxy sends Service traffic to the Pods",
    }),
    [
      { from: "svc", to: "web-2k4m", label: "route" },
      { from: "svc", to: "web-7n3q", label: "route" },
    ],
    ["svc", "controller", "web-2k4m", "web-7n3q"],
  );
  return [
    step("expose creates a Service that selects the Pods of a Deployment.", s1),
    step("The API server stores the Service, and the endpoint slice controller records matching Pods in EndpointSlices.", s2),
    step("kube-proxy uses those EndpointSlices to send Service traffic to the Pods. expose itself returns when the Service is created.", s3),
  ];
}

function getSvcStory() {
  const start = patch(running(), {
    extras: [{ id: "svc", title: "Service web", detail: "ClusterIP 10.96.0.12" }],
  });
  const s1 = withLinks(
    patch(start, { you: "Listing Services" }),
    [{ from: "you", to: "api", label: "GET services" }],
    ["you", "api", "svc"],
    { control: { api: "Listing Services" } },
  );
  const s2 = withLinks(
    patch(s1, { you: "Service list printed", banner: "ClusterIP is reachable inside the cluster" }),
    [{ from: "api", to: "you", label: "service list", reply: true }],
    ["you"],
  );
  return [
    step("get svc asks the API server for Services in the namespace.", s1),
    step("You see each Service name, type, cluster IP, and ports.", s2),
  ];
}

function endpointsStory() {
  const start = patch(running(), {
    extras: [{ id: "svc", title: "Service web", detail: "Looking up backends" }],
  });
  const s1 = withLinks(
    patch(start, { you: "Checking Service backends" }),
    [{ from: "you", to: "api", label: "GET endpointslices" }],
    ["you", "api", "svc"],
    { control: { api: "Reading EndpointSlices" } },
  );
  const s2 = withLinks(
    patch(s1, {
      extras: [{ id: "svc", title: "EndpointSlice web", detail: "10.1.0.4, 10.1.0.5, 10.1.1.3" }],
      banner: "These Pod IPs are Ready to receive traffic",
    }),
    [{ from: "api", to: "you", label: "Pod IPs", reply: true }],
    ["web-2k4m", "web-9p1c", "web-7n3q"],
  );
  return [
    step("get endpointslices shows the backend addresses Kubernetes tracks for Services.", s1),
    step("EndpointSlices are the source of truth for kube-proxy. The older Endpoints API has been deprecated since Kubernetes v1.33.", s2),
  ];
}

function ingressStory() {
  const start = patch(running(), {
    extras: [
      { id: "ingress", title: "Ingress web", detail: "host: web.example.com" },
      { id: "svc", title: "Service web", detail: "ClusterIP, port 80" },
    ],
  });
  const s1 = withLinks(
    patch(start, { you: "Listing Ingress rules" }),
    [{ from: "you", to: "api", label: "GET ingress" }],
    ["you", "api", "ingress"],
    { control: { api: "Listing Ingress" } },
  );
  const s2 = withLinks(
    patch(s1, { banner: "web.example.com → Service web → Pods", you: "Ingress printed" }),
    [
      { from: "ingress", to: "svc", label: "HTTP route" },
      { from: "svc", to: "web-2k4m", label: "to Pod" },
    ],
    ["ingress", "svc"],
  );
  return [
    step("get ingress lists Ingress objects. Listing them does not send any traffic.", s1),
    step("An Ingress needs an Ingress controller to take effect. The controller sends a hostname to a Service, and the Service sends traffic to Pods.", s2),
  ];
}

function configMapStory() {
  const start = running();
  const s1 = withLinks(
    patch(start, { you: "Creating a ConfigMap" }),
    [{ from: "you", to: "api", label: "create configmap" }],
    ["you", "api"],
    { control: { api: "Creating ConfigMap app-config" } },
  );
  const s2 = withLinks(
    patch(s1, {
      extras: [{ id: "cm", title: "ConfigMap app-config", detail: "LOG_LEVEL=info" }],
      banner: "Stored in etcd. Pods can mount it or read it as env.",
    }),
    [{ from: "api", to: "etcd", label: "store ConfigMap" }],
    ["etcd", "cm"],
    { control: { etcd: "ConfigMap saved" } },
  );
  const s3 = withLinks(
    patch(s2, { you: "ConfigMap ready", banner: "Mounted ConfigMap files update later. Environment variables need a Pod restart." }),
    [{ from: "cm", to: "web-2k4m", label: "mounted later" }],
    ["cm", "web-2k4m"],
  );
  return [
    step("create configmap sends plain configuration to the API server.", s1),
    step("The ConfigMap is stored in etcd, separate from the container image.", s2),
    step("Pods can mount those keys as files or read them as environment variables. A mounted volume is updated after the kubelet syncs. Environment variables stay unchanged until the Pod is recreated.", s3),
  ];
}

function secretStory() {
  const start = running();
  const s1 = withLinks(
    patch(start, { you: "Creating a Secret" }),
    [{ from: "you", to: "api", label: "create secret" }],
    ["you", "api"],
    { control: { api: "Creating Secret db-pass" } },
  );
  const s2 = withLinks(
    patch(s1, {
      extras: [{ id: "secret", title: "Secret db-pass", detail: "password stored" }],
      banner: "Secret values are base64-encoded. They are not encrypted at rest unless the cluster enables encryption.",
    }),
    [{ from: "api", to: "etcd", label: "store Secret" }],
    ["etcd", "secret"],
    { control: { etcd: "Secret saved" } },
  );
  const s3 = withLinks(
    patch(s2, { you: "Secret ready" }),
    [{ from: "secret", to: "web-2k4m", label: "used by Pods" }],
    ["secret"],
  );
  return [
    step("create secret stores sensitive values through the API server.", s1),
    step("The Secret is saved in etcd. RBAC controls who can read it. Base64 is encoding, not encryption.", s2),
    step("A Pod can mount the Secret without baking the password into the image.", s3),
  ];
}

function pvStory() {
  const start = patch(running(), {
    extras: [{ id: "pv", title: "PersistentVolume", detail: "pv-data  5Gi  Available" }],
  });
  const s1 = withLinks(
    patch(start, { you: "Listing cluster storage" }),
    [{ from: "you", to: "api", label: "GET pv" }],
    ["you", "api", "pv"],
    { control: { api: "Listing PersistentVolumes" } },
  );
  const s2 = withLinks(
    patch(s1, { you: "PV list printed", banner: "A PV is cluster storage, not tied to one namespace" }),
    [{ from: "api", to: "you", label: "PV list", reply: true }],
    ["you"],
  );
  return [
    step("get pv asks for PersistentVolumes in the whole cluster.", s1),
    step("You can see capacity, access mode, and whether a volume is Bound.", s2),
  ];
}

function pvcStory() {
  const start = patch(running(), {
    extras: [
      { id: "pvc", title: "PVC data", detail: "Requesting 5Gi" },
      { id: "pv", title: "PV pv-data", detail: "5Gi Available" },
    ],
  });
  const s1 = withLinks(
    patch(start, { you: "Listing volume claims" }),
    [{ from: "you", to: "api", label: "GET pvc" }],
    ["you", "api", "pvc"],
    { control: { api: "Listing PersistentVolumeClaims" } },
  );
  const s2 = withLinks(
    patch(s1, {
      extras: [
        { id: "pvc", title: "PVC data", detail: "Bound to pv-data" },
        { id: "pv", title: "PV pv-data", detail: "Bound" },
      ],
      banner: "The claim found a matching volume",
    }),
    [{ from: "api", to: "you", label: "stored Bound status", reply: true }],
    ["pvc", "pv"],
    { control: { api: "Returning the stored claim" } },
  );
  const s3 = withLinks(
    patch(s2, { you: "Claim is Bound" }),
    [{ from: "api", to: "you", label: "PVC list", reply: true }],
    ["you"],
  );
  return [
    step("get pvc lists the storage requests in this namespace. The command only reads.", s1),
    step("A Bound claim was already matched to a PersistentVolume by the control plane. get pvc does not create that binding.", s2),
    step("A Pod mounts the claim. The volume can outlive the Pod, depending on the reclaim policy.", s3),
  ];
}

function getNodesStory() {
  const start = running();
  const s1 = withLinks(
    patch(start, { you: "Listing nodes" }),
    [{ from: "you", to: "api", label: "GET nodes" }],
    ["you", "api", "node-a", "node-b"],
    { control: { api: "Listing Nodes" } },
  );
  const s2 = withLinks(
    patch(s1, { you: "Both nodes Ready", banner: "Node status comes from kubelet heartbeats" }),
    [{ from: "api", to: "you", label: "node list", reply: true }],
    ["node-a", "node-b"],
  );
  return [
    step("get nodes asks the API server for every machine in the cluster.", s1),
    step("get nodes reads Node status already stored in the API. Ready means the kubelet's recent heartbeat was accepted. The command does not query the kubelets live.", s2),
  ];
}

function cordonStory() {
  const start = running();
  const s1 = withLinks(
    patch(start, { you: "Cordoning node-a" }),
    [{ from: "you", to: "api", label: "unschedulable" }],
    ["you", "api", "node-a"],
    { control: { api: "Marking node-a unschedulable" } },
  );
  const s2 = withLinks(
    patch(s1, {
      nodes: start.nodes.map((item) => (item.id === "node-a" ? { ...item, schedulable: false } : item)),
      banner: "Existing Pods stay. New Pods will skip node-a.",
      you: "node-a is cordoned",
    }),
    [{ from: "api", to: "scheduler", label: "skip node-a" }],
    ["scheduler", "node-a"],
    { control: { scheduler: "node-a is unschedulable", etcd: "Node spec updated" } },
  );
  return [
    step("cordon tells the API server that a node should not receive new Pods.", s1),
    step("The scheduler honors that mark. Pods already on the node keep running.", s2),
  ];
}

function drainStory() {
  const s1 = cordonStory()[1].scene;
  const s2 = withLinks(
    patch(s1, {
      you: "Draining node-a",
      banner: "Evicting Pods from node-a",
      nodes: s1.nodes.map((item) =>
        item.id === "node-a"
          ? {
              ...item,
              kubelet: "Stopping evicted Pods",
              pods: item.pods.map((entry) => ({ ...entry, status: "Terminating", container: "stopped" })),
            }
          : item,
      ),
    }),
    [{ from: "api", to: "node-a", label: "evict Pods" }],
    ["api", "node-a"],
    { control: { api: "Eviction requests accepted" } },
  );
  const s3 = withLinks(
    patch(s2, {
      nodes: s2.nodes.map((item) => (item.id === "node-a" ? { ...item, pods: [], kubelet: "No app Pods left" } : item)),
      pending: [
        pod("web-d1", "web-d1", "Pending", "nginx:1.27"),
        pod("web-d2", "web-d2", "Pending", "nginx:1.27"),
      ],
      banner: "Replacement Pods need a different node",
    }),
    [{ from: "controller", to: "api", label: "create replacements" }],
    ["controller", "api"],
    { control: { controller: "Restoring 3 replicas" } },
  );
  const s4 = withLinks(
    patch(s3, {
      pending: [],
      you: "node-a is empty",
      banner: "Pods moved to node-b. node-a stays cordoned.",
      nodes: [
        { ...s3.nodes[0], schedulable: false, kubelet: "Ready, unschedulable" },
        {
          ...s3.nodes[1],
          kubelet: "Running moved Pods",
          pods: [
            ...s3.nodes[1].pods,
            pod("web-d1", "web-d1", "Running", "nginx:1.27"),
            pod("web-d2", "web-d2", "Running", "nginx:1.27"),
          ],
        },
      ],
    }),
    [{ from: "scheduler", to: "api", label: "bind to node-b" }],
    ["node-b", "scheduler"],
    { control: { scheduler: "Placed Pods on node-b" } },
  );
  return [
    step("drain first cordons the node so no new Pods land there.", s1),
    step("It then evicts the Pods, and the kubelet stops those containers.", s2),
    step("The ReplicaSet controller creates replacement Pods for the missing replicas.", s3),
    step("The scheduler binds those Pods through the API server onto another node. drain returns after the evicted Pods are gone. The drained node stays cordoned.", s4),
  ];
}

function uncordonStory() {
  const start = patch(running(), {
    nodes: running().nodes.map((item) => (item.id === "node-a" ? { ...item, schedulable: false, pods: [] } : {
      ...item,
      pods: [
        ...item.pods,
        pod("web-d1", "web-d1", "Running", "nginx:1.27"),
        pod("web-d2", "web-d2", "Running", "nginx:1.27"),
      ],
    })),
    banner: "node-a is cordoned after maintenance",
  });
  const s1 = withLinks(
    patch(start, { you: "Uncordoning node-a" }),
    [{ from: "you", to: "api", label: "schedulable again" }],
    ["you", "api", "node-a"],
    { control: { api: "Clearing unschedulable" } },
  );
  const s2 = withLinks(
    patch(s1, {
      nodes: start.nodes.map((item) => (item.id === "node-a" ? { ...item, schedulable: true } : item)),
      you: "node-a can take work",
      banner: "New Pods may be scheduled on node-a again",
    }),
    [{ from: "api", to: "scheduler", label: "node-a available" }],
    ["scheduler", "node-a"],
    { control: { scheduler: "node-a is schedulable" } },
  );
  return [
    step("uncordon tells the API server the node can accept Pods again.", s1),
    step("The scheduler may place new Pods on node-a. Existing Pods are not moved back automatically.", s2),
  ];
}

function taintStory() {
  const start = running();
  const s1 = withLinks(
    patch(start, { you: "Tainting node-b" }),
    [{ from: "you", to: "api", label: "NoSchedule taint" }],
    ["you", "api", "node-b"],
    { control: { api: "Adding taint dedicated=ops" } },
  );
  const s2 = withLinks(
    patch(s1, {
      nodes: start.nodes.map((item) =>
        item.id === "node-b" ? { ...item, taints: ["dedicated=ops:NoSchedule"] } : item,
      ),
      banner: "Only Pods that tolerate this taint can land on node-b",
      you: "Taint applied",
    }),
    [{ from: "api", to: "scheduler", label: "honor taint" }],
    ["scheduler", "node-b"],
    { control: { scheduler: "node-b needs a matching toleration" } },
  );
  return [
    step("taint writes a scheduling rule onto the node.", s1),
    step("The scheduler skips node-b unless a Pod tolerates the taint. Pods already there stay put.", s2),
  ];
}

function labelStory() {
  const start = running();
  const s1 = withLinks(
    patch(start, { you: "Labeling node-a" }),
    [{ from: "you", to: "api", label: "disk=ssd" }],
    ["you", "api", "node-a"],
    { control: { api: "Updating node labels" } },
  );
  const s2 = withLinks(
    patch(s1, {
      nodes: start.nodes.map((item) =>
        item.id === "node-a" ? { ...item, labels: [...item.labels, "disk=ssd"] } : item,
      ),
      you: "Label saved",
      banner: "Pods can select node-a with disk=ssd",
    }),
    [{ from: "api", to: "etcd", label: "store label" }],
    ["node-a", "etcd"],
    { control: { etcd: "Node labels updated" } },
  );
  return [
    step("label adds a key and value to the node object.", s1),
    step("The scheduler and your selectors can use that label to place or find workloads.", s2),
  ];
}

function getNsStory() {
  const start = patch(running(), {
    extras: [
      { id: "ns-default", title: "Namespace default", detail: "Active" },
      { id: "ns-kube", title: "Namespace kube-system", detail: "Active" },
    ],
  });
  const s1 = withLinks(
    patch(start, { you: "Listing namespaces" }),
    [{ from: "you", to: "api", label: "GET namespaces" }],
    ["you", "api"],
    { control: { api: "Listing Namespaces" } },
  );
  const s2 = withLinks(
    patch(s1, { you: "Namespaces printed", banner: "Namespaces group and isolate names" }),
    [{ from: "api", to: "you", label: "namespace list", reply: true }],
    ["you"],
  );
  return [
    step("get namespaces asks the API server for every namespace.", s1),
    step("A new cluster starts with default, kube-system, kube-public, and kube-node-lease. Most namespaced commands use default unless you pass -n.", s2),
  ];
}

function createNamespaceStory() {
  const start = running();
  const s1 = withLinks(
    patch(start, { you: "Creating namespace shop" }),
    [{ from: "you", to: "api", label: "create namespace" }],
    ["you", "api"],
    { control: { api: "Creating Namespace shop" } },
  );
  const s2 = withLinks(
    patch(s1, {
      extras: [{ id: "ns-shop", title: "Namespace shop", detail: "Active" }],
      banner: "shop is ready. Names in shop do not clash with default.",
      you: "Namespace created",
    }),
    [{ from: "api", to: "etcd", label: "store Namespace" }],
    ["etcd"],
    { control: { etcd: "Namespace shop saved" } },
  );
  return [
    step("create namespace asks the API server for a new workspace in the cluster.", s1),
    step("The Namespace is stored in etcd. You can then create Pods and Services inside it.", s2),
  ];
}

function setNamespaceStory() {
  const start = running();
  const s1 = patch(start, {
    you: "Changing the default namespace",
    banner: "This edits kubeconfig. The cluster objects stay where they are.",
  });
  const s2 = patch(s1, {
    namespace: "shop",
    you: "Now using namespace shop",
    banner: "Later commands without -n will use shop",
    extras: [{ id: "ns-shop", title: "Namespace shop", detail: "Current for this context" }],
  });
  return [
    step("set-context --current --namespace updates your local kubeconfig.", s1),
    step("kubectl now defaults to shop, so you do not have to type -n shop every time.", s2),
  ];
}

function getPodsNsStory() {
  const start = patch(running(), {
    namespace: "shop",
    banner: "Looking only inside shop",
    nodes: [
      {
        ...running().nodes[0],
        pods: [pod("checkout-1", "checkout-1", "Running", "shop:1.4")],
      },
      {
        ...running().nodes[1],
        pods: [pod("checkout-2", "checkout-2", "Running", "shop:1.4")],
      },
    ],
  });
  const s1 = withLinks(
    patch(start, { you: "Listing Pods in shop" }),
    [{ from: "you", to: "api", label: "GET pods -n shop" }],
    ["you", "api"],
    { control: { api: "Listing Pods in shop" } },
  );
  const s2 = withLinks(
    patch(s1, { you: "shop Pods printed", banner: "Pods in default are hidden by this command" }),
    [{ from: "api", to: "you", label: "shop pods", reply: true }],
    ["checkout-1", "checkout-2"],
  );
  return [
    step("-n shop tells the API server to look only in that namespace.", s1),
    step("You see the shop Pods. The web Pods in default are left out.", s2),
  ];
}

export const categories: Category[] = [
  { id: "all", label: "All" },
  { id: "basics", label: "Basics and context" },
  { id: "workloads", label: "Workloads" },
  { id: "debug", label: "Debugging" },
  { id: "network", label: "Networking" },
  { id: "config", label: "Config and storage" },
  { id: "nodes", label: "Nodes" },
  { id: "namespaces", label: "Namespaces" },
];

export const commands: Command[] = [
  {
    id: "get",
    category: "basics",
    name: "kubectl get",
    syntax: "kubectl get TYPE [NAME] [flags]",
    summary: "Lists objects, or shows one object, without changing the cluster.",
    flags: [
      { flag: "-n, --namespace", text: "Look in one namespace." },
      { flag: "-A, --all-namespaces", text: "Look across every namespace." },
      { flag: "-o wide", text: "Add columns such as node and IP." },
      { flag: "-l, --selector", text: "Filter by label." },
      { flag: "-w, --watch", text: "Keep printing changes." },
    ],
    example: "kubectl get pods",
    aliases: ["kubectl get", "kubectl get pods", "kubectl get pod"],
    output: ["NAME       READY   STATUS    RESTARTS   AGE", "web-2k4m   1/1     Running   0          12m", "web-9p1c   1/1     Running   0          12m", "web-7n3q   1/1     Running   0          12m"],
    steps: getStory(),
  },
  {
    id: "describe",
    category: "basics",
    name: "kubectl describe",
    syntax: "kubectl describe TYPE NAME [flags]",
    summary: "Prints a detailed report for one object, including recent events.",
    flags: [
      { flag: "-n, --namespace", text: "Use a namespace other than the current one." },
      { flag: "-l, --selector", text: "Describe every object that matches a label." },
    ],
    example: "kubectl describe pod web-2k4m",
    aliases: ["kubectl describe", "kubectl describe pod"],
    output: ["Name:         web-2k4m", "Node:         node-a", "Status:       Running", "Events:       Scheduled, Pulled, Created, Started"],
    steps: describeStory(),
  },
  {
    id: "config-get-contexts",
    category: "basics",
    name: "kubectl config get-contexts",
    syntax: "kubectl config get-contexts",
    summary: "Shows the clusters saved in your kubeconfig and which one is current.",
    flags: [{ flag: "--no-headers", text: "Hide the column titles." }],
    example: "kubectl config get-contexts",
    aliases: ["kubectl config get-contexts"],
    output: ["CURRENT   NAME   CLUSTER        AUTHINFO    NAMESPACE", "          dev    dev-cluster    dev-user    default", "*         prod   prod-cluster   prod-user   default"],
    steps: contextsStory(),
  },
  {
    id: "config-use-context",
    category: "basics",
    name: "kubectl config use-context",
    syntax: "kubectl config use-context NAME",
    summary: "Switches which saved cluster kubectl talks to next.",
    flags: [{ flag: "NAME", text: "The context name from get-contexts." }],
    example: "kubectl config use-context prod",
    aliases: ["kubectl config use-context", "kubectl config use-context prod"],
    output: ["Switched to context \"prod\"."],
    steps: switchContextStory(),
  },
  {
    id: "cluster-info",
    category: "basics",
    name: "kubectl cluster-info",
    syntax: "kubectl cluster-info [flags]",
    summary: "Prints the control plane address and services labeled kubernetes.io/cluster-service=true.",
    flags: [{ flag: "--kubeconfig", text: "Use a kubeconfig file other than the default." }],
    example: "kubectl cluster-info",
    aliases: ["kubectl cluster-info"],
    output: ["Kubernetes control plane is running at https://prod.example:6443", "CoreDNS is running at https://prod.example:6443/api/v1/namespaces/kube-system/services/kube-dns:dns/proxy", "", "To further debug and diagnose cluster problems, use 'kubectl cluster-info dump'."],
    steps: clusterInfoStory(),
  },
  {
    id: "version",
    category: "basics",
    name: "kubectl version",
    syntax: "kubectl version [flags]",
    summary: "Prints the kubectl version, the bundled Kustomize version, and the API server version.",
    flags: [{ flag: "--client", text: "Show the local kubectl and Kustomize versions. No server is required." }],
    example: "kubectl version",
    aliases: ["kubectl version"],
    output: ["Client Version: v1.38.0", "Kustomize Version: v5.8.3", "Server Version: v1.38.0"],
    steps: versionStory(),
  },
  {
    id: "apply",
    category: "workloads",
    name: "kubectl apply",
    syntax: "kubectl apply -f FILENAME [flags]",
    summary: "Creates a resource if it does not exist, or patches it from a YAML or JSON file. apply returns when the API server accepts the change.",
    flags: [
      { flag: "-f, --filename", text: "File, folder, or URL to apply." },
      { flag: "-n, --namespace", text: "Apply into a namespace." },
      { flag: "--dry-run=client", text: "Preview the object without sending it." },
      { flag: "--server-side", text: "Apply on the server and track field ownership there." },
      { flag: "-k, --kustomize", text: "Apply a directory that contains kustomization.yaml." },
    ],
    example: "kubectl apply -f web-deploy.yaml",
    aliases: ["kubectl apply", "kubectl apply -f"],
    output: ["deployment.apps/web created"],
    steps: applyStory(),
  },
  {
    id: "create-deployment",
    category: "workloads",
    name: "kubectl create deployment",
    syntax: "kubectl create deployment NAME --image=IMAGE [flags]",
    summary: "Creates a Deployment from the command line, without writing YAML first.",
    flags: [
      { flag: "--image", text: "Container image to run." },
      { flag: "--replicas", text: "How many Pods to keep." },
      { flag: "--dry-run=client -o yaml", text: "Print YAML instead of creating it." },
    ],
    example: "kubectl create deployment web --image=nginx:1.27 --replicas=3",
    aliases: ["kubectl create deployment"],
    output: ["deployment.apps/web created"],
    steps: createDeployStory(),
  },
  {
    id: "run",
    category: "workloads",
    name: "kubectl run",
    syntax: "kubectl run NAME --image=IMAGE [flags]",
    summary: "Creates one Pod. The default restart policy is Always, so the kubelet restarts the container if it exits.",
    flags: [
      { flag: "--image", text: "Container image to run." },
      { flag: "-it", text: "Attach an interactive terminal." },
      { flag: "--rm", text: "Delete the Pod after it exits. Only valid when attaching, with --attach or -i." },
      { flag: "--restart", text: "Restart policy: Always, OnFailure, or Never. Default is Always." },
    ],
    example: "kubectl run nginx --image=nginx",
    aliases: ["kubectl run"],
    output: ["pod/nginx created"],
    steps: runStory(),
  },
  {
    id: "delete",
    category: "workloads",
    name: "kubectl delete",
    syntax: "kubectl delete TYPE NAME [flags]",
    summary: "Removes an object. delete waits until the object is gone. If a Deployment owns a deleted Pod, the Deployment creates a replacement.",
    flags: [
      { flag: "-f, --filename", text: "Delete the objects named in a file." },
      { flag: "--grace-period", text: "Seconds to wait for a graceful stop. Use 0 only together with --force." },
      { flag: "--force", text: "Remove the object from the API immediately and skip graceful deletion." },
      { flag: "--now", text: "Ask for immediate shutdown. Same as --grace-period=1." },
    ],
    example: "kubectl delete pod web-7n3q",
    aliases: ["kubectl delete", "kubectl delete pod"],
    output: ["pod \"web-7n3q\" deleted"],
    steps: deleteStory(),
  },
  {
    id: "scale",
    category: "workloads",
    name: "kubectl scale",
    syntax: "kubectl scale TYPE/NAME --replicas=COUNT",
    summary: "Sets the replica count for a Deployment, ReplicaSet, ReplicationController, or StatefulSet.",
    flags: [
      { flag: "--replicas", text: "The new desired count." },
      { flag: "--current-replicas", text: "Only scale if the current count matches." },
    ],
    example: "kubectl scale deployment/web --replicas=5",
    aliases: ["kubectl scale", "kubectl scale deployment"],
    output: ["deployment.apps/web scaled"],
    steps: scaleStory(),
  },
  {
    id: "set-image",
    category: "workloads",
    name: "kubectl set image",
    syntax: "kubectl set image TYPE/NAME CONTAINER=IMAGE",
    summary: "Updates a container image and starts a rolling update.",
    flags: [
      { flag: "--dry-run=client", text: "Show the change without sending it." },
      { flag: "-o, --output", text: "Print the updated object instead of the short status line." },
    ],
    example: "kubectl set image deployment/web nginx=nginx:1.28",
    aliases: ["kubectl set image"],
    output: ["deployment.apps/web image updated"],
    steps: setImageStory(),
  },
  {
    id: "rollout-status",
    category: "workloads",
    name: "kubectl rollout status",
    syntax: "kubectl rollout status TYPE/NAME [flags]",
    summary: "Waits and reports until a Deployment rollout finishes.",
    flags: [
      { flag: "--timeout", text: "Give up after this long." },
      { flag: "-w, --watch", text: "Watch until the status is complete. This is the default." },
    ],
    example: "kubectl rollout status deployment/web",
    aliases: ["kubectl rollout status"],
    output: ["Waiting for deployment \"web\" rollout to finish: 2 of 3 updated...", "deployment \"web\" successfully rolled out"],
    steps: rolloutStatusStory(),
  },
  {
    id: "rollout-undo",
    category: "workloads",
    name: "kubectl rollout undo",
    syntax: "kubectl rollout undo TYPE/NAME [flags]",
    summary: "Rolls a Deployment back to the previous revision.",
    flags: [{ flag: "--to-revision", text: "Roll back to a specific revision number." }],
    example: "kubectl rollout undo deployment/web",
    aliases: ["kubectl rollout undo"],
    output: ["deployment.apps/web rolled back"],
    steps: rolloutUndoStory(),
  },
  {
    id: "rollout-history",
    category: "workloads",
    name: "kubectl rollout history",
    syntax: "kubectl rollout history TYPE/NAME [flags]",
    summary: "Lists the saved revisions of a Deployment.",
    flags: [{ flag: "--revision", text: "Show the details of one revision." }],
    example: "kubectl rollout history deployment/web",
    aliases: ["kubectl rollout history"],
    output: ["REVISION  CHANGE-CAUSE", "1         <none>", "2         <none>"],
    steps: rolloutHistoryStory(),
  },
  {
    id: "rollout-restart",
    category: "workloads",
    name: "kubectl rollout restart",
    syntax: "kubectl rollout restart TYPE/NAME",
    summary: "Replaces every Pod in a Deployment without changing the image.",
    flags: [{ flag: "-n, --namespace", text: "Restart a Deployment in another namespace." }],
    example: "kubectl rollout restart deployment/web",
    aliases: ["kubectl rollout restart"],
    output: ["deployment.apps/web restarted"],
    steps: rolloutRestartStory(),
  },
  {
    id: "logs",
    category: "debug",
    name: "kubectl logs",
    syntax: "kubectl logs POD [-c CONTAINER] [flags]",
    summary: "Prints or streams the logs from a container.",
    flags: [
      { flag: "-f, --follow", text: "Keep streaming new lines." },
      { flag: "-c, --container", text: "Pick one container in a multi-container Pod." },
      { flag: "--previous", text: "Read the previous crashed container." },
      { flag: "--tail", text: "Show only the last lines." },
    ],
    example: "kubectl logs web-2k4m",
    aliases: ["kubectl logs"],
    output: ["10.1.0.8 - - \"GET / HTTP/1.1\" 200", "10.1.0.8 - - \"GET /health HTTP/1.1\" 200"],
    steps: logsStory(),
  },
  {
    id: "exec",
    category: "debug",
    name: "kubectl exec",
    syntax: "kubectl exec POD [-c CONTAINER] -- COMMAND",
    summary: "Runs a command inside a container that is already running.",
    flags: [
      { flag: "-i, --stdin", text: "Keep stdin open." },
      { flag: "-t, --tty", text: "Allocate a terminal, usually with -i." },
      { flag: "-c, --container", text: "Choose the container." },
    ],
    example: "kubectl exec -it web-2k4m -- /bin/sh",
    aliases: ["kubectl exec"],
    output: ["/ # ls /usr/share/nginx/html", "index.html"],
    steps: execStory(),
  },
  {
    id: "port-forward",
    category: "debug",
    name: "kubectl port-forward",
    syntax: "kubectl port-forward TYPE/NAME LOCAL:REMOTE",
    summary: "Forwards a local port to a Pod, Deployment, or Service.",
    flags: [{ flag: "--address", text: "Local addresses to listen on. Default is localhost." }],
    example: "kubectl port-forward pod/web-2k4m 8080:80",
    aliases: ["kubectl port-forward"],
    output: ["Forwarding from 127.0.0.1:8080 -> 80", "Forwarding from [::1]:8080 -> 80"],
    steps: portForwardStory(),
  },
  {
    id: "top",
    category: "debug",
    name: "kubectl top",
    syntax: "kubectl top (pod | node) [NAME]",
    summary: "Shows recent CPU and memory usage. Needs metrics-server.",
    flags: [
      { flag: "--containers", text: "Break Pod usage down by container." },
      { flag: "--sort-by", text: "Sort by cpu or memory." },
    ],
    example: "kubectl top pods",
    aliases: ["kubectl top", "kubectl top pods", "kubectl top pod"],
    output: ["NAME       CPU(cores)   MEMORY(bytes)", "web-2k4m   12m          48Mi", "web-9p1c   9m           44Mi", "web-7n3q   11m          46Mi"],
    steps: topStory(),
  },
  {
    id: "events",
    category: "debug",
    name: "kubectl events",
    syntax: "kubectl events [flags]",
    summary: "Lists recent Events, which often explain a stuck Pod. Events expire, 1 hour by default.",
    flags: [
      { flag: "--for", text: "Show Events for one object, such as pod/web-2k4m." },
      { flag: "--types", text: "Limit the list to Normal, Warning, or both." },
      { flag: "-w, --watch", text: "Keep watching for new Events." },
      { flag: "-A, --all-namespaces", text: "List Events from every namespace." },
    ],
    example: "kubectl events",
    aliases: ["kubectl events", "kubectl get events"],
    output: ["LAST SEEN   TYPE     REASON      OBJECT         MESSAGE", "12s         Normal   Scheduled   Pod/web-2k4m   Successfully assigned default/web-2k4m to node-a", "10s         Normal   Pulled      Pod/web-2k4m   Container image \"nginx:1.27\" already present on machine", "9s          Normal   Started     Pod/web-2k4m   Started container nginx"],
    steps: eventsStory(),
  },
  {
    id: "debug",
    category: "debug",
    name: "kubectl debug",
    syntax: "kubectl debug POD -it --image=IMAGE",
    summary: "Adds a helper container so you can debug a Pod that lacks tools.",
    flags: [
      { flag: "--image", text: "Image for the ephemeral debug container." },
      { flag: "--target", text: "Target processes in this container when adding an ephemeral container." },
      { flag: "-it", text: "Attach to the debug container." },
    ],
    example: "kubectl debug -it web-2k4m --image=busybox:1.36",
    aliases: ["kubectl debug"],
    output: ["Defaulting debug container name to debugger-xk2p.", "All commands and output from this session will be recorded in container logs, including credentials and sensitive information passed through the command prompt.", "If you don't see a command prompt, try pressing enter.", "/ #"],
    steps: debugStory(),
  },
  {
    id: "cp",
    category: "debug",
    name: "kubectl cp",
    syntax: "kubectl cp <file-spec-src> <file-spec-dest>",
    summary: "Copies files between your machine and a container. The container image must include tar.",
    flags: [
      { flag: "-c, --container", text: "Copy from a specific container." },
      { flag: "--no-preserve", text: "Do not keep the copied file's ownership and permissions." },
    ],
    example: "kubectl cp web-2k4m:/etc/nginx/nginx.conf ./nginx.conf",
    aliases: ["kubectl cp"],
    output: ["No output. A successful copy leaves the file at ./nginx.conf."],
    steps: cpStory(),
  },
  {
    id: "expose",
    category: "network",
    name: "kubectl expose",
    syntax: "kubectl expose TYPE NAME --port=PORT [flags]",
    summary: "Creates a Service that sends traffic to a set of Pods.",
    flags: [
      { flag: "--port", text: "Port the Service listens on." },
      { flag: "--target-port", text: "Port on the Pod. Defaults to --port." },
      { flag: "--type", text: "ClusterIP, NodePort, LoadBalancer, or ExternalName. Default is ClusterIP." },
    ],
    example: "kubectl expose deployment web --port=80 --target-port=80",
    aliases: ["kubectl expose"],
    output: ["service/web exposed"],
    steps: exposeStory(),
  },
  {
    id: "get-svc",
    category: "network",
    name: "kubectl get svc",
    syntax: "kubectl get svc [NAME] [flags]",
    summary: "Lists Services and the ports they expose.",
    flags: [
      { flag: "-o wide", text: "Show extra Service details." },
      { flag: "-n, --namespace", text: "List Services in one namespace." },
    ],
    example: "kubectl get svc",
    aliases: ["kubectl get svc", "kubectl get services", "kubectl get service"],
    output: ["NAME         TYPE        CLUSTER-IP   EXTERNAL-IP   PORT(S)   AGE", "kubernetes   ClusterIP   10.96.0.1                  443/TCP   20d", "web          ClusterIP   10.96.0.12                 80/TCP    12m"],
    steps: getSvcStory(),
  },
  {
    id: "get-endpoints",
    category: "network",
    name: "kubectl get endpointslices",
    syntax: "kubectl get endpointslices [flags]",
    summary: "Shows EndpointSlices, the backend addresses kube-proxy uses for Services. The older Endpoints API has been deprecated since Kubernetes v1.33.",
    flags: [
      { flag: "-l, --selector", text: "Filter slices, for example kubernetes.io/service-name=web." },
      { flag: "-n, --namespace", text: "Look in one namespace." },
    ],
    example: "kubectl get endpointslices -l kubernetes.io/service-name=web",
    aliases: ["kubectl get endpointslices", "kubectl get endpointslice", "kubectl get endpoints", "kubectl get ep"],
    output: ["NAME       ADDRESSTYPE   PORTS   ENDPOINTS                    AGE", "web-7k2p   IPv4          80      10.1.0.4,10.1.0.5,10.1.1.3   12m"],
    steps: endpointsStory(),
  },
  {
    id: "get-ingress",
    category: "network",
    name: "kubectl get ingress",
    syntax: "kubectl get ingress [NAME]",
    summary: "Lists Ingress rules. An Ingress controller must be installed before those rules route traffic.",
    flags: [{ flag: "-n, --namespace", text: "Look in one namespace." }],
    example: "kubectl get ingress",
    aliases: ["kubectl get ingress", "kubectl get ing"],
    output: ["NAME   CLASS   HOSTS             ADDRESS        PORTS   AGE", "web    nginx   web.example.com   203.0.113.10   80      12m"],
    steps: ingressStory(),
  },
  {
    id: "create-configmap",
    category: "config",
    name: "kubectl create configmap",
    syntax: "kubectl create configmap NAME --from-literal=KEY=VALUE",
    summary: "Stores plain configuration that Pods can read later.",
    flags: [
      { flag: "--from-literal", text: "Add one key and value." },
      { flag: "--from-file", text: "Load keys from a file." },
    ],
    example: "kubectl create configmap app-config --from-literal=LOG_LEVEL=info",
    aliases: ["kubectl create configmap", "kubectl create cm"],
    output: ["configmap/app-config created"],
    steps: configMapStory(),
  },
  {
    id: "create-secret",
    category: "config",
    name: "kubectl create secret",
    syntax: "kubectl create secret generic NAME --from-literal=KEY=VALUE",
    summary: "Stores sensitive values. Secret data is base64-encoded, and it is not encrypted at rest unless the cluster enables encryption.",
    flags: [
      { flag: "generic", text: "Create an opaque Secret from files or literals." },
      { flag: "--from-literal", text: "Add one secret key." },
    ],
    example: "kubectl create secret generic db-pass --from-literal=password=changeme",
    aliases: ["kubectl create secret"],
    output: ["secret/db-pass created"],
    steps: secretStory(),
  },
  {
    id: "get-pv",
    category: "config",
    name: "kubectl get pv",
    syntax: "kubectl get pv [NAME]",
    summary: "Lists PersistentVolumes, the cluster's storage units.",
    flags: [{ flag: "-o wide", text: "Show the volume's extra details." }],
    example: "kubectl get pv",
    aliases: ["kubectl get pv", "kubectl get persistentvolumes"],
    output: ["NAME      CAPACITY   ACCESS MODES   RECLAIM POLICY   STATUS      CLAIM   STORAGECLASS   VOLUMEATTRIBUTESCLASS   REASON   AGE", "pv-data   5Gi        RWO            Retain           Available           standard                                20d"],
    steps: pvStory(),
  },
  {
    id: "get-pvc",
    category: "config",
    name: "kubectl get pvc",
    syntax: "kubectl get pvc [NAME]",
    summary: "Lists PersistentVolumeClaims, the storage requests made by a namespace.",
    flags: [{ flag: "-n, --namespace", text: "Look in one namespace." }],
    example: "kubectl get pvc",
    aliases: ["kubectl get pvc", "kubectl get persistentvolumeclaims"],
    output: ["NAME   STATUS   VOLUME    CAPACITY   ACCESS MODES   STORAGECLASS   VOLUMEATTRIBUTESCLASS   AGE", "data   Bound    pv-data   5Gi        RWO            standard                               12m"],
    steps: pvcStory(),
  },
  {
    id: "get-nodes",
    category: "nodes",
    name: "kubectl get nodes",
    syntax: "kubectl get nodes [flags]",
    summary: "Lists the machines in the cluster and whether they are Ready.",
    flags: [
      { flag: "-o wide", text: "Add IPs, OS, and runtime." },
      { flag: "--show-labels", text: "Print node labels." },
    ],
    example: "kubectl get nodes",
    aliases: ["kubectl get nodes", "kubectl get node", "kubectl get no"],
    output: ["NAME     STATUS   ROLES    AGE   VERSION", "node-a   Ready    <none>   20d   v1.38.0", "node-b   Ready    <none>   20d   v1.38.0"],
    steps: getNodesStory(),
  },
  {
    id: "cordon",
    category: "nodes",
    name: "kubectl cordon",
    syntax: "kubectl cordon NODE",
    summary: "Marks a node unschedulable so no new Pods land on it.",
    flags: [{ flag: "NODE", text: "The node name from get nodes." }],
    example: "kubectl cordon node-a",
    aliases: ["kubectl cordon"],
    output: ["node/node-a cordoned"],
    steps: cordonStory(),
  },
  {
    id: "drain",
    category: "nodes",
    name: "kubectl drain",
    syntax: "kubectl drain NODE [flags]",
    summary: "Cordons a node and evicts its Pods so you can maintain the machine.",
    flags: [
      { flag: "--ignore-daemonsets", text: "Required when DaemonSet Pods are present. drain still leaves those Pods running." },
      { flag: "--delete-emptydir-data", text: "Continue even if Pods use emptyDir, whose data is deleted with the Pod." },
      { flag: "--force", text: "Continue even if some Pods are not managed by a controller." },
    ],
    example: "kubectl drain node-a --ignore-daemonsets",
    aliases: ["kubectl drain"],
    output: ["node/node-a cordoned", "pod/web-2k4m evicted", "pod/web-9p1c evicted", "node/node-a drained"],
    steps: drainStory(),
  },
  {
    id: "uncordon",
    category: "nodes",
    name: "kubectl uncordon",
    syntax: "kubectl uncordon NODE",
    summary: "Marks a node schedulable again after maintenance.",
    flags: [{ flag: "NODE", text: "The node to put back into service." }],
    example: "kubectl uncordon node-a",
    aliases: ["kubectl uncordon"],
    output: ["node/node-a uncordoned"],
    steps: uncordonStory(),
  },
  {
    id: "taint",
    category: "nodes",
    name: "kubectl taint",
    syntax: "kubectl taint nodes NODE KEY=VALUE:EFFECT",
    summary: "Adds a rule that keeps Pods off a node unless they tolerate it.",
    flags: [
      { flag: "NoSchedule", text: "Do not place new Pods that lack a matching toleration." },
      { flag: "NoExecute", text: "Also evict Pods that do not tolerate the taint." },
      { flag: "KEY-", text: "Remove a taint by adding a trailing dash." },
    ],
    example: "kubectl taint nodes node-b dedicated=ops:NoSchedule",
    aliases: ["kubectl taint"],
    output: ["node/node-b tainted"],
    steps: taintStory(),
  },
  {
    id: "label",
    category: "nodes",
    name: "kubectl label",
    syntax: "kubectl label nodes NODE KEY=VALUE",
    summary: "Adds or changes a label on a node so selectors can find it.",
    flags: [
      { flag: "--overwrite", text: "Replace an existing label value." },
      { flag: "KEY-", text: "Remove a label by adding a trailing dash." },
    ],
    example: "kubectl label nodes node-a disk=ssd",
    aliases: ["kubectl label", "kubectl label nodes"],
    output: ["node/node-a labeled"],
    steps: labelStory(),
  },
  {
    id: "get-namespaces",
    category: "namespaces",
    name: "kubectl get namespaces",
    syntax: "kubectl get namespaces",
    summary: "Lists the namespaces that group objects in the cluster.",
    flags: [{ flag: "--show-labels", text: "Print namespace labels." }],
    example: "kubectl get namespaces",
    aliases: ["kubectl get namespaces", "kubectl get ns", "kubectl get namespace"],
    output: ["NAME              STATUS   AGE", "default           Active   20d", "kube-node-lease   Active   20d", "kube-public       Active   20d", "kube-system       Active   20d"],
    steps: getNsStory(),
  },
  {
    id: "create-namespace",
    category: "namespaces",
    name: "kubectl create namespace",
    syntax: "kubectl create namespace NAME",
    summary: "Creates a new namespace for a team, app, or environment.",
    flags: [{ flag: "NAME", text: "A DNS label, such as shop or staging." }],
    example: "kubectl create namespace shop",
    aliases: ["kubectl create namespace", "kubectl create ns"],
    output: ["namespace/shop created"],
    steps: createNamespaceStory(),
  },
  {
    id: "set-namespace",
    category: "namespaces",
    name: "kubectl config set-context",
    syntax: "kubectl config set-context --current --namespace=NAME",
    summary: "Changes the default namespace for the current context.",
    flags: [
      { flag: "--current", text: "Edit the context you are using now." },
      { flag: "--namespace", text: "The namespace kubectl should use by default." },
    ],
    example: "kubectl config set-context --current --namespace=shop",
    aliases: ["kubectl config set-context"],
    output: ["Context \"prod\" modified."],
    steps: setNamespaceStory(),
  },
  {
    id: "get-pods-namespace",
    category: "namespaces",
    name: "kubectl get pods -n",
    syntax: "kubectl get pods -n NAMESPACE",
    summary: "Lists Pods in one namespace, leaving other namespaces out.",
    flags: [{ flag: "-n, --namespace", text: "The namespace to read." }],
    example: "kubectl get pods -n shop",
    aliases: ["kubectl get pods -n", "kubectl get pods -n shop"],
    output: ["NAME         READY   STATUS    RESTARTS   AGE", "checkout-1   1/1     Running   0          4m", "checkout-2   1/1     Running   0          4m"],
    steps: getPodsNsStory(),
  },
];

export function commandById(id: string | null | undefined): Command | null {
  if (!id) return null;
  return commands.find((command) => command.id === id) ?? null;
}

export function matchCommand(input: string): Command | null {
  const text = input.trim().replace(/\s+/g, " ").toLowerCase();
  if (!text) return null;
  const ranked = commands
    .flatMap((command) => command.aliases.map((alias) => ({ command, alias })))
    .filter(({ alias }) => text === alias || text.startsWith(`${alias} `) || alias.startsWith(text))
    .sort((a, b) => b.alias.length - a.alias.length);
  if (ranked[0] && (text === ranked[0].alias || text.startsWith(`${ranked[0].alias} `))) {
    return ranked[0].command;
  }
  const exact = commands.find((command) => command.example.toLowerCase() === text);
  return exact ?? null;
}

export function initialScene(command: Command): Scene {
  return clone(command.steps[0].scene);
}

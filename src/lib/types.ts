export type Theme = "light" | "dark";

export type Pod = {
  id: string;
  name: string;
  status: string;
  image: string;
  ready: boolean;
  container: string;
};

export type ClusterNode = {
  id: string;
  name: string;
  status: string;
  schedulable: boolean;
  labels: string[];
  taints: string[];
  kubelet: string;
  pods: Pod[];
};

export type SceneLink = {
  from: string;
  to: string;
  label: string;
  reply?: boolean;
};

export type SceneExtra = {
  id: string;
  title: string;
  detail: string;
};

export type SceneContext = {
  name: string;
  current: boolean;
};

export type SceneControl = {
  api: string;
  etcd: string;
  scheduler: string;
  controller: string;
};

export type Scene = {
  context: string;
  namespace: string;
  you: string;
  control: SceneControl;
  nodes: ClusterNode[];
  pending: Pod[];
  links: SceneLink[];
  active: string[];
  extras: SceneExtra[];
  banner: string;
  contexts: SceneContext[] | null;
};

export type ScenePatch = {
  context?: string;
  namespace?: string;
  you?: string;
  banner?: string;
  control?: Partial<SceneControl>;
  links?: SceneLink[];
  active?: string[];
  extras?: SceneExtra[];
  pending?: Pod[];
  contexts?: SceneContext[] | null;
  nodes?: ClusterNode[];
  node?: Partial<ClusterNode> & { id: string };
};

export type CommandStep = {
  caption: string;
  scene: Scene;
};

export type CommandFlag = {
  flag: string;
  text: string;
};

export type Command = {
  id: string;
  category: string;
  name: string;
  syntax: string;
  summary: string;
  flags: CommandFlag[];
  example: string;
  aliases: string[];
  output: string[];
  steps: CommandStep[];
};

export type Category = {
  id: string;
  label: string;
};

export type HttpMessage = {
  method: string;
  path: string;
  body: string;
};

export type CallKind = "request" | "reply" | "local";

export type Call = {
  kind: CallKind;
  learned: string;
  from: string;
  to: string;
  title: string;
  request: HttpMessage;
  response: HttpMessage;
};

export type SequencePhase = "request" | "reply";

export type SequenceMessage = {
  stepIndex: number;
  phase: SequencePhase;
  from: string;
  to: string;
  label: string;
  reply: boolean;
  extra?: boolean;
};

export type HistoryLine = {
  kind: "muted" | "ok" | "err" | "prompt";
  text: string;
  prompt?: boolean;
  forCommand?: string;
};

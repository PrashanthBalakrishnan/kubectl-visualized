# Kubernetes Commands, Visualized

A public, beginner-friendly guide to common `kubectl` commands. Click a command to play it as a sequence diagram: time runs downward, each arrow is a call between kubectl, the control plane, and the worker, and the arrow back is the reply. Each command also has a plain-English explanation, flags, and an example.

Built for sharing from [@PrashanthOps](https://x.com/PrashanthOps). All content is static. There is no backend and no sign-in. Command behavior, flags, and cluster flow follow the Kubernetes documentation at https://kubernetes.io/docs/home/.

This app is a Next.js App Router project written in TypeScript.

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Build

```bash
npm run build
npm start
```

## Test

```bash
npm test
```

`npm test` checks command matching, search and category filters, theme helpers, sequence playback, and the kubectl command data. It fails if a command is missing required fields, steps, or call details.

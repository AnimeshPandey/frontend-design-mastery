# 185 · A Deploy That Drains

> Level: L6 · Part 29 · Builds on: 49, 160

## The problem

**Design round.** A service runs on several instances behind a balancer. Every release replaces them one at a time, and each release costs a few users an error. Design the replacement so that it costs none.

Questions worth asking first: what is the longest request? Do any answers stream for minutes? Do callers keep connections open? How long does the balancer take to stop choosing an instance that is going away, and how long does the platform wait before it kills the process?

The first version has no signal handler. In the demo's model that cuts 8 requests that were being answered and refuses 26 that arrive before the balancer has caught up. The second version closes the server and waits. It looks right in a test with one request, and in the model it still cuts 5 and runs until it is killed.

## How it works

![Diagram: keep accepting, then end each connection, then exit by a limit](diagram.svg)

A replacement has two clocks that do not wait for each other. The instance is told to stop. At about the same time, and finishing later, the balancer stops sending it new work. `replace` plays one instance through that window.

- **Keep accepting for longer than the routing lag.** Stopping at once refuses whoever is still being sent here. Listening for 2 seconds against a lag of 5 still refuses 16.
- **End each connection with its next answer.** A connection that is busy when the server closes can stay open for as long as its client keeps sending. Closing a server stops new connections and drops idle ones, so the busy ones stay. `Connection: close` on an answer makes the client open a new connection, which the balancer can place elsewhere.
- **Hand over long streams.** A stream does not finish by itself. End it with the position reached and let the client resume on another instance (chapter 160).
- **Set a limit.** Something will hang. Exit before the platform's grace period ends, on your own terms.

With all four, the model cuts nothing, refuses nothing and exits 11 seconds after the signal, when its slowest ordinary request is done.

## The code

[`a-deploy-that-drains.ts`](a-deploy-that-drains.ts) has `replace`, the six `PLANS` and the `traffic` they are run against.

## Run it

```bash
npx tsx chapters/part-29/185-a-deploy-that-drains/demo.ts
npx vitest run chapters/part-29/185-a-deploy-that-drains
```

<!-- demo-output:start -->
```text
one instance replaced at second 10; the balancer keeps choosing it for 5 more seconds; 203 requests
plan                               cut  refused  handed over  exit after (s)
---------------------------------  ---  -------  -----------  --------------
no handler                         8    26       0            0             
close, then wait                   5    16       0            30            
listen 6 s more, keep connections  5    0        0            30            
listen 2 s more, close each        2    16       0            30            
listen 6 s more, close each        2    0        0            30            
and hand streams over              0    0        2            11            

RESULT: with no handler 8 requests are cut and 26 are refused
        closing alone leaves kept connections in use until the process is killed
        listening for less than the routing lag still refuses callers
        one open stream holds the process to its limit until the server hands it over
```
<!-- demo-output:end -->

## Trade-offs

| Choice | Gain | Cost |
|---|---|---|
| Exit at once | A release is fast | Every request in progress is lost |
| Listen for longer | No late caller is refused | Each instance takes longer to replace |
| `Connection: close` while draining | Clients move to another instance | New connections and handshakes during a release |
| Hand streams over | A release does not wait for the longest answer | The stream needs ids or positions, and a client that resumes |
| A short limit | A stuck request cannot stall a release | A slow but healthy request is cut |

**Model limits:** one instance, times chosen by hand and no network. A balancer that works on whole requests can stop using a kept connection by itself. This model assumes one that places connections, as a Kubernetes Service does, so a connection stays where it is until one side closes it. A real client that sends at the moment its connection closes can still see a reset, which is why retries for safe requests are still needed.

## How it's done in production

- [Kubernetes: pod termination](https://kubernetes.io/docs/concepts/workloads/pods/pod-termination/) describes the signal, the 30 second default grace period and endpoint removal happening at the same time. Checked 2026-12-29.
- [AWS: deregistration delay](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html) describes a load balancer that stops sending requests to a draining target and waits for those in progress. Checked 2026-12-29.
- [Kubernetes blog: gRPC load balancing](https://kubernetes.io/blog/2018/11/07/grpc-load-balancing-on-kubernetes-without-tears/) shows what connection level balancing does to long lived connections. Checked 2026-12-29.
- [Node.js: server.close](https://nodejs.org/docs/latest-v24.x/api/http.html#serverclosecallback) stops new connections and closes those that are not sending a request or waiting for a response. Checked 2026-12-29.

## Interview angle

1. What happens to a request in progress when you deploy? *Hint:* follow the signal into the process. *Follow-up:* how would you find out from the outside?
2. Why keep accepting after you have been told to stop? *Hint:* who else needs to hear about it? *Follow-up:* how long is long enough?
3. You call close and the process does not exit. Why? *Hint:* think about callers who never pause. *Follow-up:* what do you send them?
4. How do you drain an answer that streams for ten minutes? *Hint:* it will not end by itself. *Follow-up:* what must the client remember?
5. What limit do you set, and against what? *Hint:* the platform has its own clock. *Follow-up:* what if the slowest request is longer?
6. Workers that take jobs from a queue are replaced too. What changes? *Hint:* nothing is routed to them. *Follow-up:* what happens to a job that is half done?
7. A release is clean and callers still see resets now and then. What is left? *Hint:* one side closes as the other sends. *Follow-up:* which requests are safe to send twice?
8. How do you prove a release is clean? *Hint:* count errors by instance and by time since its signal. *Follow-up:* what would you test before production?

## Red flags

- No handler for the stop signal.
- Closing the server the moment the signal arrives.
- Assuming that close ends connections that are in use.
- Waiting for every connection to finish, with no limit.
- A grace period shorter than the slowest request, with nobody aware of it.
- Testing a drain with one request and no kept connection.

## Challenges

1. **`drainPlan`**: takes `{ routingLag, slowestRequest, grace }`. Return `{ listenFor, limit }`, listening for the routing lag and then allowing the slowest request, or `null` if that does not finish before the grace period ends.
2. **`resumeAfter`**: takes the events a server still holds, oldest first with consecutive ids, and the last id a client saw. Return the later events, or `null` when some that the client missed are no longer held. An empty buffer returns an empty list.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-29/185-a-deploy-that-drains).

## Go further

Chapter 162 keeps work going when the process that started it goes away. The Casebook's [graceful shutdown guide](https://frontendcasebook.com/guides/backend/node-graceful-shutdown/) shows the Node code.

# Glossary

Each term points at a primary chapter. Definitions are short on purpose — run the demo for the number.

| Term | Meaning | Chapter |
|------|---------|---------|
| AbortController | Cancel in-flight fetch; ignore aborted results | [08](08-abort-races-and-stale/) |
| aria-activedescendant | Active option id for combobox/listbox | [14](14-selection-and-focus/) |
| at-least-once (UI) | Effects may replay; make UI idempotent | [28](28-realtime-transport/), [33](33-offline-sync-conflicts/) |
| BFCache | Back/forward cache; pages may freeze/resume | [19](19-memory-leaks/), [25](25-client-routing/) |
| cache validation | Conditional request with ETag/Last-Modified | [06](06-http-cache-headers/) |
| CLS | Cumulative Layout Shift | [18](18-images-and-cls/), [20](20-web-vitals/) |
| code splitting | Load JS on demand / route boundaries | [17](17-code-splitting/) |
| combobox pattern | Input + popup list with keyboard a11y | [13](13-typeahead/), [14](14-selection-and-focus/) |
| command pattern | Undoable apply/invert operations | [15](15-undo-redo/) |
| critical rendering path | HTML/CSS/JS work before first paint | [03](03-critical-rendering-path/) |
| CSP | Content Security Policy | [24](24-csp-and-trusted-types/) |
| cursor pagination | Opaque cursor for next page | [12](12-infinite-scroll/) |
| debounce | Fire after quiet period | [01](01-debounce-throttle/) |
| defense in depth | Multiple client+server controls | [22](22-xss-safe-html/)–[24](24-csp-and-trusted-types/) |
| entity store | Normalize by id; lists hold ids | [09](09-normalized-cache/) |
| event loop | Call stack, microtasks, macrotasks | [02](02-event-loop/) |
| focus trap | Tab cycles inside a modal | [21](21-accessible-patterns/) |
| forced synchronous layout | Geometry read after dirty write | [04](04-layout-thrashing/) |
| hydration | Attach events to SSR HTML | [26](26-ssr-hydration/) |
| httpOnly | Cookie not readable from JS | [23](23-tokens-and-storage/) |
| INP | Interaction to Next Paint | [20](20-web-vitals/) |
| intersection observer | Viewport intersection callbacks | [12](12-infinite-scroll/) |
| latest-wins | Newer request supersedes older | [08](08-abort-races-and-stale/) |
| layout thrashing | Interleaved read/write forcing layouts | [04](04-layout-thrashing/) |
| LCP | Largest Contentful Paint | [20](20-web-vitals/) |
| live region | Announced text for AT users | [21](21-accessible-patterns/) |
| long task | Main-thread work > ~50ms | [05](05-long-tasks-and-yield/) |
| microtask | Promise jobs before next macrotask | [02](02-event-loop/) |
| normalized cache | Single entity copy, many views | [09](09-normalized-cache/) |
| optimistic UI | Paint before server confirms | [10](10-optimistic-ui/) |
| overscan | Extra virtualized rows beyond viewport | [11](11-virtualized-list/) |
| property test | Assert invariants over many inputs | (all chapters) |
| render-blocking | Resource delaying first paint | [03](03-critical-rendering-path/) |
| request waterfall | Sequential awaits inflate latency | [07](07-request-waterfalls/) |
| roving tabindex | One tab stop; arrows move active | [14](14-selection-and-focus/) |
| SameSite | Cookie cross-site policy | [23](23-tokens-and-storage/) |
| SSE | Server-Sent Events | [28](28-realtime-transport/) |
| stale-while-revalidate | Serve cache, refresh in background | [06](06-http-cache-headers/), [32](32-service-worker-cache/) |
| structured clone | Structured clone for workers/state | [27](27-web-workers/) |
| throttle | Cap call rate during a burst | [01](01-debounce-throttle/) |
| transferable | Zero-copy worker transfer | [27](27-web-workers/) |
| Trusted Types | Typed sinks against DOM XSS | [24](24-csp-and-trusted-types/) |
| virtualization | Mount only visible window | [11](11-virtualized-list/) |
| WebSocket | Bidirectional realtime socket | [28](28-realtime-transport/) |
| Web Worker | Off-main-thread JS | [27](27-web-workers/) |
| yield | Break long work so UI can paint | [05](05-long-tasks-and-yield/) |

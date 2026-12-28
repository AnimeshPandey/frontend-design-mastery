# 171 · Outbound Requests Without SSRF

> Level: L5 · Part 29 · Builds on: 167, 169

## The problem

A product lets a user give an address for the server to fetch: a link preview, a webhook, an image import. The server can reach things the user cannot, such as its own loopback interface, the private network and the cloud metadata address. A request the user aims there is server side request forgery, or SSRF.

The demo tries five such addresses against three ways of fetching. A search for bad words in the address lets 4 of the five through. Resolving the name first and checking the result lets 2 through.

## How it works

![Diagram: check the address, then connect to what was checked, then check each redirect](diagram.svg)

`createStringCheckFetcher` reads the text of the address. The same machine can be written as a single number, as a name whose record points inside, or reached through a redirect, so the text proves nothing.

`createResolveThenFetcher` resolves the name and refuses private results, which is better. It then fetches by name, so the name is resolved a second time and may answer differently. This is DNS rebinding. It also follows redirects without looking at them.

`createSafeFetcher` treats every hop as a new request. It allows only `http` and `https` with no credentials and the default port, requires every resolved address to be public, and connects to the address it checked. `isPublic` uses Node's `BlockList`. For IPv4 it refuses the special ranges. For IPv6 it does the opposite, which is safer: it allows only the global unicast block and then refuses the special ranges inside that. IPv4 mapped and translated forms fall outside the block, so they are refused.

The word list passes the rebinding case only because the name gave a public address the first time it was asked. It has no defence against it.

## The code

- [`createSafeFetcher` and the two weaker designs](outbound-requests-without-ssrf.ts)

In a real Node server the pinning is done with the `lookup` option of the connection: resolve once, check, and hand back that address, as a list when Node asks for all of them. Node does not call `lookup` when the host is already an IP address, so check written addresses before connecting. The host name still goes in the request, so TLS certificates are checked against it.

## Run it

```bash
npx tsx chapters/part-29/171-outbound-requests-without-ssrf/demo.ts
npx vitest run chapters/part-29/171-outbound-requests-without-ssrf
```

<!-- demo-output:start -->
```text
what each design lets a user fetch
address the user gives           bad words    resolve then fetch  check every hop
-------------------------------  -----------  ------------------  ---------------
an ordinary page                 public page  public page         public page    
cloud metadata address           GOT INSIDE   refused             refused        
localhost written as one number  GOT INSIDE   refused             refused        
a name that points inside        GOT INSIDE   refused             refused        
a page that redirects inside     GOT INSIDE   GOT INSIDE          refused        
a name that changes its answer   public page  GOT INSIDE          public page    

RESULT: Of five attacks, the word list lets 4 through and resolving first lets 2 through.
        Checking every hop and connecting to the checked address lets 0 through.
```
<!-- demo-output:end -->

## Trade-offs

| Choice | Gain | Cost |
|---|---|---|
| Allow only named hosts | The strongest answer when the set is known | Useless for a feature that fetches any link |
| Refuse private addresses | Works for any public link | The list must be complete, and IPv6 must be in it |
| Follow no redirects | Removes a whole class of bypass | Some ordinary links stop working |
| Fetch through an egress proxy | One place to enforce and to log | Another service to run |

**Model limits:** the network is a few lines of code, the addresses are chosen to show each attack, and every internal address answers with a secret. A real system also needs limits on time and size, which the second challenge starts on.

## How it's done in production

- [OWASP: SSRF prevention](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html) prefers an allow list, says to stop the client following redirects, warns about DNS pinning, and adds network controls. Checked 2026-12-28.
- [The same sheet](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html) lists the cloud metadata addresses to block and recommends IMDSv2 on AWS. Checked 2026-12-28.
- [Node.js: `net.BlockList`](https://nodejs.org/api/net.html#class-netblocklist) matches addresses against ranges. Checked 2026-12-28.
- IANA lists the special purpose ranges for [IPv4](https://www.iana.org/assignments/iana-ipv4-special-registry/iana-ipv4-special-registry.xhtml) and [IPv6](https://www.iana.org/assignments/iana-ipv6-special-registry/iana-ipv6-special-registry.xhtml), and marks [`2000::/3`](https://www.iana.org/assignments/ipv6-address-space/ipv6-address-space.xhtml) as global unicast. Checked 2026-12-28.
- [Microsoft: 168.63.129.16](https://learn.microsoft.com/en-us/azure/virtual-network/what-is-ip-address-168-63-129-16) looks public and reaches Azure platform services. Checked 2026-12-28.
- [Node.js: `socket.connect`](https://nodejs.org/api/net.html#socketconnectoptions-connectlistener) takes a custom `lookup` function, the place to pin an address. Checked 2026-12-28.

## Interview angle

1. Users give a URL and the server fetches a preview. What can go wrong? *Hint:* what can the server reach that the user cannot? *Follow-up:* what is at 169.254.169.254?
2. You block the word localhost. Is that enough? *Hint:* how many ways can one address be written? *Follow-up:* what about a name you do not control?
3. You resolve the name and check the address. What is left? *Hint:* how many times is the name resolved? *Follow-up:* how do you pin the address and keep TLS working?
4. The first address is public and answers with a redirect. What do you do? *Hint:* a redirect is a new request. *Follow-up:* where do you stop?
5. Which ranges do you refuse? *Hint:* loopback is only the start. *Follow-up:* what about IPv6?
6. The set of partners is known. What changes? *Hint:* list what is allowed, not what is bad. *Follow-up:* does a suffix match count?
7. The code is correct and you still want a second layer. Which? *Hint:* think about the network below the application. *Follow-up:* who notices a blocked attempt?
8. A preview request never finishes, or returns ten gigabytes. What protects you? *Hint:* one limit for time, one for size. *Follow-up:* when do you stop reading?

## Red flags

- A list of bad strings as the only check.
- Checking one address and connecting by name afterwards.
- A client that follows redirects on its own.
- Forgetting IPv6 and the metadata address.
- Returning the raw response or error text to the user.

## Challenges

1. **`createAllowlistFetcher`**: takes the network and a list of host names. It returns a fetcher that allows only `https`, only an exact host from the list, and only public addresses, on every hop. It throws `Refused` otherwise.
2. **`readAtMost`**: takes an async iterable of byte chunks and a limit. It resolves with all the bytes, or throws `Refused` as soon as the total passes the limit and asks for no more chunks.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-29/171-outbound-requests-without-ssrf).

## Go further

The Casebook's guide on [SSRF and outbound requests](https://frontendcasebook.com/guides/backend/ssrf-and-outbound-requests/) covers the same ground for a design round. Chapter 167 is about the other side, what a signed in user may read.

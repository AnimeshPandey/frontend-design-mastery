# 125 · End-to-End Encryption in Web Apps

> Level: L6 · Part 24 · Builds on: 23, 75, 99

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/125-end-to-end-encryption-in-web-apps/).
<!-- casebook:end -->

## The problem

A legal team asks its workspace vendor for end-to-end encryption: notes, files and chat that the vendor's servers store but cannot read. The first version keeps each person's key in the browser and nowhere else. Within two years, about one person in eight loses or replaces every device at once and loses everything they wrote. The second version adds a password-protected backup on the server. Then a breach copies the backups, and offline guessing opens the 30% protected by weak passwords. Meanwhile, removing someone from a 5,000-person channel means encrypting a new key 4,999 times. Search stops working on new laptops, because the server can no longer index anything.

End-to-end encryption in a browser is mostly a key management problem. The cipher is the easy part: Web Crypto now offers X25519 key agreement and Ed25519 signatures next to AES-GCM and HKDF. The hard parts are where keys live, how people recover them, how groups change them, and which server features you lose.

## How it works

![Diagram: device keys, then encrypted payloads, then key backup](diagram.svg)

**Keys on the device.** Each browser generates an X25519 key pair with `extractable: false` and stores the `CryptoKey` object in IndexedDB. Page scripts can use a non-extractable key but cannot export it, so an injected script can decrypt while the page is open but cannot copy the key and leave. Content is encrypted once with a random AES-GCM key, and that key is sealed to each device's public key: an ephemeral X25519 key agreement, HKDF to derive a wrapping key, AES-GCM to wrap. HPKE (RFC 9180) specifies this construction. Sign each change with a device's Ed25519 key, so a device can check who wrote what, not only who can read it.

**Recovery.** `recover` follows 10,000 people for two years. 12% lose every device at once.

- **No backup; keys live only on the person's devices**: 1,241 people lose their data. A second device can approve a new one, which does not help someone who loses every device at once.
- **The server keeps a copy of each key**: nobody loses data, and a server breach exposes all 10,000. The server can read everything, so this is no longer end-to-end encryption.
- **A backup encrypted with a key derived from a password**: 307 people forget the password and lose their data, and a breach exposes 3,013 people whose passwords fall to offline guessing.
- **A backup wrapped by a passkey's PRF output, with a printed key where PRF is missing**: the WebAuthn `prf` extension returns a secret derived from the credential and an input you choose, so a synced passkey can unwrap the backup on any device the person signs in to (chapter 75). 147 people lose their data, mostly people with no PRF support who could not find the printed key, and a breach exposes nobody.

**Groups.** `membership` follows 1,000 groups of 3 to 5,000 members for a year, in which a quarter of members leave. In 10% of groups, one device's keys are stolen and nobody notices.

- **One shared key, never rotated**: no work, and each removed member can still read 44,917 later messages on average if they ever see the ciphertext again.
- **A new key on each removal, encrypted to every remaining member**: removed members read nothing, at 4,999 encryptions per removal in a 5,000-member group.
- **A ratchet tree as in MLS**: Messaging Layer Security (RFC 9420) arranges members as leaves of a binary tree, with a key at every node that is not blank. A removal replaces the keys on one path to the root and encrypts each to one subtree: 13 encryptions instead of 4,999. Stolen keys still read 9,842 messages on average, because nothing replaces the stolen member's own keys.
- **The same tree, with every member updating its own keys weekly**: messages readable with stolen keys drop to 223, because the owner's next update replaces the stolen keys and locks the thief out. MLS calls this post-compromise security. The cost is 401,322 encryptions per group a year, about as much as re-encrypting to everyone.

**Search.** `search` follows 1,000 people signing in on a new device with 100 to 100,000 documents each.

- **The server indexes plaintext**: search works at once, and the server reads everything.
- **Search only what this device has opened**: 1.4% of documents are searchable in the first hour, and the rest only once opened.
- **A worker downloads, decrypts and indexes everything**: a median 1.29 minutes, 29.20 at the 95th percentile, during which the device works hard and the tab must stay open (chapter 99).
- **Devices share an encrypted index, synced like a document**: 0.02 minutes median. The index needs merging when two devices change it at once.

The same pattern repeats for previews, notifications, spam checks and legal holds: anything the server did with plaintext moves to the client or goes away. Enterprises that need eDiscovery can choose customer-managed keys instead, such as Slack Enterprise Key Management, where the server decrypts with a key the customer can revoke. That is not end-to-end encryption.

**The code problem.** A web app downloads its code from the same server it is protecting data from. A compromised server can ship a script that sends keys home. Meta's Code Verify extension, released in 2022, checks that WhatsApp Web's scripts match hashes published through a third party. Subresource Integrity, a strict CSP and an installed app with signed updates narrow the gap. None of them close it as fully as a native app does.

## The code

- [`people`, `RECOVERY`, `recover`](end-to-end-encryption-in-web-apps.ts): how keys are backed up
- [`groups`, `MEMBERSHIP`, `membership`](end-to-end-encryption-in-web-apps.ts): how the group key changes
- [`libraries`, `SEARCH`, `search`](end-to-end-encryption-in-web-apps.ts): how search works

## Run it

```bash
npx tsx chapters/part-24/125-end-to-end-encryption-in-web-apps/demo.ts
npx vitest run 125-end-to-end-encryption-in-web-apps
```

<!-- demo-output:start -->
```text
MODEL: an end-to-end encrypted workspace (notes, files and chat) used in the browser on several devices
[1/3] 10,000 people over two years; 12% lose every device at once; 30% of passwords fall to offline guessing after a server breach
how keys are backed up                                                          people who lose their data  people a server breach exposes  server can read content
------------------------------------------------------------------------------  --------------------------  ------------------------------  -----------------------
no backup; keys live only on the person's devices                               1241                        0                               no
the server keeps a copy of each key                                             0                           10000                           yes
a backup encrypted with a key derived from a password                           307                         3013                            no
a backup wrapped by a passkey's PRF output; a printed key where PRF is missing  147                         0                               no
[2/3] 1,000 groups of 3 to 5,000 members for a year; a quarter of members leave; one device's keys stolen unnoticed in 10% of groups
how the group key changes                                       encryptions per removal, 5,000 members  encryptions per group a year  messages each removed member can read  messages readable with stolen keys
--------------------------------------------------------------  --------------------------------------  ----------------------------  -------------------------------------  ----------------------------------
one shared key, never rotated                                   0                                       0                             44917                                  9842
a new key on each removal, encrypted to every remaining member  4999                                    416640                        0                                      9842
a ratchet tree as in MLS, updated on each removal               13                                      1921                          0                                      9842
the same tree, with every member updating its own keys weekly   13                                      401322                        0                                      223
[3/3] 1,000 people sign in on a new device with 100 to 100,000 documents each
how search works                                          server can read content  median minutes to full search  95th percentile  documents searchable in the first hour
--------------------------------------------------------  -----------------------  -----------------------------  ---------------  --------------------------------------
the server indexes plaintext                              yes                      0.00                           0.00             100.0%
search only what this device has opened                   no                       never                          never            1.4%
a worker downloads, decrypts and indexes everything       no                       1.29                           29.20            100.0%
devices share an encrypted index, synced like a document  no                       0.02                           0.47             100.0%

RESULT: with no backup 1241 of 10,000 people lost their data; a server copy lost none but a breach exposed all 10000; a password-derived backup lost 307 and exposed 3013; a passkey-wrapped backup lost 147 and exposed none
        never rotating let each removed member read 44917 later messages; re-encrypting to every member cost 4999 encryptions per removal in a 5,000-member group against 13 for a ratchet tree; only weekly self-updates cut messages readable with stolen keys from 9842 to 223
        server search over plaintext was ready at once; searching only opened documents covered 1.4% in the first hour; rebuilding the index in a worker took a median 1.29 minutes (29.20 at the 95th percentile); a shared encrypted index took 0.02
```
<!-- demo-output:end -->

## Trade-offs

End-to-end encryption moves work and failure modes onto devices. Recovery that never loses data also gives someone else a way in, so every option chooses whom to trust: the person's memory, a passkey provider, a printed sheet, or an admin. Group protocols that heal after compromise cost regular updates from every member, which large groups and offline devices make expensive. Server features that need plaintext either move to the client, which costs battery, storage and time on new devices, or disappear. Admins lose the ability to reset access for a person who forgets everything, and support teams can no longer read a ticket's attachments. Browser delivery means trusting the server's code on every load. Choose end-to-end encryption where the threat model names the vendor or its insiders. Encryption at rest and customer-managed keys cover the rest at much lower cost.

**Model limits:** device loss, forgetting and weak passwords are independent; a weak password always falls after a breach and a strong one never does; passkey providers are trusted; removed members still see ciphertext; a tree update costs one encryption per level; stolen keys are used passively until the owner's next update; indexing speeds are fixed; the server-side code problem is described, not modeled.

## How it's done in production

- [W3C Web Cryptography API](https://w3c.github.io/webcrypto/): X25519, Ed25519, AES-GCM, HKDF and key storage
- [MDN: SubtleCrypto.deriveKey](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/deriveKey) and [CryptoKey.extractable](https://developer.mozilla.org/en-US/docs/Web/API/CryptoKey/extractable): key agreement and non-extractable keys
- [RFC 9180: HPKE](https://www.rfc-editor.org/rfc/rfc9180.html): sealing data to a public key
- [RFC 9420: Messaging Layer Security](https://www.rfc-editor.org/rfc/rfc9420.html): ratchet trees, forward secrecy and post-compromise security
- [MDN: WebAuthn extensions](https://developer.mozilla.org/en-US/docs/Web/API/Web_Authentication_API/WebAuthn_extensions) and [the WebAuthn PRF extension](https://w3c.github.io/webauthn/#prf-extension): secrets derived from a passkey
- [Meta: Code Verify](https://engineering.fb.com/2022/03/10/security/code-verify/): checking that served web code matches published hashes

## Interview angle

1. Where would you keep a user's private key in a browser? *Hint:* A non-extractable CryptoKey in IndexedDB: page scripts can use it but cannot copy it. *Follow-up:* What can an XSS attacker still do?
2. How would people recover encrypted data after losing every device? *Hint:* A backup wrapped by a passkey's PRF output lost 147 people and exposed none; a password-derived one lost 307 and exposed 3,013. *Follow-up:* What do you do for people whose authenticator has no PRF?
3. Why is a server-held key copy not end-to-end encryption? *Hint:* The server can read everything, and one breach exposed all 10,000. *Follow-up:* When is that acceptable?
4. What does it cost to remove someone from a large encrypted group? *Hint:* 4,999 encryptions re-encrypting to everyone, 13 with a ratchet tree. *Follow-up:* How does MLS keep that logarithmic?
5. What is post-compromise security, and what does it cost? *Hint:* Weekly self-updates cut messages readable with stolen keys from 9,842 to 223, at 401,322 encryptions per group a year. *Follow-up:* How would you set the update interval?
6. How do you keep search working with end-to-end encryption? *Hint:* Index on the device in a worker (1.29 minutes median, 29.20 at the 95th percentile) or sync an encrypted index (0.02 minutes). *Follow-up:* How would you merge two devices' index changes?
7. Why is end-to-end encryption harder in a web app than in a native app? *Hint:* The server that holds the ciphertext also serves the code, so a compromised server can ship code that leaks keys. *Follow-up:* What do Code Verify, SRI and an installed app each add?
8. How would you handle legal hold in an encrypted enterprise product? *Hint:* Pure end-to-end blocks a server-side hold; customer-managed keys or an audited org escrow key make different trust trade-offs. *Follow-up:* What would you tell a security reviewer about each?

## Red flags

- Private keys exported to localStorage as JWK
- A "zero-knowledge" product whose server keeps key copies
- Recovery that depends on one password and nothing else
- Group keys that never rotate when members leave
- No plan for search, previews or notifications before launch
- Claims of end-to-end encryption with no answer for served code
- Rolling your own cipher instead of AES-GCM, X25519 and HKDF from Web Crypto

## Challenges

1. **`sealForDevices`**: given `plaintext` bytes and recipients `{ id, publicKey }` with X25519 public keys, return a JSON-serializable envelope `{ iv, ciphertext, keys }` whose `iv` and `ciphertext` are base64 strings. Encrypt the content once with a random 256-bit AES-GCM key, then for each recipient generate an ephemeral X25519 key pair, derive a wrapping key with HKDF-SHA-256 from the shared secret, bind it to the recipient's id, and wrap the content key under `keys[id]`. Write `openSealed(envelope, id, privateKey)` to reverse it, rejecting a missing recipient, a wrong key, a changed ciphertext, or a key entry moved to another id.
2. **`treePath`**: given a leaf index and a leaf count that is a power of two, return `{ directPath, copath }` as node indices in the array layout of RFC 9420, where leaf `i` is node `2i` and the root is node `leafCount - 1`. The direct path lists the leaf's ancestors from its parent up to the root; the copath lists the sibling of the leaf and of each ancestor below the root. Throw for a leaf count that is not a power of two or a leaf outside the tree.

```bash
npx vitest run --config vitest.challenges.config.ts 125-end-to-end-encryption-in-web-apps
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-24/125-end-to-end-encryption-in-web-apps).

## Go further

- [Chapter 23](../../part-05/23-tokens-and-storage/) (tokens and storage): what each browser storage option exposes
- [Chapter 75](../../part-17/75-webauthn-and-passkeys/) (WebAuthn and passkeys): the credential behind PRF
- [Chapter 99](../../part-21/99-sync-engines-and-client-databases/) (sync engines and client databases): syncing documents into a database on each device
- [Chapter 121](../121-audit-logs-and-support-access/) (audit logs and support access): how support reaches customer data, and how the log records it
- [Chapter 127](../127-data-residency-in-the-frontend/) (data residency in the frontend): when the requirement is where data lives, not who can read it

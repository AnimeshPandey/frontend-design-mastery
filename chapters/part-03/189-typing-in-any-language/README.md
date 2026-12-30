# 189 · Typing in Any Language

> Level: L5 · Part 3 · Builds on: 13, 183

## The problem

A chat box sends on Enter. A writer of Japanese presses Enter to take the word the input method suggests, and the half written message goes out. The same team counts characters with `length`, so one family emoji costs 8 of the 50 allowed, and a name cut at the limit ends in a broken character. Their search strips accents with a one line snippet found online, which also turns the Japanese word for school into a different word.

None of this shows up while the testers type English. The demo plays one person who means to send one message: the obvious Enter handler sends 2, and checking `isComposing` alone still sends 2 in one of the two event orders.

## How it works

![Diagram: Keys and composition, then Value and caret, then Characters and matching](diagram.svg)

**Composition.** An input method builds a word over several key presses. The browser fires `compositionstart`, then `compositionupdate` and `input` events, then `compositionend`, and keys pressed in between carry `isComposing`. [`isSubmitEnter`](typing-in-any-language.ts) also refuses key code 229, the value a browser reports for a key the input method is handling. That covers the order where `compositionend` arrives before the Enter `keydown`, so the flag is already false. Safari on macOS has long done this; WebKit turned on a fix in 2026 and turned it off again that June.

**Searching as they type.** [`composingSearch`](typing-in-any-language.ts) ignores `input` while a word is being composed and searches on `compositionend`. It searches each value once, so it does not matter whether the last `input` comes before or after. When the app clears or fills the field itself, call `reset()`, or the next search for the same word is skipped.

**Counting.** A string's `length` counts UTF-16 code units. Spreading it counts code points. A reader counts grapheme clusters, which `Intl.Segmenter` finds, and a byte limit counts UTF-8 bytes. [`lengths`](typing-in-any-language.ts) returns all four, and the demo's family of three is 8, 5, 1 and 18. [`truncateGraphemes`](typing-in-any-language.ts) cuts between characters; `slice(0, 4)` splits a surrogate pair and leaves half an emoji. A character a reader counts can be long, a letter may carry hundreds of accents, so a server limit in its own unit is still needed.

**The caret.** When a script sets a field's value to something new, the caret jumps to the end. Keeping the old offset fails as soon as formatting adds a space before it. [`keepCaret`](typing-in-any-language.ts) counts the digits before the caret and puts it after the same number of them. It reads the digits of any script, full width and Arabic included, and writes ASCII. The formatter may add spaces and dashes, not digits: a country code breaks the count. One case needs more: Backspace over a space the formatter added removes it, and it comes straight back. Check `inputType` and remove the digit next to it as well. Leave the value alone until a composition has ended: the input method is still writing in it.

**Matching.** The same é can be one code point (the NFC form) or an e followed by an accent (NFD). `===` sees two strings. Removing every mark (`\p{M}`) after decomposing, a common way to drop diacritics, makes them equal, and also removes the voicing marks of Japanese and the vowel signs of Hindi. [`matchKey`](typing-in-any-language.ts) removes marks only after Latin letters.

## The code

- [`isSubmitEnter`](typing-in-any-language.ts): does this Enter mean send?
- [`composingSearch`](typing-in-any-language.ts): search finished words only
- [`lengths` and `truncateGraphemes`](typing-in-any-language.ts): count and cut
- [`keepCaret`](typing-in-any-language.ts): reformat without moving the writer
- [`matchKey`](typing-in-any-language.ts): loose matching that keeps words apart

On a page, the listeners look like this:

```ts
input.addEventListener("keydown", (event) => {
  if (!isSubmitEnter(event)) return;
  event.preventDefault(); // or a textarea adds a line and a form submits
  if (!event.repeat) send(input.value);
});

const search = composingSearch(runSearch);
input.addEventListener("input", () => search.input(input.value));
input.addEventListener("compositionstart", () => search.compositionstart());
input.addEventListener("compositionend", () => search.compositionend(input.value));
```

## Run it

```bash
npx tsx chapters/part-03/189-typing-in-any-language/demo.ts
npx vitest run chapters/part-03/189-typing-in-any-language
```

<!-- demo-output:start -->
```text
MODEL: keyboard events in the orders the sources describe; no browser, no input method
[1/4] The Enter that picks a word is not the Enter that sends
rule                      keydown, then compositionend  compositionend, then keydown
------------------------  ----------------------------  ----------------------------
key === "Enter"           2 sent                        2 sent                      
and not isComposing       1 sent                        2 sent                      
isSubmitEnter (also 229)  1 sent                        1 sent                      

RESULT: the person meant to send 1 message
[2/4] Four ways to count
text              code units  code points  graphemes  UTF-8 bytes
----------------  ----------  -----------  ---------  -----------
café, composed    4           4            4          5          
café, decomposed  5           5            4          6          
flag of India     4           2            1          8          
family of three   8           5            1          18         
Hindi की          2           2            1          6          

keep 4 of the greeting with  what is left 
---------------------------  -------------
slice(0, 4)                  "Hi \ud83d"  
truncateGraphemes(text, 4)   "Hi 👨‍👩‍👧"

RESULT: one family is 8 code units, 5 code points, 18 bytes and 1 character to a reader
[3/4] Where the caret goes after reformatting
edit                         caret jumps to the end  same offset   count the digits
---------------------------  ----------------------  ------------  ----------------
typed 9 after the 4th digit  1234 9567 8|            1234 |9567 8  1234 9|567 8    
typed 9 after the 2nd digit  1293 4567 8|            129|3 4567 8  129|3 4567 8    
deleted the 6th digit        1234 578|               1234 5|78     1234 5|78       

RESULT: the same offset is right in 2 of 3 edits, counting digits in 3
[4/4] Matching without changing the word
pair                            ===     strip every mark  matchKey
------------------------------  ------  ----------------  --------
composed and decomposed         differ  match             match   
French, accent left out         differ  match             match   
Japanese: school, another word  differ  match             differ  
Hindi: day, gift                differ  match             differ  

RESULT: stripping every mark makes 2 pairs of different words match
```
<!-- demo-output:end -->

## Trade-offs

Checking key code 229 relies on a deprecated property, and it is still the one signal that survives the reversed order. Remove it when the browsers you support no longer need it, and keep a test that replays both orders until then.

Waiting for a composition to end has a cost. Phone keyboards can compose ordinary words to suggest completions, and then nothing is searched until the word is taken. Where live suggestions matter more than saved requests, search during composition too, after a short pause.

Count what the limit is about. A column declared [`varchar(n)`](https://www.postgresql.org/docs/current/datatype-character.html) in PostgreSQL holds n characters, not bytes, and in a UTF-8 database a character there is one [code point](https://www.postgresql.org/docs/current/functions-string.html): the family emoji costs 5, not 1. An HTML [`maxlength`](https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#limiting-user-input-length:-the-maxlength-attribute) counts code units, so the same emoji costs 8. It also counts a new line as one character, while a classic form submission sends two, CR and LF. Show the reader a count in graphemes and check the real limit on the server, in the server's unit. Grapheme rules are part of Unicode and change between versions, so two programs can count the same text differently.

Stripping Latin accents is right for finding "creme" and wrong where the accent is a letter of its own, as ñ is in Spanish. `Intl.Collator` with `sensitivity: "base"` knows this for the locale you give it: it keeps n and ñ apart in Spanish and not in English. It also treats か and が as equal in Japanese, so decide per language what "the same" means. A collator compares two whole strings, so it cannot find a word inside a longer one; that needs a key. Keep the text as typed, and use the key only to compare.

For uniqueness, normalise to NFC when you store. PostgreSQL's default, deterministic collations call two strings equal only if their bytes are the same, so two spellings of one name can both be saved. NFC does not make Admin and admin equal, or a Cyrillic а and a Latin a: compare user names with case folded, and see [UTS 39](https://www.unicode.org/reports/tr39/) for characters that look alike.

**Model limits:** the demo feeds hand written events to the functions; no browser or input method runs, and the `key` and `keyCode` a real one reports differ between systems. `keepCaret` handles digits and formatting around them, not letters or a selection of more than one character. `matchKey` lowercases without a locale, so Turkish dotted and dotless i match as English would. It does not fold Arabic or Hebrew vowel marks, Greek accents, Russian ё, ß and ss, full width letters or ligatures, and letters such as ø stay as they are. Each is a choice for the languages you serve.

## How it's done in production

- [UI Events](https://w3c.github.io/uievents/): composition events and `isComposing`
- [MDN: `keydown`](https://developer.mozilla.org/en-US/docs/Web/API/Element/keydown_event): ignoring keys during composition, and why 229 is still checked
- WebKit bugs [165004](https://bugs.webkit.org/show_bug.cgi?id=165004), [311717](https://bugs.webkit.org/show_bug.cgi?id=311717) and [317127](https://bugs.webkit.org/show_bug.cgi?id=317127): Safari's old event order, the 2026 fix and the switch back in June
- [HTML: the value setter](https://html.spec.whatwg.org/multipage/input.html#dom-input-value): where the caret goes when a script sets the value
- [UAX 29](https://unicode.org/reports/tr29/) and [UAX 15](https://unicode.org/reports/tr15/): grapheme clusters and normalisation
- [MDN: `Intl.Segmenter`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/Segmenter) and [`Intl.Collator`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/Collator/Collator): the built in tools
- [PostgreSQL: collations](https://www.postgresql.org/docs/current/collation.html): when two strings count as equal

## Interview angle

1. Users in Japan say your chat sends half finished messages. What is happening? *Hint:* Enter has a second meaning while a word is composed. *Follow-up:* How would you test it without a Japanese keyboard?
2. You check `isComposing` and one browser still sends too early. Why? *Hint:* Think about which of two events arrives first. *Follow-up:* What still marks that key press?
3. A search box sends a request for every letter of a half built word. How do you fix it? *Hint:* The text field tells you when a word is finished. *Follow-up:* What if the last input event comes after that?
4. The bio field allows 160 characters. What exactly do you count? *Hint:* Code units, code points, graphemes and bytes all differ. *Follow-up:* What happens when the server counts differently?
5. A phone number field reformats as you type, and the caret jumps. Why, and what do you do? *Hint:* Setting a value moves the caret to the end. *Follow-up:* How do you handle deleting a space you added?
6. Search for "creme" should find "crème". How, and what can go wrong? *Hint:* One letter can be stored as two code points. *Follow-up:* In which languages is removing marks a mistake?
7. Two accounts have the same visible name and your unique index allowed both. How? *Hint:* The same letters can be stored as different bytes. *Follow-up:* Where do you normalise, and what about existing rows?
8. How do you test text handling before users do? *Hint:* Choose test strings that break each assumption. *Follow-up:* Which of those tests can run without a browser?

## Red flags

- Enter handlers that look only at `event.key`
- A character limit enforced with `slice` or `substring`
- Writing a formatted value back with no thought for the caret
- Rewriting a field in the middle of a composition
- `replace(/\p{M}/gu, "")` applied to text in any language
- Comparing names without normalising them first

## Challenges

1. **`truncateToBytes`**: `truncateToBytes(text, maxBytes)` returns the longest start of the text made of whole characters whose UTF-8 form fits. Never split a letter from its accent or an emoji from its parts, and throw a `RangeError` when the limit is not a whole number of zero or more.
2. **`highlightRange`**: `highlightRange(text, query)` returns where the query first matches by `matchKey`, as `[start, end]` offsets into the original text, or `null`. The offsets must stay right when the text is decomposed, and a match must start and end between characters.

```bash
npx vitest run --config vitest.challenges.config.ts 189-typing-in-any-language
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-03/189-typing-in-any-language).

## Go further

- [Chapter 13](../13-typeahead/) (typeahead): cancelling and ordering the searches you do send
- [Chapter 183](../183-keyboard-shortcuts/) (keyboard shortcuts): the same key meaning different things
- [Chapter 34](../../part-09/34-icu-messages/) (ICU messages): plurals and the rest of what differs by language

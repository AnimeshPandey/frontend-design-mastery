# 182 · A Tree You Can Tick, Open and Walk With the Keyboard

> Level: L5 · Part 3 · Builds on: 11, 14

## The problem

A file picker, a permissions screen and a comment thread are all trees. The first version keeps one flag per checkbox and remembers focus as a row number, and it works with a small tree that is loaded all at once. Then folders are fetched when opened: a ticked folder opens with every file unticked. "Select all" posts thousands of ids. Closing a folder sends the focus to an unrelated row. A slow reply puts old names back.

In the demo, a flag per box that is not copied to new children shows 0 of 20 files ticked, and ticking everything but one file sends 9999 ids, or 117 entries grouped by folder, where 11 choices say the same. "Build a file explorer" and "build nested checkboxes" are common machine coding rounds, and these are the follow-up questions.

## How it works

![Diagram: marks on folders, then visible rows, then keys by node id](diagram.svg)

**Store choices, not boxes.** Keep a map of only what the person decided: this folder yes, this file no. Any other node takes the answer of its nearest marked ancestor. Ticking a folder deletes the marks inside it and adds one. A child that arrives later is already right, because it was never stored.

**Derive the three states.** A folder is *mixed* when its children disagree. Only folders with a mark somewhere below them can be mixed, so collect the ancestors of every mark once per render and look no further elsewhere. A mark inside a folder that is not loaded makes that folder mixed. A saved choice therefore has to arrive with its path, or the client cannot tell which folder it is in. In the demo the 10 top boxes need 36 node lookups, against 10110 to walk the tree.

What a box shows and what you send are different things. Tick two files one by one and their folder shows as ticked, but the marks still name the two files, so a third file added tomorrow is not included. Tick the folder and it is. The person means different things by the two gestures.

It cuts the other way too. Tick a folder, then untick every file in it: the box is empty, yet the folder is still chosen and a new file arrives ticked. If your product means otherwise, drop the folder's mark when nothing in it is ticked, and accept that new files then arrive unticked.

**Flatten the open part.** Walking the open folders in order gives a list of rows, each with its level, position and sibling count. That list is what a virtual list renders ([chapter 11](../11-virtualized-list/)), and it turns Up, Down, Home and End into arithmetic.

**Keys, from the WAI-ARIA tree view pattern.**

| Key | On a closed folder | On an open folder | On a file |
|---|---|---|---|
| Right | opens it | moves to the first child | nothing |
| Left | moves to the parent, if it has one | closes it | moves to the parent, if it has one |
| Space | ticks or unticks it | the same | the same |
| Up, Down | previous or next row on screen | the same | the same |
| Home, End | first or last row on screen | the same | the same |

The pattern also gives Enter to a row's default action and recommends typing to jump to a name, which is the first challenge. Tab moves into the tree and out of it, not between rows: one row has `tabindex="0"` and the rest `-1`. Keep that row as a node id. When a folder closes over it, the nearest ancestor still on screen takes over.

**Tell the screen reader what the eye sees.** The container has `role="tree"`, each row `role="treeitem"`, and only folders carry `aria-expanded`. A tree with tick boxes sets `aria-multiselectable="true"` and `aria-checked` as `true`, `false` or `mixed`; do not set `aria-selected` as well. When the rows are flat or only partly rendered, the browser cannot work out `aria-level`, `aria-posinset` and `aria-setsize` from the DOM, so set them from the row.

**One request per folder, newest wins.** Opening, closing and opening again must not send three requests. A refresh sent while the first fetch is out needs a version number, or the older reply can land last and win.

## The code

- [`isChecked` and `setChecked`](tree-view-selection.ts): inherited marks
- [`boxState` and `toggle`](tree-view-selection.ts): checked, unchecked or mixed, and what Space does
- [`visibleRows`, `keyMove` and `visibleFocus`](tree-view-selection.ts): the rows and the keyboard
- [`createLoader`](tree-view-selection.ts): lazy children without duplicates or stale replies

## Run it

```bash
npx tsx chapters/part-03/182-tree-view-selection/demo.ts
npx vitest run chapters/part-03/182-tree-view-selection
```

<!-- demo-output:start -->
```text
MODEL: a file tree whose folders are fetched when they are opened
[1/5] Tick a folder, then open it and see 20 files arrive
what is stored                  new files shown ticked
------------------------------  ----------------------
a flag per box                  0 of 20               
a flag per box, copied on load  20 of 20              
marks, inherited                20 of 20              
[2/5] Tick all 10 top folders, then untick one file: what goes to the server
payload                           entries
--------------------------------  -------
id of every ticked file           9999   
whole folders, then single files  117    
marks                             11     
[3/5] Looks at nodes to draw the 10 top boxes of that tree
how the state is found          node lookups
------------------------------  ------------
walk every node under each box  10110       
only folders holding a mark     36          
[4/5] Focus is on a file two levels down and its top folder is closed
focus kept as  lands on
-------------  --------
row number 8   /d8     
node id        /d1     
[5/5] A refresh is sent while the first fetch is still on the way
replies applied          the folder shows
-----------------------  ----------------
every reply              old-name        
only the newest request  new-name        

RESULT: after a lazy load a flag per box that is not copied showed 0 of 20 files ticked; marks showed 20 of 20.
        9999 ticked files are 117 entries by folder and 11 marks; the boxes read checked and mixed.
        drawing the top boxes took 36 lookups with marks against 10110 by walking the tree.
        after closing a folder a row number lands on /d8 and the node id on /d1; Down then goes to /d2.
        without a version check the late reply put old-name back; with it the folder keeps new-name.
```
<!-- demo-output:end -->

## Trade-offs

Inherited marks keep the payload small and make lazy loading easy, and they push work onto the server, which must apply the same nearest ancestor rule, including to files created later. Where a choice must cover only what exists now, such as deleting, send the explicit ids of what was on screen or a version of the folder, and have the server refuse if it changed. A flag per node is fine for a small tree that is always fully loaded. Nested lists in the DOM give the browser the structure for free and are the right start; flatten when the tree is large enough to virtualize, and then you own the ARIA numbers. A native `<input type="checkbox">` shows the mixed state through its `indeterminate` property, which only script can set and which does not change what a form submits.

**Model limits:** no DOM, so roles and focus are not tested with a screen reader; one selection for one person; no drag and drop or renaming; marks on items the server has deleted are left behind; folders are fetched whole, with no paging inside one.

## How it's done in production

- [WAI-ARIA Authoring Practices: Tree View](https://www.w3.org/WAI/ARIA/apg/patterns/treeview/): the keys, selection models and required states
- [WAI-ARIA Authoring Practices: keyboard interface](https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/): one Tab stop for a composite widget
- [WAI-ARIA 1.2: `aria-checked`](https://www.w3.org/TR/wai-aria-1.2/#aria-checked): the mixed value and where it is allowed
- [WAI-ARIA 1.2: `aria-setsize`](https://www.w3.org/TR/wai-aria-1.2/#aria-setsize): telling position when not every item is in the DOM
- [MDN: `indeterminate`](https://developer.mozilla.org/en-US/docs/Web/API/HTMLInputElement/indeterminate): the look of a mixed checkbox

## Interview angle

1. You tick a folder whose files are not loaded yet. What do you store? *Hint:* The choice on the folder; children inherit it when they arrive. *Follow-up:* The person then unticks one file. What do you store now?
2. How do you decide that a parent box is mixed without walking the whole tree? *Hint:* Only folders with a choice somewhere below can be mixed; collect the ancestors of the choices. *Follow-up:* What does it cost when the person makes thousands of choices?
3. The person ticks every file in a folder one by one. Is the folder selected? *Hint:* It can look ticked while the stored choice still names files. *Follow-up:* A new file appears. What should happen for "share" and for "delete"?
4. Which keys does a tree need, and what does Left do on a file? *Hint:* Up, Down, Left, Right, Home, End, and Space to tick; Left on a file goes to its parent. *Follow-up:* Why is Tab not used between rows?
5. A folder closes while the focus is inside it. Where does focus go? *Hint:* To the nearest ancestor still on screen, found by id. *Follow-up:* What if the focused item was deleted by someone else?
6. The tree has 100,000 nodes. What changes? *Hint:* Flatten the open rows, virtualize them, and set level, position and set size yourself. *Follow-up:* What breaks in find in page?
7. Open, close, open quickly on a slow network. What can go wrong? *Hint:* Duplicate requests and an older reply landing last. *Follow-up:* How do you show and retry a failed folder?
8. How would you test this? *Hint:* The selection and key rules as plain functions, then a browser test for focus and roles, then a screen reader by hand. *Follow-up:* Which of those would have caught a lost focus?

## Red flags

- One boolean per rendered checkbox as the only record when folders load later
- Remembering the focused row as an index
- Every row in the Tab order
- `aria-expanded` on items that have nothing to expand
- Posting every descendant id to mean "this folder", including what is added later
- Applying each reply in the order it arrives

## Challenges

1. **`typeAhead`**: given the rows, `labelOf(id)`, the focused id and the typed text, return the id to focus. Match the start of the label, ignoring case, and wrap round. One letter, or one letter repeated, starts after the focused row; more letters start at it. Return the focused id when nothing matches.
2. **`rangeBetween`**: given the rows and two ids, return every id from one to the other in screen order, whichever comes first, or `null` if either is not on screen.

```bash
npx vitest run --config vitest.challenges.config.ts 182-tree-view-selection
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-03/182-tree-view-selection).

## Go further

- [Chapter 11](../11-virtualized-list/) (virtualized list): render only the rows on screen
- [Chapter 14](../14-selection-and-focus/) (selection and focus): the same split between what is selected and where you are
- [WAI-ARIA tree view examples](https://www.w3.org/WAI/ARIA/apg/patterns/treeview/): compare computed and declared level and position

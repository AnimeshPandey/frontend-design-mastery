# 159 · Retrieval You Can Measure

> Level: L5 · Part 29 · Builds on: 105, 106

## The problem

An assistant answers from your documents. Before the model writes a word, something has to pick which pieces of those documents it will see. If the piece with the answer is not picked, no prompt can fix the reply. In this demo's small, invented help centre, cutting pages every 30 words and matching keywords finds the answer to 9 of 14 questions. The same pages and questions, cut by section and ranked two ways, find all 14.

## How it works

![Diagram: chunk, then rank, then measure](diagram.svg)

**Chunking.** Pages are cut into pieces small enough to pass to a model. `fixedSize` cuts every so many words, wherever that falls. `bySection` keeps one section together and puts the page title and heading in front, so a piece about cancelling still says which plan it is about.

**Rank.** `keyword` is BM25. It rewards words the question and the chunk share, more for rare words, and adjusts for length. `meaning` compares related words, so that "money back" can find a refund. Here it is a small table that stands in for an embedding model. `fuse` merges two ranked lists by reciprocal rank fusion: each list adds 1 / (60 + position). Only positions count, so the two scores never need to be on one scale.

**Measure.** Each question is marked with a short phrase that answers it. `evaluate` counts the questions whose phrase is whole inside one of the top three chunks. With one answer per question, this is recall at 3. It also reports the mean reciprocal rank (MRR): 1 for a first place, 1/2 for a second, 0 beyond ten, averaged.

All three columns use section chunks and keep the top three.

| Question kind | Keywords | Meaning | Fused |
|---|---|---|---|
| Same words as the page (5) | 5 | 5 | 5 |
| Other words (6) | 3 | 6 | 6 |
| An exact code such as PAY-409 (3) | 3 | 0 | 3 |

The two rankers fail on different questions, which is why fusing them helps. At 30 words, fusing does not make up for the cut: the fused pipeline finds 11. At 50 words it finds all 14 here, but passes almost twice the text to the model, 97 words against 53. With 14 questions, a small change of size moves the score up and down.

## The code

- [`fixedSize` and `bySection`](retrieval-you-can-measure.ts): the two ways to cut
- [`keyword`, `meaning` and `fuse`](retrieval-you-can-measure.ts): the rankers
- [`evaluate`](retrieval-you-can-measure.ts): the two measures, and the questions each pipeline missed

## Run it

```bash
npx tsx chapters/part-29/159-retrieval-you-can-measure/demo.ts
npx vitest run chapters/part-29/159-retrieval-you-can-measure
```

<!-- demo-output:start -->
```text
MODEL: 14 questions over an invented help centre of 6 pages, keeping the top 3 chunks
[1/3] How each pipeline does
pipeline                    answers found  MRR   words passed to the model
--------------------------  -------------  ----  -------------------------
fixed 30 words, keywords    9 of 14        0.64  53                       
by section, keywords        11 of 14       0.72  44                       
by section, meaning         11 of 14       0.67  48                       
by section, both fused      14 of 14       0.93  53                       
fixed 30 words, both fused  11 of 14       0.76  71                       
[2/3] Which kind of question each one misses
pipeline                    same words  other words  exact code
--------------------------  ----------  -----------  ----------
fixed 30 words, keywords    4 of 5      2 of 6       3 of 3    
by section, keywords        5 of 5      3 of 6       3 of 3    
by section, meaning         5 of 5      6 of 6       0 of 3    
by section, both fused      5 of 5      6 of 6       3 of 3    
fixed 30 words, both fused  4 of 5      4 of 6       3 of 3    
[3/3] One answer cut in two by fixed size chunks
studio-0: Studio plan. Price. Studio costs 39 euros a month for up to ten teachers and can be billed once a year. Cancelling. Cancel at least 14 days before the renewal
studio-1: date. Later requests take effect one month after that. Refunds. A yearly payment is returned in part, for the full months that were not used.
by section: Studio plan. Cancelling. Cancel at least 14 days before the renewal date. Later requests take effect one month after that.

RESULT: Fixed size chunks with keyword ranking found 9 of 14 answers.
        Chunks by section with keyword and meaning ranks fused found 14 of 14.
```
<!-- demo-output:end -->

## Trade-offs

- Small chunks match precisely and lose their surroundings. Large ones keep context, cost more to pass on and blur the ranking.
- Putting the title and heading in each chunk costs a few words and tells both rankers what the piece is about.
- Keyword ranking is cheap, explains itself and catches codes and names. It misses a question asked in other words.
- Meaning ranking catches other words. It needs a model, an index to rebuild when the model changes and care with exact strings.
- Running both costs two searches. Position fusion is simple and throws away how much better the first result was.
- Keeping more chunks finds more answers and fills the context with text that does not help.

**Model limits:** the help centre and its 14 questions are invented and tiny, so the numbers show how pipelines fail and nothing about your data. The table of related words was written by the same hand as the questions, which flatters the meaning ranker. Codes were left out of it, so its misses on codes are by design: real embedding models can miss exact codes, but not always. A code typed differently, such as pay 409, is found by neither ranker. Each question has one answer in one place, where real ones may need several pieces. There is no reranking step, no access filter (chapter 106) and no check of what the model writes from the chunks.

## How it's done in production

- [Elastic: Similarity settings](https://www.elastic.co/docs/reference/elasticsearch/index-settings/similarity): BM25 with its `k1` and `b` settings, 1.2 and 0.75 by default.
- [Elastic: Reciprocal rank fusion](https://www.elastic.co/docs/reference/elasticsearch/rest-apis/reciprocal-rank-fusion): the same formula over several result lists, and its `rank_constant`.
- [Anthropic: Contextual Retrieval](https://www.anthropic.com/research/contextual-retrieval): adding context to each chunk before indexing, combining BM25 with embeddings and reranking, with the failure rates Anthropic measured.
- [Elastic: Rank evaluation](https://www.elastic.co/docs/reference/elasticsearch/rest-apis/search-rank-eval): recall at k, mean reciprocal rank and discounted cumulative gain.

## Interview angle

1. An assistant gives a wrong answer from your documents. Where do you look first? *Hint:* whether the right chunk was retrieved at all, before blaming the model. *Follow-up:* what do you log so that you can tell?
2. How do you choose a chunk size? *Hint:* by measuring on real questions, starting from the structure the documents already have. *Follow-up:* what about tables and code?
3. When does keyword search beat embeddings? *Hint:* exact codes, names, versions and rare terms. *Follow-up:* how do you keep a code from being split into two words?
4. Why fuse by rank and not by adding scores? *Hint:* the two scores are on different scales and shift with the corpus. *Follow-up:* what information does that lose?
5. What is the difference between recall at k and MRR? *Hint:* one asks whether it is in the top k, the other how high it is. *Follow-up:* which matters more when you pass five chunks to a model?
6. How do you build the set of test questions? *Hint:* from what people really ask, with the hard kinds included, and labelled by someone who knows the answers. *Follow-up:* how do you stop it going stale?
7. A customer's documents change every hour. What changes in your design? *Hint:* index on change, remove deleted text quickly and record which version answered. *Follow-up:* what if the embedding model changes?
8. Some users may not see some documents. Where do you filter? *Hint:* in the search itself, before ranking returns anything, never in the prompt. *Follow-up:* what happens to recall when most of the corpus is hidden?

## Red flags

- Tuning prompts without checking what was retrieved.
- A chunk size copied from a tutorial and never measured.
- "Embeddings are better" with no test set that contains codes and names.
- Test questions written by copying the headings.
- One average score, with no list of the questions that failed.
- Filtering forbidden documents after the model has read them.

## Challenges

1. **`overlapped`**: it takes a size and an overlap. Return a chunker like the fixed size one in which each chunk begins with the words that ended the chunk before, as many as the second argument says. Stop once a chunk reaches the end of the page. Throw an error that mentions overlap when it is not smaller than the size.
2. **`ndcgAt`**: it takes k, a ranked list and grades. The second argument is a ranked list of ids and the third gives some of them a number above 0. The gain of a list is the sum of grade / log2(position + 1) over its first k, with positions from 1. Return that divided by the gain of the best possible order, or 0 when there are no grades. This uses the plain grade as the gain. Elasticsearch uses 2 to the power of the grade, minus 1, so its numbers differ.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-29/159-retrieval-you-can-measure).

## Go further

Chapter 105 covers what goes into the context, chapter 106 retrieval that respects permissions and cites its sources, and chapter 113 releasing a change without breaking answers that worked.

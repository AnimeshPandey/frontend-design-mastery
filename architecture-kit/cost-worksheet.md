# Capacity and cost worksheet

Fill it in before an RFC that changes traffic, infrastructure or CI. Every cell is a number with a source: a dashboard, a bill or a measurement. Where you must estimate, give a low and a high value and carry both through, so the result is a range (chapter 85).

## 1. Traffic

| Item | Value | Source |
|------|-------|--------|
| Page views per day (peak day) | | analytics |
| Peak requests per second at the edge | | CDN analytics |
| Average transfer per page view (HTML + JS + CSS + images) | | lab and field |
| API calls per page view | | client telemetry |

## 2. Delivery cost

| Item | Formula | Value |
|------|---------|-------|
| Edge egress per month | page views x transfer x 30 x price per GB | |
| Origin requests per month | requests x (1 - edge hit rate), then x (1 - shield hit rate) | |
| Origin compute | origin requests x cost per request | |

Worked example (chapter 81): normalising the cache key raised the edge hit rate from 33.8% to 60.4%, and an origin shield cut origin requests from 200000 to 24542. Cost the cache key before adding servers.

## 3. Client cost

| Item | Formula | Value |
|------|---------|-------|
| JavaScript per route on a mid-range phone | KB shipped and main-thread ms | |
| Users on low-end devices or Save-Data | share of field traffic | |

Worked example (chapter 83): serving the full page to every device gave a p75 load of 14.7 s and 1009 tabs killed for memory. Starting with the lite page and upgrading after measuring the device gave 2.6 s and 0 tabs killed.

## 4. Build and CI

| Item | Formula | Value |
|------|---------|-------|
| CI runs per day | engineers x runs per engineer | |
| Minutes per run, p50 and p90 | CI metrics | |
| Engineer time lost per week | runs x 5 x minutes saved / 60 x share of a run spent waiting x hourly cost | |
| CI compute per month | runner minutes x price | |

Worked example (chapter 85): 60 engineers, 5 runs a day, 24 to 9 minutes, 40% waiting, $100 an hour gives $15,000 a week. A $40,000 cache with $1,200 a week to run pays back in week 5, in week 9 if engineers wait for only 20% of a run, and never if the run gets only one minute faster.

## 5. Observability

| Item | Formula | Value |
|------|---------|-------|
| Client events per month | page views x events per view | |
| Sample rate and its error | per event type | |
| Ingest cost | events x sample rate x price | |

Worked example (chapter 52): a 10% sample kept events above 10,000 within 4.2% but missed a rare checkout error by up to 40.3%. Sample common events, never rare errors.

## 6. Payback

| Item | Value |
|------|-------|
| One-off investment | |
| Running cost per week | |
| Saving per week at full adoption (low, high) | |
| Weeks to full adoption | |
| Payback week (low, high) | |
| What would make it never pay back | |

State the assumption the result depends on most, and how you will measure it after launch.

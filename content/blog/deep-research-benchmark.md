---
templateKey: BlogPost
title: "Deep-Research Skills vs. Swarm: Two Blind Benchmarks"
date: 2026-11-28T00:00:00.000Z
lastModified: 2026-11-29T11:26:15.515Z
featuredPost: false
description: In two blind benchmarks, Antigravity's /swarm with a plain request ranked first over both Anthropic's and Google's deep-research skills.
tags:
  - AI
  - agent
  - benchmark
  - research
---

In two blind benchmarks, Antigravity's `/swarm` with a plain request ranked first with both judges, beating both Anthropic's and Google's `deep-research` skills, including Google's on the exact same model.

I saw on X that Google added a `deep-research` skill to `google-gemini/demolab` (2026-11-27). I already had Anthropic's in Claude Code, so I compared both skills first and added `agy`'s `/swarm` in round 2. Every arm got the same prompt (plus one line telling `/swarm` to keep going until the final report was written), and two blind judges scored the randomized reports, Claude Fable 5.2 and Gemini 4 Neon at high effort.

## Round 1: Anthropic Skill vs. Google Skill

First, I ran both skills on Claude Opus 5.5 in Claude Code, asking how Claude Code, Codex CLI, Antigravity, and pi support Agent Skills. Anthropic passes parallel researchers' notes to a separate writer, while Google has the lead write from parallel subagents.

| Arm (Claude Opus 5.5, high) | Fable 5.2 | Gemini 4 Neon | Time | Cost |
|---|---|---|---|---|
| Anthropic skill | 4.45 (1st) | 4.60 (1st) | 10.6 min | $7.64 |
| Google skill | 3.83 (2nd) | 3.65 (2nd) | 3.7 min | $1.96 |

Anthropic won clearly (4.45 vs. 3.83 from Fable, 4.60 vs. 3.65 from Gemini). Google was faster (3.7 vs. 10.6 min), cheaper ($1.96 vs. $7.64), and easier to read, but stopped at an outdated docs page saying the Antigravity desktop app reads user skills only from `~/.gemini/config/skills`. Anthropic checked the changelog and found App v2.36.0 (2026-11-27) and `agy` v1.5.16 (2026-11-24) also read `~/.agents/skills`.

## Round 2: Adding `/swarm`

Next, I added `agy`'s `/swarm` (workers on a shared message board with a default verifier) using a plain request, and moved Google's skill onto `agy` with Gemini 4 Neon. The question was whether BrowserOS could replace my `browser` and `google-search` skills.

| Arm | Fable 5.2 | Gemini 4 Neon | Time |
|---|---|---|---|
| `agy` + Gemini 4 Neon (high) + `/swarm` | 4.35 (1st) | 4.30 (1st) | 19.6 min (+27 min hung) |
| Claude Opus 5.5 (high) + Anthropic skill | 3.93 (2nd) | 3.85 (2nd) | 11.2 min ($7.15) |
| `agy` + Gemini 4 Neon (high) + Google skill | 3.63 (3rd) | 2.90 (3rd) | 8.2 min |

Both judges gave the same ranking, putting `/swarm` first (4.35 and 4.30), Anthropic second (3.93 and 3.85), and Google last again (3.63 and 2.90). Bias does not explain it, because the Gemini judge ranked one Neon-written report last (2.90) and Fable ranked the other first (4.35).

All three gave the same recommendation, so accuracy decided the scores. On Gemini 4 Neon, `/swarm`'s default verifier made the difference, while Google's skill verifies only high-stakes reports and skipped it. `/swarm`'s verifier never saw Google's report. It reconciled its own workers' notes and listed corrections for the writer, and two of those were the exact claims Google got wrong (`setViewport` is not in the default tool list, and issue `#3956` was reported only on Windows).

That only explains the same-model pair. Anthropic's skill has no verifier either, and won round 1 by digging deeper. Here, it told me to symlink skills that all four of my agents already load from `~/.agents/skills`, while `/swarm` got my setup right.

## Swarm's Cost

`/swarm` was the slowest arm at 19.6 minutes (vs. 8.2 and 11.2), and its quota cost is unknown because `agy` seems to count only the main conversation. It also hung headless. After the report finished, a worker's background process got paused and `agy -p` waited 27 minutes until the stuck process was stopped by hand. `--print-timeout` caps how long `agy -p` waits, guarding against the hang without fixing its cause.

## What I Use Now

These benchmarks are small, with one question per round, one run per arm, and two LLM judges.

Still, I gave up both deep-research skills. I keep Anthropic's switched on only because I am too lazy to turn it off, and I do not use it anyway. For research, multi-agent collaboration and orchestration like `/swarm` matters more than a dedicated research skill.

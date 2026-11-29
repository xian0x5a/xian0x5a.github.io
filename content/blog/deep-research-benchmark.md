---
templateKey: BlogPost
title: "Deep-Research Skills vs. Swarm: Two Blind Benchmarks"
date: 2026-11-28T00:00:00.000Z
lastModified: 2026-11-29T20:12:40.844Z
featuredPost: false
description: In two blind benchmarks, Antigravity's /swarm with a plain request ranked first over both Anthropic's and Google's deep-research skills.
tags:
  - AI
  - agent
  - benchmark
  - research
---

In two blind benchmarks, Antigravity's `/swarm` with a plain request ranked first with both judges. It beat Anthropic's and Google's `deep-research` skills, even when Google's ran on the exact same model.

I saw on X that Google added a `deep-research` skill to `google-gemini/demolab` on 2026-11-27. I already had Anthropic's in Claude Code, so I compared both skills first and added `agy`'s `/swarm` in round 2. Every setup got the same prompt, except `/swarm` had one extra line telling it to keep going until the final report was written. Claude Fable 5.2 and Gemini 4 Neon at high effort scored the randomized reports as blind judges.

## Round 1: Anthropic Skill vs. Google Skill

First, I ran both skills on Claude Opus 5.5 in Claude Code, asking how Claude Code, Codex CLI, Antigravity, and pi support Agent Skills. Anthropic passes parallel researchers' notes to a separate writer, while Google has the lead write from parallel subagents.

| Arm (Claude Opus 5.5, high) | Fable 5.2 | Gemini 4 Neon | Time | Cost |
|---|---|---|---|---|
| Anthropic skill | 4.45 (1st) | 4.60 (1st) | 10.6 min | $7.64 |
| Google skill | 3.83 (2nd) | 3.65 (2nd) | 3.7 min | $1.96 |

As the table shows, Anthropic won by over 0.6 points with both judges. Google was faster, cheaper, and easier to read. However, it stopped at an outdated docs page saying the Antigravity desktop app reads user skills only from `~/.gemini/config/skills`. Anthropic checked the changelog and found App v2.36.0 (2026-11-27) and `agy` v1.5.16 (2026-11-24) also read `~/.agents/skills`.

## Round 2: Adding `/swarm`

Next, I gave `agy`'s `/swarm` a plain request and moved Google's skill onto `agy` with Gemini 4 Neon. `/swarm` puts workers on a shared message board with a default verifier. The question was whether BrowserOS could replace my browser and search skills.

| Arm | Fable 5.2 | Gemini 4 Neon | Time |
|---|---|---|---|
| `agy` + Gemini 4 Neon (high) + `/swarm` | 4.35 (1st) | 4.30 (1st) | 19.6 min (+27 min hung) |
| Claude Opus 5.5 (high) + Anthropic skill | 3.93 (2nd) | 3.85 (2nd) | 11.2 min ($7.15) |
| `agy` + Gemini 4 Neon (high) + Google skill | 3.63 (3rd) | 2.90 (3rd) | 8.2 min |

In the table above, both judges put `/swarm` first, Anthropic second, and Google last again. A judge favoring its own model does not seem to explain it, because Gemini ranked one Neon-written report last at 2.90 and Fable ranked the other first.

All three gave the same recommendation, so accuracy decided the scores. On Gemini 4 Neon, `/swarm`'s default verifier probably made the difference. Google's skill adds a verifier only when mistakes would be costly, and skipped it. `/swarm`'s verifier never saw Google's report. It resolved contradictions in its own workers' notes and listed corrections for the writer. Two of those were the exact claims Google got wrong. `setViewport` is not in the default tool list, and issue `#3956` was reported only on Windows.

That only explains the same-model pair. Anthropic's skill has no verifier either, and won round 1 by digging deeper. Here, it told me to symlink skills that all four of my agents already load from `~/.agents/skills`, while `/swarm` got my setup right.

## Swarm's Cost

`/swarm` was the slowest at 19.6 minutes, and its quota cost is unknown because `agy` seems to count only the main conversation. Besides, it hung when run without an interactive session. After the report finished, a worker's background process got paused and `agy -p` waited 27 minutes until the stuck process was stopped by hand. `--print-timeout` caps how long `agy -p` waits, guarding against the hang without fixing its cause.

## What I Use Now

These benchmarks are small, with one question per round, one run per setup, and two LLM judges.

Still, I gave up both deep-research skills. I keep Anthropic's switched on only because I am too lazy to turn it off, and I do not use it anyway. For research, multi-agent collaboration and orchestration like `/swarm` matters more than a dedicated research skill.

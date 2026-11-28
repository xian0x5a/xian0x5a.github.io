---
templateKey: BlogPost
title: "Deep-Research Skills vs. Swarm: Two Blind Benchmarks"
date: 2026-11-28T00:00:00.000Z
lastModified: 2026-11-28T23:54:49.553Z
featuredPost: false
description: In short, parallel researchers are not enough. The setup with a default verifier won.
tags:
  - AI
  - agent
  - benchmark
  - research
---

Today I ran two blind benchmarks comparing multi-agent research setups. The main finding is simple: the active ingredient is verification, not parallelism. Every setup I tested runs researchers in parallel, yet Antigravity's built-in `/swarm` beat both Anthropic's and Google's `deep-research` skills. Even on the exact same model (Gemini 4 Neon), `/swarm` finished first and Google's skill finished last. `/swarm` includes a dedicated verifier by default, and neither skill does.

## The Three Setups

- **Anthropic `deep-research`**: A claude.ai-synced skill in Claude Code, not in the public `anthropics/skills` repository. It is about 23 KB across `SKILL.md`, `researcher.md`, and `report-writer.md`. The coordinator never researches. It splits the question, runs parallel researchers, and has each write structured notes to files (Takeaway, Cited Findings, Inferences, Gaps). It allows one extra research round at most, then passes the notes to a separate report-writer subagent.
- **Google `deep-research`**: Published on 2026-11-27 in `google-gemini/demolab` under Apache-2.0. It is a 2.2 KB, five-step `SKILL.md`. The lead splits the question into 3 to 5 sub-questions and launches parallel `research` subagents, each running 8 to 12 searches. It asks for primary sources and exact quotes for key numbers, and it cancels stalled workers. It spawns a verification subagent only "for high-stakes or data-heavy reports". The lead writes the report itself.
- **Antigravity `/swarm`**: Built into the `agy` CLI and labeled "(Preview & Quota Heavy)". It is manual-only and starts only when you type `/swarm`. The coordinator is told "Do not do the work". Workers are full agents in separate conversations collaborating on a shared message board, with one verifier per 2 to 4 workers by default, plus an optional stall monitor and narrator.

## Method

In both benchmarks, every arm got the same prompt, except for which skill or `/swarm` to use and a note that the run was headless. All arms started together using headless CLIs (`claude -p` and `agy -p`).

Two blind judges scored the reports independently with randomized labels: Claude Fable 5.2 and Gemini 4 Neon, both at high effort. They used one weighted rubric: accuracy (30%), answering the decision question (20%), coverage (20%), citation quality (15%), readability (10%), and honesty about gaps (5%). Each judge spot-checked key claims against primary sources and my locally installed tools.

I planned a third neutral judge from the GPT model family, but I had no API credits. Even so, the bias check looked clean. In Benchmark 1, the Gemini judge still preferred the Anthropic-skill report. In Benchmark 2, Gemini ranked one Neon-written report last, and Fable ranked the other Neon-written report first.

## Benchmark 1: Anthropic Skill vs. Google Skill

First, I ran both skills on the same model and harness: Claude Opus 5.5 (effort high) in Claude Code. The prompt asked how Claude Code, Codex CLI, Antigravity, and pi support Agent Skills.

| | Anthropic skill | Google skill |
|---|---|---|
| Fable 5.2 score | 4.45 | 3.83 |
| Gemini 4 Neon score | 4.60 | 3.65 |
| Time | 10.6 min | 3.7 min |
| Cost | $7.64 | $1.96 |
| Workers | 5 researchers + writer | 4 subagents |

Google's skill is fast, cheap, and easier to scan. Both judges rated its report more readable than Anthropic's.

But it missed the decisive fact. It stopped at an outdated docs page and claimed the Antigravity app reads user skills only from `~/.gemini/config/skills`. The Anthropic run's researchers found a changelog entry from the day before showing the app now also reads `~/.agents/skills`. Readability does not save a stale answer.

## Benchmark 2: Deep-Research Skills vs. `/swarm`

For the second benchmark, I asked whether BrowserOS could replace my browser skills. I ran three arms in parallel: `/swarm` with a plain request, Claude Code with Anthropic's skill, and `agy` with Google's skill.

| Arm | Fable 5.2 | Gemini 4 Neon | Time |
|---|---|---|---|
| `agy` + Gemini 4 Neon (high) + `/swarm` + plain request | 4.35 (1st) | 4.30 (1st) | 19.6 min (plus 27 min stuck) |
| Claude Opus 5.5 + Anthropic skill | 3.93 (2nd) | 3.85 (2nd) | 11.2 min ($7.15) |
| `agy` + Gemini 4 Neon (high) + Google skill | 3.63 (3rd) | 2.90 (3rd) | 8.2 min |

Both judges gave the same full ranking. All three reports reached the same recommendation, so accuracy decided the order.

Why did `/swarm` win? Its verifier wrote an independent fact-check, reconciled contradictions between the workers' notes, and listed corrections the writer had to apply. Two of those corrections caught exact mistakes in the Google-skill report: one tool was not in the default tool list, and one bug was reported only on Windows. Because `/swarm` and the Google-skill arm ran on the same model (Gemini 4 Neon), that gap comes from the workflow, not the model.

The Anthropic report's main mistake was local. It assumed my other agents lacked those skills and told me to symlink them. It never checked my local config, where all four agents already share `~/.agents/skills`. The swarm report was the only one that got my full local setup right.

Both skills share the same gap: neither verifies by default. Google's verifier runs only for "high-stakes" reports. Anthropic's writer drops unsourced claims, but it never checks whether the sourced claims are true.

One cost caveat: `agy`'s run summary seems to count only the main conversation, so the swarm's real quota use is unknown.

## The 27-Minute Swarm Stall

Headless `/swarm` had a real hang. Under `agy -p`, a worker ran a background command ending in `timeout 8 claude mcp list`. That process tried to read the terminal, got paused by the OS (state `T`), and never exited despite the timeout. Because `agy -p` waits for background tasks, the run sat idle for 27 minutes after the report was already done.

The swarm's monitor did not help. It only watches board-level stalls: "every live member ... is `waiting` or `stopped`, and the job is not finished." Here, the job was finished, and a paused OS process is invisible from the board. The monitor is also not allowed to step in ("Never do the work").

The fix is simple: pass a print timeout (`--print-timeout`) when running headless swarms.

## Caveats and What I Use Now

A few limits apply. This is one question per benchmark, the judges are LLMs, and the target software in the second prompt was never run locally, so claims were checked against its source code and issues.

Still, the pattern is clear enough to act on. My setup now: Anthropic's skill in Claude Code, `/swarm` in `agy` for research that matters, and no Google skill, which came last in both benchmarks.

Lesson learned: parallel researchers give you more notes, not more accuracy. Put a verifier in the loop by default.

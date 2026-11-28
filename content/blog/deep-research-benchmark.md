---
templateKey: BlogPost
title: "Deep-Research Skills vs. Swarm: Two Blind Benchmarks"
date: 2026-11-28T00:00:00.000Z
lastModified: 2026-11-28T23:59:47.147Z
featuredPost: false
description: In short, parallel researchers are not enough. Depth and a default verifier made the difference.
tags:
  - AI
  - agent
  - benchmark
  - research
---

Today I ran two blind benchmarks comparing multi-agent research setups. The main finding is that depth and independent verification beat parallelism alone. Every setup I tested runs parallel researchers, yet Antigravity's built-in `/swarm` beat both Anthropic's and Google's `deep-research` skills. The cleanest evidence came from Benchmark 2: with both arms on Gemini 4 Neon, `/swarm` ranked first and Google's skill ranked last. `/swarm` runs a dedicated verifier by default, and neither skill does.

## The Three Setups

- **Anthropic `deep-research`**: A claude.ai-synced skill in Claude Code, not in the public `anthropics/skills` repo. It is about 23 KB across `SKILL.md`, `researcher.md`, and `report-writer.md`. The coordinator never researches. It splits the question, runs parallel researchers writing structured notes (Takeaway, Cited Findings, Inferences, Gaps), allows one extra round at most, and hands the notes to a separate report-writer subagent.
- **Google `deep-research`**: Published on 2026-11-27 in `google-gemini/demolab` under Apache-2.0. It is a 2.2 KB, five-step `SKILL.md`. The lead splits the question into 3 to 5 sub-questions and launches parallel `research` subagents, each capped at 8 to 12 web searches or tool steps. It asks for primary sources and exact quotes for key numbers, cancels stalled workers, spawns a verifier only "for high-stakes or data-heavy reports", and writes the report itself.
- **Antigravity `/swarm`**: Built into the `agy` CLI and labeled "(Preview & Quota Heavy)". It starts only when you type `/swarm`. The coordinator is told "Do not do the work". Workers are full agents in separate conversations sharing a message board, with one verifier per 2 to 4 workers by default, plus a stall monitor and narrator when available (this run had a monitor and no narrator).

## Method

In both benchmarks, every arm got the same prompt, except for which skill or `/swarm` to use and a headless note. The `/swarm` arm also had one extra instruction: keep the swarm going until the report is written, and do not end the turn early. All arms started together via headless CLIs (`claude -p` and `agy -p`). In Benchmark 2, I stopped and restarted the first attempt after catching a prompt mistake that banned my existing skills for a false reason.

Two blind judges scored the reports independently with randomized labels: Claude Fable 5.2 and Gemini 4 Neon, both at high effort. Rubric weights were accuracy (30%), answering the decision question (20%), coverage (20%), citation quality (15%), readability (10%), and honesty about gaps (5%). Each judge spot-checked key claims against primary sources and my locally installed tools.

I planned a single neutral judge from the GPT family, but had no API credits. Fable and Gemini replaced it so any model-family bias would point in opposite directions. The results do not fit a family-bias pattern: in Benchmark 1 Gemini preferred the Anthropic-skill report, and in Benchmark 2 Gemini ranked one Neon-written report last while Fable ranked the other first.

## Benchmark 1: Anthropic Skill vs. Google Skill

Both skills ran on Claude Opus 5.5 (effort high) in Claude Code, answering how Claude Code, Codex CLI, Antigravity, and pi support Agent Skills.

| | Anthropic skill | Google skill |
|---|---|---|
| Fable 5.2 score | 4.45 | 3.83 |
| Gemini 4 Neon score | 4.60 | 3.65 |
| Time | 10.6 min | 3.7 min |
| Cost | $7.64 | $1.96 |
| Workers | 5 researchers + writer | 4 subagents |

Google's skill is fast, cheap, and easier to read. Both judges rated its report more readable than Anthropic's.

But it missed the decisive fact. It stopped at an outdated docs page and claimed the Antigravity app reads user skills only from `~/.gemini/config/skills`. The Anthropic researchers went deeper, found a changelog entry from the day before, and saw that the app now also reads `~/.agents/skills`. Readability does not save a stale answer.

## Benchmark 2: Deep-Research Skills vs. `/swarm`

For the second benchmark, I asked whether BrowserOS could replace my browser skills.

| Arm | Fable 5.2 | Gemini 4 Neon | Time |
|---|---|---|---|
| `agy` + Gemini 4 Neon (high) + `/swarm` + plain request | 4.35 (1st) | 4.30 (1st) | 19.6 min (plus 27 min stuck) |
| Claude Opus 5.5 + Anthropic skill | 3.93 (2nd) | 3.85 (2nd) | 11.2 min ($7.15) |
| `agy` + Gemini 4 Neon (high) + Google skill | 3.63 (3rd) | 2.90 (3rd) | 8.2 min |

Both judges gave the same ranking. All three reports reached the same recommendation, so mostly accuracy decided the order, alongside coverage and actionability.

Why did `/swarm` win? Its verifier wrote an independent fact-check, reconciled contradictions between worker notes, and listed corrections for the writer. Two of its corrections fixed the same mistakes the Google-skill report made: one tool is not in the default tool list, and one bug was reported only on Windows. Because `/swarm` and the Google-skill arm ran on the same model (Gemini 4 Neon), that gap comes from the workflow, not the model.

The Anthropic report's main mistake was local. It checked the wrong layer: it looked at the symlink folder (`~/.gemini/config/skills/`), missed the config pointing Antigravity at `~/.agents/skills`, missed that Codex and pi load `~/.agents/skills` on their own, and told me to symlink skills my agents already load. The swarm report was the only one that got my full local setup right.

Both skills share one gap: neither runs an independent verifier by default. Google's verifier runs only for "high-stakes" reports. Anthropic's researchers vet their own sources and the writer drops unsourced claims, but nobody checks the sourced claims a second time.

One cost note: `agy`'s run summary seems to count only the main conversation, so the swarm's real quota use is unknown.

## The 27-Minute Swarm Stall

Headless `/swarm` had a real hang. Under `agy -p`, a worker ran a background command ending in `timeout 8 claude mcp list`. That process got paused by the OS (state `T`), most likely because it touched the terminal from the background, and never exited despite the timeout. Because `agy -p` waits for background tasks, the run did not recover on its own. It sat idle for 27 minutes after the report was done, until I resumed and terminated the paused process by hand.

The swarm's monitor did not help. It only watches board-level stalls: "every live member ... is `waiting` or `stopped`, and the job is not finished." Here, the job was finished, and a paused OS process is invisible from the board. The monitor is also forbidden from acting ("Never do the work").

A practical guard is passing a print timeout (`--print-timeout`) on headless swarms. It does not fix the cause, but it caps the wait and exits with code 3 while the finished report is already on disk.

## Caveats and What I Use Now

Several limits apply. Each benchmark tested one question and each arm ran once, so run-to-run variance is unknown. Only two LLM judges scored the reports, and the target software in Benchmark 2 was never run locally, so claims were checked against its source code and issues. The `/swarm` vs. Anthropic comparison also mixes model and harness (Gemini 4 Neon on `agy` vs. Claude Opus 5.5 on Claude Code). Finally, `/swarm` was the slowest arm, and its quota use is unknown.

Even with those limits, the results are practical enough for my own setup. Right now I use Anthropic's skill in Claude Code, `/swarm` in `agy` for research that matters, and no Google skill, which ranked last in both benchmarks.

Lesson learned: parallel researchers alone are not enough. Depth helps, and putting an independent verifier in the loop by default helps even more.

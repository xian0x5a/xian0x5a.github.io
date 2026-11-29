---
templateKey: BlogPost
title: "Deep-Research Skills vs. Swarm: Two Blind Benchmarks"
date: 2026-11-28T00:00:00.000Z
lastModified: 2026-11-29T00:28:19.654Z
featuredPost: false
description: In short, I wanted to install Google's new deep-research skill, benchmarked it first, and decided to skip it.
tags:
  - AI
  - agent
  - benchmark
  - research
---

I saw [Philipp Schmid's post](https://x.com/_philschmid/status/2126312943520243885) about Google publishing an experimental `deep-research` skill in [`google-gemini/demolab`](https://github.com/google-gemini/demolab/tree/main/skills/deep-research). It looked interesting and I wanted to install it, because outside of Claude Code my agents did not have a multi-agent research skill. Before adding it to my setup, I ran two blind benchmarks against Anthropic's `deep-research` skill and Antigravity's built-in `/swarm`.

I ended up skipping Google's skill. It ranked last in both runs. Even in Benchmark 2, where both arms ran on Gemini 4 Neon, `/swarm` ranked first and Google's skill ranked last. All three setups run parallel agents, so parallelism was not the difference. Depth and having an independent verifier check the notes before writing the final report were.

## What I Compared

- **Anthropic `deep-research`**: A claude.ai-synced skill in Claude Code, not in the public `anthropics/skills` repo. It is about 23 KB across `SKILL.md`, `researcher.md`, and `report-writer.md`. The coordinator never researches. It splits the question, runs parallel researchers writing structured notes (Takeaway, Cited Findings, Inferences, Gaps), allows one extra round at most, and hands the notes to a separate report-writer subagent.
- **Google `deep-research`**: Published on 2026-11-27 in `google-gemini/demolab` under Apache-2.0. It is a 2.2 KB, five-step `SKILL.md`. The lead splits the prompt into 3 to 5 sub-questions and spawns parallel `research` subagents, each capped at 8 to 12 web searches or tool steps. It asks for primary sources and exact quotes for key numbers, cancels stalled workers, writes the report itself, and spawns a verifier only "for high-stakes or data-heavy reports".
- **Antigravity `/swarm`**: Built into the `agy` CLI and labeled "(Preview & Quota Heavy)". It starts only when you type `/swarm`, and the coordinator is told "Do not do the work". Workers are full agents in separate conversations on a shared message board, with one verifier per 2 to 4 workers by default, plus a stall monitor and narrator when available (my run had a monitor and no narrator).

## How I Ran the Benchmarks

Every arm got the same prompt, aside from which skill or `/swarm` to use and a headless note. The `/swarm` arm also had one extra line telling it to keep the swarm going until the report was written and not end the turn early. I started all arms together via headless CLIs (`claude -p` and `agy -p`). On Benchmark 2, I aborted and restarted the first attempt after noticing my prompt banned my existing skills for a wrong reason.

I originally wanted one neutral GPT judge, but had no API credits. So I used two blind judges from opposing families: Claude Fable 5.2 and Gemini 4 Neon, both at high effort, reading reports with randomized names. They scored accuracy (30%), answering the decision question (20%), coverage (20%), citation quality (15%), readability (10%), and honesty about gaps (5%), and spot-checked key claims against primary sources and my local tools.

The scores do not fit a family-bias pattern. In Benchmark 1 Gemini still preferred Anthropic's skill, and in Benchmark 2 Gemini ranked one Neon-written report last while Fable ranked the other first.

## Benchmark 1: Anthropic Skill vs. Google Skill

I first put both skills on Claude Opus 5.5 (effort high) in Claude Code, asking how Claude Code, Codex CLI, Antigravity, and pi support Agent Skills.

| | Anthropic skill | Google skill |
|---|---|---|
| Fable 5.2 score | 4.45 | 3.83 |
| Gemini 4 Neon score | 4.60 | 3.65 |
| Time | 10.6 min | 3.7 min |
| Cost | $7.64 | $1.96 |
| Workers | 5 researchers + writer | 4 subagents |

Google's skill was fast, cheap, and easier to read. Both judges scored it higher on readability.

The catch was the main factual call. Google's run stopped at an outdated docs page and claimed the Antigravity desktop app only reads user skills from `~/.gemini/config/skills`. Anthropic's researchers checked the changelog from the day before and found the app now reads `~/.agents/skills` too. If the headline answer is already stale, a cleaner layout does not save it.

## Benchmark 2: Adding `/swarm` and Gemini 4 Neon

Testing Google's skill only on Opus felt unfair since it was built for Gemini, and I also wanted to see how Antigravity's `/swarm` did with a plain prompt. For this second benchmark, I asked whether BrowserOS could replace my browser skills.

| Arm | Fable 5.2 | Gemini 4 Neon | Time |
|---|---|---|---|
| `agy` + Gemini 4 Neon (high) + `/swarm` + plain request | 4.35 (1st) | 4.30 (1st) | 19.6 min (plus 27 min stuck) |
| Claude Opus 5.5 + Anthropic skill | 3.93 (2nd) | 3.85 (2nd) | 11.2 min ($7.15) |
| `agy` + Gemini 4 Neon (high) + Google skill | 3.63 (3rd) | 2.90 (3rd) | 8.2 min |

Both judges gave the same order. All three reports landed on the same final recommendation, so mostly accuracy decided the ranking, along with coverage and actionability.

What separated `/swarm` from Google's skill on the same model was the verifier. It wrote an audit against primary sources, reconciled contradictions between the workers' notes, and gave the writer a list of corrections. Two of those corrections fixed the same mistakes that shipped in the Google-skill report: one tool is not in the default tool list, and one bug was only reported on Windows.

Anthropic's main miss was right on my own machine. It checked the symlink folder (`~/.gemini/config/skills/`), missed the config pointing Antigravity at `~/.agents/skills`, missed that Codex and pi read `~/.agents/skills` on their own, and told me to symlink skills my agents already load. The swarm report was the only one that got my full local setup right.

Both skills leave out an independent second check by default. Google's skill saves verification for "high-stakes" reports. Anthropic's researchers vet their own sources and the separate writer drops unsourced claims, but nobody verifies the sourced claims a second time.

On cost, `agy`'s run summary seems to count only the main conversation, so I do not know how much quota `/swarm` actually burned.

## The 27-Minute Stall in Headless `/swarm`

Running `/swarm` under `agy -p` was not smooth. A worker launched a background command ending in `timeout 8 claude mcp list`. The process went into state `T` (stopped by the OS), most likely because it touched the terminal from the background, and never exited despite `timeout`. Because `agy -p` waits on background tasks, the run never recovered on its own. It sat idle for 27 minutes after the report was already written, until I resumed and killed the paused process by hand.

The swarm's stall monitor did not catch it. It only watches board-level stalls ("every live member ... is `waiting` or `stopped`, and the job is not finished") and cannot act ("Never do the work"). Once the job was done, a paused OS child process was invisible to it. Passing a print timeout (`--print-timeout`) is a practical guard for headless swarms: it does not fix the cause, but it caps the wait and exits with code 3 while the report is already on disk.

## Caveats and What I Am Keeping

Each benchmark tested one question and each arm ran once, so I have no measure of run-to-run variance. Only two LLM judges scored the reports, and the software in Benchmark 2 was never run locally, so claims were checked against source code and issues. Comparing `/swarm` against Anthropic's skill also mixes model and harness (Gemini 4 Neon on `agy` versus Claude Opus 5.5 on Claude Code). And `/swarm` was the slowest arm, with unknown quota use.

For deciding what to keep in my own setup today, two runs were enough. I am keeping Anthropic's skill in Claude Code, using `/swarm` in `agy` when accuracy matters, and skipping Google's skill.

Lesson learned: splitting research across parallel agents is not enough on its own. Depth and a default verification pass are what make a report worth trusting.

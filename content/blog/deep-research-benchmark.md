---
templateKey: BlogPost
title: "Deep-Research Skills vs. Swarm: Two Blind Benchmarks"
date: 2026-11-28T00:00:00.000Z
lastModified: 2026-11-29T04:20:55.817Z
featuredPost: false
description: In short, /swarm won, and I mostly gave up on both deep-research skills.
tags:
  - AI
  - agent
  - benchmark
  - research
---
I saw on X that Google had just released a deep-research skill. I've been doing research recently, so I was very interested. But then I remembered I had also installed a similar deep research skill from Anthropic in Claude Code, and I wanted to compare the two to see which was better, so I had an agent start a benchmark. First, I used Opus as the base and loaded the two skills separately. The result was that Anthropic's skill performed better. Then I thought, maybe it's because Anthropic's skill is optimized for Claude Code. If I put Google's skill in agy, would it perform better? Going further, agy already has swarm—what is the essential difference between this research skill and multiple subagents? So I started a new round of benchmarking, this time with 3 runs. In the end, swarm won, but it also took the longest.

## What I Compared

| | Anthropic `deep-research` | Google `deep-research` | Antigravity `/swarm` |
|---|---|---|---|
| Where | Claude Code (claude.ai-synced) | [`google-gemini/demolab`](https://github.com/google-gemini/demolab/tree/main/skills/deep-research), 2026-11-27 | Built into the `agy` CLI |
| Size | ~23 KB, 3 files | 2.2 KB, 5 steps | Built in |
| Default check | Writer drops unsourced claims | Verifier only "for high-stakes or data-heavy reports" | 1 verifier per 2–4 workers |

- Same prompt for every arm, all started at once (`claude -p`, `agy -p`)
- Two blind judges: Claude Fable 5.2 and Gemini 4 Neon, high effort, reports labeled at random
- Rubric: accuracy 30%, answering the decision question 20%, coverage 20%, citations 15%, readability 10%, honesty about gaps 5%
- One question per benchmark, one run per arm

## Benchmark 1: Anthropic vs. Google, Both on Claude Opus 5.5

**Question:** How do Claude Code, Codex CLI, Antigravity, and pi support Agent Skills?

| | Anthropic skill | Google skill |
|---|---|---|
| Fable 5.2 | 4.45 | 3.83 |
| Gemini 4 Neon | 4.60 | 3.65 |
| Time | 10.6 min | 3.7 min |
| Cost | $7.64 | $1.96 |

| Report | Claimed | Actually |
|---|---|---|
| Google skill | Antigravity reads user skills only from `~/.gemini/config/skills` | It also reads `~/.agents/skills`, per a changelog entry from the day before (found by Anthropic's researchers) |

My first reaction was that Gemini's skill was too rudimentary, which made the agent slack off. Accuracy matters more; being fast but wrong will make all the subsequent research waste away on a flawed foundation, and the time ultimately wasted will be far greater.

## Benchmark 2: Adding `/swarm`

**Question:** Can BrowserOS replace my browser skills?

| Arm | Fable 5.2 | Gemini 4 Neon | Time |
|---|---|---|---|
| `agy` + Gemini 4 Neon (high) + `/swarm` | 4.35 (1st) | 4.30 (1st) | 19.6 min, plus 27 min stuck headless (`--print-timeout` caps it) |
| Claude Opus 5.5 + Anthropic skill | 3.93 (2nd) | 3.85 (2nd) | 11.2 min, $7.15 |
| `agy` + Gemini 4 Neon (high) + Google skill | 3.63 (3rd) | 2.90 (3rd) | 8.2 min |

| Report | Claimed | Actually |
|---|---|---|
| Google skill | `setViewport` is one of the default tools | Not in the default tool list (caught by the swarm's verifier) |
| Google skill | Issue `#3956` is an active blocker for Claude Code | Reported only on Windows (caught by the swarm's verifier) |
| Anthropic skill | My other agents don't load my skills, so symlink them | All four agents already load `~/.agents/skills` |

The vague wording of the research skill gave the agent room to slack off: it pursued looking credible rather than actually verifying. Swarm has a verifier that does verify, leaving no room for slacking off; the message board also lets agents supervise one another, making problems easier to find.

I suspect it may be that the ossified wording of Anthropic's skill actually caused the model's performance to degrade, which shows that this skill is very rigid.

## What I Kept

I've basically given up on both deep-research skills; I kept Claude's only because I'm too lazy to turn it off, and I don't use it anyway. General orchestration capability actually works better; I think multi-agent collaborative orchestration like swarm is what matters most for doing research.

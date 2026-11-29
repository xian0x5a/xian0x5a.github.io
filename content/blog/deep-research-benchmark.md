---
templateKey: BlogPost
title: "Deep-Research Skills vs. Swarm: Two Blind Benchmarks"
date: 2026-11-28T00:00:00.000Z
lastModified: 2026-11-29T10:33:40.305Z
featuredPost: false
description: Swarm won, and in the end I gave up both deep-research skills, because general orchestration actually works better than a research skill.
tags:
  - AI
  - agent
  - benchmark
  - research
---
I saw on X that Google had just released a deep-research skill, and since I have been doing research recently, I was very interested in it. I had also installed a similar deep-research skill from Anthropic in Claude Code, and I wanted to know which one is better, so I asked an agent to start a benchmark.

## What I Compared

| | Anthropic `deep-research` | Google `deep-research` | Antigravity `/swarm` |
|---|---|---|---|
| Where | Claude Code (claude.ai-synced) | [`google-gemini/demolab`](https://github.com/google-gemini/demolab/tree/main/skills/deep-research), 2026-11-27 | Built into the `agy` CLI |
| Size | ~23 KB, 3 files | 2.2 KB, 5 steps | Built in |
| Default check | Writer drops unsourced claims | Verifier only "for high-stakes or data-heavy reports" | 1 verifier per 2–4 workers |

- Same prompt for every arm, all started at once (`claude -p`, `agy -p`)
- One question per benchmark, one run per arm
- Judges at high effort, rubric: accuracy 30%, answering the decision question 20%, coverage 20%, citations 15%, readability 10%, honesty about gaps 5%

There are two judges in total, to avoid bias. One judge is Claude Fable 5.2 and another one is Gemini 4 Neon. Besides, each report has a random ID, so judges don't know which is which. I don't trust GPT, it is falling far behind, so having it as a judge or not doesn't matter to me.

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

My first reaction is that the Gemini skill is way too simple, leading to the agent being lazy. Anthropic is much better on this skill. Accuracy is much more important. Making it fast but wrong can waste time on a wrong basis, leading to a much worse waste of time.

## Benchmark 2: Adding `/swarm`

After the first benchmark, I thought maybe the Anthropic skill won because it is optimized for Claude Code, so would the Google skill do better in `agy`? Besides, `agy` already has swarm, so what is the real difference between a research skill and multiple subagents? To find out, I started a second benchmark, this time with 3 arms.

**Question:** Can BrowserOS replace my browser skills?

| Arm | Fable 5.2 | Gemini 4 Neon | Time |
|---|---|---|---|
| `agy` + Gemini 4 Neon (high) + `/swarm` | 4.35 (1st) | 4.30 (1st) | 19.6 min, plus 27 min stuck headless (`--print-timeout` caps it) |
| Claude Opus 5.5 + Anthropic skill | 3.93 (2nd) | 3.85 (2nd) | 11.2 min, $7.15 |
| `agy` + Gemini 4 Neon (high) + Google skill | 3.63 (3rd) | 2.90 (3rd) | 8.2 min |

| Report | Claimed | Actually |
|---|---|---|
| Google skill | `setViewport` is one of the default tools | Not in the default tool list |
| Google skill | Issue `#3956` is an active blocker for Claude Code | Reported only on Windows |
| Anthropic skill | My other agents don't load my skills, so symlink them | All four agents already load `~/.agents/skills` |

I feel like the result is very sensible, matching my expectation. Lacking the BrowserOS run makes it even better for revealing the true benefit of the skill. If we ran it, it would be testing for the other capabilities, which would make the benchmark less accurate.

## What I Kept

In the end, I gave up both deep-research skills. I still keep the Anthropic one, but only because I am too lazy to turn it off, and I don't use it anyway.

The fuzziness in the research skill gives the agent chances to be lazy, making it go after seemingly reliable results instead of forcing it to truly verify the result. Swarm has verifiers and they will verify. There is no chance for it to skip the work, and the message board helps with mutual supervision. Overall, this makes it easier to find the problem. Additionally, in the second benchmark, the swarm's verifier caught two false claims from the report of the Google skill. Among them, one said `setViewport` is a default tool (it is not), and the other said issue `#3956` is an active blocker (but it is Windows only).

So general orchestration actually works better than a research skill. I think multi-agent collaboration and orchestration like swarm is the most important thing for doing research.

---
templateKey: BlogPost
title: "Deep-Research Skills vs. Swarm: Two Blind Benchmarks"
date: 2026-11-28T00:00:00.000Z
lastModified: 2026-11-29T10:44:40.587Z
featuredPost: false
description: Swarm won, and in the end I gave up both deep-research skills, because general orchestration actually works better than a research skill.
tags:
  - AI
  - agent
  - benchmark
  - research
---
I saw on X that Google had just added a deep-research skill to its demolab repo. I already had Anthropic's deep-research skill in Claude Code, so I asked my agent whether I should install Google's one too. Then I asked whether I should pick one of the two and use it for all four of my agents, which are Claude Code, Codex, agy and pi.

The agent read both skills. In Anthropic's skill, the lead never does the research by itself, the researchers write their notes to files, and a separate subagent writes the report. Google's skill is one short file that works in any agent. The agent predicted that Anthropic's skill would give the better report, but it was only moderately confident, because nobody had compared the two. So I asked it to run a quick blind benchmark.

| | Anthropic `deep-research` | Google `deep-research` |
|---|---|---|
| Where | Claude Code, synced from claude.ai | [`google-gemini/demolab`](https://github.com/google-gemini/demolab/tree/main/skills/deep-research), added 2026-11-27 |
| Size | ~23 KB, 3 files | 2.2 KB, 5 steps |

## Benchmark 1: Anthropic vs. Google, Both on Claude Opus 5.5

**Question:** How do Claude Code, Codex CLI, Antigravity and pi support Agent Skills, and what matters for sharing one skill set across all four?

Both skills ran in Claude Code on Opus 5.5 at high effort, with the same prompt, and they were started at the same time. The judge was supposed to be GPT-6.1 Sol alone, but my OpenAI account had no credits left. So I used two judges instead, Claude Fable 5.2 and Gemini 4 Neon, both at high effort. I took one from each vendor to avoid bias. Each report got a random label, so the judges did not know which skill wrote it.

- Rubric: accuracy 30%, answering the decision question 20%, coverage 20%, citations 15%, readability 10%, honesty about gaps 5%

| | Anthropic skill | Google skill |
|---|---|---|
| Fable 5.2 | 4.45 | 3.83 |
| Gemini 4 Neon | 4.60 | 3.65 |
| Time | 10.6 min | 3.7 min |
| Cost | $7.64 | $1.96 |

Anthropic's skill won with both judges by a clear margin. Google's skill was about 3 times faster and 4 times cheaper, and both judges found its report easier to read. But it got wrong the fact that mattered most for my question. It said the Antigravity desktop app reads user skills only from `~/.gemini/config/skills`. Its researchers stopped at an outdated docs page. Anthropic's researchers found the changelog, which says agy 1.5.16 (2026-11-24) and the app 2.36.0 (2026-11-27) also read `~/.agents/skills`, the folder I share across all four agents.

The limit of this benchmark is that it was one question on Opus only. It says nothing about how Google's skill works on Gemini in agy, which is what Google tuned it for. So my plan became a split. I would keep Anthropic's skill in Claude Code and install Google's skill for agy, Codex and pi.

## Benchmark 2: Adding `/swarm`

Then I remembered that agy has `/swarm` built in. With swarm, a coordinator hands the work to workers, and the workers talk to each other on a shared message board. I asked the agent whether the skill can be combined with swarm, and what the difference is if I just use swarm with a plain request. After reading the files, the agent said I should not stack them, because both want to be the coordinator and the cost multiplies. It also said the skill alone fits better for an ordinary research question, and swarm is for long, hands-on jobs.

| | Deep-research skill | `/swarm` + plain request |
|---|---|---|
| Research method | Built into the skill | None, only the coordinator's brief |
| Checking | Google: separate verifier only "for high-stakes or data-heavy reports". Anthropic: writer drops unsourced claims | 1 verifier per 2–4 workers by default |
| Cost | Lighter | Labeled "(Preview & Quota Heavy)" |

I wanted to see the result instead of trusting a prediction, so I ran three arms. The first was Opus with Anthropic's skill in Claude Code. The second was agy with Gemini 4 Neon and Google's skill, which is its home turf this time. The third was agy with Neon and `/swarm` plus a plain request. I used the same two judges, and the reports were labeled A, B and C at random.

**Question:** Can BrowserOS replace my `browser` and `google-search` skills?

| Arm | Fable 5.2 | Gemini 4 Neon | Time |
|---|---|---|---|
| `agy` + Gemini 4 Neon (high) + `/swarm` | 4.35 (1st) | 4.30 (1st) | 19.6 min, plus 27 min stuck |
| Claude Opus 5.5 + Anthropic skill | 3.93 (2nd) | 3.85 (2nd) | 11.2 min, $7.15 |
| `agy` + Gemini 4 Neon (high) + Google skill | 3.63 (3rd) | 2.90 (3rd) | 8.2 min |

Swarm ranked first with both judges, and the two judges gave the same full ranking. Google's skill came last again, and this time it ran on Gemini in agy. I also checked for bias. The Gemini judge put one of the two Neon reports last, and the Fable judge put a Neon report first.

Is it the model? No, because swarm and Google's skill both ran on Neon, so the gap comes from the process. The swarm's verifier wrote a note that sorted out the contradictions between the workers' notes and listed the corrections the report writer must apply. Two of them were exactly the two claims the Google report got wrong, as the table below shows. The verifier never saw the Google report. It only checked the notes of its own workers.

| Report | Claimed | Actually |
|---|---|---|
| Google skill | `setViewport` is one of the default tools | Not in the default tool list |
| Google skill | Issue `#3956` is an active blocker for Claude Code | Reported only on Windows |
| Anthropic skill | My other agents don't load my skills, so symlink them | All four agents already load `~/.agents/skills` |

Neither skill had that second check. Google's skill adds a separate verifier only for "high-stakes or data-heavy" reports, and here its lead checked the gaps by itself. Anthropic's writer drops the claims that have no source, but nobody re-checks the claims that have one. Anthropic's main mistake was about my own machine. It told me to symlink my skills into agy, Codex and pi, but all four agents already load `~/.agents/skills`. Only the swarm's report got my setup right.

## What Swarm Cost

Swarm was also the slowest. It took 19.6 minutes, while the others took 8 to 11 minutes. Its quota cost is unknown, because the usage numbers from agy seem to count only the main conversation, which gave 134.9k tokens for swarm and 134.6k for Google's skill. What is worse, it hung. The report was done at 16:06 but `agy -p` did not exit, so I asked the agent what was going on. A worker had started a background command ending in `timeout 8 claude mcp list`. The system paused that `claude` process, the paused process ignored the stop signal from `timeout`, and `agy -p` waits for every background task before it exits. It sat there for 27 minutes until the agent resumed that process and killed it by hand.

I asked why swarm's monitor did not catch it. The monitor only watches the status of the members on the message board, and it does not watch system processes. The job was also already finished, so by the monitor's own definition nothing had stalled. For headless runs, `--print-timeout` caps how long `agy -p` waits. This guards against the hang, but it does not fix the cause.

## What I Kept

There are some caveats. Each benchmark had one question, each arm ran once, and the judges were two LLMs. The swarm prompt had one extra line that told it to keep going until the final report was written. BrowserOS itself never ran, and the judges checked the claims against its source and issues. The verifier only explains the gap between the two arms on the same model, because Anthropic's skill has no verifier either, and it won the first benchmark by digging deeper.

In the end, I gave up both deep-research skills. I still keep the Anthropic one, but only because I am too lazy to turn it off, and I don't use it anyway.

So general orchestration actually works better than a research skill. I think multi-agent collaboration and orchestration like swarm is the most important thing for doing research.

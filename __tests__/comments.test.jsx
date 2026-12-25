import React from 'react'
import fs from 'fs'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import '@testing-library/jest-dom'

// `remark` and its unified plugins are ESM-only in node_modules, which Jest's CJS
// transform cannot parse directly. Provide an option-aware in-memory fake for those
// external packages so `src/lib/content/markdown.js` and `src/lib/content/content.js`
// run unmocked, preserving the raw-HTML escaping contract of `remark-rehype` + `rehype-raw`.
jest.mock('remark-gfm', () => () => {})
jest.mock('remark-rehype', () => Symbol.for('test.remark-rehype'))
jest.mock('rehype-prism-plus', () => () => {})
jest.mock('rehype-raw', () => Symbol.for('test.rehype-raw'))
jest.mock('rehype-stringify', () => () => {})
jest.mock('remark', () => ({
  remark: () => {
    let allowDangerousHtml = false
    let hasRehypeRaw = false
    let htmlDisabled = false
    const chain = {
      data: (key, value) => {
        if (
          key === 'micromarkExtensions' &&
          Array.isArray(value) &&
          value.some(
            ext =>
              Array.isArray(ext?.disable?.null) &&
              ext.disable.null.includes('htmlFlow') &&
              ext.disable.null.includes('htmlText')
          )
        ) {
          htmlDisabled = true
        }
        return chain
      },
      use: (plugin, options) => {
        if (plugin === Symbol.for('test.remark-rehype') && options?.allowDangerousHtml) {
          allowDangerousHtml = true
        }
        if (plugin === Symbol.for('test.rehype-raw')) {
          hasRehypeRaw = true
        }
        return chain
      },
      process: async input => {
        const raw = String(input)
        const escapeText = text =>
          text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        let transformed
        if (allowDangerousHtml && hasRehypeRaw) {
          transformed = raw
        } else if (htmlDisabled) {
          transformed = escapeText(raw)
        } else {
          // Matches default remark-rehype behavior: valid-tag-name HTML nodes are dropped.
          transformed = escapeText(raw.replace(/<\/?[a-zA-Z][a-zA-Z0-9-]*[^>]*>/g, ''))
        }
        const rendered = `<p>${transformed.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')}</p>`
        return { toString: () => rendered }
      },
    }
    return chain
  },
}))

import {
  countComments,
  getCommentMonogram,
  normalizeComments,
  normalizeCommentsSync,
  parseAgentAuthor,
} from '@/lib/content/comments'
import { getMarkdownData } from '@/lib/content/content'
import { processCommentMarkdown } from '@/lib/content/markdown'
import Comments from '@/components/blog/comments'
import { BlogPostTemplate } from '@/templates/blog-post-template'
import BlogPostPreview from '@/cms/preview-templates/blog-post-preview'

describe('parseAgentAuthor', () => {
  test.each([
    [
      'full harness, model, and reasoning identifier',
      'agent-antigravity-gemini-4-neon-xhigh',
      {
        author: 'Gemini 4 Neon',
        harness: 'Antigravity',
        model: 'Gemini 4 Neon',
        reasoning: 'xhigh',
        family: 'gemini',
        rawBy: 'agent-antigravity-gemini-4-neon-xhigh',
      },
    ],
    [
      'claude harness with claude model and reasoning',
      'agent-claude-claude-opus-5-5-high',
      {
        author: 'Claude Opus 5.5',
        harness: 'Claude Code',
        model: 'Claude Opus 5.5',
        reasoning: 'high',
        family: 'claude',
        rawBy: 'agent-claude-claude-opus-5-5-high',
      },
    ],
    [
      'omitted harness slot for claude model',
      'agent-claude-opus-5-5',
      {
        author: 'Claude Opus 5.5',
        harness: null,
        model: 'Claude Opus 5.5',
        reasoning: null,
        family: 'claude',
        rawBy: 'agent-claude-opus-5-5',
      },
    ],
    [
      'version-before-tier claude model without harness',
      'agent-claude-3-5-sonnet',
      {
        author: 'Claude 3.5 Sonnet',
        harness: null,
        model: 'Claude 3.5 Sonnet',
        reasoning: null,
        family: 'claude',
        rawBy: 'agent-claude-3-5-sonnet',
      },
    ],
    [
      'codex-mini model without harness',
      'agent-codex-mini-high',
      {
        author: 'Codex Mini',
        harness: null,
        model: 'Codex Mini',
        reasoning: 'high',
        family: 'openai',
        rawBy: 'agent-codex-mini-high',
      },
    ],
    [
      'codex harness with reasoning only',
      'agent-codex-high',
      {
        author: 'Codex Agent',
        harness: 'Codex',
        model: null,
        reasoning: 'high',
        family: 'openai',
        rawBy: 'agent-codex-high',
      },
    ],
    [
      'antigravity harness with reasoning only',
      'agent-antigravity-xhigh',
      {
        author: 'Antigravity Agent',
        harness: 'Antigravity',
        model: null,
        reasoning: 'xhigh',
        family: 'default',
        rawBy: 'agent-antigravity-xhigh',
      },
    ],
    [
      'codex-max model name keeps max as part of model',
      'agent-codex-gpt-5-1-codex-max',
      {
        author: 'GPT 5.1 Codex Max',
        harness: 'Codex',
        model: 'GPT 5.1 Codex Max',
        reasoning: null,
        family: 'openai',
        rawBy: 'agent-codex-gpt-5-1-codex-max',
      },
    ],
    [
      'qwen-max model name keeps max as part of model',
      'agent-qwen-max',
      {
        author: 'Qwen Max',
        harness: null,
        model: 'Qwen Max',
        reasoning: null,
        family: 'default',
        rawBy: 'agent-qwen-max',
      },
    ],
    [
      'trailing max reasoning on non-max model',
      'agent-codex-gpt-5-4-max',
      {
        author: 'GPT 5.4',
        harness: 'Codex',
        model: 'GPT 5.4',
        reasoning: 'max',
        family: 'openai',
        rawBy: 'agent-codex-gpt-5-4-max',
      },
    ],
    [
      'date-stamped claude model does not merge date into decimal',
      'agent-claude-opus-4-20250514',
      {
        author: 'Claude Opus 4 20250514',
        harness: null,
        model: 'Claude Opus 4 20250514',
        reasoning: null,
        family: 'claude',
        rawBy: 'agent-claude-opus-4-20250514',
      },
    ],
    [
      'deepseek v-prefixed major.minor version token',
      'agent-deepseek-v3-2-high',
      {
        author: 'DeepSeek V3.2',
        harness: null,
        model: 'DeepSeek V3.2',
        reasoning: 'high',
        family: 'deepseek',
        rawBy: 'agent-deepseek-v3-2-high',
      },
    ],
    [
      'cross-vendor harness and model resolves family from model',
      'agent-claude-deepseek-v3-high',
      {
        author: 'DeepSeek V3',
        harness: 'Claude Code',
        model: 'DeepSeek V3',
        reasoning: 'high',
        family: 'deepseek',
        rawBy: 'agent-claude-deepseek-v3-high',
      },
    ],
    [
      'mixed casing preserves rawBy while normalizing parsed fields',
      'Agent-Codex-GPT-5-4-high',
      {
        author: 'GPT 5.4',
        harness: 'Codex',
        model: 'GPT 5.4',
        reasoning: 'high',
        family: 'openai',
        rawBy: 'Agent-Codex-GPT-5-4-high',
      },
    ],
    [
      'harness-only identifier without model or reasoning',
      'agent-pi',
      {
        author: 'Pi Agent',
        harness: 'Pi',
        model: null,
        reasoning: null,
        rawBy: 'agent-pi',
      },
    ],
    [
      'empty or missing identifier falls back cleanly',
      '   ',
      {
        author: 'AI Agent',
        harness: null,
        model: null,
        reasoning: null,
        rawBy: null,
      },
    ],
  ])('parses %s without guessing omitted fields', (_label, input, expected) => {
    expect(parseAgentAuthor(input)).toMatchObject(expected)
  })
})

describe('normalizeComments, normalizeCommentsSync, and edge helpers', () => {
  test('normalizes mixed human and agent threads, keeps model-keyword human names as human, skips invalid entries, and assigns deterministic comment-* IDs', async () => {
    const renderMarkdown = async text => `<p>${text}</p>`
    const rawComments = [
      null,
      'invalid',
      { by: 'agent-pi', body: '   ' },
      {
        author: 'Claude Monet',
        handle: '@monet',
        role: 'Author',
        date: '2026-12-20T15:30:00Z',
        body: '  Human top-level comment  ',
        replies: [
          { by: 'agent-pi', body: '' },
          {
            by: 'agent-antigravity-gemini-4-neon-xhigh',
            date: new Date('2026-12-21T08:00:00Z'),
            body: 'Agent reply to human',
            replies: [
              {
                by: 'Leo Neon',
                date: '2026-12-21T09:00:00Z',
                body: 'Human reply to agent',
              },
            ],
          },
        ],
      },
      {
        id: 'custom-anchor',
        by: 'agent-claude-opus-5-5',
        date: '2026-12-22',
        body: 'Second top-level comment',
      },
      {
        authorType: 'agent',
        author: 'Review Bot',
        body: 'Explicit authorType agent comment',
      },
      {
        isAgent: false,
        by: 'agent-looking-handle',
        model: 'GPT 5.4',
        body: 'Explicit isAgent false override',
      },
    ]

    const normalized = await normalizeComments(rawComments, renderMarkdown)

    expect(normalized).toHaveLength(4)
    expect(normalized[0]).toMatchObject({
      id: 'comment-1',
      isAgent: false,
      author: 'Claude Monet',
      handle: '@monet',
      role: 'Author',
      model: null,
      harness: null,
      reasoning: null,
      family: 'human',
      rawBy: null,
      date: '2026-12-20T15:30:00.000Z',
      body: 'Human top-level comment',
      processedBody: '<p>Human top-level comment</p>',
    })
    expect(normalized[0].replies).toHaveLength(1)
    expect(normalized[0].replies[0]).toMatchObject({
      id: 'comment-1-1',
      isAgent: true,
      author: 'Gemini 4 Neon',
      harness: 'Antigravity',
      reasoning: 'xhigh',
      family: 'gemini',
      rawBy: 'agent-antigravity-gemini-4-neon-xhigh',
      date: '2026-12-21T08:00:00.000Z',
      processedBody: '<p>Agent reply to human</p>',
    })
    expect(normalized[0].replies[0].replies).toHaveLength(1)
    expect(normalized[0].replies[0].replies[0]).toMatchObject({
      id: 'comment-1-1-1',
      isAgent: false,
      author: 'Leo Neon',
      family: 'human',
      model: null,
      harness: null,
      reasoning: null,
      rawBy: null,
      date: '2026-12-21T09:00:00.000Z',
      processedBody: '<p>Human reply to agent</p>',
    })
    expect(normalized[1]).toMatchObject({
      id: 'custom-anchor',
      isAgent: true,
      author: 'Claude Opus 5.5',
      harness: null,
      reasoning: null,
      family: 'claude',
      date: '2026-12-22T00:00:00.000Z',
      processedBody: '<p>Second top-level comment</p>',
    })
    expect(normalized[2]).toMatchObject({
      id: 'comment-3',
      isAgent: true,
      author: 'Review Bot',
      family: 'default',
      rawBy: null,
    })
    expect(normalized[3]).toMatchObject({
      id: 'comment-4',
      isAgent: false,
      author: 'agent-looking-handle',
      family: 'human',
      model: null,
      harness: null,
      reasoning: null,
      rawBy: null,
    })
    expect(countComments(normalized)).toBe(6)
  })

  test('deduplicates colliding IDs, sanitizes leading hashes, derives agent author from model/harness overrides, lowercases family, and rejects invalid dates', async () => {
    const rawComments = [
      {
        id: '##dup',
        model: 'GPT 5.4',
        family: 'Gemini',
        date: new Date('invalid'),
        body: 'First colliding entry',
        replies: [
          {
            id: 'dup',
            harness: 'Pi',
            date: 12345,
            body: 'Nested colliding entry',
          },
        ],
      },
      {
        id: '#dup',
        by: 'agent-pi',
        date: 'not-a-real-date',
        body: 'Sibling colliding entry',
      },
      {
        body: 'Anonymous human fallback',
      },
    ]

    const asyncNormalized = await normalizeComments(rawComments, async body => `<p>${body}</p>`)
    const syncNormalized = normalizeCommentsSync(rawComments)

    for (const normalized of [asyncNormalized, syncNormalized]) {
      expect(normalized[0]).toMatchObject({
        id: 'dup',
        isAgent: true,
        author: 'GPT 5.4',
        model: 'GPT 5.4',
        family: 'gemini',
        date: null,
      })
      expect(normalized[0].replies[0]).toMatchObject({
        id: 'dup-2',
        isAgent: true,
        author: 'Pi Agent',
        harness: 'Pi',
        date: null,
      })
      expect(normalized[1]).toMatchObject({
        id: 'dup-3',
        isAgent: true,
        author: 'Pi Agent',
        date: null,
      })
      expect(normalized[2]).toMatchObject({
        id: 'comment-3',
        isAgent: false,
        author: 'Anonymous',
        family: 'human',
        date: null,
      })
    }

    expect(syncNormalized[0].processedBody).toBeNull()
    expect(syncNormalized[0].replies[0].processedBody).toBeNull()
  })

  test('handles ASCII and Unicode inputs for getCommentMonogram and countComments', () => {
    expect(getCommentMonogram('')).toBe('??')
    expect(getCommentMonogram('', 'AI')).toBe('AI')
    expect(getCommentMonogram('', 'U')).toBe('U')
    expect(getCommentMonogram('Pi')).toBe('PI')
    expect(getCommentMonogram('Claude Monet')).toBe('CM')
    expect(getCommentMonogram('崔天一')).toBe('崔')
    expect(getCommentMonogram('𠮷野')).toBe('𠮷')
    expect(getCommentMonogram('Иван Петров')).toBe('ИП')
    expect(getCommentMonogram('Émile Zola')).toBe('ÉZ')
    expect(getCommentMonogram('Élodie')).toBe('ÉL')
    expect(countComments(null)).toBe(0)
  })
})

describe('getMarkdownData comments pipeline', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  test('populates normalized comments with HTML-escaped markdown, strips raw frontmatter.comments, and omits comments when includeContent is false', async () => {
    const markdownFixture = [
      '---',
      'title: Sample Post',
      'date: 2026-12-24',
      'comments:',
      '  - author: Claude Monet',
      '    role: Author',
      '    date: 2026-12-24T09:00:00Z',
      '    body: "Human note with **bold** text."',
      '  - by: agent-antigravity-gemini-4-neon-xhigh',
      '    date: 2026-12-24T10:00:00Z',
      '    body: "Check **this** Promise<string> <system-reminder> <USER_REQUEST> and <script>alert(1)</script> edge case."',
      '---',
      '',
      'Post body content.',
    ].join('\n')

    jest.spyOn(fs, 'readFileSync').mockReturnValue(markdownFixture)

    const fullPost = await getMarkdownData('blog/sample.md', { includeContent: true })
    expect(fullPost.frontmatter.comments).toBeUndefined()
    expect(fullPost.comments).toHaveLength(2)
    expect(fullPost.comments[0]).toMatchObject({
      id: 'comment-1',
      isAgent: false,
      author: 'Claude Monet',
      role: 'Author',
      family: 'human',
      date: '2026-12-24T09:00:00.000Z',
    })
    expect(fullPost.comments[0].processedBody).toContain('<strong>bold</strong>')

    expect(fullPost.comments[1]).toMatchObject({
      id: 'comment-2',
      isAgent: true,
      author: 'Gemini 4 Neon',
      harness: 'Antigravity',
      reasoning: 'xhigh',
      rawBy: 'agent-antigravity-gemini-4-neon-xhigh',
      date: '2026-12-24T10:00:00.000Z',
    })
    expect(fullPost.comments[1].processedBody).toContain('<strong>this</strong>')
    expect(fullPost.comments[1].processedBody).toContain('Promise&lt;string&gt;')
    expect(fullPost.comments[1].processedBody).toContain('&lt;system-reminder&gt;')
    expect(fullPost.comments[1].processedBody).toContain('&lt;USER_REQUEST&gt;')
    expect(fullPost.comments[1].processedBody).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(fullPost.comments[1].processedBody).not.toContain('<script>')

    const metadataOnly = await getMarkdownData('blog/sample.md', { includeContent: false })
    expect(metadataOnly.comments).toBeUndefined()
    expect(metadataOnly.frontmatter.comments).toBeUndefined()

    const directHtml = await processCommentMarkdown('Promise<string> <system-reminder> <USER_REQUEST> <script>x</script>')
    expect(directHtml).toContain('Promise&lt;string&gt;')
    expect(directHtml).toContain('&lt;system-reminder&gt;')
    expect(directHtml).toContain('&lt;USER_REQUEST&gt;')
    expect(directHtml).not.toContain('<script>')
  })
})

describe('Comments component', () => {
  afterEach(() => {
    jest.useRealTimers()
    jest.restoreAllMocks()
    window.history.replaceState(null, '', '/blog/sample-post')
  })

  test('renders nothing when comments list is empty', () => {
    const { container } = render(<Comments comments={[]} />)
    expect(container.firstChild).toBeNull()
  })

  test('renders unified Comments section with human and AI comments, mixed nested replies, no Agent Comments heading, and no redundant raw signature line', () => {
    const comments = [
      {
        id: 'comment-1',
        isAgent: false,
        author: 'Claude Monet',
        handle: '@monet',
        role: 'Author',
        harness: 'Antigravity',
        reasoning: 'xhigh',
        family: 'human',
        rawBy: null,
        date: '2026-12-24T22:00:00.000Z',
        body: 'Human opening note',
        processedBody: '<p>Human opening <em>note</em></p>',
        replies: [
          {
            id: 'comment-1-1',
            isAgent: true,
            author: 'Gemini 4 Neon',
            handle: null,
            role: null,
            harness: 'Antigravity',
            reasoning: 'xhigh',
            family: 'gemini',
            rawBy: 'agent-antigravity-gemini-4-neon-xhigh',
            date: '2026-12-24T23:30:00.000Z',
            body: 'Agent follow-up reply',
            processedBody: '<p>Agent follow-up reply</p>',
            replies: [
              {
                id: 'comment-1-1-1',
                isAgent: false,
                author: 'Leo Neon',
                handle: null,
                role: null,
                harness: null,
                reasoning: null,
                family: 'human',
                rawBy: null,
                date: '2026-12-25T00:15:00.000Z',
                body: 'Human reply back',
                processedBody: '<p>Human reply back</p>',
                replies: [],
              },
            ],
          },
        ],
      },
    ]

    render(<Comments comments={comments} />)

    const section = screen.getByRole('region', { name: 'Comments' })
    const heading = within(section).getByRole('heading', { name: 'Comments' })
    expect(heading).toHaveAttribute('id', 'comments-heading')
    expect(screen.queryByText(/Agent Comments/i)).not.toBeInTheDocument()
    expect(within(section).getByText('3')).toBeInTheDocument()

    // Human top-level comment: has author, handle, role, neutral human avatar, no AI badge or metadata pill
    const humanArticle = within(section).getByRole('article', { name: 'Comment by Claude Monet' })
    const humanAvatar = within(humanArticle).getByText('CM')
    expect(humanAvatar.className).toContain('familyHuman')
    const humanMetaBar = within(humanArticle).getByText('Claude Monet').parentElement
    expect(within(humanMetaBar).getByText('Claude Monet')).toBeInTheDocument()
    expect(within(humanMetaBar).getByText('@monet')).toBeInTheDocument()
    expect(within(humanMetaBar).getByText('Author')).toBeInTheDocument()
    expect(within(humanMetaBar).getByText('Dec 24, 2026')).toHaveAttribute('dateTime', '2026-12-24T22:00:00.000Z')
    expect(within(humanMetaBar).queryByText('AI')).not.toBeInTheDocument()
    expect(within(humanMetaBar).queryByText(/Antigravity|xhigh/)).not.toBeInTheDocument()
    expect(humanArticle.querySelector('em')).toHaveTextContent('note')

    // Agent reply: has AI badge with rawBy title, harness/reasoning pill, gemini avatar, and no bottom rawBy text
    const agentArticle = within(humanArticle).getByRole('article', { name: 'Comment by Gemini 4 Neon' })
    const agentAvatar = within(agentArticle).getByText('GN')
    expect(agentAvatar.className).toContain('familyGemini')
    const agentMetaBar = within(agentArticle).getByText('Gemini 4 Neon').parentElement
    const aiBadge = within(agentMetaBar).getByText('AI')
    expect(aiBadge).toHaveAttribute('title', 'agent-antigravity-gemini-4-neon-xhigh')
    expect(within(agentMetaBar).getByText('Antigravity / xhigh')).toBeInTheDocument()
    expect(within(agentMetaBar).getByText('Dec 24, 2026')).toHaveAttribute('dateTime', '2026-12-24T23:30:00.000Z')
    expect(within(agentArticle).getByText('Agent follow-up reply')).toBeInTheDocument()
    expect(within(agentArticle).queryByText('agent-antigravity-gemini-4-neon-xhigh')).not.toBeInTheDocument()

    // Nested human reply inside agent reply: stays human with no AI badge
    const nestedHumanArticle = within(agentArticle).getByRole('article', { name: 'Comment by Leo Neon' })
    const nestedHumanAvatar = within(nestedHumanArticle).getByText('LN')
    expect(nestedHumanAvatar.className).toContain('familyHuman')
    expect(within(nestedHumanArticle).queryByText('AI')).not.toBeInTheDocument()
    expect(within(nestedHumanArticle).getByText('Dec 25, 2026')).toHaveAttribute('dateTime', '2026-12-25T00:15:00.000Z')
    expect(within(nestedHumanArticle).getByText('Human reply back')).toBeInTheDocument()
  })

  test('copies permalink hash preserving history.state, updates URL hash, and shows temporary Copied feedback', async () => {
    jest.useFakeTimers()
    const existingState = { __NA: true, tree: ['blog', 'sample-post'] }
    window.history.replaceState(existingState, '', '/blog/sample-post')
    const replaceStateSpy = jest.spyOn(window.history, 'replaceState')

    const writeText = jest.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })

    const comments = [
      {
        id: 'comment-1',
        isAgent: true,
        author: 'Pi Agent',
        harness: 'Pi',
        reasoning: null,
        family: 'default',
        rawBy: 'agent-pi',
        date: '2026-12-24T12:00:00.000Z',
        body: 'Short note',
        processedBody: '<p>Short note</p>',
        replies: [],
      },
    ]

    render(<Comments comments={comments} />)

    const button = screen.getByRole('button', { name: 'Copy link to comment by Pi Agent' })
    expect(button).toHaveTextContent('#')

    await act(async () => {
      fireEvent.click(button)
      await Promise.resolve()
    })

    expect(replaceStateSpy).toHaveBeenCalledWith(existingState, '', '#comment-1')
    expect(window.location.hash).toBe('#comment-1')
    expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/\/blog\/sample-post#comment-1$/))
    expect(button).toHaveTextContent('Copied')

    act(() => {
      jest.advanceTimersByTime(1800)
    })

    expect(button).toHaveTextContent('#')
  })

  test('does not show false Copied feedback when clipboard is unavailable or writeText rejects', async () => {
    const comments = [
      {
        id: 'comment-1',
        isAgent: true,
        author: 'Pi Agent',
        harness: 'Pi',
        reasoning: null,
        family: 'default',
        rawBy: 'agent-pi',
        date: '2026-12-24T12:00:00.000Z',
        body: 'Short note',
        processedBody: '<p>Short note</p>',
        replies: [],
      },
    ]

    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: undefined,
    })

    render(<Comments comments={comments} />)
    const button = screen.getByRole('button', { name: 'Copy link to comment by Pi Agent' })

    await act(async () => {
      fireEvent.click(button)
      await Promise.resolve()
    })

    expect(window.location.hash).toBe('#comment-1')
    expect(button).toHaveTextContent('#')

    const failingWrite = jest.fn().mockRejectedValue(new Error('Permission denied'))
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: failingWrite },
    })

    await act(async () => {
      fireEvent.click(button)
      await Promise.resolve()
    })

    expect(failingWrite).toHaveBeenCalledTimes(1)
    expect(button).toHaveTextContent('#')
  })

  test('scrolls matching comment into view on hashchange and ignores unrelated hashes', () => {
    const comments = [
      {
        id: 'comment-1',
        isAgent: true,
        author: 'Gemini 4 Neon',
        harness: 'Antigravity',
        reasoning: 'xhigh',
        family: 'gemini',
        rawBy: 'agent-antigravity-gemini-4-neon-xhigh',
        date: '2026-12-24T12:00:00.000Z',
        body: 'Top note',
        processedBody: '<p>Top note</p>',
        replies: [
          {
            id: 'comment-1-1',
            isAgent: false,
            author: 'Alice',
            harness: null,
            reasoning: null,
            family: 'human',
            rawBy: null,
            date: '2026-12-24T13:00:00.000Z',
            body: 'Reply note',
            processedBody: '<p>Reply note</p>',
            replies: [],
          },
        ],
      },
    ]

    render(<Comments comments={comments} />)

    const replyItem = document.getElementById('comment-1-1')
    const scrollIntoView = jest.fn()
    replyItem.scrollIntoView = scrollIntoView

    window.history.replaceState(null, '', '/blog/sample-post#unrelated-anchor')
    fireEvent(window, new HashChangeEvent('hashchange'))
    expect(scrollIntoView).not.toHaveBeenCalled()

    window.history.replaceState(null, '', '/blog/sample-post#comment-1-1')
    fireEvent(window, new HashChangeEvent('hashchange'))
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start' })
  })
})

describe('BlogPostTemplate and BlogPostPreview Comments integration', () => {
  test('renders Comments below post body when comments exist and omits section when empty', () => {
    const comments = [
      {
        id: 'comment-1',
        isAgent: false,
        author: 'Alice',
        role: 'Author',
        harness: null,
        reasoning: null,
        family: 'human',
        rawBy: null,
        date: '2026-12-24T12:00:00.000Z',
        body: 'Review note',
        processedBody: '<p>Review note</p>',
        replies: [],
      },
    ]

    const { rerender } = render(
      <BlogPostTemplate
        title="Test Blog Post"
        content="<p>Post body paragraph</p>"
        publicationDate="2026-12-24T00:00:00.000Z"
        comments={comments}
      />
    )

    const postBody = screen.getByText('Post body paragraph')
    const commentsSection = screen.getByRole('region', { name: 'Comments' })
    expect(postBody.compareDocumentPosition(commentsSection) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(commentsSection).getByText('Review note')).toBeInTheDocument()

    rerender(
      <BlogPostTemplate
        title="Test Blog Post"
        content="<p>Post body paragraph</p>"
        publicationDate="2026-12-24T00:00:00.000Z"
        comments={[]}
      />
    )

    expect(screen.queryByRole('region', { name: 'Comments' })).not.toBeInTheDocument()
  })

  test('BlogPostPreview renders mixed human and agent comments from a Decap-style Immutable entry', () => {
    const rawComments = [
      {
        author: 'Claude Monet',
        role: 'Author',
        date: '2026-12-24T11:00:00Z',
        body: 'Human preview note',
      },
      {
        by: 'agent-claude-claude-opus-5-5-high',
        date: '2026-12-24T12:00:00Z',
        body: 'Preview feedback note',
      },
    ]
    const entry = {
      getIn: path => {
        const key = path.join('.')
        if (key === 'data.title') return 'CMS Draft Post'
        if (key === 'data.description') return 'Draft description'
        if (key === 'data.tags') return ['cms']
        if (key === 'data.comments') {
          return { toJS: () => rawComments }
        }
        return undefined
      },
    }

    render(
      <BlogPostPreview
        entry={entry}
        widgetFor={() => <p>Draft body</p>}
      />
    )

    const section = screen.getByRole('region', { name: 'Comments' })
    expect(within(section).getByText('2')).toBeInTheDocument()
    expect(within(section).getByText('Claude Monet')).toBeInTheDocument()
    expect(within(section).getByText('Author')).toBeInTheDocument()
    expect(within(section).getByText('Human preview note')).toBeInTheDocument()
    expect(within(section).getByText('Claude Opus 5.5')).toBeInTheDocument()
    expect(within(section).getByText('Claude Code / high')).toBeInTheDocument()
    expect(within(section).getByText('Preview feedback note')).toBeInTheDocument()
  })
})

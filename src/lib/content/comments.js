const HARNESS_PREFIXES = [
  ['deepseek-harness', 'DeepSeek Harness'],
  ['antigravity', 'Antigravity'],
  ['claude', 'Claude Code'],
  ['codex', 'Codex'],
  ['agy', 'Antigravity'],
  ['dsh', 'DeepSeek Harness'],
  ['pi', 'Pi'],
]

const REASONING_LEVELS = new Set(['minimal', 'low', 'medium', 'high', 'xhigh', 'max'])

const CLAUDE_MODEL_TIERS = new Set(['opus', 'sonnet', 'haiku', 'fable', 'mythos'])

const CODEX_MODEL_QUALIFIERS = new Set(['mini'])

// Model stems whose own names end in `-max` (e.g. `qwen-max`, `gpt-5-1-codex-max`).
const MAX_MODEL_PREV_PATTERN = /^(?:qwen\d*|codex|research|minimax)$/i

const TOKEN_DISPLAY = {
  ai: 'AI',
  astra: 'Astra',
  carbon: 'Carbon',
  claude: 'Claude',
  codex: 'Codex',
  deepseek: 'DeepSeek',
  fable: 'Fable',
  flash: 'Flash',
  gemini: 'Gemini',
  gpt: 'GPT',
  haiku: 'Haiku',
  helium: 'Helium',
  hydrogen: 'Hydrogen',
  latest: 'Latest',
  llm: 'LLM',
  max: 'Max',
  mini: 'Mini',
  mythos: 'Mythos',
  neon: 'Neon',
  openai: 'OpenAI',
  opus: 'Opus',
  pro: 'Pro',
  qwen: 'Qwen',
  sol: 'Sol',
  sonnet: 'Sonnet',
  terra: 'Terra',
}

function formatModelTokens(tokens) {
  const merged = []
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i]
    const next = tokens[i + 1]
    // Merge major.minor pairs like `5-5` or `v3-2`, but never merge 4+ digit date stamps like `4-20250514`.
    if (/^\d{1,2}$/.test(token) && next && /^\d{1,2}$/.test(next)) {
      merged.push(`${token}.${next}`)
      i += 1
      continue
    }
    if (/^v\d+$/i.test(token)) {
      if (next && /^\d{1,2}$/.test(next)) {
        merged.push(`${token.toUpperCase()}.${next}`)
        i += 1
      } else {
        merged.push(token.toUpperCase())
      }
      continue
    }
    const lower = token.toLowerCase()
    if (TOKEN_DISPLAY[lower]) {
      merged.push(TOKEN_DISPLAY[lower])
    } else if (/^[a-z]/.test(token)) {
      merged.push(token[0].toUpperCase() + token.slice(1))
    } else {
      merged.push(token)
    }
  }
  return merged.join(' ')
}

export function inferModelFamily(text = '') {
  const lower = String(text).toLowerCase()
  if (
    lower.includes('gemini') ||
    lower.includes('neon') ||
    lower.includes('carbon') ||
    lower.includes('helium') ||
    lower.includes('hydrogen')
  ) {
    return 'gemini'
  }
  if (
    lower.includes('claude') ||
    lower.includes('opus') ||
    lower.includes('sonnet') ||
    lower.includes('fable') ||
    lower.includes('haiku') ||
    lower.includes('mythos')
  ) {
    return 'claude'
  }
  if (lower.includes('gpt') || lower.includes('codex') || lower.includes('openai')) {
    return 'openai'
  }
  if (lower.includes('deepseek')) {
    return 'deepseek'
  }
  return 'default'
}

function isClaudeModelContinuation(afterTokens) {
  if (afterTokens.length === 0) return false
  const first = afterTokens[0].toLowerCase()
  if (CLAUDE_MODEL_TIERS.has(first)) return true
  // Version-before-tier IDs like `claude-3-5-sonnet` or `claude-3-7-sonnet-high`.
  if (/^\d+$/.test(first) && afterTokens.some(token => CLAUDE_MODEL_TIERS.has(token.toLowerCase()))) {
    return true
  }
  return false
}

function shouldPopTrailingReasoning(tokens, hasHarness) {
  if (tokens.length === 0) return false
  const last = tokens[tokens.length - 1].toLowerCase()
  if (!REASONING_LEVELS.has(last)) return false
  if (tokens.length === 1) {
    return hasHarness
  }
  if (last === 'max') {
    const prev = tokens[tokens.length - 2]
    if (MAX_MODEL_PREV_PATTERN.test(prev)) {
      return false
    }
  }
  return true
}

/**
 * Parse agent author identifiers like `agent-antigravity-gemini-4-neon-xhigh`
 * into display metadata without guessing omitted parts.
 */
export function parseAgentAuthor(rawBy) {
  if (typeof rawBy !== 'string' || !rawBy.trim()) {
    return {
      author: 'AI Agent',
      harness: null,
      model: null,
      reasoning: null,
      family: 'default',
      rawBy: null,
    }
  }

  const trimmed = rawBy.trim()
  const withoutPrefix = /^agent-/i.test(trimmed) ? trimmed.slice('agent-'.length) : trimmed
  let remainder = withoutPrefix
  let harness = null
  const lowerRemainder = remainder.toLowerCase()

  for (const [prefix, label] of HARNESS_PREFIXES) {
    if (lowerRemainder === prefix) {
      harness = label
      remainder = ''
      break
    }
    if (lowerRemainder.startsWith(`${prefix}-`)) {
      const after = remainder.slice(prefix.length + 1)
      const afterTokens = after.split('-').filter(Boolean)
      // `agent-claude-opus-5-5` and `agent-claude-3-5-sonnet` omit the harness slot;
      // only treat `claude-` as harness when followed by another vendor/model (e.g. `claude-claude-opus-5-5`).
      if (prefix === 'claude' && isClaudeModelContinuation(afterTokens)) {
        break
      }
      // `agent-codex-mini-high` / `agent-codex-mini-latest` name the `codex-mini` model, not the Codex harness.
      if (prefix === 'codex' && afterTokens.length > 0 && CODEX_MODEL_QUALIFIERS.has(afterTokens[0].toLowerCase())) {
        break
      }
      harness = label
      remainder = after
      break
    }
  }

  const tokens = remainder ? remainder.split('-').filter(Boolean) : []
  let reasoning = null
  if (shouldPopTrailingReasoning(tokens, Boolean(harness))) {
    reasoning = tokens.pop().toLowerCase()
  }

  const model = tokens.length > 0 ? formatModelTokens(tokens) : null
  const author = model || (harness ? `${harness} Agent` : 'AI Agent')
  // Prefer the model tokens for family classification so cross-vendor pairs like
  // `agent-claude-deepseek-v3-high` resolve to DeepSeek rather than Claude.
  const modelFamily = model ? inferModelFamily(model) : 'default'
  const family = modelFamily !== 'default' ? modelFamily : inferModelFamily(trimmed)

  return {
    author,
    harness,
    model,
    reasoning,
    family,
    rawBy: trimmed,
  }
}

const WIDE_SCRIPT_PATTERN = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u

export function getCommentMonogram(author = '', fallback = '??') {
  const words = String(author)
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)

  if (words.length === 0) return fallback
  if (words.length === 1) {
    const chars = Array.from(words[0])
    if (WIDE_SCRIPT_PATTERN.test(chars[0])) {
      return chars[0]
    }
    return chars.slice(0, 2).join('').toUpperCase()
  }

  const letterWords = words.filter(word => /\p{L}/u.test(word))
  const pair = letterWords.length >= 2
    ? [letterWords[0], letterWords[letterWords.length - 1]]
    : [words[0], words[1]]
  const firstChar = Array.from(pair[0])[0]
  const lastChar = Array.from(pair[1])[0]
  if (WIDE_SCRIPT_PATTERN.test(firstChar) || WIDE_SCRIPT_PATTERN.test(lastChar)) {
    return firstChar
  }
  return `${firstChar}${lastChar}`.toUpperCase()
}

export function countComments(comments) {
  if (!Array.isArray(comments)) return 0
  return comments.reduce(
    (sum, item) => sum + 1 + countComments(item?.replies),
    0
  )
}

function normalizeDate(value) {
  if (!value) return null
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString()
  }
  if (typeof value !== 'string') return null
  const str = value.trim()
  if (!str) return null
  const parsed = new Date(str)
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString()
}

function allocateUniqueId(rawId, fallbackId, usedIds) {
  const cleaned = typeof rawId === 'string'
    ? rawId.trim().replace(/^#+/, '').replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '')
    : ''
  const base = cleaned || fallbackId
  let candidate = base
  let suffix = 2
  while (usedIds.has(candidate)) {
    candidate = `${base}-${suffix}`
    suffix += 1
  }
  usedIds.add(candidate)
  return candidate
}

function detectIsAgent(item) {
  if (typeof item.isAgent === 'boolean') return item.isAgent
  if (typeof item.authorType === 'string') {
    const normalizedType = item.authorType.trim().toLowerCase()
    if (normalizedType === 'agent' || normalizedType === 'ai') return true
    if (normalizedType === 'human' || normalizedType === 'user' || normalizedType === 'author') return false
  }
  if (typeof item.by === 'string' && /^agent-/i.test(item.by.trim())) {
    return true
  }
  const hasAgentMetadata = [item.model, item.harness, item.reasoning].some(
    val => typeof val === 'string' && val.trim().length > 0
  )
  return hasAgentMetadata
}

function buildCommentBase(item, idPrefix, seq, usedIds) {
  const body = typeof item.body === 'string' ? item.body.trim() : ''
  if (!body) return null

  const id = allocateUniqueId(item.id, `${idPrefix}-${seq}`, usedIds)
  const isAgent = detectIsAgent(item)
  const explicitAuthor = typeof item.author === 'string' ? item.author.trim() : ''
  const explicitRole = typeof item.role === 'string' ? item.role.trim() : ''
  const explicitHandle = typeof item.handle === 'string' ? item.handle.trim() : ''
  const explicitFamily = typeof item.family === 'string' ? item.family.trim().toLowerCase() : ''

  if (!isAgent) {
    const fallbackBy = typeof item.by === 'string' ? item.by.trim() : ''
    const author = explicitAuthor || fallbackBy || 'Anonymous'
    return {
      id,
      isAgent: false,
      author,
      role: explicitRole || null,
      handle: explicitHandle || null,
      model: null,
      harness: null,
      reasoning: null,
      family: explicitFamily || 'human',
      rawBy: null,
      date: normalizeDate(item.date),
      body,
    }
  }

  const parsed = parseAgentAuthor(item.by)
  const explicitModel = typeof item.model === 'string' ? item.model.trim() : ''
  const explicitHarness = typeof item.harness === 'string' ? item.harness.trim() : ''
  const explicitReasoning = typeof item.reasoning === 'string' ? item.reasoning.trim() : ''

  const model = explicitModel || parsed.model
  const harness = explicitHarness || parsed.harness
  const reasoning = explicitReasoning || parsed.reasoning
  const author = explicitAuthor
    || model
    || (parsed.rawBy ? parsed.author : null)
    || (harness ? `${harness} Agent` : 'AI Agent')

  const modelFamily = inferModelFamily(`${model || ''} ${author}`)
  const family = explicitFamily
    || (modelFamily !== 'default' ? modelFamily : parsed.family)

  return {
    id,
    isAgent: true,
    author,
    role: explicitRole || null,
    handle: explicitHandle || null,
    model,
    harness,
    reasoning,
    family,
    rawBy: parsed.rawBy,
    date: normalizeDate(item.date),
    body,
  }
}

export function normalizeCommentsSync(rawComments, idPrefix = 'comment', usedIds = new Set()) {
  if (!Array.isArray(rawComments) || rawComments.length === 0) {
    return []
  }

  const normalized = []
  let seq = 0

  for (const item of rawComments) {
    if (!item || typeof item !== 'object') continue
    if (typeof item.body !== 'string' || !item.body.trim()) continue

    seq += 1
    const base = buildCommentBase(item, idPrefix, seq, usedIds)
    if (!base) continue
    const replies = Array.isArray(item.replies)
      ? normalizeCommentsSync(item.replies, base.id, usedIds)
      : []

    normalized.push({
      ...base,
      processedBody: null,
      replies,
    })
  }

  return normalized
}

export async function normalizeComments(rawComments, renderMarkdown, idPrefix = 'comment', usedIds = new Set()) {
  if (!Array.isArray(rawComments) || rawComments.length === 0) {
    return []
  }

  const normalized = []
  let seq = 0

  for (const item of rawComments) {
    if (!item || typeof item !== 'object') continue
    if (typeof item.body !== 'string' || !item.body.trim()) continue

    seq += 1
    const base = buildCommentBase(item, idPrefix, seq, usedIds)
    if (!base) continue
    const processedBody = renderMarkdown ? await renderMarkdown(base.body) : null
    const replies = Array.isArray(item.replies)
      ? await normalizeComments(item.replies, renderMarkdown, base.id, usedIds)
      : []

    normalized.push({
      ...base,
      processedBody,
      replies,
    })
  }

  return normalized
}

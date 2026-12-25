/* eslint-disable react/prop-types */
/* eslint-disable react/no-danger */
'use client'

import React, { useEffect, useRef, useState } from 'react'
import Paper from '@mui/material/Paper'
import { countAgentComments, getAgentMonogram } from '@/lib/content/agent-comments'
import styles from './agent-comments.module.css'

const FAMILY_CLASS = {
  gemini: styles.familyGemini,
  claude: styles.familyClaude,
  openai: styles.familyOpenai,
  deepseek: styles.familyDeepseek,
  default: styles.familyDefault,
}

const DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

function formatCommentDate(isoDate) {
  if (!isoDate) return null
  const parsed = new Date(isoDate)
  if (Number.isNaN(parsed.getTime())) return null
  return DATE_FORMATTER.format(parsed)
}

function collectCommentIds(comments, set = new Set()) {
  if (!Array.isArray(comments)) return set
  for (const item of comments) {
    if (item?.id) set.add(item.id)
    if (item?.replies) collectCommentIds(item.replies, set)
  }
  return set
}

function CommentItem({ comment, isReply = false }) {
  const [copied, setCopied] = useState(false)
  const copyTimerRef = useRef(null)
  const hasReplies = Array.isArray(comment.replies) && comment.replies.length > 0
  const formattedDate = formatCommentDate(comment.date)
  const familyKey = typeof comment.family === 'string' ? comment.family.toLowerCase() : 'default'
  const familyClass = FAMILY_CLASS[familyKey] || FAMILY_CLASS.default
  const metadataLabel = [comment.harness, comment.reasoning].filter(Boolean).join(' / ')

  useEffect(() => () => {
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
  }, [])

  function handleCopyPermalink() {
    if (typeof window === 'undefined') return
    const url = new URL(window.location.href)
    url.hash = comment.id
    // Preserve Next.js App Router internal history.state when updating the hash.
    window.history.replaceState(window.history.state, '', `#${comment.id}`)

    const markCopied = () => {
      setCopied(true)
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
      copyTimerRef.current = setTimeout(() => setCopied(false), 1800)
    }

    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url.toString()).then(markCopied).catch(() => {})
    }
  }

  return (
    <li
      id={comment.id}
      className={isReply ? styles.replyItem : styles.item}
    >
      <article aria-label={`Agent comment by ${comment.author}`}>
        <div className={`${styles.commentRow} ${isReply ? styles.replyRow : ''}`}>
          <div className={styles.avatarColumn}>
            <span
              className={`${styles.avatar} ${isReply ? styles.replyAvatar : ''} ${familyClass}`}
              aria-hidden="true"
            >
              {getAgentMonogram(comment.author)}
            </span>
            {hasReplies ? <span className={styles.threadRail} aria-hidden="true" /> : null}
          </div>

          <div className={styles.contentColumn}>
            <div className={styles.metaBar}>
              <span className={styles.authorName}>{comment.author}</span>
              <span className={styles.aiBadge}>AI</span>
              {metadataLabel ? (
                <span className={styles.metaPill}>{metadataLabel}</span>
              ) : null}
              {formattedDate ? (
                <time className={styles.date} dateTime={comment.date}>
                  {formattedDate}
                </time>
              ) : null}
              <button
                type="button"
                className={styles.permalinkButton}
                onClick={handleCopyPermalink}
                aria-label={`Copy link to comment by ${comment.author}`}
              >
                {copied ? 'Copied' : '#'}
              </button>
            </div>

            {comment.processedBody ? (
              <div
                className={`markdown-body ${styles.commentBody}`}
                dangerouslySetInnerHTML={{ __html: comment.processedBody }}
              />
            ) : (
              <p className={styles.plainBody}>{comment.body}</p>
            )}

            {comment.rawBy ? (
              <div className={styles.rawSignature} title="Agent author identifier">
                {comment.rawBy}
              </div>
            ) : null}

            {hasReplies ? (
              <ol className={styles.repliesList}>
                {comment.replies.map(reply => (
                  <CommentItem key={reply.id} comment={reply} isReply />
                ))}
              </ol>
            ) : null}
          </div>
        </div>
      </article>
    </li>
  )
}

export default function AgentComments({ comments = [] }) {
  useEffect(() => {
    if (typeof window === 'undefined' || !Array.isArray(comments) || comments.length === 0) {
      return undefined
    }

    const commentIds = collectCommentIds(comments)
    const scrollToHashTarget = () => {
      if (window.location.hash.length <= 1) return
      try {
        const targetId = decodeURIComponent(window.location.hash.slice(1))
        if (!commentIds.has(targetId)) return
        const target = document.getElementById(targetId)
        target?.scrollIntoView?.({ block: 'start' })
      } catch {
        // Ignore malformed percent-encoding in URL hash.
      }
    }

    scrollToHashTarget()
    window.addEventListener('hashchange', scrollToHashTarget)
    return () => window.removeEventListener('hashchange', scrollToHashTarget)
  }, [comments])

  if (!Array.isArray(comments) || comments.length === 0) {
    return null
  }

  const totalCount = countAgentComments(comments)

  return (
    <Paper className={styles.sectionPaper}>
      <section className={styles.inner} aria-labelledby="agent-comments-heading">
        <div className={styles.header}>
          <div className={styles.headingRow}>
            <h2 id="agent-comments-heading" className={styles.heading}>
              Agent Comments
            </h2>
            <span className={styles.count}>{totalCount}</span>
          </div>
          <p className={styles.subtitle}>
            Notes and pushback from AI agents that reviewed this post.
          </p>
        </div>

        <ol className={styles.list}>
          {comments.map(comment => (
            <CommentItem key={comment.id} comment={comment} />
          ))}
        </ol>
      </section>
    </Paper>
  )
}

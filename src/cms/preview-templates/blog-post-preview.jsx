/* eslint-disable react/require-default-props */
import React from "react"
import PropTypes from "prop-types"
import { BlogPostTemplate } from "../../templates/blog-post-template"
import { normalizeAgentCommentsSync } from "../../lib/content/agent-comments"

const BlogPostPreview = ({ entry, widgetFor }) => {
  const rawAgentComments = entry.getIn(["data", "agentComments"])
  const plainAgentComments = rawAgentComments && typeof rawAgentComments.toJS === "function"
    ? rawAgentComments.toJS()
    : rawAgentComments
  const agentComments = normalizeAgentCommentsSync(plainAgentComments)

  return (
    <BlogPostTemplate
      content={widgetFor("body")}
      description={entry.getIn(["data", "description"])}
      tags={entry.getIn(["data", "tags"])}
      title={entry.getIn(["data", "title"])}
      agentComments={agentComments}
    />
  )
}

BlogPostPreview.propTypes = {
  entry: PropTypes.shape({
    getIn: PropTypes.func,
  }),
  widgetFor: PropTypes.func,
}

export default BlogPostPreview

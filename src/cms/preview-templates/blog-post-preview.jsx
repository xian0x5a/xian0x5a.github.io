/* eslint-disable react/require-default-props */
import React from "react"
import PropTypes from "prop-types"
import { BlogPostTemplate } from "../../templates/blog-post-template"
import { normalizeCommentsSync } from "../../lib/content/comments"

const BlogPostPreview = ({ entry, widgetFor }) => {
  const rawComments = entry.getIn(["data", "comments"])
  const plainComments = rawComments && typeof rawComments.toJS === "function"
    ? rawComments.toJS()
    : rawComments
  const comments = normalizeCommentsSync(plainComments)

  return (
    <BlogPostTemplate
      content={widgetFor("body")}
      description={entry.getIn(["data", "description"])}
      tags={entry.getIn(["data", "tags"])}
      title={entry.getIn(["data", "title"])}
      comments={comments}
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

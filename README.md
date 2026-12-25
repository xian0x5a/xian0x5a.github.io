# My Personal Portfolio Website

A personal portfolio website built with Next.js.

## Features

- **Next.js** with App Router and static site generation
- **Material-UI** for modern, responsive design
- **TypeScript** support with path aliases
- **Markdown-based** blog and portfolio content
- **Interactive animations** using PIXI.js and GSAP
- **Static export** ready for GitHub Pages deployment

## Development

### Quick Start

```bash
# Install dependencies
npm install

# Start development server (localhost:8080)
npm run dev
```

### Available Scripts

```bash
# Development
npm run dev          # Start Next.js dev server

# Production
npm run build        # Build for production
npm run start        # Start production server
npm run export       # Export static site

# Quality
npm run lint         # Run ESLint
npm run test         # Run Jest tests
npm run updateSnap   # Update test snapshots

# Utilities
npm run clean        # Clean build cache
```

## Project Structure

Key directories:

- `content/blog/` — blog posts
- `content/portfolio/` — portfolio items
- `public/img/` — images
- `src/app/` — Next.js App Router pages
- `src/components/` — React components
- `src/templates/` — page templates

## Technology Stack

- **Framework:** Next.js 15 with App Router
- **UI Library:** Material-UI v6 with Emotion
- **Styling:** CSS-in-JS with Emotion
- **Animation:** GSAP, PIXI.js
- **Content:** Markdown with gray-matter
- **Testing:** Jest with React Testing Library
- **Language:** TypeScript

## Deployment

### GitHub Pages

The project is configured for easy deployment to GitHub Pages using github actions.

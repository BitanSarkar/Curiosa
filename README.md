# Curiosa

> *A new story every time you open it.*

![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)
![Node.js](https://img.shields.io/badge/node-%3E%3D20-brightgreen.svg)
![Platform](https://img.shields.io/badge/platform-AWS-orange.svg)
![Claude](https://img.shields.io/badge/AI-Claude%20by%20Anthropic-purple.svg)

Curiosa is a Progressive Web App that delivers one beautifully written long-form story each time you visit. No algorithm, no feed, no endless scroll — just a single story drawn from a curated pool covering history, science, philosophy, biology, technology, mathematics, bizarre facts, and more.

> **Status: retired (December 2026).** The hosted site and its AWS resources have been shut down. This repository is kept as a code archive.
>
> To run your own copy, replace the old addresses in `frontend/index.html`, `frontend/js/reader.js` (`NARRATE_URL`) and `narrate/index.js` (`BUCKET` and `ALLOWED_ORIGIN` defaults).

---

## Features

- **One story per visit** — a random article from a pool of thousands, rewritten into polished long-form prose by Claude
- **14+ live content sources** — arXiv, Wikipedia, The Guardian, Hacker News, PubMed, Atlas Obscura, Reddit, and more
- **Audio narration** — on-demand text-to-speech via Amazon Polly streamed as a pre-signed MP3
- **Progressive Web App** — installable, offline-capable via Service Worker, works on any device
- **Pin & save** — bookmark stories to revisit later, stored in `localStorage`
- **Reader customization** — light/dark theme and adjustable font size
- **Fully serverless** — Lambda + S3 + CloudFront, no database, no server to maintain
- **Nightly refresh** — EventBridge triggers the generator every night so the pool stays fresh

---

## How it works

```
Sources ──► generator (Lambda) ──► S3 ──► frontend (PWA)
                                    │
                             narrate (Lambda) ──► Polly TTS ──► S3
```

| Layer | What it does |
|-------|-------------|
| **generator** | Nightly Lambda that pulls articles from a dozen live sources, rewrites them into polished long-form stories via Claude, deduplicates against a rolling index, and writes `stories/*.json` + `index.json` to S3 |
| **narrate** | Lambda triggered on demand that sends story text to Amazon Polly, saves the MP3 to S3, and returns a pre-signed URL so the frontend can stream audio |
| **frontend** | Vanilla-JS PWA served from S3 + CloudFront. Fetches `index.json`, picks a random story, renders it, and exposes pin/save, theme switching, font scaling, and the narration player |
| **infra** | Shell scripts for deploying each layer (`deploy-frontend.sh`, `deploy-lambda.sh`) |

---

## Repository layout

```
Curiosa/
├── frontend/               Static PWA
│   ├── index.html
│   ├── manifest.webmanifest
│   ├── sw.js               Service worker (offline support)
│   ├── css/                reset · theme · layout · components · article · animations
│   └── js/                 api · storage · ui · article · reader · install · app
│
├── generator/              AWS Lambda — story generation
│   ├── handler.js          Lambda entry point
│   ├── config.js           Env-driven configuration
│   ├── claude.js           Anthropic SDK wrapper
│   ├── prompts.js          Story-writing system prompts
│   ├── storage.js          S3 read/write helpers
│   ├── dedupe.js           Rolling deduplication index
│   ├── images.js           Cover-image selection
│   ├── concurrency.js      Parallel execution with rate limiting
│   ├── local.js            Local dev runner
│   └── sources/            One file per content source
│       ├── arxiv.js
│       ├── atlasobscura.js
│       ├── globalnews.js
│       ├── guardian.js
│       ├── hackernews.js
│       ├── magazines.js
│       ├── openalex.js
│       ├── pubmed.js
│       ├── reddit.js
│       ├── rss.js
│       ├── wikipedia.js
│       ├── wikipedia_categorical.js
│       ├── wikipedia_featured.js
│       └── wikipedia_news.js
│
├── narrate/                AWS Lambda — text-to-speech
│   └── index.js            Polly TTS + S3 pre-signed URL
│
└── infra/                  Deployment scripts
    ├── deploy-frontend.sh  Sync frontend to S3 + CloudFront invalidation
    ├── deploy-lambda.sh    Build zip + update Lambda function code
    └── eventbridge-rule.json  Nightly EventBridge schedule
```

---

## Prerequisites

- Node.js ≥ 20
- AWS CLI configured with appropriate permissions
- An Anthropic API key (for the generator)

---

## Local development

### Generator

```bash
cd generator
npm install

# Set env vars
export ANTHROPIC_API_KEY=sk-ant-...
export CURIOSA_BUCKET=your-s3-bucket
export AWS_REGION=us-east-1          # optional, defaults to us-east-1

# Optional tuning
export CURIOSA_STORIES_PER_DAY=10    # default 100
export CURIOSA_CONCURRENCY=3         # default 6
export CURIOSA_GUARDIAN_API_KEY=...  # optional Guardian source

node local.js
```

### Frontend

The frontend is plain HTML/CSS/JS — serve it with any static server:

```bash
cd frontend
npx serve .
# or
python3 -m http.server 8080
```

---

## Deployment

### Environment variables summary

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `CURIOSA_BUCKET` | ✅ | — | S3 bucket for stories and audio |
| `ANTHROPIC_API_KEY` | one of two | — | Direct API key (local dev) |
| `ANTHROPIC_SECRET_ID` | one of two | — | Secrets Manager name/ARN (Lambda) |
| `CURIOSA_DISTRIBUTION_ID` | frontend only | — | CloudFront distribution ID |
| `CURIOSA_LAMBDA_NAME` | lambda deploy | — | Lambda function name |
| `CURIOSA_MODEL` | ❌ | `claude-opus-4-7` | Claude model for generation |
| `CURIOSA_STORIES_PER_DAY` | ❌ | `100` | Stories generated per run |
| `CURIOSA_CONCURRENCY` | ❌ | `6` | Parallel Anthropic API calls |
| `CURIOSA_GUARDIAN_API_KEY` | ❌ | — | Guardian API key |
| `CURIOSA_S3_PREFIX` | ❌ | `stories/` | S3 key prefix for story files |
| `CURIOSA_DEDUP_CAP` | ❌ | `100000` | Max titles in dedup index |
| `CURIOSA_INDEX_CAP` | ❌ | `50000` | Max stories in index.json |

### Deploy the generator Lambda

```bash
CURIOSA_LAMBDA_NAME=curiosa-generator ./infra/deploy-lambda.sh
```

This installs production deps, zips everything, and calls `aws lambda update-function-code`.

### Deploy the frontend

```bash
CURIOSA_BUCKET=my-bucket \
CURIOSA_DISTRIBUTION_ID=E123ABC \
./infra/deploy-frontend.sh
```

CSS and JS are uploaded with a 1-year immutable cache; `index.html` is uploaded with `no-cache` so updates are reflected immediately.

### Schedule (EventBridge)

`infra/eventbridge-rule.json` contains the nightly cron rule that triggers the generator Lambda. Apply it once with the AWS CLI or console.

---

## Tech stack

| Concern | Technology |
|---------|-----------|
| Frontend | Vanilla JS, CSS custom properties, Service Worker |
| Story generation | [Anthropic Claude](https://anthropic.com) via `@anthropic-ai/sdk` |
| Text-to-speech | Amazon Polly |
| Storage | Amazon S3 |
| CDN | Amazon CloudFront |
| Compute | AWS Lambda (Node.js 20) |
| Scheduling | Amazon EventBridge |

---

## Content sources

The generator pulls seed material from: arXiv, Atlas Obscura, Global News RSS, The Guardian, Hacker News, Open Access magazines, OpenAlex, PubMed, Reddit, generic RSS feeds, Wikipedia (featured articles, daily news, and categorical), and more. Each source is a small self-contained module in `generator/sources/`.

---

## Contributing

Bug reports and pull requests are welcome. For significant changes, open an issue first to discuss what you'd like to change.

To add a new content source, create a file in `generator/sources/` that exports a single async function returning an array of objects with at least `{ title, url, text }`. Register it in `generator/sources/index.js` and it will be picked up automatically on the next generator run.

---

## License

MIT

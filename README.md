# 🧠 AI Mental Health Watch

A TechMeme-style news aggregator focused on AI developments in mental health and therapy.

## Features

- **Multi-source aggregation**: Pulls from arXiv, PubMed, Hacker News, and RSS feeds (TechCrunch, VentureBeat, Psychology Today, etc.)
- **Smart filtering**: Keywords match for AI + mental health intersection
- **AI summaries**: Optional one-liner summaries via OpenAI API
- **Clean design**: TechMeme-inspired layout, mobile-friendly, dark mode support
- **Static site**: Host anywhere (GitHub Pages, Netlify, Vercel)
- **Auto-refresh**: GitHub Actions workflow updates every 6 hours

## Quick Start

### Local Development

```bash
# Clone the repo
git clone https://github.com/yourusername/ai-mental-health-news.git
cd ai-mental-health-news

# Run the build
node build.js

# Open index.html in your browser
open index.html
```

### With AI Summaries

Set your OpenAI API key to enable AI-generated summaries:

```bash
export OPENAI_API_KEY="sk-..."
node build.js
```

## Configuration

Edit `config.json` to customize:

- **keywords**: Add/remove terms to filter for
- **sources**: Enable/disable or configure each source
- **output**: Max articles, grouping options
- **openai**: Model and token settings

### Adding RSS Feeds

```json
{
  "sources": {
    "rss": {
      "feeds": [
        {
          "name": "Your Feed Name",
          "url": "https://example.com/feed.xml"
        }
      ]
    }
  }
}
```

## Deployment

### GitHub Pages

1. Fork/clone this repo
2. Go to Settings → Pages
3. Set source to "GitHub Actions"
4. The site will auto-build and deploy every 6 hours

### Manual Deploy

Just upload `index.html`, `styles.css`, and `articles.json` to any static host.

## How It Works

1. **Fetch**: Pulls latest content from all configured sources
2. **Filter**: Matches against mental health + AI keywords
3. **Dedupe**: Removes duplicate articles by title similarity
4. **Rank**: Prioritizes articles mentioning both AI and mental health
5. **Summarize**: (Optional) Generates AI one-liners for top articles
6. **Generate**: Creates static HTML with all filtered content

## Project Structure

```
├── build.js          # Main build script
├── config.json       # Source and keyword configuration
├── index.html        # Generated news page
├── styles.css        # TechMeme-style CSS
├── articles.json     # Generated article data (for API use)
└── .github/
    └── workflows/
        └── build.yml # GitHub Actions for auto-refresh
```

## Sources

Currently aggregating from:
- **arXiv**: AI/ML papers in cs.AI, cs.CL, cs.HC categories
- **Hacker News**: Stories matching mental health + AI
- **TechCrunch AI**: AI news filtered for mental health
- **VentureBeat AI**: Enterprise AI news
- **MIT Technology Review**: Tech news
- **Psychology Today**: Mental health news
- **NIMH**: National Institute of Mental Health news

## License

MIT

---

*Built for those working at the intersection of AI and mental health.* 🧠✨

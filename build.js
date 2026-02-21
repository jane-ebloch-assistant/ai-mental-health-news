#!/usr/bin/env node
/**
 * AI Mental Health News Aggregator - Build Script
 * Fetches, filters, and generates a static news page
 */

const fs = require('fs');
const path = require('path');

// Load config
const config = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8'));

// Keywords for filtering
const includeKeywords = config.keywords.include.map(k => k.toLowerCase());
const excludeKeywords = config.keywords.exclude.map(k => k.toLowerCase());

/**
 * Check if text matches our mental health + AI criteria
 */
function matchesKeywords(text) {
  if (!text) return false;
  const lower = text.toLowerCase();
  
  // Must match at least one include keyword
  const hasInclude = includeKeywords.some(k => lower.includes(k));
  if (!hasInclude) return false;
  
  // Must not match any exclude keywords
  const hasExclude = excludeKeywords.some(k => lower.includes(k));
  if (hasExclude) return false;
  
  // Bonus: prioritize if it has both AI and mental health terms
  const hasAI = ['ai', 'artificial intelligence', 'machine learning', 'llm', 'chatbot', 'gpt', 'language model']
    .some(k => lower.includes(k));
  const hasMentalHealth = ['mental health', 'therapy', 'psychiatry', 'depression', 'anxiety', 'counseling']
    .some(k => lower.includes(k));
  
  return { matches: true, priority: hasAI && hasMentalHealth ? 1 : 0 };
}

/**
 * Fetch arXiv papers
 */
async function fetchArxiv() {
  if (!config.sources.arxiv.enabled) return [];
  
  const categories = config.sources.arxiv.categories.join('+OR+');
  const query = encodeURIComponent('mental health OR therapy OR psychiatry OR psychology');
  const url = `http://export.arxiv.org/api/query?search_query=(cat:${categories})+AND+(${query})&start=0&max_results=${config.sources.arxiv.maxResults}&sortBy=submittedDate&sortOrder=descending`;
  
  try {
    const response = await fetch(url);
    const xml = await response.text();
    
    // Simple XML parsing for arXiv Atom feed
    const entries = [];
    const entryMatches = xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g);
    
    for (const match of entryMatches) {
      const entry = match[1];
      const title = entry.match(/<title>([\s\S]*?)<\/title>/)?.[1]?.trim().replace(/\s+/g, ' ');
      const summary = entry.match(/<summary>([\s\S]*?)<\/summary>/)?.[1]?.trim().replace(/\s+/g, ' ');
      const link = entry.match(/<id>([\s\S]*?)<\/id>/)?.[1]?.trim();
      const published = entry.match(/<published>([\s\S]*?)<\/published>/)?.[1]?.trim();
      const authors = [...entry.matchAll(/<author>[\s\S]*?<name>([\s\S]*?)<\/name>[\s\S]*?<\/author>/g)]
        .map(m => m[1].trim()).slice(0, 3).join(', ');
      
      const result = matchesKeywords(title + ' ' + summary);
      if (result.matches) {
        entries.push({
          title,
          summary: summary?.slice(0, 300) + '...',
          url: link,
          source: 'arXiv',
          authors,
          date: new Date(published),
          priority: result.priority
        });
      }
    }
    
    return entries;
  } catch (err) {
    console.error('arXiv fetch error:', err.message);
    return [];
  }
}

/**
 * Fetch from RSS feeds
 */
async function fetchRSS() {
  if (!config.sources.rss.enabled) return [];
  
  const entries = [];
  
  for (const feed of config.sources.rss.feeds) {
    try {
      const response = await fetch(feed.url, {
        headers: { 'User-Agent': 'AI-Mental-Health-News/1.0' }
      });
      const xml = await response.text();
      
      // Parse RSS items
      const itemMatches = xml.matchAll(/<item>([\s\S]*?)<\/item>/g);
      
      for (const match of itemMatches) {
        const item = match[1];
        const title = item.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/)?.[1]?.trim();
        const description = item.match(/<description>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/description>/)?.[1]?.trim();
        const link = item.match(/<link>([\s\S]*?)<\/link>/)?.[1]?.trim();
        const pubDate = item.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1]?.trim();
        
        const result = matchesKeywords(title + ' ' + description);
        if (result.matches) {
          entries.push({
            title: title?.replace(/<[^>]*>/g, ''),
            summary: description?.replace(/<[^>]*>/g, '').slice(0, 200) + '...',
            url: link,
            source: feed.name,
            date: pubDate ? new Date(pubDate) : new Date(),
            priority: result.priority
          });
        }
      }
    } catch (err) {
      console.error(`RSS fetch error (${feed.name}):`, err.message);
    }
  }
  
  return entries;
}

/**
 * Fetch from Hacker News (Algolia API)
 */
async function fetchHackerNews() {
  if (!config.sources.hackernews.enabled) return [];
  
  const queries = ['mental health AI', 'therapy chatbot', 'AI psychiatry', 'LLM therapy'];
  const entries = [];
  
  for (const query of queries) {
    try {
      const url = `https://hn.algolia.com/api/v1/search_by_date?query=${encodeURIComponent(query)}&tags=story&hitsPerPage=20`;
      const response = await fetch(url);
      const data = await response.json();
      
      for (const hit of data.hits || []) {
        if (hit.points < config.sources.hackernews.minScore) continue;
        
        const result = matchesKeywords(hit.title + ' ' + (hit.story_text || ''));
        if (result.matches) {
          entries.push({
            title: hit.title,
            summary: hit.story_text?.slice(0, 200) || '',
            url: hit.url || `https://news.ycombinator.com/item?id=${hit.objectID}`,
            source: 'Hacker News',
            date: new Date(hit.created_at),
            priority: result.priority,
            points: hit.points,
            comments: hit.num_comments
          });
        }
      }
    } catch (err) {
      console.error('HN fetch error:', err.message);
    }
  }
  
  return entries;
}

/**
 * Generate AI summary using OpenAI (optional)
 */
async function generateSummary(title, description) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return null;
  
  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: config.openai.model,
        messages: [{
          role: 'user',
          content: `Summarize this news item in one concise sentence (max 15 words) focusing on the AI + mental health angle:\n\nTitle: ${title}\n\nDescription: ${description?.slice(0, 500)}`
        }],
        max_tokens: config.openai.maxTokens
      })
    });
    
    const data = await response.json();
    return data.choices?.[0]?.message?.content?.trim();
  } catch (err) {
    console.error('OpenAI error:', err.message);
    return null;
  }
}

/**
 * Generate the HTML page
 */
function generateHTML(articles) {
  const now = new Date();
  const formattedDate = now.toLocaleDateString('en-US', { 
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
    hour: '2-digit', minute: '2-digit', timeZoneName: 'short'
  });

  // Group by source
  const bySource = {};
  for (const article of articles) {
    if (!bySource[article.source]) bySource[article.source] = [];
    bySource[article.source].push(article);
  }

  let articlesHTML = '';
  
  // Sort articles by priority then date
  articles.sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    return new Date(b.date) - new Date(a.date);
  });

  for (const article of articles.slice(0, config.output.maxArticles)) {
    const dateStr = new Date(article.date).toLocaleDateString('en-US', { 
      month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
    });
    
    articlesHTML += `
      <article class="news-item ${article.priority ? 'priority' : ''}">
        <h2><a href="${article.url}" target="_blank" rel="noopener">${escapeHtml(article.title)}</a></h2>
        <div class="meta">
          <span class="source">${escapeHtml(article.source)}</span>
          ${article.authors ? `<span class="authors">${escapeHtml(article.authors)}</span>` : ''}
          <span class="date">${dateStr}</span>
          ${article.points ? `<span class="points">▲ ${article.points}</span>` : ''}
        </div>
        ${article.aiSummary ? `<p class="ai-summary">🤖 ${escapeHtml(article.aiSummary)}</p>` : ''}
        ${article.summary ? `<p class="summary">${escapeHtml(article.summary)}</p>` : ''}
      </article>
    `;
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${config.site.title}</title>
  <meta name="description" content="${config.site.description}">
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <header>
    <h1>🧠 ${config.site.title}</h1>
    <p class="tagline">${config.site.description}</p>
    <p class="updated">Last updated: ${formattedDate}</p>
  </header>
  
  <main>
    <section class="news-feed">
      ${articlesHTML || '<p class="no-articles">No articles found. Check back later!</p>'}
    </section>
  </main>
  
  <footer>
    <p>Aggregated from arXiv, PubMed, tech news, and more. Updated every 6 hours.</p>
    <p>Built with ❤️ for the intersection of AI and mental health.</p>
  </footer>
</body>
</html>`;
}

function escapeHtml(text) {
  if (!text) return '';
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Main build function
 */
async function build() {
  console.log('🔍 Fetching news from sources...\n');
  
  // Fetch from all sources in parallel
  const [arxivArticles, rssArticles, hnArticles] = await Promise.all([
    fetchArxiv(),
    fetchRSS(),
    fetchHackerNews()
  ]);
  
  console.log(`  arXiv: ${arxivArticles.length} articles`);
  console.log(`  RSS feeds: ${rssArticles.length} articles`);
  console.log(`  Hacker News: ${hnArticles.length} articles`);
  
  // Combine and deduplicate
  const allArticles = [...arxivArticles, ...rssArticles, ...hnArticles];
  const seen = new Set();
  const uniqueArticles = allArticles.filter(a => {
    const key = a.title?.toLowerCase().slice(0, 50);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  
  console.log(`\n📊 Total unique articles: ${uniqueArticles.length}`);
  
  // Generate AI summaries for top articles (if API key available)
  if (process.env.OPENAI_API_KEY) {
    console.log('\n🤖 Generating AI summaries...');
    const topArticles = uniqueArticles.slice(0, 10);
    for (const article of topArticles) {
      article.aiSummary = await generateSummary(article.title, article.summary);
      if (article.aiSummary) console.log(`  ✓ ${article.title.slice(0, 50)}...`);
    }
  } else {
    console.log('\n⚠️  No OPENAI_API_KEY set - skipping AI summaries');
  }
  
  // Generate HTML
  console.log('\n📝 Generating HTML...');
  const html = generateHTML(uniqueArticles);
  fs.writeFileSync(path.join(__dirname, 'index.html'), html);
  
  // Save JSON for potential API use
  fs.writeFileSync(
    path.join(__dirname, 'articles.json'),
    JSON.stringify(uniqueArticles.slice(0, config.output.maxArticles), null, 2)
  );
  
  console.log('\n✅ Build complete!');
  console.log(`   → index.html (${uniqueArticles.length} articles)`);
  console.log('   → articles.json');
}

// Run build
build().catch(err => {
  console.error('Build failed:', err);
  process.exit(1);
});

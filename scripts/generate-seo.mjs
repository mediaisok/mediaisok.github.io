import fs from 'node:fs';
import path from 'node:path';

const SITE_URL = 'https://mediaisok.arjunramphal.dev';
const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');
const TOOLS_TS = path.join(ROOT, 'src', 'types', 'tools.ts');

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function parseToolsFromSource(src) {
  const tools = [];
  const lineRe = /\{\s*id:\s*'([^']+)',\s*name:\s*'([^']+)',\s*description:\s*'([^']+)',\s*category:\s*'([^']+)'(.*?)\}/g;
  let match;
  while ((match = lineRe.exec(src)) !== null) {
    const [, id, name, description, category, rest] = match;
    const kwMatch = rest.match(/keywords:\s*\[([^\]]*)\]/);
    const keywords = kwMatch
      ? Array.from(kwMatch[1].matchAll(/'([^']+)'/g)).map((m) => m[1])
      : [];
    tools.push({ id, name, description, category, keywords });
  }
  return tools;
}

const source = fs.readFileSync(TOOLS_TS, 'utf8');
const tools = parseToolsFromSource(source);

if (tools.length === 0) {
  throw new Error('SEO generator could not parse any tools from src/types/tools.ts');
}

const baseHtml = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
const today = new Date().toISOString().slice(0, 10);

// 1. Write robots.txt
const robotsTxt = `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`;
fs.writeFileSync(path.join(DIST, 'robots.txt'), robotsTxt, 'utf8');

// 2. Write sitemap.xml
const sitemapEntries = [
  `  <url>\n    <loc>${SITE_URL}/</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>1.0</priority>\n  </url>`,
  ...tools.map(
    (t) =>
      `  <url>\n    <loc>${SITE_URL}/${t.id}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.8</priority>\n  </url>`
  )
];
const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapEntries.join('\n')}\n</urlset>\n`;
fs.writeFileSync(path.join(DIST, 'sitemap.xml'), sitemapXml, 'utf8');

// 3. Write 404.html SPA fallback for GitHub Pages
fs.writeFileSync(path.join(DIST, '404.html'), baseHtml, 'utf8');

// 4. Pre-render a static SEO landing HTML for every single tool at dist/<tool-id>/index.html
for (const tool of tools) {
  const title = `${tool.name} | Free Online Client-Side Tool | mediaisok.`;
  const desc = `${tool.description} 100% free, private, and runs locally in your browser with zero uploads or watermarks.`;
  const canonical = `${SITE_URL}/${tool.id}`;
  const keywords = [tool.name.toLowerCase(), ...tool.keywords, 'free online tool', 'client-side', 'no upload', 'mediaisok'].join(', ');

  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'SoftwareApplication',
        name: `${tool.name} - mediaisok`,
        applicationCategory: 'MultimediaApplication',
        operatingSystem: 'Any (Web Browser)',
        url: canonical,
        image: `${SITE_URL}/icon-512.png`,
        description: desc,
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        featureList: ['100% Client-Side Processing', 'Zero File Uploads', 'No Watermarks', 'Offline Capable']
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'mediaisok', item: `${SITE_URL}/` },
          { '@type': 'ListItem', position: 2, name: tool.name, item: canonical }
        ]
      }
    ]
  };

  let html = baseHtml;
  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(title)}</title>`);
  html = html.replace(/<meta name="description" content="[^"]*"\s*\/?>/, `<meta name="description" content="${escapeHtml(desc)}" />`);
  html = html.replace(/<meta name="keywords" content="[^"]*"\s*\/?>/, `<meta name="keywords" content="${escapeHtml(keywords)}" />`);
  html = html.replace(/<link rel="canonical" href="[^"]*"\s*\/?>/, `<link rel="canonical" href="${canonical}" />`);
  html = html.replace(/<meta property="og:title" content="[^"]*"\s*\/?>/, `<meta property="og:title" content="${escapeHtml(title)}" />`);
  html = html.replace(/<meta property="og:description" content="[^"]*"\s*\/?>/, `<meta property="og:description" content="${escapeHtml(desc)}" />`);
  html = html.replace(/<meta property="og:url" content="[^"]*"\s*\/?>/, `<meta property="og:url" content="${canonical}" />`);
  html = html.replace(/<meta name="twitter:title" content="[^"]*"\s*\/?>/, `<meta name="twitter:title" content="${escapeHtml(title)}" />`);
  html = html.replace(/<meta name="twitter:description" content="[^"]*"\s*\/?>/, `<meta name="twitter:description" content="${escapeHtml(desc)}" />`);
  html = html.replace(
    /<script type="application\/ld\+json" data-seo="mediaisok-ld">[\s\S]*?<\/script>/,
    `<script type="application/ld+json" data-seo="mediaisok-ld">${JSON.stringify(ld)}</script>`
  );
  html = html.replace(
    '<div id="root"></div>',
    `<div id="root"></div>\n    <noscript><main><h1>${escapeHtml(tool.name)}</h1><p>${escapeHtml(desc)}</p><p><a href="/">Browse all ${tools.length} media tools on mediaisok.</a></p></main></noscript>`
  );

  const toolDir = path.join(DIST, tool.id);
  fs.mkdirSync(toolDir, { recursive: true });
  fs.writeFileSync(path.join(toolDir, 'index.html'), html, 'utf8');
}

console.log(`SEO generated: robots.txt, sitemap.xml, 404.html, and ${tools.length} pre-rendered tool pages.`);

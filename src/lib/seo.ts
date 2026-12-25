import type { ToolDefinition } from '../types/tools';
import { TOOLS } from '../types/tools';

export const SITE_URL = 'https://mediaisok.arjunramphal.dev';
export const SITE_NAME = 'mediaisok.';
const DEFAULT_TITLE = `mediaisok. | ${TOOLS.length} Free Client-Side GIF, Image, Video & Audio Tools`;
const DEFAULT_DESC = `${TOOLS.length} free online GIF, image, video, audio, and text tools running 100% locally in your browser. Zero uploads, zero ads, zero watermarks.`;
const DEFAULT_KEYWORDS =
  'online gif maker, compress video online, circle crop image, meme generator, remove background ai, wav to mp3, audio equalizer, crop video, blur background, ocr image to text, whisper transcribe, client-side media tools';

function setMeta(selector: string, attrName: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector(selector) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function setCanonical(url: string) {
  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', url);
}

function setJsonLd(data: Record<string, unknown>) {
  let script = document.head.querySelector('script[data-seo="mediaisok-ld"]') as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.type = 'application/ld+json';
    script.setAttribute('data-seo', 'mediaisok-ld');
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(data);
}

export function applySeoForTool(tool: ToolDefinition | null) {
  const title = tool ? `${tool.name} | Free Online Client-Side Tool | ${SITE_NAME}` : DEFAULT_TITLE;
  const desc = tool
    ? `${tool.description} 100% free, private, and runs locally in your browser with zero uploads or watermarks.`
    : DEFAULT_DESC;
  const canonical = tool ? `${SITE_URL}/${tool.id}` : `${SITE_URL}/`;
  const keywords = tool
    ? [tool.name.toLowerCase(), ...(tool.keywords || []), 'free online tool', 'client-side', 'no upload', 'mediaisok'].join(', ')
    : DEFAULT_KEYWORDS;

  document.title = title;
  setMeta('meta[name="description"]', 'name', 'description', desc);
  setMeta('meta[name="keywords"]', 'name', 'keywords', keywords);
  setMeta('meta[property="og:title"]', 'property', 'og:title', title);
  setMeta('meta[property="og:description"]', 'property', 'og:description', desc);
  setMeta('meta[property="og:url"]', 'property', 'og:url', canonical);
  setMeta('meta[name="twitter:title"]', 'name', 'twitter:title', title);
  setMeta('meta[name="twitter:description"]', 'name', 'twitter:description', desc);
  setCanonical(canonical);

  if (tool) {
    setJsonLd({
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
    });
  } else {
    setJsonLd({
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: 'mediaisok.',
      url: `${SITE_URL}/`,
      image: `${SITE_URL}/icon-512.png`,
      description: DEFAULT_DESC,
      applicationCategory: 'MultimediaApplication',
      operatingSystem: 'Any (Web Browser)',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }
    });
  }
}

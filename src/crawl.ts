import { JSDOM } from 'jsdom';

import pLimit from 'p-limit'; 

export function normalizeURL(url: string): string {
  if (!url) {
    return '';
  }

  const urlObj = new URL(url);
  let fullPath = urlObj.hostname + urlObj.pathname;

  if (fullPath.length > 0 && fullPath.endsWith('/')) {
    fullPath = fullPath.slice(0, -1);
  }

  return fullPath;
}

export function getHeadingFromHTML(html: string): string {
  try {
  const dom = new JSDOM(html);
    const document = dom.window.document;
    const heading = document.querySelector("h1") ?? document.querySelector("h2");
    return (heading?.textContent ?? "").trim();
  } catch {
    return "";
  }
}

export function getFirstParagraphFromHTML(html: string): string {
  try {
    const dom = new JSDOM(html);
    const document = dom.window.document;

    const main = document.querySelector("main");
    const paragraph = main?.querySelector("p") ?? document.querySelector("p");
    return (paragraph?.textContent ?? "").trim();
  } catch {
    return "";
  }
}

export function getURLsFromHTML(html: string, baseURL: string): string[] {
  const urls: string[] = [];
  
  try {
    const dom = new JSDOM(html);
    const document = dom.window.document;
    const anchorTags = document.querySelectorAll("a");

    anchorTags.forEach((anchor) => {
      const href = anchor.getAttribute("href");
      if (!href) {
        return;
      }

      try {
        const urlObj = new URL(href, baseURL);
        urls.push(urlObj.href);
      } catch (err) {
        console.error(`invalid href '${href}':`, err);
      }
    });
  } catch (err) {
     console.error("failed to parse HTML:", err);
  }

  return urls;
}

export function getImagesFromHTML(html: string, baseURL: string): string[] {
  const imageUrls: string[] = [];

  try {
    const dom = new JSDOM(html);
    const document = dom.window.document;
    const imgTags = document.querySelectorAll("img");

    imgTags.forEach((img) => {
      const src = img.getAttribute("src");
      if (!src) {
        return;
      }

      try {
        const urlObj = new URL(src, baseURL);
        imageUrls.push(urlObj.href);
      } catch (err) {
        console.error(`invalid img src '${src}':`, err);
      }
    });
  } catch (err) {
    console.error("failed to parse HTML:", err);
  }
  
  return imageUrls;
}

export function extractPageData(html: string, pageURL: string): ExtractedPageData {
  return {
    url: pageURL,
    heading: getHeadingFromHTML(html),
    first_paragraph: getFirstParagraphFromHTML(html),
    outgoing_links: getURLsFromHTML(html, pageURL),
    image_urls: getImagesFromHTML(html, pageURL),
  };
}

export interface ExtractedPageData {
  url: string;
  heading: string;
  first_paragraph: string;
  outgoing_links: string[];
  image_urls: string[];
}

class ConcurrentCrawler {
  private baseURL: string;
  private pages: Record<string, ExtractedPageData>;
  private limit: <T>(fn: () => Promise<T>) => Promise<T>;
  private maxPages: number;
  private shouldStop: boolean;
  private allTasks: Set<Promise<void>>;
  private vistedURLs: Set<string>;

  constructor(baseURL: string, concurrencyLimit: number = 5, maxPages: number = 1000) {
    this.baseURL = baseURL;
    this.pages = {};
    this.limit = pLimit(concurrencyLimit);
    this.maxPages = Math.max(1, maxPages);
    this.shouldStop = false;
    this.allTasks = new Set();
    this.vistedURLs = new Set();
  }

  private addPageVisit(normalizedURL: string): boolean {
    if (this.shouldStop) {
      return false;
    }

    if (this.vistedURLs.has(normalizedURL)) {
      return false;
    }

    if (this.vistedURLs.size >= this.maxPages) {
      this.shouldStop = true;
      console.log("Reached maximum number of pages to crawl.");
      return false;
    }
    
    this.vistedURLs.add(normalizedURL);
    return true;
  }

  private async getHTML(url: string): Promise<string> {
    return await this.limit(async () => {
      try {
        const response = await fetch(url, {
          headers: {
            'User-Agent': "Mozilla/5.0 (compatible; BootCrawler/1.0; +http://example.com/crawler)"
          }
        });

        if (response.status >= 400) {
          console.error(`Failed to fetch ${url}: ${response.statusText}`);
          return "";
        }

        if (!response.headers.get("content-type")?.includes("text/html")) {
          console.error(`Non-HTML content at ${url}: ${response.headers.get("content-type")}`);
          return "";
        }

        const html = await response.text();
        return html;
      } catch (err) {
        console.error(`Error fetching ${url}:`, err);
        return "";
      }
    });    
  }

  private async crawlPage(currentURL: string): Promise<void> {    
    console.log(`crawlPage called for: ${currentURL}`);
    if (this.shouldStop) {
      return;
    }

    const checkBaseURL = new URL(this.baseURL);
    const checkCurrnetURLObj = new URL(currentURL);
    if (checkBaseURL.hostname !== checkCurrnetURLObj.hostname) {
      return;
    }    

    const normalizedCurrentURL = normalizeURL(currentURL);

    if (!this.addPageVisit(normalizedCurrentURL)) {
      return;
    }

    console.log(`Crawling: ${currentURL}`);

    let html = "";
    try {
      html = await this.getHTML(currentURL);
    }
    catch (err) {
      console.error(`Error getting HTML for ${currentURL}:`, err);
      return;
    }

    const pageData = extractPageData(html, currentURL);
    this.pages[normalizedCurrentURL] = pageData;

    const crawlPromises: Promise<void>[] = [];
    for (const url of pageData.outgoing_links) {
      const task = this.crawlPage(url);
      this.allTasks.add(task);
      task.finally(() => this.allTasks.delete(task));
      crawlPromises.push(task);
    }

    await Promise.all(crawlPromises);
  }

  async crawl(): Promise<Record<string, ExtractedPageData>> {
    await this.crawlPage(this.baseURL);
    await Promise.allSettled(Array.from(this.allTasks));
    return this.pages;
  }
}

export async function crawlSite(baseURL: string, concurrencyLimit: number = 5, maxPages: number = 1000): Promise<Record<string, ExtractedPageData>> {
  const crawler = new ConcurrentCrawler(baseURL, concurrencyLimit, maxPages);
  return await crawler.crawl();
}
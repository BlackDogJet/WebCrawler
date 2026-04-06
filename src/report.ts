import * as fs from "node:fs";
import * as path from "node:path";

import { ExtractedPageData } from "./crawl";

export function writeJSONReport(
  pageData: Record<string, ExtractedPageData>,
  filename = "report.json",
): void {
  if (!pageData || Object.keys(pageData).length === 0) {
    console.log("No data to write to JSON");
    return;
  }

  try {
    const sortedPageData = Object.values(pageData).sort((a, b) => a.url.localeCompare(b.url));
    const jsonContent = JSON.stringify(sortedPageData, null, 2);
    
    const filePath = path.resolve(process.cwd(), filename)
    fs.writeFileSync(filePath, jsonContent, "utf-8");
    
    console.log(`Report written to ${filePath}`);
  } catch (err) {
    console.error(`Error writing report to ${filename}:`, err);
  }
}
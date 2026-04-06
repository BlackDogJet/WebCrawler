import { crawlSite } from "./crawl";
import { writeJSONReport } from "./report";

async function main() {
  const args = process.argv.slice(2);
  if (args.length !== 3) {
    console.error("Please provide a URL, concurrency limit, and max pages as arguments.");
    process.exit(1);
  }

  const baseURL = args[0];
  const concurrencyLimit = parseInt(args[1]);
  const maxPages = parseInt(args[2]);

  console.log(`Starting crawl of: ${baseURL}...`);

  const pages = await crawlSite(baseURL, concurrencyLimit, maxPages);
  
  console.log("Finished crawling.");
  const firstPage = Object.values(pages)[0];
  if (firstPage) {
    console.log(
      `First page record: ${firstPage["url"]} - ${firstPage["heading"]}`,
    );
  }  

  writeJSONReport(pages, "report.json");

  process.exit(0);
}

main();

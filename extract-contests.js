const fs = require('fs');
const path = require('path');

const CONTEST_DIR = path.join(__dirname, 'contest');
const OUTPUT_FILE = path.join(__dirname, 'contests.json');

function decodeHtml(str = '') {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .trim();
}

function stripTags(html = '') {
  return decodeHtml(html.replace(/<[^>]*>/g, '').replace(/\s+/g, ' '));
}

function extractFact(dlHtml, label) {
  const regex = new RegExp(
    `<dt>\\s*${label}\\s*</dt>\\s*<dd([^>]*)>([\\s\\S]*?)</dd>`,
    'i'
  );
  const match = dlHtml.match(regex);
  if (!match) return { attrs: '', text: '', raw: '' };
  return {
    attrs: match[1] || '',
    text: stripTags(match[2]),
    raw: match[2].trim(),
  };
}

function extractContest(slug) {
  const filePath = path.join(CONTEST_DIR, slug, 'index.html');
  if (!fs.existsSync(filePath)) return null;

  const html = fs.readFileSync(filePath, 'utf8');

  // Basic page fields
  const title = stripTags((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1]);
  const organizer = stripTags((html.match(/<p class="o"[^>]*>([\s\S]*?)<\/p>/i) || [])[1]);
  const intro = stripTags((html.match(/<p class="intro"[^>]*>([\s\S]*?)<\/p>/i) || [])[1]);

  // Official site link
  const officialUrlMatch = html.match(/<a class="btn"[^>]*href="([^"]+)"/i);
  const officialUrl = officialUrlMatch ? decodeHtml(officialUrlMatch[1]) : '';

  // Meta description & canonical
  const metaDescMatch = html.match(/<meta name="description" content="([^"]*)"/i);
  const canonicalMatch = html.match(/<link rel="canonical" href="([^"]*)"/i);

  // <dl class="facts"> block
  const dlMatch = html.match(/<dl class="facts">([\s\S]*?)<\/dl>/i);
  const dlHtml = dlMatch ? dlMatch[1] : '';

  const deadlineFact = extractFact(dlHtml, 'Deadline');
  const dataDMatch = deadlineFact.attrs.match(/data-d="([^"]*)"/i);
  const deadlineDate = dataDMatch ? dataDMatch[1] : '';

  const gradesFact = extractFact(dlHtml, 'Grades');
  const gradeLinks = [...gradesFact.raw.matchAll(/href="\/(grades-[^"/]+)\/"/gi)].map((m) => m[1]);

  const eligibilityFact = extractFact(dlHtml, 'Open to Canadian students');
  const prizeFact = extractFact(dlHtml, 'Prize or award');
  const formatFact = extractFact(dlHtml, 'Format');
  const categoryFact = extractFact(dlHtml, 'Category');
  const categorySlugMatch = categoryFact.raw.match(/href="\/([^"/]+)\/"/i);

  // FAQ JSON-LD (if present)
  let faqs = [];
  const ldJsonBlocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)];
  for (const block of ldJsonBlocks) {
    try {
      const parsed = JSON.parse(block[1]);
      if (parsed['@type'] === 'FAQPage' && Array.isArray(parsed.mainEntity)) {
        faqs = parsed.mainEntity.map((q) => ({
          question: q.name,
          answer: q.acceptedAnswer ? q.acceptedAnswer.text : '',
        }));
      }
    } catch {
      // ignore malformed JSON-LD block
    }
  }

  return {
    slug,
    title,
    organizer,
    category: categoryFact.text,
    categorySlug: categorySlugMatch ? categorySlugMatch[1] : '',
    gradesText: gradesFact.text,
    gradeBuckets: gradeLinks,
    deadlineDate,
    deadlineText: deadlineFact.text,
    eligibility: eligibilityFact.text,
    prize: prizeFact.text,
    format: formatFact.text,
    intro,
    officialUrl,
    canonicalUrl: canonicalMatch ? canonicalMatch[1] : `https://studentcontestfinder.com/contest/${slug}/`,
    metaDescription: metaDescMatch ? decodeHtml(metaDescMatch[1]) : '',
    faqs,
  };
}

function main() {
  const entries = fs
    .readdirSync(CONTEST_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

  const contests = entries.map(extractContest).filter(Boolean);

  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(contests, null, 2) + '\n', 'utf8');
  console.log(`Extracted ${contests.length} contests to ${OUTPUT_FILE}`);

  // Quick sanity check for missing key fields
  const warnings = contests.filter((c) => !c.title || !c.organizer || !c.officialUrl);
  if (warnings.length) {
    console.warn(`Warning: ${warnings.length} contest(s) are missing title/organizer/officialUrl:`);
    warnings.forEach((w) => console.warn(`  - ${w.slug}`));
  }
}

main();

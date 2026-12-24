const fs = require('fs');
const path = require('path');

const ROOT_DIR = __dirname;
const CONTESTS_FILE = path.join(ROOT_DIR, 'contests.json');
const CONTEST_DIR = path.join(ROOT_DIR, 'contest');
const SITE_ORIGIN = 'https://studentcontestfinder.com';

const CATEGORY_HEADINGS = {
  'math-contests-canada': 'Math Contests for Canadian Students',
  'essay-competitions-canada': 'Essay and Writing Competitions for Canadian Students',
  'debate-competitions-canada': 'Debate and Public Speaking Contests for Canadian Students',
  'science-competitions-canada': 'Science, STEM and Computing Contests for Canadian Students',
  'art-contests-canada': 'Art Contests for Canadian Students',
};

const GRADE_LABELS = {
  'grades-1-3-contests-canada': 'Grades 1–3',
  'grades-4-6-contests-canada': 'Grades 4–6',
  'grades-7-9-contests-canada': 'Grades 7–9',
  'grades-10-12-contests-canada': 'Grades 10–12',
};

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getPrizeBadge(prizeText = '') {
  const lower = prizeText.toLowerCase();
  if (lower.startsWith('cash')) return 'Cash';
  if (lower.startsWith('scholarship')) return 'Scholarship';
  if (lower.startsWith('certificate')) return 'Certificate';
  return 'Recognition';
}

function buildFaqs(contest) {
  if (Array.isArray(contest.faqs) && contest.faqs.length > 0) {
    return contest.faqs;
  }

  const eligibilityAnswer = contest.eligibility
    ? `${contest.gradesText}. Open to Canadian students: ${contest.eligibility}.`
    : `${contest.gradesText}.`;

  const deadlineAnswer = contest.deadlineText || 'Check the official website for current dates.';
  const prizeAnswer = contest.prize || 'Awards and recognition vary by contest.';

  return [
    {
      question: `Who can enter ${contest.title}?`,
      answer: eligibilityAnswer,
    },
    {
      question: 'When is the deadline?',
      answer: deadlineAnswer,
    },
    {
      question: 'What can students win?',
      answer: prizeAnswer,
    },
  ];
}

function getSimilarContests(current, allContests) {
  const currentGrades = new Set(current.gradeBuckets || []);

  return allContests
    .filter((c) => c.slug !== current.slug)
    .map((c) => {
      let score = 0;
      if (c.categorySlug && c.categorySlug === current.categorySlug) score += 3;
      const overlap = (c.gradeBuckets || []).filter((g) => currentGrades.has(g)).length;
      score += overlap;
      return { contest: c, score };
    })
    .sort((a, b) => b.score - a.score || a.contest.title.localeCompare(b.contest.title))
    .slice(0, 4)
    .map((x) => x.contest);
}

function renderGradesHtml(contest) {
  const buckets = Array.isArray(contest.gradeBuckets) ? contest.gradeBuckets : [];
  if (buckets.length === 0) {
    return escapeHtml(contest.gradesText || '');
  }
  const links = buckets
    .filter((b) => GRADE_LABELS[b])
    .map((b) => `<a href="/${b}/">${GRADE_LABELS[b]}</a>`);
  return links.length > 0 ? links.join(', ') : escapeHtml(contest.gradesText || '');
}

function renderSimilarCard(item) {
  const gradeSummary = (item.gradeBuckets || [])
    .map((b) => GRADE_LABELS[b])
    .filter(Boolean)
    .join(', ') || item.gradesText || '';

  const badge = getPrizeBadge(item.prize);
  const dateAttr = escapeHtml(item.deadlineDate || '');
  const dateLabel = escapeHtml(item.deadlineText || 'Check website');

  return `    <article class="c">
      <h3><a href="/contest/${escapeHtml(item.slug)}/">${escapeHtml(item.title)}</a></h3>
      <p class="o">${escapeHtml(item.organizer)}</p>
      <p>${escapeHtml(item.intro)}</p>
      <p class="m"><span data-d="${dateAttr}">📅 ${dateLabel}</span> · 📚 ${escapeHtml(gradeSummary)} · 🏅 ${escapeHtml(badge)}</p>
    </article>`;
}

function renderContestPage(contest, allContests) {
  const categorySlug = contest.categorySlug || 'essay-competitions-canada';
  const categoryLabel = CATEGORY_HEADINGS[categorySlug] || `${contest.category} Contests for Canadian Students`;
  const canonicalUrl = contest.canonicalUrl || `${SITE_ORIGIN}/contest/${contest.slug}/`;
  const titleText = `${contest.title}: Deadline, Eligibility and Prizes | Student Contest Finder`;
  const metaDesc = contest.metaDescription || contest.intro || '';
  const faqs = buildFaqs(contest);
  const similar = getSimilarContests(contest, allContests);

  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Home',
        item: `${SITE_ORIGIN}/`,
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: categoryLabel,
        item: `${SITE_ORIGIN}/${categorySlug}/`,
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: contest.title,
        item: canonicalUrl,
      },
    ],
  };

  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: f.answer,
      },
    })),
  };

  const faqHtml = faqs
    .map((f) => `  <h3>${escapeHtml(f.question)}</h3>\n  <p>${escapeHtml(f.answer)}</p>`)
    .join('\n');

  const similarHtml = similar.map(renderSimilarCard).join('\n');

  return `<!DOCTYPE html>
<html lang="en-CA">
<head>
<script async src="https://www.googletagmanager.com/gtag/js?id=G-CXRF48TBVP"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','G-CXRF48TBVP');</script>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(titleText)}</title>
<meta name="description" content="${escapeHtml(metaDesc)}">
<meta name="robots" content="index, follow">
<link rel="canonical" href="${escapeHtml(canonicalUrl)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${escapeHtml(canonicalUrl)}">
<meta property="og:title" content="${escapeHtml(titleText)}">
<meta property="og:description" content="${escapeHtml(metaDesc)}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Fraunces:wght@400;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/style.css">
<script type="application/ld+json">
${JSON.stringify(breadcrumbJsonLd, null, 2)}
</script>
<script type="application/ld+json">
${JSON.stringify(faqJsonLd, null, 2)}
</script>
</head>
<body>
<nav>
  <div class="nav-inner">
    <a class="nav-logo" href="/"><span class="nav-logo-icon">🏆</span><span class="nav-logo-text">Student Contest Finder</span></a>
  </div>
</nav>
<main>
  <div class="crumbs"><a href="/">Home</a> › <a href="/${escapeHtml(categorySlug)}/">${escapeHtml(categoryLabel)}</a> › ${escapeHtml(contest.title)}</div>
  <h1>${escapeHtml(contest.title)}</h1>
  <p class="o">${escapeHtml(contest.organizer)}</p>
  <p class="intro">${escapeHtml(contest.intro)}</p>
  <dl class="facts">
    <dt>Deadline</dt>
    <dd data-d="${escapeHtml(contest.deadlineDate || '')}">${escapeHtml(contest.deadlineText || '')}</dd>
    <dt>Grades</dt>
    <dd>${renderGradesHtml(contest)}</dd>
    <dt>Open to Canadian students</dt>
    <dd>${escapeHtml(contest.eligibility || '')}</dd>
    <dt>Prize or award</dt>
    <dd>${escapeHtml(contest.prize || '')}</dd>
    <dt>Format</dt>
    <dd>${escapeHtml(contest.format || '')}</dd>
    <dt>Category</dt>
    <dd><a href="/${escapeHtml(categorySlug)}/">${escapeHtml(contest.category || '')}</a></dd>
  </dl>
  <p><a class="btn" href="${escapeHtml(contest.officialUrl)}" target="_blank" rel="noopener" onclick="trackOfficialClick('${escapeHtml(contest.title)}', '${escapeHtml(contest.category || '')}', '${escapeHtml(contest.officialUrl)}')">Visit the official site</a></p>
  <p class="note">Dates were checked against the organizer's published information in December 2026. Dates and rules change each year. Confirm the deadline and entry requirements on the official site before you register.</p>

  <h2>Common questions</h2>
${faqHtml}

  <h2>Similar contests</h2>
  <section class="list">
${similarHtml}
  </section>
</main>
<footer>
  <div class="fi">
    <div>
      <h4>Browse by category</h4>
      <a href="/math-contests-canada/">Math contests</a>
      <a href="/essay-competitions-canada/">Essay contests</a>
      <a href="/debate-competitions-canada/">Debate contests</a>
      <a href="/science-competitions-canada/">Science contests</a>
      <a href="/art-contests-canada/">Arts contests</a>
    </div>
    <div>
      <h4>Browse by grade</h4>
      <a href="/grades-1-3-contests-canada/">Grades 1–3</a>
      <a href="/grades-4-6-contests-canada/">Grades 4–6</a>
      <a href="/grades-7-9-contests-canada/">Grades 7–9</a>
      <a href="/grades-10-12-contests-canada/">Grades 10–12</a>
    </div>
    <p>© 2026 Student Contest Finder · Canada · <a href="/">All contests</a> · <a href="mailto:hello@studentcontestfinder.com">hello@studentcontestfinder.com</a></p>
  </div>
</footer>
<script>
function trackOfficialClick(name, cat, url) {
  if (typeof gtag === 'function') {
    gtag('event', 'official_site_click', {
      contest_name: name,
      contest_category: cat,
      link_url: url
    });
  }
}
document.querySelectorAll('[data-d]').forEach(function(x){
  var d=x.getAttribute('data-d');
  if(d&&new Date(d+'T23:59:59')<new Date())x.insertAdjacentHTML('beforeend',' <em>(past)</em>');
});
</script>
</body>
</html>
`;
}

function main() {
  const raw = fs.readFileSync(CONTESTS_FILE, 'utf8');
  const contests = JSON.parse(raw);

  if (!Array.isArray(contests) || contests.length === 0) {
    throw new Error('contests.json must contain a non-empty array of contests');
  }

  let builtCount = 0;
  for (const contest of contests) {
    if (!contest || !contest.slug) continue;
    const outDir = path.join(CONTEST_DIR, contest.slug);
    fs.mkdirSync(outDir, { recursive: true });
    const outFile = path.join(outDir, 'index.html');
    fs.writeFileSync(outFile, renderContestPage(contest, contests), 'utf8');
    builtCount += 1;
  }
// --- Count reconciliation check ---
  const today = new Date().toISOString().slice(0, 10);
  const byCategory = {};
  let totalUpcoming = 0;

  for (const c of contests) {
    const isUpcoming = Boolean(c.deadlineDate && c.deadlineDate >= today);
    const cat = c.category || 'Uncategorized';
    if (!byCategory[cat]) byCategory[cat] = { total: 0, upcoming: 0 };
    byCategory[cat].total += 1;
    if (isUpcoming) {
      byCategory[cat].upcoming += 1;
      totalUpcoming += 1;
    }
  }

  console.log(`=== Contest Counts (as of ${today}) ===`);
  console.log(`Total: ${contests.length} | Upcoming: ${totalUpcoming}`);
  console.table(byCategory);

  console.log(`Built ${builtCount} contest pages from contests.json`);
}

main();

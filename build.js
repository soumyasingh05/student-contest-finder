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

function truncateText(str = '', maxLen = 155) {
  const clean = String(str).replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const cut = clean.slice(0, maxLen - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 40 ? cut.slice(0, lastSpace) : cut).trim()}…`;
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
  const rawTitle = `${contest.title} (2026–27)`;
  const titleText = rawTitle.length <= 36
    ? `${rawTitle} | Student Contest Finder`
    : rawTitle.length <= 48
      ? `${rawTitle}: Deadline`
      : truncateText(rawTitle, 60);
  const metaDesc = truncateText(contest.metaDescription || contest.intro || '', 155);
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
  const todayStr = new Date().toISOString().slice(0, 10);
  const byCategory = {};
  let totalUpcoming = 0;

  for (const c of contests) {
    const isUpcoming = Boolean(c.deadlineDate && c.deadlineDate >= todayStr);
    const cat = c.category || 'Uncategorized';
    if (!byCategory[cat]) byCategory[cat] = { total: 0, upcoming: 0 };
    byCategory[cat].total += 1;
    if (isUpcoming) {
      byCategory[cat].upcoming += 1;
      totalUpcoming += 1;
    }
  }

  // --- Build category and grade listing pages ---
  const listingCount = buildListingPages(contests, todayStr);

  // --- Build January–March 2027 deadlines roundup ---
  buildRoundupPage(contests, todayStr);

  console.log(`=== Contest Counts (as of ${todayStr}) ===`);
  console.log(`Total: ${contests.length} | Upcoming: ${totalUpcoming}`);
  console.table(byCategory);

  console.log(`Built ${builtCount} contest pages, ${listingCount} category/grade pages, and 1 deadlines roundup page from contests.json`);
}

const CATEGORY_META = {
  'math-contests-canada': {
    heading: 'Math Contests for Canadian Students',
    crumb: 'Math Contests in Canada (2026–27)',
    intro: 'Canadian and international math competitions for students across elementary, middle, and high school, including school-hosted papers and online challenges.',
  },
  'essay-competitions-canada': {
    heading: 'Essay and Writing Competitions for Canadian Students',
    crumb: 'Essay and Writing Competitions in Canada (2026–27)',
    intro: 'Writing, poetry, and essay competitions open to Canadian students, ranging from local and national programs to international prizes.',
  },
  'debate-competitions-canada': {
    heading: 'Debate and Public Speaking Contests for Canadian Students',
    crumb: 'Debate and Public Speaking Contests in Canada (2026–27)',
    intro: 'Debate tournaments, public speaking challenges, and team academic events open to students in Canada.',
  },
  'science-competitions-canada': {
    heading: 'Science, STEM and Computing Contests for Canadian Students',
    crumb: 'Science, STEM and Computing Contests in Canada (2026–27)',
    intro: 'Science fairs, computing and AI olympiads, chemistry exams, and STEM team challenges for Canadian students.',
  },
  'art-contests-canada': {
    heading: 'Art Contests for Canadian Students',
    crumb: 'Art Contests in Canada (2026–27)',
    intro: 'Visual art, photography, poster, and creative media competitions open to young artists in Canada.',
  },
};

const GRADE_META = {
  'grades-1-3-contests-canada': {
    heading: 'Contests for Grades 1–3 in Canada (2026–27)',
    crumb: 'Contests for Grades 1–3 in Canada (2026–27)',
    intro: 'Early-elementary contests across math, science and STEM, art, and writing.',
  },
  'grades-4-6-contests-canada': {
    heading: 'Contests for Grades 4–6 in Canada (2026–27)',
    crumb: 'Contests for Grades 4–6 in Canada (2026–27)',
    intro: 'Grades 4 to 6, the upper elementary years and the start of middle school, are a good time to try a first contest. Options include math papers, writing contests, science challenges, and art competitions, many of them free or low cost.',
  },
  'grades-7-9-contests-canada': {
    heading: 'Contests for Grades 7–9 in Canada (2026–27)',
    crumb: 'Contests for Grades 7–9 in Canada (2026–27)',
    intro: 'Middle and early-high-school contests for Grades 7 to 9 across math, science and computing, writing, debate, and art.',
  },
  'grades-10-12-contests-canada': {
    heading: 'Contests for Grades 10–12 in Canada (2026–27)',
    crumb: 'Contests for Grades 10–12 in Canada (2026–27)',
    intro: 'High school competitions for Grades 10 to 12 offering scholarships, cash prizes, olympiad pathways, and national or international recognition.',
  },
};

function isContestUpcoming(contest, todayStr) {
  if (contest.closed) return false;
  if (!contest.deadlineDate) return false;
  return contest.deadlineDate >= todayStr;
}

function sortForListing(a, b, todayStr) {
  const aUp = isContestUpcoming(a, todayStr) ? 0 : 1;
  const bUp = isContestUpcoming(b, todayStr) ? 0 : 1;
  if (aUp !== bUp) return aUp - bUp;

  if (a.deadlineDate && b.deadlineDate) {
    return a.deadlineDate.localeCompare(b.deadlineDate);
  }
  if (a.deadlineDate) return -1;
  if (b.deadlineDate) return 1;
  return (a.title || '').localeCompare(b.title || '');
}

function renderGradeShortList(contest) {
  const labels = (contest.gradeBuckets || [])
    .map((b) => GRADE_LABELS[b])
    .filter(Boolean)
    .map((lbl) => lbl.replace(/^Grades\s+/, ''));
  return labels.length > 0 ? `Grades ${labels.join(', ')}` : (contest.gradesText || '');
}

function renderListingItemCard(item, isUpcoming) {
  const gradeSummary = renderGradeShortList(item);
  const badge = getPrizeBadge(item.prize);
  const dateAttr = escapeHtml(item.deadlineDate || '');
  const dateLabel = escapeHtml(item.deadlineText || 'Check website');
  const closedAttr = isUpcoming ? '0' : '1';

  return `    <article class="c" data-closed="${closedAttr}">
      <h3><a href="/contest/${escapeHtml(item.slug)}/">${escapeHtml(item.title)}</a></h3>
      <p class="o">${escapeHtml(item.organizer)}</p>
      <p>${escapeHtml(item.intro)}</p>
      <p class="m"><span data-d="${dateAttr}">📅 ${dateLabel}</span> · 📚 ${escapeHtml(gradeSummary)} · 🏅 ${escapeHtml(badge)}</p>
    </article>`;
}

function renderListingPage({ slug, heading, crumb, intro, items, todayStr, faqs = [] }) {
  const canonicalUrl = `${SITE_ORIGIN}/${slug}/`;
  const baseHeading = heading.includes('2026–27') ? heading : `${heading} (2026–27)`;
  const titleText = baseHeading.length <= 38 ? `${baseHeading} | Student Contest Finder`: truncateText(baseHeading, 60);
  const sorted = [...items].sort((a, b) => sortForListing(a, b, todayStr));
  const upcoming = sorted.filter((c) => isContestUpcoming(c, todayStr));
  const other = sorted.filter((c) => !isContestUpcoming(c, todayStr));

  const metaDesc = `${sorted.length} contests for Canadian students (${upcoming.length} open or upcoming), for the 2026–27 season, with deadlines, prizes, and eligibility. Free directory.`;

  const soonItems = upcoming.slice(0, 3).map((c) => `${escapeHtml(c.title)}: ${escapeHtml(c.deadlineText || 'Check website')}`);
  const soonLabel = slug === 'math-contests-canada'
    ? 'Upcoming contests and important dates:'
    : 'Next deadlines:';
  const soonHtml = soonItems.length > 0
    ? `\n  <p class="soon"><strong>${soonLabel}</strong> ${soonItems.join('; ')}.</p>`
    : '';

  const soonHtml = soonItems.length > 0
    ? `\n  <p class="soon"><strong>${soonLabel}</strong> ${soonItems.join('; ')}.</p>`
    : '';

  const categoryVideos = {
    'essay-competitions-canada': {
      id: 'BtSBONLnRqI',
      title: 'How to Write an Award-Winning Essay',
    },
  };

  const video = categoryVideos[slug];
  const heroHtml = video
    ? `<div class="page-hero-row">
    <div class="page-hero-text">
      <h1>${escapeHtml(heading)}</h1>
      <p class="intro">${escapeHtml(intro)}</p>
    </div>
    <div class="yt-embed-wrap yt-embed-side">
      <iframe
        src="https://www.youtube-nocookie.com/embed/${video.id}"
        title="${escapeHtml(video.title)}"
        loading="lazy"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowfullscreen
      ></iframe>
    </div>
  </div>`
    : `<h1>${escapeHtml(heading)}</h1>
  <p class="intro">${escapeHtml(intro)}</p>`;

  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_ORIGIN}/` },
      { '@type': 'ListItem', position: 2, name: crumb, item: canonicalUrl },
    ],
  };

  const itemListJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: sorted.map((c, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      url: `${SITE_ORIGIN}/contest/${c.slug}/`,
      name: c.title,
    })),
  };

  const faqScript = faqs.length > 0
    ? `\n<script type="application/ld+json">\n${JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: faqs.map((f) => ({
          '@type': 'Question',
          name: f.question,
          acceptedAnswer: { '@type': 'Answer', text: f.answer },
        })),
      }, null, 2)}\n</script>`
    : '';

  const upcomingSectionHtml = upcoming.length > 0
    ? `\n  <h2>Open and upcoming contests</h2>\n  <section class="list" id="up">\n${upcoming.map((c) => renderListingItemCard(c, true)).join('\n')}\n  </section>`
    : '';

  const otherSectionHtml = other.length > 0
    ? `\n  <h2>Other and seasonal contests</h2>\n  <section class="list" id="other">\n${other.map((c) => renderListingItemCard(c, false)).join('\n')}\n  </section>`
    : '';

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
${JSON.stringify(breadcrumbJsonLd)}
</script>
<script type="application/ld+json">
${JSON.stringify(itemListJsonLd)}
</script>${faqScript}
</head>
<body>
<nav>
  <div class="nav-inner">
    <a class="nav-logo" href="/"><span class="nav-logo-icon">🏆</span><span class="nav-logo-text">Student Contest Finder</span></a>
  </div>
</nav>
<main>
  <div class="crumbs"><a href="/">Home</a> › ${escapeHtml(crumb)}</div>
  ${heroHtml}${soonHtml}
  <p class="count">${sorted.length} contests listed: ${upcoming.length} open or upcoming, ${other.length} closed or awaiting new dates.</p>${upcomingSectionHtml}${otherSectionHtml}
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
document.querySelectorAll('[data-d]').forEach(function(x){
  var d=x.getAttribute('data-d');
  if(d&&new Date(d+'T23:59:59')<new Date())x.insertAdjacentHTML('beforeend',' <em>(past)</em>');
});
</script>
</body>
</html>
`;
}

function buildListingPages(contests, todayStr) {
  let count = 0;

  for (const [slug, meta] of Object.entries(CATEGORY_META)) {
    const items = contests.filter((c) => c.categorySlug === slug);
    const outDir = path.join(ROOT_DIR, slug);
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(
      path.join(outDir, 'index.html'),
      renderListingPage({ slug, ...meta, items, todayStr }),
      'utf8'
    );
    count += 1;
  }

  const grade46Faqs = [
    {
      question: 'Are there contests that only need a parent to enter?',
      answer: 'Yes. Many writing and art contests accept entries online without a school, but check each listing.',
    },
    {
      question: 'Is it better to start with math or writing?',
      answer: 'Whichever your child enjoys. A contest they like will build confidence faster than one they dread.',
    },
  ];

  for (const [slug, meta] of Object.entries(GRADE_META)) {
    const items = contests.filter((c) => Array.isArray(c.gradeBuckets) && c.gradeBuckets.includes(slug));
    const outDir = path.join(ROOT_DIR, slug);
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(
      path.join(outDir, 'index.html'),
      renderListingPage({
        slug,
        ...meta,
        items,
        todayStr,
        faqs: slug === 'grades-4-6-contests-canada' ? grade46Faqs : [],
      }),
      'utf8'
    );
    count += 1;
  }

  return count;
}

function formatMonthHeading(monthKey) {
  const names = {
    '2027-01': 'January 2027 Deadlines',
    '2027-02': 'February 2027 Deadlines',
    '2027-03': 'March 2027 Deadlines',
  };
  return names[monthKey] || monthKey;
}

function renderDeadlinesRoundupPage(contests, todayStr) {
  const slug = 'deadlines-january-march-2027';
  const canonicalUrl = `${SITE_ORIGIN}/${slug}/`;
  const heading = 'Canadian Student Contest Deadlines: January–March 2027';
  const titleText = 'Canada Student Contest Deadlines: Jan–Mar 2027';

  const inWindow = contests
    .filter((c) => {
      if (!c || !c.deadlineDate) return false;
      return c.deadlineDate >= '2027-01-01' && c.deadlineDate <= '2027-03-31';
    })
    .sort((a, b) => a.deadlineDate.localeCompare(b.deadlineDate) || (a.title || '').localeCompare(b.title || ''));

  const byMonth = {
    '2027-01': [],
    '2027-02': [],
    '2027-03': [],
  };

  for (const c of inWindow) {
    const key = c.deadlineDate.slice(0, 7);
    if (byMonth[key]) byMonth[key].push(c);
  }

  const metaDesc = `Track ${inWindow.length} Canadian K–12 student contests with deadlines between January and March 2027 across Math, Science, Essay, Debate, and Art.`;

  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_ORIGIN}/` },
      { '@type': 'ListItem', position: 2, name: 'January–March 2027 Deadlines', item: canonicalUrl },
    ],
  };

  const itemListJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: inWindow.map((c, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      url: `${SITE_ORIGIN}/contest/${c.slug}/`,
      name: c.title,
    })),
  };

  const sectionsHtml = Object.entries(byMonth)
    .filter(([, items]) => items.length > 0)
    .map(([monthKey, items]) => {
      const cards = items
        .map((c) => renderListingItemCard(c, isContestUpcoming(c, todayStr)))
        .join('\n');
      return `\n  <h2>${formatMonthHeading(monthKey)} (${items.length})</h2>\n  <section class="list">\n${cards}\n  </section>`;
    })
    .join('\n');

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
${JSON.stringify(breadcrumbJsonLd)}
</script>
<script type="application/ld+json">
${JSON.stringify(itemListJsonLd)}
</script>
</head>
<body>
<nav>
  <div class="nav-inner">
    <a class="nav-logo" href="/"><span class="nav-logo-icon">🏆</span><span class="nav-logo-text">Student Contest Finder</span></a>
  </div>
</nav>
<main>
  <div class="crumbs"><a href="/">Home</a> › January–March 2027 Deadlines</div>
  <h1>${escapeHtml(heading)}</h1>
  <p class="intro">Plan ahead with this month-by-month calendar of Canadian K–12 competitions closing between January 1 and March 31, 2027. Always confirm exact registration cutoffs and rules on the official organizer site.</p>
  <p class="count">${inWindow.length} contests with deadlines between January and March 2027.</p>${sectionsHtml}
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
document.querySelectorAll('[data-d]').forEach(function(x){
  var d=x.getAttribute('data-d');
  if(d&&new Date(d+'T23:59:59')<new Date())x.insertAdjacentHTML('beforeend',' <em>(past)</em>');
});
</script>
</body>
</html>
`;
}

function buildRoundupPage(contests, todayStr) {
  const outDir = path.join(ROOT_DIR, 'deadlines-january-march-2027');
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(
    path.join(outDir, 'index.html'),
    renderDeadlinesRoundupPage(contests, todayStr),
    'utf8'
  );
}

main();

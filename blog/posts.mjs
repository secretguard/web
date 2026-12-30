/* ═══════════════════════════════════════════════════════════════
   blog/posts.mjs — the single source of truth for the post list.

   This file is NOT loaded by the browser. The blog index ships its
   cards as static HTML so the section is fully legible to crawlers
   with JavaScript off, which is a stated product constraint. This
   array is the input to `npm run build:blog`, which regenerates that
   static card markup in blog/index.html between the AUTO-GENERATED
   markers.

   TO ADD A POST
   1. Create blog/<slug>.html from any existing post as a template.
   2. Prepend an entry to the array below (newest / most prominent
      first — the array order is the page order).
   3. Run `npm run build:blog`.
   4. Add the URL to sitemap.xml.

   `description` is copied verbatim from the post's markdown
   frontmatter — the listing does not paraphrase post content.
═══════════════════════════════════════════════════════════════ */

export const POSTS = [
  {
    slug: "api-returns-200-bug-fixed",
    title: "The API Still Returns 200. Is the Bug Fixed?",
    description:
      "Why a 200 response does not mean an API access-control bug is still there, and a five-step re-test you can run on any fix.",
    date: "2026-12-30",
    readingMinutes: 2,
  },
  {
    slug: "developer-qa-to-appsec",
    title: "From Developer or QA Tester to Application Security",
    description:
      "What developers and QA testers already bring to application security, what is missing, and five steps to close the gap, starting inside your current job.",
    date: "2026-12-30",
    readingMinutes: 4,
  },
  {
    slug: "cybersecurity-mentor-cost",
    title: "What a Cybersecurity Mentor Costs, and How to Judge One",
    description:
      "What cybersecurity mentors charge for single calls and monthly mentoring, with sources, when not to pay, and eight questions to ask first.",
    date: "2026-12-30",
    readingMinutes: 4,
  },
  {
    slug: "how-to-pass-cpent",
    title:
      "How to Pass CPENT: The Drills, the 24-Hour Plan, and the Report Habit That Gets You the Cert",
    description:
      "A drill-focused guide to passing the EC-Council CPENT exam: range-by-range practice with real tools, a 24-hour time plan, and the report habit that converts skill into a score.",
    date: "2026-09-10",
    readingMinutes: 10,
  },
  {
    slug: "zero-background-beginner",
    title: "Zero IT Background, Want Into Cybersecurity? The Real First 90 Days",
    description:
      "A concrete, mostly free roadmap for absolute beginners, students or career-changers from unrelated fields, moving into cybersecurity from genuinely zero technical background.",
    date: "2026-08-30",
    readingMinutes: 4,
  },
  {
    slug: "it-to-cybersecurity",
    title: "From IT Support to Cybersecurity: A Concrete Starting Plan",
    description:
      "A practical, mostly free roadmap for moving from IT support, helpdesk, or development into cybersecurity, including exactly where to start and how to build a lab habit that actually sticks.",
    date: "2026-08-30",
    readingMinutes: 4,
  },
  {
    slug: "soc-grc-to-offensive",
    title: "Moving From SOC or GRC Into Offensive Security: A Practical Roadmap",
    description:
      "A concrete, mostly free roadmap for SOC analysts and GRC professionals moving into penetration testing or red team work, including what actually transfers and what to build from scratch.",
    date: "2026-08-30",
    readingMinutes: 4,
  },
  {
    slug: "certified-not-capable",
    title:
      "You're Certified. You Still Can't Work a Live Target. Here's the Fix.",
    description:
      "A practical, free method for closing the gap between passing a certification exam and actually working an unfamiliar target: where to practice, how to structure it, and how to know it's working.",
    date: "2026-08-30",
    readingMinutes: 4,
  },
];

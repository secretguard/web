# sarathg.me

Source of [sarathg.me](https://sarathg.me/?utm_source=github&utm_medium=referral&utm_campaign=readme-web), the site of Sarath G, application security consultant and trainer. It holds free cybersecurity guides and labs that anyone can use without signing up.

## Popular guides

- [Start here: a cybersecurity roadmap for beginners](https://sarathg.me/start.html?utm_source=github&utm_medium=referral&utm_campaign=readme-web)
- [Build a SOC lab with Wazuh](https://sarathg.me/wazuh.html?utm_source=github&utm_medium=referral&utm_campaign=readme-web)
- [OSINT guide](https://sarathg.me/osint.html?utm_source=github&utm_medium=referral&utm_campaign=readme-web) and [60+ OSINT tools](https://sarathg.me/osint-tools.html?utm_source=github&utm_medium=referral&utm_campaign=readme-web)
- [How to pass CPENT](https://sarathg.me/blog/how-to-pass-cpent.html?utm_source=github&utm_medium=referral&utm_campaign=readme-web)
- [From developer or QA to application security](https://sarathg.me/blog/developer-qa-to-appsec.html?utm_source=github&utm_medium=referral&utm_campaign=readme-web)
- [All the labs](https://labs.sarathg.me/?utm_source=github&utm_medium=referral&utm_campaign=readme-web)

Want advice on your own path? [Book a free 15-minute call](https://meet.sarathg.me/?type=scoping&focus=1&utm_source=github&utm_medium=referral&utm_campaign=readme-web).

## How it works

Static HTML, published with GitHub Pages. **A merge to `main` goes live**, so preview first.

| Path | What it is |
|---|---|
| `index.html`, `start.html` and the other top-level pages | One file per page |
| `blog/`, `services/`, `locations/`, `programme/`, `forensics-lab/` | Sections of the site |
| `navbar.js`, `footer.js`, `cta-coaching.js` | Shared parts loaded by the pages |
| `src/tailwind.css` | Source for `assets/tailwind.css` |
| `sitemap.xml`, `llms.txt`, `robots.txt` | Files for search engines and AI assistants |

```bash
npm install
npm run build:css     # after changing Tailwind classes
npm run build:blog    # after adding or editing a blog post
npm run check:blog    # confirms the blog index is up to date
python3 -m http.server 8000   # preview at http://localhost:8000
```

Found a mistake in a guide? [Open an issue](https://github.com/secretguard/web/issues).

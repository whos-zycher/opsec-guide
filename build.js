const fs = require("fs");
const { execSync } = require("child_process");
const { marked } = require("marked");

const CONFIG = {
	site: process.env.SITE_URL || "https://whos-zycher.github.io/opsec-guide/",
	name: "OPSEC Guide",
	author: "Zycher",
	title: "OPSEC Guide: Anonymity, Privacy and Security",
	description:
		"Practical OPSEC guide: threat modeling, stylometry, anonymous payments, secure OS and mobile setup, encrypted storage, plausible deniability and more.",
	ogTitle: "OPSEC Guide: Anonymity, Privacy and Security. No Bullshit.",
	ogDescription:
		"Threat modeling, stylometry, anonymous payments, secure OS, encrypted storage and plausible deniability. Straight to the point.",
	minWords: 120,
};

const SITE = CONFIG.site.replace(/\/?$/, "/");
const OPTS = {
	...marked.getDefaults(),
	gfm: true,
	breaks: true,
	mangle: false,
};

const plain = (s) =>
	s
		.replace(/<[^>]*>/g, "")
		.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
		.replace(/[*`~]/g, "")
		.replace(/\s+/g, " ")
		.trim();
const esc = (s) =>
	s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const cut = (s, n) => {
	if (s.length <= n) return s;
	const i = s.lastIndexOf(" ", n - 1);
	return s.slice(0, i > 40 ? i : n - 1).replace(/[,;:.\s]+$/, "") + "…";
};
const slugify = (s) =>
	cut(
		plain(s)
			.toLowerCase()
			.normalize("NFKD")
			.replace(/[\u0300-\u036f]/g, "")
			.replace(/['’]/g, "")
			.replace(/[^a-z0-9]+/g, "-")
			.replace(/^-+|-+$/g, ""),
		50,
	).replace(/[…-]+$/, "");
const slugSource = (t) => {
	const s = t.replace(/\s*High-Tier$/i, "");
	const head = s.split(":")[0].trim();
	return head.length >= 8 ? head : s;
};
const words = (html) =>
	html
		.replace(/<[^>]+>/g, " ")
		.split(/\s+/)
		.filter(Boolean).length;
const idsOf = (html) =>
	new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
const post = (html) =>
	html.replace(
		/<a href="(https?:\/\/[^"]+)"/g,
		'<a target="_blank" rel="noopener noreferrer" href="$1"',
	);

let modified;
try {
	modified = execSync("git log -1 --format=%cI -- guide.md", {
		stdio: ["ignore", "pipe", "ignore"],
	})
		.toString()
		.trim();
} catch (_) {}
modified = modified || new Date().toISOString();

const template = fs.readFileSync("index.html", "utf8");
const md = fs.readFileSync("guide.md", "utf8");
const tokens = marked.lexer(md, OPTS);

let rootBody = post(marked.parse(md, OPTS)).replace(
	/<h1[^>]*>\s*Table of Contents\s*<\/h1>\s*<div class="table">[\s\S]*?<\/div>\s*/i,
	"",
);
if (/table of contents/i.test(rootBody))
	console.warn(
		"Warning: 'Table of Contents' block is still in the output, check the regex in build.js",
	);

const raw = [];
for (const t of tokens) {
	if (t.type === "heading" && t.depth === 1)
		raw.push({ heading: t, tokens: [t] });
	else if (raw.length) raw[raw.length - 1].tokens.push(t);
}

const used = new Set();
const sections = [];
let skipped = 0;
for (const s of raw) {
	const title = plain(s.heading.text).replace(/^\d+[.)]\s*/, "");
	if (/^table of contents$/i.test(title)) continue;
	s.tokens.links = tokens.links;
	const body = post(marked.parser(s.tokens, OPTS));
	if (words(body) < CONFIG.minWords) {
		skipped++;
		continue;
	}
	let slug = slugify(slugSource(title)) || "section";
	while (used.has(slug)) slug += "-2";
	used.add(slug);
	const p = s.tokens.find((t) => t.type === "paragraph");
	sections.push({
		title,
		slug,
		body,
		ids: idsOf(body),
		desc: p ? cut(plain(p.text), 155) : CONFIG.description,
	});
}
const owner = new Map();
for (const s of sections)
	for (const id of s.ids) if (!owner.has(id)) owner.set(id, s.slug);

function jsonLd({ title, desc, url, sub }) {
	const graph = [
		{
			"@type": "WebSite",
			"@id": SITE + "#site",
			url: SITE,
			name: CONFIG.name,
			inLanguage: "en",
		},
		{
			"@type": "Article",
			headline: title,
			description: desc,
			url,
			mainEntityOfPage: url,
			image: SITE + "og-image.png",
			inLanguage: "en",
			author: { "@type": "Person", name: CONFIG.author },
			dateModified: modified,
			isPartOf: { "@id": SITE + "#site" },
		},
	];
	if (sub) {
		graph.push({
			"@type": "BreadcrumbList",
			itemListElement: [
				{
					"@type": "ListItem",
					position: 1,
					name: CONFIG.name,
					item: SITE,
				},
				{ "@type": "ListItem", position: 2, name: sub, item: url },
			],
		});
	}
	return JSON.stringify({
		"@context": "https://schema.org",
		"@graph": graph,
	}).replace(/</g, "\\u003c");
}

function render({ title, desc, ogTitle, ogDesc, url, type, body, sub }) {
	let out = template
		.replaceAll("{{TITLE}}", () => esc(title))
		.replaceAll("{{DESC}}", () => esc(desc))
		.replaceAll("{{OG_TITLE}}", () => esc(ogTitle))
		.replaceAll("{{OG_DESC}}", () => esc(ogDesc))
		.replaceAll("{{URL}}", () => url)
		.replaceAll("{{SITE}}", () => SITE)
		.replaceAll("{{OG_TYPE}}", () => type)
		.replaceAll("{{MODIFIED}}", () => modified)
		.replaceAll("{{STATIC}}", () => (sub ? "1" : "0"))
		.replaceAll("{{JSONLD}}", () =>
			jsonLd({ title: sub || CONFIG.name, desc, url, sub }),
		);
	if (sub) {
		out = out
			.replace(
				/(href|src)="(styles\.css|main\.js|section-search\.js)"/g,
				'$1="../$2"',
			)
			.replace('href="#top"', 'href="../"');
	}
	return out.replace(
		/<!-- content:start -->[\s\S]*?<!-- content:end -->/,
		() => `<!-- content:start -->\n${body}\n<!-- content:end -->`,
	);
}

function sectionBody(s, i) {
	let html = s.body
		.replace(/href="#([^"]+)"/g, (m, id) =>
			s.ids.has(id)
				? m
				: `href="../${owner.has(id) ? owner.get(id) + "/" : ""}#${id}"`,
		)
		.replace(/(<img[^>]*\ssrc=")(?!https?:|\/|data:)([^"]+)"/g, '$1../$2"');
	const prev = sections[i - 1];
	const next = sections[i + 1];
	html += `\n<nav class="page-nav" aria-label="Guide pages">`;
	html += prev
		? `<a class="prev" href="../${prev.slug}/"><small>Previous</small>${esc(prev.title)}</a>`
		: "<span></span>";
	html += next
		? `<a class="next" href="../${next.slug}/"><small>Next</small>${esc(next.title)}</a>`
		: "<span></span>";
	html += `<a class="full" href="../">Read the full guide</a></nav>`;
	return html;
}

fs.rmSync("dist", { recursive: true, force: true });
fs.mkdirSync("dist");

const EXCLUDE = new Set([
	".git",
	".github",
	".gitignore",
	"node_modules",
	"dist",
	"build.js",
	"package.json",
	"package-lock.json",
	"index.html",
	"README.md",
]);
for (const name of fs.readdirSync("."))
	if (!EXCLUDE.has(name))
		fs.cpSync(name, `dist/${name}`, { recursive: true });

fs.writeFileSync(
	"dist/index.html",
	render({
		title: CONFIG.title,
		desc: CONFIG.description,
		ogTitle: CONFIG.ogTitle,
		ogDesc: CONFIG.ogDescription,
		url: SITE,
		type: "website",
		body: rootBody,
	}),
);

sections.forEach((s, i) => {
	const url = `${SITE}${s.slug}/`;
	const title = `${s.title} | ${CONFIG.name}`;
	fs.mkdirSync(`dist/${s.slug}`);
	fs.writeFileSync(
		`dist/${s.slug}/index.html`,
		render({
			title,
			desc: s.desc,
			ogTitle: title,
			ogDesc: s.desc,
			url,
			type: "article",
			body: sectionBody(s, i),
			sub: s.title,
		}),
	);
});

const day = modified.slice(0, 10);
const urls = [
	SITE,
	`${SITE}ceo-of-opsec/`,
	...sections.map((s) => `${SITE}${s.slug}/`),
];
fs.writeFileSync(
	"dist/sitemap.xml",
	`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
		urls
			.map((u) => `\t<url><loc>${u}</loc><lastmod>${day}</lastmod></url>`)
			.join("\n") +
		`\n</urlset>\n`,
);
fs.writeFileSync(
	"dist/robots.txt",
	`User-agent: *\nAllow: /\n\nSitemap: ${SITE}sitemap.xml\n`,
);

console.log(
	`dist/ ready: main page + ${sections.length} section pages (${skipped} too short, left out)`,
);

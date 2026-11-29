document.addEventListener("DOMContentLoaded", () => {
	const isStaticPage = document.body.dataset.static === "1";

	class ThemeManager {
		constructor(toggleSelector) {
			this.toggleElement = document.querySelector(toggleSelector);
			this.userTheme = localStorage.getItem("theme");
			this.systemDark = window.matchMedia(
				"(prefers-color-scheme: dark)",
			).matches;
			this.init();
		}

		init() {
			this.applyTheme(
				this.userTheme || (this.systemDark ? "dark" : "light"),
			);
			this.toggleElement?.addEventListener("change", () => {
				this.applyTheme(this.toggleElement.checked ? "dark" : "light");
			});
		}

		applyTheme(theme) {
			document.documentElement.setAttribute("data-theme", theme);
			localStorage.setItem("theme", theme);
			if (this.toggleElement)
				this.toggleElement.checked = theme === "dark";
		}
	}

	class FontLoader {
		static load() {
			const fonts = [
				{
					href: "https://cdn.jsdelivr.net/npm/inter-ui@4.1.0/inter.min.css",
					rel: "stylesheet",
				},
				{
					href: "https://cdn.jsdelivr.net/npm/@fontsource/merriweather-sans@5.2.5/index.min.css",
					rel: "stylesheet",
				},
				{
					href: "https://cdn.jsdelivr.net/npm/@fontsource/opendyslexic@5.2.5/index.min.css",
					rel: "stylesheet",
				},
			];
			fonts.forEach((font) => {
				const link = document.createElement("link");
				link.rel = font.rel;
				link.href = font.href;
				document.head.appendChild(link);
			});
		}
	}

	class ScrollManager {
		static save() {
			localStorage.setItem("scrollPosition", window.scrollY);
		}
		static restore() {
			const pos = localStorage.getItem("scrollPosition");
			if (pos)
				window.scrollTo({
					top: parseInt(pos, 10),
					behavior: "instant",
				});
		}
	}

	const XMR_FINDER = /(?<![0-9A-Za-z])[48][0-9A-Za-z]{94,105}(?![0-9A-Za-z])/;

	function markCopyable() {
		const content = document.getElementById("content");
		if (!content) return;
		const walker = document.createTreeWalker(
			content,
			NodeFilter.SHOW_TEXT,
			{
				acceptNode: (n) =>
					n.parentElement.closest(".copyable, a, script, style")
						? NodeFilter.FILTER_REJECT
						: NodeFilter.FILTER_ACCEPT,
			},
		);
		const textNodes = [];
		while (walker.nextNode()) textNodes.push(walker.currentNode);
		textNodes.forEach((start) => {
			let node = start;
			let m;
			while ((m = node.nodeValue.match(XMR_FINDER))) {
				const span = document.createElement("span");
				span.className = "copyable";
				span.title = "Click to copy";
				span.textContent = m[0];
				const after = node.splitText(m.index);
				after.nodeValue = after.nodeValue.slice(m[0].length);
				node.parentNode.insertBefore(span, after);
				node = after;
			}
		});
	}

	document.getElementById("content").addEventListener("click", async (e) => {
		const el = e.target.closest(".copyable");
		if (!el) return;
		const text = el.textContent.replace(/\s+/g, "");
		try {
			await navigator.clipboard.writeText(text);
		} catch (_) {
			const range = document.createRange();
			range.selectNodeContents(el);
			const sel = window.getSelection();
			sel.removeAllRanges();
			sel.addRange(range);
			document.execCommand("copy");
			sel.removeAllRanges();
		}
		el.classList.add("copied");
		setTimeout(() => el.classList.remove("copied"), 1500);
	});

	let sectionScrollHandler;

	function updateSectionNav() {
		markCopyable();
		const nav = document.getElementById("sectionNav");
		const headings = [
			...document.querySelectorAll("#content h1, #content h2"),
		].filter((heading) => heading.id);
		nav.replaceChildren();
		const search = document.getElementById("sectionSearch");
		const empty = document.getElementById("sectionEmpty");
		const links = headings.map((heading) => {
			const link = document.createElement("a");
			link.href = `#${heading.id}`;
			const clone = heading.cloneNode(true);
			clone.querySelectorAll(".tag-high").forEach((el) => el.remove());
			link.textContent = clone.textContent.trim();
			if (heading.tagName === "H2") link.classList.add("section-nav-sub");
			nav.appendChild(link);
			return link;
		});
		const filterSections = () => {
			const query = search.value.trim().toLocaleLowerCase();
			let visible = 0;
			links.forEach((link) => {
				link.hidden = !matchesSection(link.textContent, query);
				if (!link.hidden) visible++;
			});
			empty.hidden = visible !== 0;
		};
		search.oninput = filterSections;
		filterSections();
		if (sectionScrollHandler)
			window.removeEventListener("scroll", sectionScrollHandler);
		sectionScrollHandler = () => {
			const scrollable =
				document.documentElement.scrollHeight - window.innerHeight;
			document.getElementById("readingProgress").style.width =
				scrollable > 0
					? Math.min(
							100,
							Math.max(0, (window.scrollY / scrollable) * 100),
						) + "%"
					: "0%";
			let current = 0;
			headings.forEach((heading, index) => {
				if (heading.getBoundingClientRect().top <= 120) current = index;
			});
			links.forEach((link, index) => {
				if (index === current)
					link.setAttribute("aria-current", "location");
				else link.removeAttribute("aria-current");
			});
		};
		window.addEventListener("scroll", sectionScrollHandler, {
			passive: true,
		});
		sectionScrollHandler();
	}

	class MarkdownLoader {
		constructor(contentSelector) {
			this.contentEl = document.querySelector(contentSelector);
			this.cacheKey = "guideCache";
			this.cacheTTL = 24 * 60 * 60 * 1000;
			this.hasRestoredPosition = false;
			this.configureMarked();
			this.load();
		}

		configureMarked() {
			marked.use({
				gfm: true,
				breaks: true,
			});
		}

		removeDuplicateContents() {
			const heading = [...this.contentEl.querySelectorAll("h1")].find(
				(item) =>
					item.textContent.trim().toLowerCase() ===
					"table of contents",
			);
			if (!heading) return;
			const table = heading.nextElementSibling;
			if (table?.classList.contains("table")) table.remove();
			heading.remove();
		}

		restorePositionOnce() {
			if (this.hasRestoredPosition) return;
			this.hasRestoredPosition = true;
			let id = window.location.hash.slice(1);
			try {
				id = decodeURIComponent(id);
			} catch (_) {}
			const target = id && document.getElementById(id);
			if (target) target.scrollIntoView({ behavior: "instant" });
			else if (!id) ScrollManager.restore();
		}

		fixLinks() {
			document.querySelectorAll("p a").forEach((link) => {
				if (link.getAttribute("href")?.startsWith("#")) return;
				link.setAttribute("target", "_blank");
				link.setAttribute("rel", "noopener noreferrer");
			});
		}

		async fetchAndUpdateCache() {
			try {
				const response = await fetch("guide.md");
				if (!response.ok)
					throw new Error(`HTTP error: ${response.status}`);
				const markdown = await response.text();
				localStorage.setItem(
					this.cacheKey,
					JSON.stringify({
						content: markdown,
						timestamp: Date.now(),
					}),
				);
				this.contentEl.innerHTML = marked.parse(markdown);
				this.removeDuplicateContents();
				this.fixLinks();
				updateSectionNav();
				this.restorePositionOnce();
			} catch (err) {
				console.error("Fetch error:", err);
				const cache = localStorage.getItem(this.cacheKey);
				if (cache) {
					const { content } = JSON.parse(cache);
					this.contentEl.innerHTML = marked.parse(content);
					this.removeDuplicateContents();
					this.fixLinks();
					updateSectionNav();
					this.restorePositionOnce();
				}
			}
		}

		async load() {
			try {
				const cache = localStorage.getItem(this.cacheKey);
				if (cache) {
					const parsed = JSON.parse(cache);
					if (Date.now() - parsed.timestamp < this.cacheTTL) {
						this.contentEl.innerHTML = marked.parse(parsed.content);
						this.removeDuplicateContents();
						this.fixLinks();
						updateSectionNav();
						this.restorePositionOnce();
						this.fetchAndUpdateCache();
						return;
					}
				}
				await this.fetchAndUpdateCache();
			} catch (err) {
				console.error("Markdown load error:", err);
				this.contentEl.innerHTML =
					"<p>Error loading content. Please try again.</p>";
			}
		}
	}

	class ChangelogLoader {
		static async load() {
			const container = document.getElementById("changelogContainer");
			if (!container) return;
			try {
				const res = await fetch(
					new URL(
						"changelog.md",
						document.querySelector('script[src$="main.js"]').src,
					),
				);
				if (!res.ok) throw new Error(`HTTP error: ${res.status}`);
				const markdown = await res.text();
				container.innerHTML = marked.parse(markdown);
			} catch (err) {
				console.error("Changelog error:", err);
				container.innerHTML =
					"<p>Error loading changelog. Please try again.</p>";
			}
		}
	}

	const CONTENT_WIDTHS = {
		narrow: "36rem",
		medium: "44rem",
		wide: "65rem",
		full: "100%",
	};
	const LINE_HEIGHTS = {
		tight: 1.3,
		normal: 1.7,
		relaxed: 1.8,
		loose: 2.0,
	};

	class AccessibilityManager {
		static load() {
			const lineHeight = localStorage.getItem("lineHeight");
			if (lineHeight) {
				document.getElementById("lineHeightSelector").value =
					lineHeight;
				document.body.style.lineHeight =
					LINE_HEIGHTS[lineHeight] ?? LINE_HEIGHTS.normal;
			}
			const contentWidth = localStorage.getItem("contentWidth");
			if (contentWidth) {
				document.getElementById("contentWidth").value = contentWidth;
				const prose = document.querySelector(".prose");
				if (prose)
					prose.style.maxWidth =
						CONTENT_WIDTHS[contentWidth] ?? CONTENT_WIDTHS.medium;
			}
			const contrast = localStorage.getItem("highContrast");
			if (contrast) {
				const high = contrast === "true";
				document.getElementById("highContrastMode").checked = high;
				document.documentElement.setAttribute(
					"data-contrast",
					high ? "high" : "normal",
				);
			}
			const motion = localStorage.getItem("reducedMotion");
			if (motion) {
				const reduced = motion === "true";
				document.getElementById("reducedMotion").checked = reduced;
				document.documentElement.setAttribute(
					"data-motion",
					reduced ? "reduced" : "normal",
				);
			}
		}
	}

	class ModalManager {
		constructor() {
			this.init();
		}

		init() {
			this.createInfoModal();
			this.setupShortcuts();
		}

		createInfoModal() {
			const infoBtn = document.createElement("button");
			infoBtn.className = "info-btn";
			infoBtn.setAttribute("aria-label", "Information and shortcuts");
			infoBtn.innerHTML = `<span>Reading settings</span><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
		  <circle cx="12" cy="12" r="10"></circle>
		  <line x1="12" y1="16" x2="12" y2="12"></line>
		  <line x1="12" y1="8" x2="12.01" y2="8"></line>
		</svg>`;

			const modal = document.createElement("div");
			modal.className = "info-modal";
			modal.id = "infoModal";
			modal.setAttribute("role", "dialog");
			modal.setAttribute("aria-modal", "true");
			modal.setAttribute("aria-labelledby", "modalTitle");
			modal.style.display = "none";

			const modalContent = document.createElement("div");
			modalContent.className = "info-modal-content";

			const closeBtn = document.createElement("button");
			closeBtn.className = "close-btn";
			closeBtn.innerHTML = "&times;";
			closeBtn.setAttribute("aria-label", "Close");

			const modalHeader = document.createElement("div");
			modalHeader.className = "info-modal-header";
			const modalTitle = document.createElement("h2");
			modalTitle.id = "modalTitle";
			modalTitle.textContent = "Reading settings";
			const modalIntro = document.createElement("p");
			modalIntro.textContent = "Make the guide comfortable for you.";
			modalHeader.appendChild(modalIntro);
			modalHeader.prepend(modalTitle);

			const tabContainer = document.createElement("div");
			tabContainer.className = "tab-container";
			const tabs = [
				{
					id: "accessibility",
					label: "Reading",
					active: true,
				},
				{
					id: "shortcuts",
					label: "Shortcuts",
				},
				{
					id: "changelog",
					label: "Changelog",
				},
			];
			tabs.forEach((tab) => {
				const btn = document.createElement("button");
				btn.className = "tab-btn" + (tab.active ? " active" : "");
				btn.textContent = tab.label;
				btn.setAttribute("data-tab", tab.id);
				tabContainer.appendChild(btn);
			});

			const tabContent = document.createElement("div");
			tabContent.className = "tab-content";
			const tabsContent = {
				shortcuts: `
			<h3>Keyboard Shortcuts</h3>
			<table class="shortcuts-table">
			  <tr><td><kbd>?</kbd></td><td>Show help</td></tr>
			  <tr><td><kbd>T</kbd></td><td>Toggle theme</td></tr>
			  <tr><td><kbd>Esc</kbd></td><td>Close dialog</td></tr>
			</table>
		  `,
				accessibility: `
			<h3>Your reading space</h3>
			<p>Adjust the page to suit the way you read. Your choices are saved on this device.</p>
			<div class="accessibility-settings">
			  <div class="setting-group">
				<label for="lineHeightSelector">Line Height:</label>
				<select id="lineHeightSelector">
				  <option value="tight">Tight (1.3)</option>
				  <option value="normal" selected>Normal (1.7)</option>
				  <option value="relaxed">Relaxed (1.8)</option>
				  <option value="loose">Loose (2.0)</option>
				</select>
			  </div>
			  <div class="setting-group">
				<label for="contentWidth">Content Width:</label>
				<select id="contentWidth">
				  <option value="narrow">Narrow</option>
				  <option value="medium" selected>Medium</option>
				  <option value="wide">Wide</option>
				  <option value="full">Full Width</option>
				</select>
			  </div>
			  <div class="setting-group">
				<label for="highContrastMode">High Contrast:</label>
				<input type="checkbox" id="highContrastMode">
			  </div>
			  <div class="setting-group">
				<label for="reducedMotion">Reduced Motion:</label>
				<input type="checkbox" id="reducedMotion">
			  </div>
			</div>
		  `,
				changelog: `<div id="changelogContainer"><p>Loading changelog...</p></div>`,
			};

			Object.entries(tabsContent).forEach(([id, html]) => {
				const pane = document.createElement("div");
				pane.className =
					"tab-pane" + (id === "accessibility" ? " active" : "");
				pane.id = id;
				pane.innerHTML = html;
				tabContent.appendChild(pane);
			});

			modalContent.append(
				closeBtn,
				modalHeader,
				tabContainer,
				tabContent,
			);
			modal.appendChild(modalContent);

			this.openModal = () => {
				if (modal.style.display !== "none") return;
				modal.style.display = "flex";
				this.disableScroll();
				closeBtn.focus();
			};
			this.closeModal = () => {
				if (modal.style.display === "none") return;
				modal.style.display = "none";
				this.enableScroll();
				infoBtn.focus();
			};
			infoBtn.addEventListener("click", this.openModal);
			closeBtn.addEventListener("click", this.closeModal);
			window.addEventListener("click", (e) => {
				if (e.target === modal) this.closeModal();
			});
			tabContainer.addEventListener("click", (e) => {
				if (e.target.classList.contains("tab-btn")) {
					tabContainer
						.querySelectorAll(".tab-btn")
						.forEach((btn) => btn.classList.remove("active"));
					e.target.classList.add("active");
					tabContent
						.querySelectorAll(".tab-pane")
						.forEach((pane) => pane.classList.remove("active"));
					const target = document.getElementById(
						e.target.getAttribute("data-tab"),
					);
					target.classList.add("active");
					if (e.target.getAttribute("data-tab") === "changelog") {
						ChangelogLoader.load();
					}
				}
			});

			const headerContent = document.querySelector(".header-content");
			headerContent?.appendChild(infoBtn);
			document.body.appendChild(modal);
			AccessibilityManager.load();

			document
				.getElementById("lineHeightSelector")
				?.addEventListener("change", (e) => {
					const val = e.target.value;
					localStorage.setItem("lineHeight", val);
					document.body.style.lineHeight =
						LINE_HEIGHTS[val] ?? LINE_HEIGHTS.normal;
				});
			document
				.getElementById("contentWidth")
				?.addEventListener("change", (e) => {
					const val = e.target.value;
					localStorage.setItem("contentWidth", val);
					const prose = document.querySelector(".prose");
					if (prose)
						prose.style.maxWidth =
							CONTENT_WIDTHS[val] ?? CONTENT_WIDTHS.medium;
				});
			document
				.getElementById("highContrastMode")
				?.addEventListener("change", (e) => {
					const high = e.target.checked;
					localStorage.setItem("highContrast", high);
					document.documentElement.setAttribute(
						"data-contrast",
						high ? "high" : "normal",
					);
				});
			document
				.getElementById("reducedMotion")
				?.addEventListener("change", (e) => {
					const reduced = e.target.checked;
					localStorage.setItem("reducedMotion", reduced);
					document.documentElement.setAttribute(
						"data-motion",
						reduced ? "reduced" : "normal",
					);
				});
		}

		setupShortcuts() {
			document.addEventListener("keydown", (e) => {
				if (!e.ctrlKey && !e.altKey) {
					if (
						e.key === "?" &&
						!["INPUT", "TEXTAREA", "SELECT"].includes(
							document.activeElement.tagName,
						)
					) {
						e.preventDefault();
						const modal = document.getElementById("infoModal");
						if (modal.style.display === "none") this.openModal();
						else this.closeModal();
						return;
					}
					if (e.key === "Escape") {
						const modal = document.getElementById("infoModal");
						if (modal && modal.style.display !== "none") {
							this.closeModal();
						}
						return;
					}
					if (
						e.key.toLowerCase() === "t" &&
						!["INPUT", "TEXTAREA", "SELECT"].includes(
							document.activeElement.tagName,
						)
					) {
						e.preventDefault();
						const themeToggle =
							document.querySelector("#themeToggle");
						if (themeToggle) {
							themeToggle.checked = !themeToggle.checked;
							themeToggle.dispatchEvent(new Event("change"));
						}
					}
				}
			});
		}

		disableScroll() {
			document.documentElement.style.overflow = "hidden";
		}

		enableScroll() {
			document.documentElement.style.overflow = "";
		}
	}

	class MobileEnhancer {
		static fixViewport() {
			const setVH = () => {
				const vh = window.innerHeight * 0.01;
				document.documentElement.style.setProperty("--vh", `${vh}px`);
			};
			setVH();
			window.addEventListener("resize", setVH);
		}

		static detectTouch() {
			if ("ontouchstart" in window || navigator.maxTouchPoints > 0) {
				document.documentElement.classList.add("touch-device");
			}
		}

		static enhanceCodeBlocks() {
			const enhance = () => {
				document.querySelectorAll("pre").forEach((pre) => {
					pre.classList.toggle("scroll-left", pre.scrollLeft > 0);
					pre.classList.toggle(
						"scroll-right",
						pre.scrollLeft + pre.clientWidth < pre.scrollWidth,
					);
				});
				document
					.querySelectorAll("pre")
					.forEach((pre) => pre.dispatchEvent(new Event("scroll")));
			};
			enhance();
			document.addEventListener("DOMContentLoaded", enhance);
			const contentEl = document.querySelector("#content");
			if (contentEl) {
				const observer = new MutationObserver(enhance);
				observer.observe(contentEl, {
					childList: true,
				});
			}
		}

		static init() {
			this.fixViewport();
			this.detectTouch();
			this.enhanceCodeBlocks();
		}
	}

	const sectionMenu = document.getElementById("sectionMenu");
	const contentsTrigger = document.querySelector(".contents-trigger");
	if (window.matchMedia("(max-width: 1279px)").matches)
		sectionMenu.open = false;
	const syncContentsTrigger = () =>
		contentsTrigger.setAttribute("aria-expanded", String(sectionMenu.open));
	sectionMenu.addEventListener("toggle", syncContentsTrigger);
	contentsTrigger.addEventListener("click", () => {
		sectionMenu.open = !sectionMenu.open;
		syncContentsTrigger();
		if (sectionMenu.open) {
			sectionMenu.scrollIntoView({
				block: "start",
			});
			sectionMenu.querySelector("summary").focus({
				preventScroll: true,
			});
		}
	});
	syncContentsTrigger();

	const themeManager = new ThemeManager("#themeToggle");
	FontLoader.load();
	new ModalManager();
	if (isStaticPage) {
		updateSectionNav();
	} else if (typeof marked === "undefined") {
		document.getElementById("content").textContent =
			"The guide could not load. Check your connection and refresh the page.";
	} else {
		new MarkdownLoader("#content");
	}
	MobileEnhancer.init();

	window.addEventListener("scroll", () => {
		if (isStaticPage) return;
		clearTimeout(window.scrollTimer);
		window.scrollTimer = setTimeout(ScrollManager.save, 100);
	});
});

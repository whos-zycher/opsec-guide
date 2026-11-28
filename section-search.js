(function (root) {
	"use strict";

	const tokenize = (value) =>
		String(value ?? "")
			.toLowerCase()
			.match(/[a-z0-9]+/g) || [];

	const topics = [
		[
			/password|passphrase|credential|authentication|passkey|two.factor|multi.factor/,
			"password passwords passphrase passphrases credentials login authentication authenticate auth passwordless manager managers vault passkey passkeys 2fa mfa otp totp token tokens hardware key keys recovery codes",
		],

		[
			/web brows|browser/,
			"browser browsers browsing web website websites internet online cookies cache history tracking trackers fingerprint fingerprinting extensions addons javascript firefox chrome chromium safari brave tor",
		],

		[
			/encrypted storage|data protection|disk encryption|file encryption/,
			"encrypt encryption encrypted decrypt decryption files folders storage disk drive volume container vault veracrypt bitlocker filevault luks delete deletion erase wiping shred sanitization",
		],

		[
			/mobile security|smartphone|phone security/,
			"phone phones mobile smartphone smartphones android iphone ios device devices tablet permissions apps applications sideloading rooting jailbreak lockscreen sim esim",
		],

		[
			/secure communicat|messaging|email security/,
			"message messages messaging chat chats email mail communication communicator communicators messenger signal whatsapp telegram session matrix encryption encrypted e2ee pgp gpg attachments disappearing",
		],

		[
			/social media|social network/,
			"social media network networks account accounts facebook instagram tiktok twitter mastodon reddit profile profiles privacy settings posts sharing visibility audience followers impersonation doxxing",
		],

		[
			/anonymous payments|financ|banking|cryptocurrency/,
			"money payment payments finance finances financial banking bank card cards credit debit transaction transactions cryptocurrency crypto bitcoin monero wallet wallets cash exchange exchanges purchases",
		],

		[
			/fake persona|identity|pseudonym/,
			"identity identities persona personas alias aliases pseudonym pseudonyms anonymous anonymity fake name names username usernames nickname nicknames compartmentalization separation unlinkability",
		],

		[
			/stylometr|writing style|authorship/,
			"stylometry writing style authorship author attribution text texts language linguistic linguistics vocabulary spelling punctuation grammar phrasing patterns identification",
		],

		[
			/behavioral.biometric|profiling of typing|keystroke/,
			"typing keyboard keystroke keystrokes biometric biometrics behavior behavioral behaviour behavioural profiling rhythm timing cadence mouse movement patterns dynamics",
		],

		[
			/photo metadata|image metadata|exif/,
			"photo photos image images picture pictures metadata exif xmp iptc camera gps location coordinates geotag geotags geotagging geolocation timestamp timestamps strip remove scrub",
		],

		[
			/choosing the os|operating system/,
			"operating system os linux windows macos unix bsd tails qubes whonix ubuntu debian fedora computer desktop laptop distro distribution sandbox isolation virtualization",
		],

		[
			/vpn|network security|wireless security/,
			"network networking wifi wi fi wireless internet connection connections vpn dns doh dot router firewall proxy proxies tor traffic https tls certificate certificates hotspot ethernet tunnel tunneling",
		],

		[
			/threat model|risk assessment/,
			"threat threats risk risks model modeling modelling assessment adversary adversaries attacker attackers attack attacks asset assets capability capabilities likelihood impact exposure mitigation",
		],

		[
			/facial recognition|face recognition/,
			"face facial recognition camera cameras surveillance cctv biometric biometrics identification detection tracking image images photo photos video footage",
		],

		[
			/emergency protocols|incident response|contingency/,
			"emergency emergencies crisis contingency panic incident response breach compromised compromise containment recovery revocation revoke lost stolen theft lockdown",
		],

		[
			/phishing|social engineering|scams?/,
			"phishing spearphishing smishing vishing scam scams fraud fraudulent spoofing impersonation deception pretexting baiting suspicious links attachments verification",
		],

		[
			/malware|antivirus|ransomware/,
			"malware antivirus ransomware spyware adware trojan trojans virus viruses worm worms rootkit rootkits keylogger keyloggers infection infected quarantine scan scanning detection",
		],

		[
			/backups?|data recovery/,
			"backup backups recovery recover restore restoration snapshot snapshots copies versioning redundancy offline offsite cloud incremental archive archives disaster",
		],

		[
			/software updates?|patch management|system updates?/,
			"software firmware update updates upgrade upgrades patch patches patching vulnerability vulnerabilities exploit exploits cve outdated unsupported maintenance automatic",
		],

		[
			/physical security|device theft/,
			"physical security device devices theft stolen access lock locks locking tampering tamper hardware laptop computer usb port ports peripherals travel unattended",
		],
	].map(([pattern, aliases]) => [pattern, tokenize(aliases)]);

	const filler = new Set(
		tokenize(
			"a an the how to what which is are was were be been being " +
				"for of and or with without in on at by from about " +
				"i me my we our you your it its this that these those " +
				"do does did can could should would will " +
				"use using get good better best secure safe strong",
		),
	);

	function matchesSection(heading, query) {
		const words = tokenize(query);
		if (!words.length) return !String(query ?? "").trim();

		const meaningful = words.filter((word) => !filler.has(word));
		const terms = [...new Set(meaningful.length ? meaningful : words)];
		const title = String(heading ?? "").toLowerCase();
		const candidates = new Set(tokenize(title));

		for (const [pattern, aliases] of topics) {
			if (pattern.test(title)) {
				for (const alias of aliases) candidates.add(alias);
			}
		}

		const available = [...candidates];

		return terms.every(
			(term) =>
				candidates.has(term) ||
				(term.length >= 3 &&
					available.some((word) => word.startsWith(term))),
		);
	}

	if (typeof module !== "undefined" && module.exports) {
		module.exports = { matchesSection };
	} else {
		root.matchesSection = matchesSection;
	}
})(typeof globalThis !== "undefined" ? globalThis : this);

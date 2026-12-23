// ==UserScript==
// @name         X Legacy Browser Compatibility
// @namespace    x-legacy-compatibility
// @version      0.1.0
// @description  Adds Intl.Segmenter grapheme support for older browsers.
// @license      MIT
// @match        https://x.com/*
// @match        https://twitter.com/*
// @run-at       document-start
// @early-start
// @require      https://cdn.jsdelivr.net/npm/grapheme-splitter@1.0.4/index.js
// @sandbox      raw
// @grant        none
// ==/UserScript==

(function () {
	"use strict";

	const DEBUG = true;
	const log = (...args) => {
		if (DEBUG) {
			console.info("[X Compat]", ...args);
		}
	};

	const pageScope = typeof exportFunction === "function"
		? window.wrappedJSObject
		: undefined;

	const PageIntl = pageScope ? pageScope.Intl : Intl;
	  const GraphemeSplitterClass = globalThis.GraphemeSplitter;

	log("Initializing.");
	log("Sandbox GraphemeSplitter:", typeof globalThis.GraphemeSplitter);
	log("exportFunction:", typeof exportFunction);
	log("Page scope:", typeof pageScope);

	if (typeof PageIntl.Segmenter === "function") {
		log("Native implementation available; skipping.");
		return;
	}

	if (typeof GraphemeSplitterClass !== "function") {
		console.error("[X Compat] GraphemeSplitter dependency unavailable.");
		return;
	}

	const splitter = new GraphemeSplitterClass();
	const instances = new WeakMap();

	function Segmenter(locales, options) {
		if (!new.target) {
			throw new TypeError("Intl.Segmenter must be called with new");
		}

		options = options || {};

		const granularity = options.granularity || "grapheme";

		if (granularity !== "grapheme") {
			throw new RangeError("Unsupported granularity: " + granularity);
		}

		const locale = Array.isArray(locales)
			? locales[0]
			: locales;

		instances.set(this, {
			locale: locale || PageIntl.DateTimeFormat().resolvedOptions().locale,
			granularity
		});
	}

	Segmenter.prototype.segment = function (input) {
		const options = instances.get(this);

		if (!options) {
			throw new TypeError("Invalid Segmenter receiver");
		}

		const string = String(input);
		const parts = splitter.splitGraphemes(string);
		const segments = [];
		let index = 0;

		for (const part of parts) {
			segments.push({
				segment: part,
				index,
				input: string
			});

			index += part.length;
		}

		Object.defineProperty(segments, "containing", {
			value(position) {
				position = Math.trunc(Number(position));

				if (!Number.isFinite(position) ||
					position < 0 ||
					position >= string.length) {
					return undefined;
				}

				for (const item of segments) {
					if (position < item.index + item.segment.length) {
						return item;
					}
				}

				return undefined;
			}
		});

		return segments;
	};

	Segmenter.prototype.resolvedOptions = function () {
		const options = instances.get(this);

		if (!options) {
			throw new TypeError("Invalid Segmenter receiver");
		}

		return {
			locale: options.locale,
			granularity: options.granularity
		};
	};

	Object.defineProperty(Segmenter.prototype, Symbol.toStringTag, {
		value: "Intl.Segmenter",
		configurable: true
	});

	if (pageScope) {
		const exported = exportFunction(function () {
			return new Segmenter(...arguments);
		}, pageScope);

		Object.defineProperty(PageIntl, "Segmenter", {
			configurable: true,
			writable: true,
			value: exported
		});
	} else {
		PageIntl.Segmenter = Segmenter;
	}

	log("Installed:", typeof PageIntl.Segmenter);
})();

"use strict";

// The documentation sets blog: false, so the blog feed never parses HTML.
function load() {
  throw new Error("The documentation blog feed is disabled.");
}

module.exports = Object.freeze({ load });

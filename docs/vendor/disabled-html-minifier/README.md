# Disabled HTML minifier

This local package replaces `html-minifier-terser`, which Docusaurus and
html-webpack-plugin load to compact the generated pages.

Every release, 8.0.0 included, is affected by advisories without a fix, among
them
[GHSA-8hjf-fpv2-qp3w](https://github.com/advisories/GHSA-8hjf-fpv2-qp3w) and
[GHSA-fqqw-8w82-9whr](https://github.com/advisories/GHSA-fqqw-8w82-9whr).
`npm run audit:ci` accepts no known advisory.

This replacement keeps the `minify` export and returns the page unchanged. It
has no dependencies. The scripts and style sheets are still minified by their
own tools.

The manifest uses a direct local dependency and the `$html-minifier-terser`
override so npm resolves the path from this project. Revisit the replacement
when a fixed release exists.

# Disabled blog feed parser

This local package replaces `cheerio`, which Docusaurus only loads to build
the RSS and Atom feeds of `@docusaurus/plugin-content-blog`. The documentation
sets `blog: false`, so the feed is never generated.

Every cheerio release, 1.2.0 included, depends on domutils 3 and parse5 7.
The domutils advisories
[GHSA-42h4-gpjh-8xhf](https://github.com/advisories/GHSA-42h4-gpjh-8xhf),
[GHSA-qx47-vpjg-465w](https://github.com/advisories/GHSA-qx47-vpjg-465w),
[GHSA-f3vc-4w2g-4762](https://github.com/advisories/GHSA-f3vc-4w2g-4762),
[GHSA-5pwf-qwq7-cwxj](https://github.com/advisories/GHSA-5pwf-qwq7-cwxj),
[GHSA-pvqx-4ghw-x6gp](https://github.com/advisories/GHSA-pvqx-4ghw-x6gp) and
[GHSA-67qx-9g9r-35qr](https://github.com/advisories/GHSA-67qx-9g9r-35qr) are
only fixed in domutils 4, and the parse5 advisory
[GHSA-wp8c-jm64-5g84](https://github.com/advisories/GHSA-wp8c-jm64-5g84) only
in parse5 8.1.1. Neither major version works with cheerio, so the vulnerable
copies stayed installed as long as cheerio did.

This replacement keeps the `load` export read by the blog plugin and throws
if it is ever called. It has no dependencies and parses nothing. Enabling the
blog therefore fails the build instead of silently shipping an empty feed.

The manifest uses a direct local dependency and the `$cheerio` override so
npm resolves the path from this project. Revisit the replacement when a
cheerio release supports domutils 4 and parse5 8.1.1, or before enabling the
blog.

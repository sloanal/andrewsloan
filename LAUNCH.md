# Launch AndrewSloan.com

Run `npm ci` and `npm run build`. Publish the contents of `dist/` at the root of the static host. The site uses directory indexes, with a distinct HTML file for each of the 26 URLs in the WordPress sitemap. Configure missing URLs to return HTTP 404 using `404.html`. A catch-all rewrite to the homepage will turn missing pages into soft 404s.

Keep `https://andrewsloan.com/` as the production origin and permanently redirect HTTP and the www hostname to the same path there. The build includes `_redirects` and `_headers` for hosts supporting those files. On other hosts, configure their equivalents. Hashed files under `/assets/` can be cached for a year. HTML and sitemaps should revalidate on deploy.

Before moving DNS, check the homepage, `/work/`, and `/blog/2009/12/08/generous/` on the new host. Keep preview hosts out of search using a host-specific `X-Robots-Tag: noindex`. After the switch, inspect those URLs and the sitemap at `https://andrewsloan.com/sitemap.xml` in the existing Search Console property. The homepage carries its existing verification tag. Compare impressions and clicks for design, product and AI queries with the pre-launch period, and watch for newly reported 404s.

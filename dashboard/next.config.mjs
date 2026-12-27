const FRAMES = [
  "https://platform.twitter.com",
  "https://www.instagram.com",
  "https://www.tiktok.com",
  "https://www.youtube-nocookie.com",
  "https://t.me",
  "https://www.facebook.com",
  "https://www.linkedin.com",
  "https://embed.reddit.com",
  "https://www.threads.com",
];
// Next writes inline scripts and styles, so those two stay allowed. Development also needs eval.
const inline = `'self' 'unsafe-inline'`;
const CSP = [
  "default-src 'self'",
  `script-src ${inline}${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
  `style-src ${inline}`,
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'self'",
  `frame-src ${FRAMES.join(" ")}`,
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

/** @type {import("next").NextConfig} */
export default {
  poweredByHeader: false,
  outputFileTracingRoot: import.meta.dirname,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: CSP },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
    ];
  },
};

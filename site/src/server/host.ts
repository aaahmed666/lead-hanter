/** Decided by next.config.mjs while building: Netlify names itself to the build, not to the running code. */
export const ON_NETLIFY = () => process.env.SITE_HOST === "netlify";

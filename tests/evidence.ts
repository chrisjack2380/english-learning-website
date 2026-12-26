// Keep local screenshots separate from the historic examples tracked in Git.
export const evidenceDir = process.env.SITE_URL
  ? 'output/online'
  : process.env.CI
    ? 'output/playwright'
    : 'output/local/playwright';

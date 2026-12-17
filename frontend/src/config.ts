/** App-wide constants shared by UI copy, footer links and demo helpers. */
export const APP_NAME = 'LaunchPad';
export const APP_TAGLINE = 'The student startup & project incubator';
export const GITHUB_REPO_URL = 'https://github.com/NurAlamRakib/launchpad';

/** Seeded demo accounts for evaluation. Never use these credentials in production. */
export const DEMO_ACCOUNTS = {
  admin: { email: 'admin@launchpad.app', password: 'Admin@12345' },
  student: { email: 'rakib@student.nuist.edu.cn', password: 'Student@12345' },
} as const;

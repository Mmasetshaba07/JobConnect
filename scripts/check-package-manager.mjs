if (!process.env.npm_config_user_agent?.startsWith('pnpm/')) {
  console.error('Use pnpm to install this workspace: pnpm install --frozen-lockfile');
  process.exit(1);
}

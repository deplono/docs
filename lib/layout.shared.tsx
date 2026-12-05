import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared';
import { appName, gitConfig, siteUrl } from './shared';

export function baseOptions(): BaseLayoutProps {
  return {
    nav: {
      title: (
        <span className="inline-flex items-baseline gap-1.5 font-semibold tracking-tight">
          <span className="size-2.5 translate-y-[-1px] rounded-[3px] bg-fd-primary" aria-hidden />
          {appName}
          <span className="font-normal text-fd-muted-foreground">docs</span>
        </span>
      ),
    },
    links: [
      { text: 'Dashboard', url: siteUrl, external: true },
      { text: 'CLI releases', url: 'https://github.com/deplono/cli/releases', external: true },
    ],
    githubUrl: `https://github.com/${gitConfig.user}/${gitConfig.repo}`,
  };
}

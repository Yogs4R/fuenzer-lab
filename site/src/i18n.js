// Copy for every text node tagged data-i18n / data-i18n-html / data-i18n-aria in index.html.
// English is also the text in the HTML itself (no-JS fallback); keep both in step.
window.FZ_I18N = {
  en: {
    nav_how: 'How it works',
    nav_features: 'Features',
    nav_platforms: 'Platforms',
    nav_lecturers: 'For lecturers',
    nav_quickstart: 'Quick start',
    hero_title: "Your study group's research team. Shared memory in every chat.",
    hero_pitch:
      'A multi-agent research team for student groups that lives in your chat and your terminal, with a shared memory on an Archil disk.',
    cta_github: 'View on GitHub',
    cta_demo: 'Watch the demo',
    problem_heading: 'Why student group research breaks down',
    problem_sub:
      "Generic AI assistants work for one person on a web page—with no access to the group's data and no shared memory.",
    'problem.1': 'Scattered across chat apps',
    'problem.2':
      'One member prefers Telegram, the lab uses Discord, and the campus org uses Slack. Files and decisions get lost in the scroll.',
    'problem.3': 'Hours finding references',
    'problem.4':
      'Hunting for credible, peer-reviewed papers—especially in both English and Indonesian journals—eats up nights before deadlines.',
    'problem.5': 'Hallucinated citations',
    'problem.6':
      'Standard AI chatbots routinely invent paper titles, authors, and DOIs that fail verification when a lecturer checks them.',
    'problem.7': 'Data analysis bottlenecks',
    'problem.8':
      'Running descriptive stats, correlations, and charts on CSV/XLSX survey data requires Python or SPSS skills not every member has.',
    demo_heading: 'See one Lab across three platforms',
    'demo.1':
      'Upload survey data in Telegram, ask for a revision in Discord, and pull the finished report from the terminal.',
    'demo.2': 'Demo video coming soon',
    'demo.3': '#ArchilHolidayHack · 3-minute walkthrough',
    'demo.4':
      'An end-to-end run: a dataset uploaded in Telegram, Researcher and Analyst working in parallel on Archil, a revision asked in Discord, and the report pulled from the terminal.',
    how_heading: 'How the agent team works',
    'how_it_works.1':
      'One lightweight Node.js gateway routes messages from your chat or terminal to five specialized agents backed by an Archil disk.',
    'how_it_works.2': 'AGENT PIPELINE & ARCHIL ARCHITECTURE',
    'how_it_works.3': 'Gateway thinks & talks · Archil stores & computes',
    'how_it_works.4': '1. Orchestrator',
    'how_it_works.5':
      'Reads Lab memory (<code>facts.md</code>, <code>decisions.md</code>), writes <code>plan.json</code>, dispatches agents, and updates memory.',
    'how_it_works.6': 'fast model',
    'how_it_works.7': '2a. Researcher',
    'how_it_works.8': 'parallel',
    'how_it_works.9':
      'Searches OpenAlex (ID + EN queries) and verifies every DOI with Crossref. Writes <code>refs.json</code> & <code>references.bib</code>.',
    'how_it_works.10': '2b. Analyst',
    'how_it_works.11': 'disk.exec',
    'how_it_works.12':
      'Writes Python for your CSV/XLSX and runs it inside an Archil microVM (<code>python:3.13</code>) to produce charts + <code>stats.json</code>.',
    'how_it_works.13': '3. Writer',
    'how_it_works.14':
      'Composes <code>report.md</code> and renders <code>report.docx</code> with embedded charts inside Archil. Cites only <code>refs.json</code>.',
    'how_it_works.15': '4. Reviewer',
    'how_it_works.16':
      'Checks every number against <code>stats.json</code> and every citation against its abstract; flags weak claims before delivery.',
    'features.1': 'Built for real group research workflows',
    'features.2':
      'Everything a student group needs from initial question to verified draft—stored on one Archil disk and accessible from any channel.',
    'features.3': 'Shared Lab memory',
    'features.4':
      'One Archil disk per group holds <code>facts.md</code>, <code>decisions.md</code>, <code>conversation.jsonl</code>, and all uploaded datasets across every platform.',
    'features.5': 'DOI-verified literature',
    'features.6':
      'Queries OpenAlex in Indonesian and English, and verifies every DOI against Crossref before the Writer is allowed to cite it.',
    'features.7': 'Sandboxed Python analysis',
    'features.8':
      'Runs descriptive stats, correlations, group comparisons, and PNG charts on CSV/XLSX uploads inside isolated Archil microVMs (<code>disk.exec</code>).',
    'features.9': 'Structured DOCX & BibTeX',
    'features.10':
      'Produces <code>report.md</code>, renders <code>report.docx</code> with embedded charts inside Archil, and exports <code>references.bib</code>.',
    'features.11': 'Automated Reviewer pass',
    'features.12':
      'Audits every reported number against <code>stats.json</code> and every citation against its abstract, flagging overgeneralized claims in one pass.',
    'features.13': 'Self-hosted & multi-channel',
    'features.14':
      'Runs as a single Node.js gateway on a laptop or 1 vCPU / 1 GB VPS with Telegram, Discord, Slack, and CLI support plus <code>systemd</code>/<code>pm2</code> service management.',
    platforms_heading: 'One Lab, every platform',
    'platforms.1':
      'Start in Telegram, link Discord or Slack with a join code (<code>/lab join FZ-XXXX</code>), and pull files from the terminal. Same disk, same memory.',
    'platforms.2': 'group chat',
    'platforms.3': 'Screenshot coming soon',
    'platforms.4':
      'Upload <code>survey.csv</code> and receive <code>report.docx</code> plus the generated PNG charts.',
    'platforms.5': 'server channel',
    'platforms.6':
      'Check <code>/lab status</code>, share join code <code>FZ-XXXX</code>, and download <code>report-v2.docx</code>.',
    'platforms.7':
      'Link your campus workspace with <code>/lab join</code>; all memory and files sync immediately.',
    'platforms.8': 'Terminal commands (from laptop or server)',
    'platforms.9': 'CLI · Laptop & VPS',
    'platforms.10': 'Interactive setup wizard',
    'platforms.11': 'Health check of config, LLM, Archil, and bot tokens',
    'platforms.12': 'Run all enabled channel adapters in one process',
    'platforms.13': 'Full pipeline from the terminal',
    'platforms.14': 'List Labs, download a Lab to a folder, delete a Lab and its disk',
    'platforms.15': 'Invite codes, admins and limits (who may create Labs)',
    'platforms.16': 'Run the gateway in the background, started on boot',
    'platforms.17': 'Manage the background service; update pulls the new version and restarts',
    honest_heading: 'Honest by design',
    'honest.1':
      'Built as a research assistant for students to review, never a black-box paper generator.',
    'honest.2': 'Every reference is DOI-verified',
    'honest.3':
      'The Writer may cite only references present in <code>refs.json</code>, verified against Crossref.',
    'honest.4': 'Numbers come from your data',
    'honest.5':
      'Statistics and charts are computed by Python scripts executed inside Archil and saved to <code>stats.json</code>.',
    'honest.6': 'Reviewer fixes claims before you see them',
    'honest.7':
      'The Reviewer audits numbers against <code>stats.json</code> and flags causal or overgeneralized claims in one pass.',
    'honest.8': 'Clear draft attribution',
    'honest.9':
      'Every report ends with: <span class="italic">"AI-assisted draft. Review before submission."</span>',
    archil_heading: 'Powered by Archil',
    'archil.1':
      'Archil is the core of Fuenzer Lab—not an add-on. Every Lab is one isolated Archil disk containing plain files readable by any S3 client.',
    'archil.2': 'Disks (<code>createDisk</code> / <code>getDisk</code>)',
    'archil.3':
      'One disk per Lab isolates student groups and acts as shared memory across CLI, Telegram, Discord, and Slack.',
    'archil.4': 'Serverless execution (<code>disk.exec</code>)',
    'archil.5':
      "Python data analysis, matplotlib charts, and DOCX rendering run in isolated microVMs mounted directly on the Lab's files.",
    'archil.6': 'AI SDK tools (<code>createDiskTools</code>)',
    'archil.7':
      'Read, write, list, and grep tools from <code>@archildata/ai-sdk</code> given directly to agents, scoped to the Lab disk.',
    'archil.8': 'archil://lab-becb0c/',
    lecturers_heading: 'Built for lecturers & teaching assistants',
    'lecturers.1':
      'Self-host one instance for your classes. Labs live on your Archil account, runs use your LLM key, and access stays under your control.',
    'lecturers.2': 'Invite codes for Labs',
    'lecturers.3':
      'Issue time- and use-limited invite codes (<code>FZI-XXXXXX</code>) per class so only your students can create Labs.',
    'lecturers.4': 'Admins via <code>/whoami</code>',
    'lecturers.5':
      'Run <code>/whoami</code> in chat and register teaching assistants with <code>fuenzer-lab access admin add &lt;id&gt;</code>.',
    'lecturers.6': 'Daily limits per Lab',
    'lecturers.7':
      'Cap daily requests per Lab and keep bots from idling in unauthorized Telegram groups automatically.',
    'lecturers.8': '1 vCPU / 1 GB VPS',
    'lecturers.9':
      'Runs as a <code>systemd</code> or <code>pm2</code> service with no open inbound port or public IP required.',
    quickstart_heading: 'Quick start in 3 steps',
    'quickstart.1':
      'Requires Node.js ≥ 22.19. Keys are stored locally in <code>~/.fuenzer-lab/.env</code> (mode 600).',
    'quickstart.2': 'Step 1 · Install',
    'quickstart.3':
      'Run directly with npx, install globally with npm, or use <code>install.sh</code> on Linux/macOS.',
    'quickstart.4': 'Step 2 · Onboard',
    'quickstart.5':
      'Interactive wizard configures your Archil key & region, fast/smart LLM keys, and Telegram, Discord, or Slack tokens.',
    'quickstart.6': 'Step 3 · Doctor',
    'quickstart.7':
      'Verifies Node, config, Archil test disk + <code>disk.exec</code>, LLM tool calling, OpenAlex, and Crossref.',
    'quickstart.8': 'fuenzer-lab doctor',
    'quickstart.9': 'All checks passed',
    'quickstart.10': 'Chat commands (Telegram, Discord, Slack)',
    'quickstart.11': 'Slash & bot commands',
    'quickstart.12': 'Create a Lab (a new Archil disk) with an invite code and get a join code',
    'quickstart.13': 'Link this channel to an existing Lab',
    'quickstart.14': 'Show the Lab summary',
    'quickstart.15':
      'List or pick an AI model preset for this Lab (presets are set by the operator)',
    'quickstart.16': 'Ask the research team (or mention / reply to the bot)',
    'quickstart.17': 'Get the latest report, references, or Lab files',
    'quickstart.18': 'Admins only: create an invite code',
    'quickstart.19': 'Show your user id (to become an admin)',
    'quickstart.20': 'Show help',
    byom_heading: 'Bring your own model',
    'byom.1':
      'Assign separate <strong>fast</strong> (planning, literature search) and <strong>smart</strong> (analysis, writing) models—even from different providers—plus an optional <strong>backup</strong> model for automatic failover.',
    'byom.2': 'Ollama (local)',
    'byom.3': 'OpenAI-compatible',
    cost_heading: 'Transparent, low running cost',
    'cost.1': 'You bring your own keys. The only meaningful cost is your chosen LLM inference.',
    'cost.2': '~ $0.001 / run',
    'cost.3': 'Archil serverless',
    'cost.4':
      "About 10–25 serverless tool calls per full run. Archil's Free plan includes 5 disks and 1,000 serverless calls per month.",
    'cost.5': '$0 API fees',
    'cost.6': 'OpenAlex & Crossref',
    'cost.7':
      'OpenAlex provides a free API key for literature search, and Crossref DOI verification is free.',
    'cost.8': '1 Node process',
    'cost.9': 'Lightweight gateway',
    'cost.10':
      'Runs on a laptop or a 1 vCPU / 1 GB RAM VPS because all Python compute runs inside Archil microVMs.',
    faq_heading: 'Frequently asked questions',
    'faq.1': 'Is my data private?',
    'faq.2':
      'Yes. Each group gets one isolated Archil disk, and secrets stay in <code>~/.fuenzer-lab/.env</code> (mode 600) on your server—never written to a Lab disk or logs.',
    'faq.3': 'Can it write my assignment for me?',
    'faq.4':
      "No. Fuenzer Lab produces structured drafts and statistical analysis for students to review, not finished work to submit. Always follow your institution's rules on AI use.",
    'faq.5': 'Which languages does it support?',
    'faq.6':
      'Reports can be generated in Bahasa Indonesia or English, and the Researcher queries OpenAlex in both languages.',
    'faq.7': 'Does it run on Windows?',
    'faq.8':
      'Yes, <code>npx fuenzer-lab</code> and the CLI work on Windows (Node ≥ 22.19). The <code>systemd</code>/<code>pm2</code> background service and <code>install.sh</code> target Linux and macOS.',
    'faq.9': 'What does it cost?',
    'faq.10':
      'Fuenzer Lab itself is free and Apache-2.0 open source. You bring your own LLM API key; Archil serverless calls cost roughly $0.001 per full run (with a Free plan for up to 5 disks), and OpenAlex/Crossref are free.',
    'faq.11': 'How is it different from ChatGPT?',
    'faq.12':
      'ChatGPT is single-player on a web page. Fuenzer Lab gives your whole group shared memory on an Archil disk across Telegram, Discord, Slack, and CLI, verifies every DOI via Crossref, and runs real Python statistics on your uploaded data.',
    'cta.1': "Ready to run your group's first Lab?",
    'cta.2':
      'Start locally in one command or self-host on a 1 vCPU VPS. Free and Apache-2.0 open source.',
    'cta.3': 'Quick start',
    'cta.4': 'View on GitHub',
    'footer.docs': 'Docs',
    'footer.security': 'Security',
    'footer.conduct': 'Code of conduct',
    'footer.copy': '© 2026 Fuenzer Lab · built for #ArchilHolidayHack',
    'footer.1': 'Open source · Apache-2.0',
    'meta.title': 'Fuenzer Lab — Multi-agent research team for student groups',
    'meta.description':
      'A multi-agent research team for student groups that lives in your chat (Telegram, Discord, Slack) and your terminal, with a shared memory on an Archil disk. Open source, Apache-2.0.',
    'aria.theme': 'Toggle color theme',
    'aria.copy': 'Copy install command',
    'aria.star': 'Star fuenzer-lab on GitHub',
    copied: 'Copied',
    nav_faq: 'FAQ',
  },
  id: {},
};

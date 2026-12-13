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
    cta_telegram: 'Try it on Telegram',
    demo_join: 'Then join the shared demo Lab:',
    demo_note: "Everyone shares this Lab, so please don't upload private data.",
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
    'platforms.4':
      'Upload <code>survey.csv</code> and receive <code>report.docx</code> plus 5 generated PNG charts.',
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
    'footer.1': 'Open source · Apache-2.0',
    'meta.title': 'Fuenzer Lab | Multi-Agent Research Team',
    'meta.description':
      'A multi-agent research team for student groups that lives in your chat (Telegram, Discord, Slack) and your terminal, with a shared memory on an Archil disk. Open source, Apache-2.0.',
    'aria.theme': 'Toggle color theme',
    'aria.copy': 'Copy install command',
    'aria.copy_join': 'Copy join command',
    'aria.star': 'Star fuenzer-lab on GitHub',
    copied: 'Copied',
    nav_faq: 'FAQ',
    'byom.note':
      'Logos are trademarks of their owners and show compatibility only; no endorsement is implied.',
    'footer.privacy': 'Privacy policy',
    'footer.tos': 'Terms of service',
    'legal.back': 'Back to home',
    'aria.menu': 'Open menu',
    'consent.title': 'Cookie consent',
    'consent.text':
      'We use Google Analytics cookies to see how visitors use this page. Optional: the page works the same either way. <a class="underline" href="/privacy">Privacy policy</a>',
    'consent.accept': 'Accept',
    'consent.decline': 'Decline',
    'footer.cookies': 'Cookie settings',
  },
  id: {
    'meta.title': 'Fuenzer Lab | Multi-Agent Research Team',
    'meta.description':
      'Tim riset multi-agen untuk kelompok mahasiswa yang hadir di chat (Telegram, Discord, Slack) dan terminal, dengan memori bersama di disk Archil. Open source, Apache-2.0.',
    'aria.theme': 'Ganti tema warna',
    'aria.copy': 'Salin perintah instalasi',
    'aria.copy_join': 'Salin perintah gabung',
    'aria.star': 'Beri bintang fuenzer-lab di GitHub',
    copied: 'Tersalin',
    nav_how: 'Cara kerja',
    nav_features: 'Fitur',
    nav_platforms: 'Platform',
    nav_lecturers: 'Untuk dosen',
    nav_quickstart: 'Mulai cepat',
    nav_faq: 'FAQ',
    hero_title: 'Tim riset untuk kelompok belajarmu. Satu memori di setiap chat.',
    hero_pitch:
      'Tim riset multi-agen untuk kelompok mahasiswa yang hadir di chat dan terminal kalian, dengan memori bersama di disk Archil.',
    cta_github: 'Lihat di GitHub',
    cta_telegram: 'Coba di Telegram',
    demo_join: 'Lalu gabung ke Lab demo bersama:',
    demo_note: 'Lab ini dipakai bersama, jadi jangan unggah data pribadi.',
    problem_heading: 'Kenapa riset kelompok sering tersendat',
    problem_sub:
      'Asisten AI biasa bekerja untuk satu orang di satu halaman web, tanpa akses ke data kelompok dan tanpa memori bersama.',
    'problem.1': 'Tercecer di banyak aplikasi chat',
    'problem.2':
      'Satu anggota lebih suka Telegram, lab memakai Discord, organisasi kampus memakai Slack. File dan keputusan tenggelam di riwayat chat.',
    'problem.3': 'Berjam-jam mencari referensi',
    'problem.4':
      'Mencari paper yang kredibel dan terverifikasi, apalagi dari jurnal berbahasa Inggris dan Indonesia, menghabiskan malam-malam menjelang tenggat.',
    'problem.5': 'Sitasi halusinasi',
    'problem.6':
      'Chatbot AI biasa sering mengarang judul paper, penulis, dan DOI yang gagal diverifikasi saat dosen memeriksanya.',
    'problem.7': 'Analisis data jadi hambatan',
    'problem.8':
      'Statistik deskriptif, korelasi, dan grafik dari data survei CSV/XLSX butuh keahlian Python atau SPSS yang tidak dimiliki semua anggota.',
    demo_heading: 'Satu Lab di tiga platform',
    'demo.1':
      'Unggah data survei di Telegram, minta revisi di Discord, lalu tarik laporan jadinya dari terminal.',
    'demo.2': 'Video demo segera hadir',
    'demo.3': '#ArchilHolidayHack · panduan 3 menit',
    'demo.4':
      'Satu putaran penuh: dataset diunggah di Telegram, Researcher dan Analyst bekerja paralel di Archil, revisi diminta di Discord, dan laporan ditarik dari terminal.',
    how_heading: 'Cara kerja tim agen',
    'how_it_works.1':
      'Satu gateway Node.js yang ringan meneruskan pesan dari chat atau terminal ke lima agen khusus yang bekerja di atas disk Archil.',
    'how_it_works.2': 'ALUR AGEN & ARSITEKTUR ARCHIL',
    'how_it_works.3': 'Gateway berpikir & berbicara · Archil menyimpan & menghitung',
    'how_it_works.4': '1. Orchestrator',
    'how_it_works.5':
      'Membaca memori Lab (<code>facts.md</code>, <code>decisions.md</code>), menulis <code>plan.json</code>, membagi tugas ke agen, lalu memperbarui memori.',
    'how_it_works.6': 'model cepat',
    'how_it_works.7': '2a. Researcher',
    'how_it_works.8': 'paralel',
    'how_it_works.9':
      'Mencari di OpenAlex (kueri ID + EN) dan memverifikasi setiap DOI lewat Crossref. Menulis <code>refs.json</code> & <code>references.bib</code>.',
    'how_it_works.10': '2b. Analyst',
    'how_it_works.11': 'disk.exec',
    'how_it_works.12':
      'Menulis kode Python untuk CSV/XLSX kalian dan menjalankannya di microVM Archil (<code>python:3.13</code>) untuk menghasilkan grafik + <code>stats.json</code>.',
    'how_it_works.13': '3. Writer',
    'how_it_works.14':
      'Menyusun <code>report.md</code> dan merender <code>report.docx</code> berisi grafik di dalam Archil. Hanya mengutip dari <code>refs.json</code>.',
    'how_it_works.15': '4. Reviewer',
    'how_it_works.16':
      'Mencocokkan setiap angka dengan <code>stats.json</code> dan setiap sitasi dengan abstraknya; menandai klaim lemah sebelum laporan dikirim.',
    'features.1': 'Dibuat untuk alur riset kelompok yang nyata',
    'features.2':
      'Semua yang dibutuhkan kelompok mahasiswa, dari pertanyaan awal hingga draf terverifikasi, tersimpan di satu disk Archil dan bisa diakses dari channel mana pun.',
    'features.3': 'Memori Lab bersama',
    'features.4':
      'Satu disk Archil per kelompok menyimpan <code>facts.md</code>, <code>decisions.md</code>, <code>conversation.jsonl</code>, dan semua dataset yang diunggah dari platform mana pun.',
    'features.5': 'Literatur dengan DOI terverifikasi',
    'features.6':
      'Mencari di OpenAlex dalam bahasa Indonesia dan Inggris, lalu memverifikasi setiap DOI ke Crossref sebelum Writer boleh mengutipnya.',
    'features.7': 'Analisis Python di sandbox',
    'features.8':
      'Menjalankan statistik deskriptif, korelasi, perbandingan kelompok, dan grafik PNG dari unggahan CSV/XLSX di microVM Archil yang terisolasi (<code>disk.exec</code>).',
    'features.9': 'DOCX & BibTeX yang terstruktur',
    'features.10':
      'Menghasilkan <code>report.md</code>, merender <code>report.docx</code> berisi grafik di dalam Archil, dan mengekspor <code>references.bib</code>.',
    'features.11': 'Pemeriksaan otomatis oleh Reviewer',
    'features.12':
      'Memeriksa setiap angka dengan <code>stats.json</code> dan setiap sitasi dengan abstraknya, serta menandai klaim yang terlalu digeneralisasi dalam satu putaran.',
    'features.13': 'Self-hosted & multi-channel',
    'features.14':
      'Berjalan sebagai satu gateway Node.js di laptop atau VPS 1 vCPU / 1 GB dengan dukungan Telegram, Discord, Slack, dan CLI, plus layanan <code>systemd</code>/<code>pm2</code>.',
    platforms_heading: 'Satu Lab, semua platform',
    'platforms.1':
      'Mulai di Telegram, hubungkan Discord atau Slack dengan kode gabung (<code>/lab join FZ-XXXX</code>), lalu tarik file dari terminal. Disk yang sama, memori yang sama.',
    'platforms.2': 'grup chat',
    'platforms.4':
      'Unggah <code>survey.csv</code> lalu terima <code>report.docx</code> beserta 5 grafik PNG yang dihasilkan.',
    'platforms.5': 'channel server',
    'platforms.6':
      'Cek <code>/lab status</code>, bagikan kode gabung <code>FZ-XXXX</code>, dan unduh <code>report-v2.docx</code>.',
    'platforms.7':
      'Hubungkan workspace kampus dengan <code>/lab join</code>; semua memori dan file langsung tersinkron.',
    'platforms.8': 'Perintah terminal (dari laptop atau server)',
    'platforms.9': 'CLI · Laptop & VPS',
    'platforms.10': 'Wizard pengaturan interaktif',
    'platforms.11': 'Cek kesehatan config, LLM, Archil, dan token bot',
    'platforms.12': 'Jalankan semua adapter channel yang aktif dalam satu proses',
    'platforms.13': 'Pipeline lengkap dari terminal',
    'platforms.14': 'Daftar Lab, unduh Lab ke folder, hapus Lab beserta disknya',
    'platforms.15': 'Kode undangan, admin, dan batasan (siapa yang boleh membuat Lab)',
    'platforms.16': 'Jalankan gateway di latar belakang, otomatis menyala saat boot',
    'platforms.17': 'Kelola layanan latar belakang; update menarik versi baru lalu restart',
    honest_heading: 'Jujur sejak dirancang',
    'honest.1':
      'Dibuat sebagai asisten riset yang hasilnya ditinjau mahasiswa, bukan mesin pembuat makalah yang tidak transparan.',
    'honest.2': 'Setiap referensi terverifikasi DOI',
    'honest.3':
      'Writer hanya boleh mengutip referensi yang ada di <code>refs.json</code>, yang sudah diverifikasi ke Crossref.',
    'honest.4': 'Angka berasal dari data kalian',
    'honest.5':
      'Statistik dan grafik dihitung oleh skrip Python yang dijalankan di dalam Archil dan disimpan ke <code>stats.json</code>.',
    'honest.6': 'Reviewer memperbaiki klaim sebelum kalian melihatnya',
    'honest.7':
      'Reviewer memeriksa angka terhadap <code>stats.json</code> dan menandai klaim kausal atau yang terlalu digeneralisasi dalam satu putaran.',
    'honest.8': 'Penanda draf yang jelas',
    'honest.9':
      'Setiap laporan diakhiri dengan: <span class="italic">"AI-assisted draft. Review before submission."</span>',
    archil_heading: 'Ditenagai Archil',
    'archil.1':
      'Archil adalah inti Fuenzer Lab, bukan tambahan. Setiap Lab adalah satu disk Archil terisolasi berisi file biasa yang bisa dibaca klien S3 mana pun.',
    'archil.2': 'Disk (<code>createDisk</code> / <code>getDisk</code>)',
    'archil.3':
      'Satu disk per Lab memisahkan tiap kelompok dan menjadi memori bersama di CLI, Telegram, Discord, dan Slack.',
    'archil.4': 'Eksekusi serverless (<code>disk.exec</code>)',
    'archil.5':
      'Analisis data Python, grafik matplotlib, dan render DOCX berjalan di microVM terisolasi yang langsung me-mount file Lab.',
    'archil.6': 'Tool AI SDK (<code>createDiskTools</code>)',
    'archil.7':
      'Tool read, write, list, dan grep dari <code>@archildata/ai-sdk</code> diberikan langsung ke agen, terbatas pada disk Lab.',
    'archil.8': 'archil://lab-becb0c/',
    lecturers_heading: 'Dibuat untuk dosen & asisten dosen',
    'lecturers.1':
      'Jalankan satu instance sendiri untuk kelas Anda. Lab tersimpan di akun Archil Anda, proses memakai kunci LLM Anda, dan akses tetap di bawah kendali Anda.',
    'lecturers.2': 'Kode undangan untuk Lab',
    'lecturers.3':
      'Terbitkan kode undangan (<code>FZI-XXXXXX</code>) dengan batas waktu dan jumlah pakai per kelas, sehingga hanya mahasiswa Anda yang bisa membuat Lab.',
    'lecturers.4': 'Admin lewat <code>/whoami</code>',
    'lecturers.5':
      'Jalankan <code>/whoami</code> di chat lalu daftarkan asisten dosen dengan <code>fuenzer-lab access admin add &lt;id&gt;</code>.',
    'lecturers.6': 'Batas harian per Lab',
    'lecturers.7':
      'Batasi jumlah permintaan harian per Lab, dan bot otomatis keluar dari grup Telegram yang tidak berwenang.',
    'lecturers.8': 'VPS 1 vCPU / 1 GB',
    'lecturers.9':
      'Berjalan sebagai layanan <code>systemd</code> atau <code>pm2</code> tanpa port masuk yang terbuka dan tanpa IP publik.',
    quickstart_heading: 'Mulai cepat dalam 3 langkah',
    'quickstart.1':
      'Butuh Node.js ≥ 22.19. Kunci disimpan secara lokal di <code>~/.fuenzer-lab/.env</code> (mode 600).',
    'quickstart.2': 'Langkah 1 · Instal',
    'quickstart.3':
      'Jalankan langsung dengan npx, instal global dengan npm, atau pakai <code>install.sh</code> di Linux/macOS.',
    'quickstart.4': 'Langkah 2 · Onboard',
    'quickstart.5':
      'Wizard interaktif mengatur kunci & region Archil, kunci LLM cepat/pintar, serta token Telegram, Discord, atau Slack.',
    'quickstart.6': 'Langkah 3 · Doctor',
    'quickstart.7':
      'Memeriksa Node, config, disk uji Archil + <code>disk.exec</code>, tool calling LLM, OpenAlex, dan Crossref.',
    'quickstart.8': 'fuenzer-lab doctor',
    'quickstart.9': 'Semua pemeriksaan lolos',
    'quickstart.10': 'Perintah chat (Telegram, Discord, Slack)',
    'quickstart.11': 'Perintah slash & bot',
    'quickstart.12': 'Buat Lab (disk Archil baru) dengan kode undangan dan dapatkan kode gabung',
    'quickstart.13': 'Hubungkan channel ini ke Lab yang sudah ada',
    'quickstart.14': 'Tampilkan ringkasan Lab',
    'quickstart.15': 'Lihat atau pilih preset model AI untuk Lab ini (preset diatur oleh operator)',
    'quickstart.16': 'Bertanya ke tim riset (atau mention / balas bot)',
    'quickstart.17': 'Ambil laporan, referensi, atau file Lab terbaru',
    'quickstart.18': 'Khusus admin: buat kode undangan',
    'quickstart.19': 'Tampilkan user id kalian (untuk menjadi admin)',
    'quickstart.20': 'Tampilkan bantuan',
    byom_heading: 'Pakai model AI pilihan sendiri',
    'byom.1':
      'Tetapkan model <strong>cepat</strong> (perencanaan, pencarian literatur) dan model <strong>pintar</strong> (analisis, penulisan) secara terpisah, bahkan dari penyedia berbeda, plus model <strong>cadangan</strong> opsional untuk failover otomatis.',
    'byom.2': 'Ollama (lokal)',
    'byom.3': 'Kompatibel OpenAI',
    cost_heading: 'Biaya operasional rendah dan transparan',
    'cost.1':
      'Kalian memakai kunci sendiri. Biaya yang berarti hanya inferensi LLM yang kalian pilih.',
    'cost.2': '~ $0,001 / proses',
    'cost.3': 'Archil serverless',
    'cost.4':
      'Sekitar 10–25 pemanggilan tool serverless per proses penuh. Paket Free Archil mencakup 5 disk dan 1.000 pemanggilan serverless per bulan.',
    'cost.5': '$0 biaya API',
    'cost.6': 'OpenAlex & Crossref',
    'cost.7':
      'OpenAlex menyediakan API key gratis untuk pencarian literatur, dan verifikasi DOI lewat Crossref gratis.',
    'cost.8': '1 proses Node',
    'cost.9': 'Gateway yang ringan',
    'cost.10':
      'Berjalan di laptop atau VPS 1 vCPU / 1 GB RAM karena semua komputasi Python berjalan di microVM Archil.',
    faq_heading: 'Pertanyaan yang sering diajukan',
    'faq.1': 'Apakah data saya privat?',
    'faq.2':
      'Ya. Setiap kelompok mendapat satu disk Archil terisolasi, dan rahasia tetap di <code>~/.fuenzer-lab/.env</code> (mode 600) di server Anda, tidak pernah ditulis ke disk Lab atau log.',
    'faq.3': 'Bisakah ini mengerjakan tugas saya?',
    'faq.4':
      'Tidak. Fuenzer Lab menghasilkan draf terstruktur dan analisis statistik untuk ditinjau mahasiswa, bukan karya jadi untuk dikumpulkan. Selalu ikuti aturan kampus Anda tentang penggunaan AI.',
    'faq.5': 'Bahasa apa saja yang didukung?',
    'faq.6':
      'Laporan bisa dibuat dalam Bahasa Indonesia atau Inggris, dan Researcher mencari di OpenAlex dalam kedua bahasa.',
    'faq.7': 'Apakah bisa jalan di Windows?',
    'faq.8':
      'Bisa, <code>npx fuenzer-lab</code> dan CLI-nya berjalan di Windows (Node ≥ 22.19). Layanan latar belakang <code>systemd</code>/<code>pm2</code> dan <code>install.sh</code> ditujukan untuk Linux dan macOS.',
    'faq.9': 'Berapa biayanya?',
    'faq.10':
      'Fuenzer Lab sendiri gratis dan open source (Apache-2.0). Anda memakai API key LLM sendiri; pemanggilan serverless Archil sekitar $0,001 per proses penuh (paket Free hingga 5 disk), dan OpenAlex/Crossref gratis.',
    'faq.11': 'Apa bedanya dengan ChatGPT?',
    'faq.12':
      'ChatGPT dipakai sendiri-sendiri di halaman web. Fuenzer Lab memberi seluruh kelompok memori bersama di disk Archil lintas Telegram, Discord, Slack, dan CLI, memverifikasi setiap DOI lewat Crossref, dan menjalankan statistik Python sungguhan pada data yang kalian unggah.',
    'cta.1': 'Siap menjalankan Lab pertama kelompokmu?',
    'cta.2':
      'Mulai di lokal dengan satu perintah atau self-host di VPS 1 vCPU. Gratis dan open source (Apache-2.0).',
    'cta.3': 'Mulai cepat',
    'cta.4': 'Lihat di GitHub',
    'footer.docs': 'Dokumentasi',
    'footer.1': 'Open source · Apache-2.0',
    'byom.note':
      'Logo adalah merek dagang milik pemiliknya masing-masing dan hanya menunjukkan kompatibilitas, bukan dukungan resmi.',
    'footer.privacy': 'Kebijakan privasi',
    'footer.tos': 'Ketentuan layanan',
    'legal.back': 'Kembali ke beranda',
    'aria.menu': 'Buka menu',
    'consent.title': 'Persetujuan cookie',
    'consent.text':
      'Kami memakai cookie Google Analytics untuk melihat cara pengunjung memakai halaman ini. Opsional: halaman tetap berfungsi sama. <a class="underline" href="/privacy">Kebijakan privasi</a>',
    'consent.accept': 'Terima',
    'consent.decline': 'Tolak',
    'footer.cookies': 'Pengaturan cookie',
  },
};

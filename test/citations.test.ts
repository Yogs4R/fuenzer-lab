import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { finalizeReport } from '../src/agents/writer.js';
import {
  apaAuthors,
  apaInText,
  clean,
  splitName,
  toBibtex,
  type Reference,
} from '../src/tools/crossref.js';
import { chunkText } from '../src/channels/types.js';
import { sanitizeFilename } from '../src/core/labs.js';

const ref = (key: string, family: string, year: number): Reference => ({
  key,
  doi: `10.1/${key}`,
  title: 'T',
  authors: [{ family, given: 'A' }],
  year,
  type: 'journal-article',
  container: 'J',
  volume: null,
  issue: null,
  pages: null,
  publisher: null,
  url: '',
  apa: `${family}, A. (${year}). T. *J*.`,
  inText: `(${family}, ${year})`,
});

describe('citations', () => {
  it('turns [@key] into APA, drops unknown keys and images, and lists only cited works', () => {
    const md = [
      '# Title',
      'Claim [@smith2020a; @ghost2021x].',
      'Other [@lee2019b].',
      '![Figure 1. ok](analysis/charts/a.png)',
      '![Figure 2. fake](analysis/charts/missing.png)',
      '## References',
      'model-written list',
    ].join('\n');
    const out = finalizeReport(
      md,
      [ref('smith2020a', 'Smith', 2020), ref('lee2019b', 'Lee', 2019), ref('unused', 'Zed', 2022)],
      [{ file: 'analysis/charts/a.png' }],
      'en',
    );
    assert.match(out.markdown, /Claim \(Smith, 2020\)\./);
    assert.match(out.markdown, /Other \(Lee, 2019\)\./);
    assert.doesNotMatch(out.markdown, /ghost|missing\.png|model-written|Zed/);
    assert.deepEqual(out.dropped, ['ghost2021x']);
    assert.deepEqual(
      out.cited.map((r) => r.key),
      ['smith2020a', 'lee2019b'],
    );
    assert.ok(out.markdown.indexOf('Lee, A.') < out.markdown.indexOf('Smith, A.'), 'sorted');
    assert.match(out.markdown, /AI-assisted draft/);
  });

  it('formats APA authors and in-text citations', () => {
    assert.equal(apaAuthors([{ family: 'Smith', given: 'John Paul' }]), 'Smith, J. P.');
    assert.equal(
      apaAuthors([
        { family: 'A', given: 'B' },
        { family: 'C', given: 'D' },
      ]),
      'A, B., & C, D.',
    );
    assert.equal(
      apaInText([{ family: 'A' }, { family: 'B' }, { family: 'C' }], 2021),
      '(A et al., 2021)',
    );
    assert.deepEqual(splitName('Ns. Heribertus Handi'), { family: 'Handi', given: 'Heribertus' });
    assert.equal(clean('Teaching &amp; Learning'), 'Teaching & Learning');
  });

  it('strips nested and encoded tags but keeps comparison signs', () => {
    assert.equal(clean('<jats:title>Effect of <i>X</i></jats:title>'), 'Effect of X');
    assert.doesNotMatch(clean('a <<b>script>alert(1)<</b>/script> b'), /</);
    assert.doesNotMatch(clean('<scr<b>ipt>x</scr</b>ipt>'), /<\/?script/i);
    assert.equal(clean('&lt;script&gt;x&lt;/script&gt; y'), 'x y');
    assert.equal(clean('Effect at p &lt; .05 and n &gt; 30'), 'Effect at p < .05 and n > 30');
  });

  it('escapes BibTeX fields, backslashes first', () => {
    const bib = toBibtex({
      key: 'ana2024effect',
      doi: '10.1000/a_b',
      title: 'Grades {and} 50% of C:\\temp & more_',
      authors: [{ family: 'Ana', given: 'B.' }],
      year: 2024,
      type: 'journal-article',
      container: 'J. #1',
      volume: null,
      issue: null,
      pages: null,
      publisher: null,
      url: '',
      apa: '',
      inText: '',
    } as Reference);
    assert.match(bib, /title = \{\{Grades and 50\\% of C:\\textbackslash\{\}temp \\& more\\_\}\}/);
    assert.match(bib, /journal = \{J\. \\#1\}/);
    assert.match(bib, /doi = \{10\.1000\/a_b\}/);
  });
});

describe('helpers', () => {
  it('sanitizes upload names', () => {
    assert.equal(sanitizeFilename('../../etc/passwd.csv'), 'passwd.csv');
    assert.equal(sanitizeFilename('Data Survei (final).XLSX'), 'Data_Survei_final_.xlsx');
    assert.equal(sanitizeFilename('.env.csv'), 'env.csv');
  });

  it('chunks long text', () => {
    const parts = chunkText('a'.repeat(50) + '\n' + 'b'.repeat(50), 60);
    assert.equal(parts.length, 2);
    assert.ok(parts.every((p) => p.length <= 60));
  });
});

describe('pipeline summary', async () => {
  const { buildSummary, wantsAnalysis } = await import('../src/core/pipeline.js');
  it('warns when analysis was asked for but the Lab has no data', () => {
    const plan = {
      intent: 'research',
      language: 'id',
      needResearch: true,
      needAnalysis: false,
      title: 'T',
    };
    assert.ok(wantsAnalysis('cari 8 referensi sejak 2019 dan analisis datanya', plan));
    assert.ok(!wantsAnalysis('cari 8 referensi sejak 2019', plan));
    const text = buildSummary(plan as never, 8, null, null, '', { missingData: true });
    assert.match(text, /8 referensi terverifikasi DOI/);
    assert.match(text, /Belum ada data di Lab ini/);
  });
});

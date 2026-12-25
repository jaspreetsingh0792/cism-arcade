import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('the weekly UI check opens at most one pull request and cannot merge', () => {
  const workflow = read('.github/workflows/agent-ui.yml');
  assert.match(workflow, /cron: "0 5 \* \* 3"/);
  assert.match(workflow, /startswith\("agent\/ui-"\)/);
  assert.doesNotMatch(workflow, /pr merge|Bash\(gh:\*\)|Bash\(gh pr:\*\)|upload-artifact/);
  assert.match(workflow, /No note on \$name/, 'a run that skipped a screenshot fails');
  assert.match(read('agents/ui.md'), /Never merge\. One problem per pull request\./);
  assert.match(read('agents/README.md'), /\[ui\.md\]\(ui\.md\)/);
  assert.match(read('.gitignore'), /^\/ui-shots\/\n\/ui-after\/\n\/ui-notes\.md$/m);
});

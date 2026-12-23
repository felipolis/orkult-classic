/** The names a sample shows, in the reader's language. */
type SampleNames = { title: string; author: string; description: string; developerId: string };

/** The line a card carries in its ModulePrefs to name its developer. */
export function developerLine(developerId: string): string {
  return `<Optional feature="orkult.developer"><Param name="id">${developerId}</Param></Optional>`;
}

// The app of the manual: a button that counts, and how many each friend has. The tests take these
// files from the page and run them inside Orkult, so what a developer copies works.

export function sampleCard({ title, author, description, developerId }: SampleNames): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<Module>
  <ModulePrefs
    title="${title}"
    author="${author}"
    description="${description}"
    thumbnail="logo.png">
    <Require feature="opensocial-0.8" />
    ${developerLine(developerId)}
  </ModulePrefs>
  <Content type="url" view="canvas" href="canvas.html" />
</Module>`;
}

export function samplePage({ title }: Pick<SampleNames, 'title'>): string {
  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8">
    <title>${title}</title>
  </head>
  <body>
    <h1 id="name"></h1>
    <button id="add" type="button">+1</button>
    <ul id="friends"></ul>
    <script type="module" src="app.js"></script>
  </body>
</html>`;
}

export const SAMPLE_SCRIPT = `import { connect } from './orkult.js';

const orkult = connect();
if (!orkult) throw new Error('Open this app inside orkult');

const [me] = await orkult.people('viewer');
const mine = await orkult.getData('viewer', ['points']);
let points = Number(mine[me.userId]?.points ?? 0);

const name = document.querySelector('#name');
name.textContent = \`\${me.name}: \${points}\`;

document.querySelector('#add').addEventListener('click', async () => {
  points += 1;
  await orkult.setData('points', String(points));
  name.textContent = \`\${me.name}: \${points}\`;
});

const friends = await orkult.people('viewerFriends');
const theirs = await orkult.getData('viewerFriends', ['points']);
for (const friend of friends.filter((friend) => friend.hasApp)) {
  const line = document.createElement('li');
  line.textContent = \`\${friend.name}: \${theirs[friend.userId]?.points ?? 0}\`;
  document.querySelector('#friends').append(line);
}

await orkult.adjustHeight();`;

export const SAMPLE_ERRORS = `import { OrkultError } from './orkult.js';

try {
  await orkult.postActivity('...');
} catch (error) {
  if (error instanceof OrkultError && error.reason === 'tooMany') {
    // ...
  }
}`;

/** How an app's own server learns who is playing; "api" is where Orkult answers. */
export function sampleServer(api: string): string {
  return `const API = '${api}';
const MY_CARD = 'https://example.com/my-app/card.xml';

async function whoPlays(token) {
  const ask = async (path) => {
    const answer = await fetch(\`\${API}/\${path}\`, {
      headers: { authorization: \`Bearer \${token}\` },
    });
    if (!answer.ok) throw new Error(\`orkult: \${answer.status}\`);
    return (await answer.json()).entry;
  };
  const app = await ask('app');
  if (app.cardUrl !== MY_CARD) throw new Error('A token of another app');
  const [viewer] = await ask('people/@viewer/@self');
  return viewer;
}`;
}

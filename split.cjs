const fs = require('fs');
const vm = require('vm');
const crypto = require('crypto');

const file = 'backend/app.js';
const dir = 'backend/app-routes';

const raw = fs.readFileSync(file, 'utf8');
const s = raw.replace(/\r\n/g, '\n');

const hash = crypto
  .createHash('sha256')
  .update(s)
  .digest('hex');

if (
  hash !==
  'd1d73ea429779d1b4d25adf3b043b9aad2a294e0fd7380f642d40ec9cdb98ac3'
) {
  throw Error('Different app.js - stopped');
}

const babel = require('./frontend/node_modules/@babel/core');

const files = new Map();
const index = [];

let main = '';
let pos = 0;

babel.traverse(
  babel.parseSync(s, {
    babelrc: false,
    configFile: false
  }),
  {
    Program(p) {
      for (const q of p.get('body')) {
        const n = q.node;
        const e = n.expression;
        const c = e?.callee;
        const method = c?.property?.name;

        if (
          c?.object?.name !== 'app' ||
          !['post', 'get', 'put', 'patch', 'delete'].includes(method)
        ) continue;

        const url = e.arguments[0].value;

        let [, a, b] = url
          .replace(/^\/api\//, '/')
          .split('/');

        if (a === 'admin' && b) {
          a += '-' + b.split('-')[0];
        }

        if (!/^[a-z0-9-]+$/.test(a)) {
          throw Error(a);
        }

        const deps = new Set();

        q.traverse({
          ReferencedIdentifier(t) {
            const k = t.node.name;
            const binding = t.scope.getBinding(k);

            if (
              binding?.scope === p.scope ||
              (
                !binding &&
                ['require', '__dirname', '__filename'].includes(k)
              )
            ) {
              deps.add(k);
            }
          }
        });

        const args = '{ ' + [...deps].join(', ') + ' }';
        const key = method + n.loc.start.line;

        const head =
          (files.get(a) || '') +
          '\nexports.' + key +
          ' = function(' + args + '){\n';

        index.push([
          method,
          url,
          a + '.js',
          head.split('\n').length
        ].join('\t'));

        files.set(
          a,
          head + s.slice(n.start, n.end) + '\n}\n'
        );

        main +=
          s.slice(pos, n.start) +
          "require('./app-routes/" + a + "')." +
          key + "(" + args + ");";

        pos = n.end;
      }

      p.stop();
    }
  }
);

main += s.slice(pos);

if (index.length !== 327) {
  throw Error('Route count incorrect');
}

new vm.Script(main);

for (const code of files.values()) {
  new vm.Script(code);
}

if (process.argv[2] === 'apply') {
  const save = (f, x) =>
    fs.writeFileSync(f, x, { flag: 'wx' });

  if (fs.existsSync(dir)) {
    throw Error('app-routes exists');
  }

  save(file + '.before-split.bak', raw);

  fs.mkdirSync(dir);

  for (const [name, code] of files) {
    save(dir + '/' + name + '.js', code);
  }

  save(dir + '/INDEX.tsv', index.join('\n'));

  save(file + '.tmp', main);

  fs.renameSync(file + '.tmp', file);

  console.log('Applied successfully');
}

console.log('Routes:', index.length);
console.log('Files:', files.size);
console.log('New app.js lines:', main.split('\n').length);
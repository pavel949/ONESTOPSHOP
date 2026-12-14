import ts from 'typescript';
import { relative, dirname, resolve } from 'node:path';
import type { Plugin } from 'vite';
import originals from '../src/locales/static.json';

// Only literal UI copy. Never translate values, editable text, IDs or runtime user data.
export function localizedJsx(): Plugin {
  return {
    name: 'localize-static-copy',
    enforce: 'pre',
    transform(code, id) {
      if (
        !id.endsWith('.tsx') ||
        !id.startsWith(resolve('src') + '/') ||
        id.endsWith('/i18n.tsx')
      )
        return;
      const source = ts.createSourceFile(
        id,
        code,
        ts.ScriptTarget.Latest,
        true,
      );
      const edits: Array<[number, number, string]> = [];
      function walk(n: ts.Node) {
        if (ts.isJsxText(n) && ts.isJsxElement(n.parent)) {
          const tag = n.parent.openingElement.tagName.getText();
          if (
            !/^[a-z]/.test(tag) ||
            [
              'option',
              'textarea',
              'pre',
              'code',
              'script',
              'style',
              'svg',
              'title',
            ].includes(tag)
          )
            return;
          const text = n.text.trim().replace(/\s+/g, ' ');
          if (!text || text.includes('&') || text.length > 650) return;
          const en = Object.hasOwn(originals, text)
            ? originals[text as keyof typeof originals]
            : text;
          if (!/[a-zA-Z]{2,}/.test(en) || /[а-яА-Я]|https?:|@/.test(en)) return;
          const a =
            n.getFullStart() + n.text.length - n.text.trimStart().length;
          edits.push([
            a,
            a + n.text.trim().length,
            '<StaticLocalizedCopy ru={' +
              JSON.stringify(text) +
              '} en={' +
              JSON.stringify(en) +
              '}/>',
          ]);
        }
        ts.forEachChild(n, walk);
      }
      walk(source);
      if (!edits.length) return;
      for (const [a, b, s] of edits.reverse())
        code = code.slice(0, a) + s + code.slice(b);
      let path = relative(dirname(id), resolve('src/i18n'));
      if (!path.startsWith('.')) path = './' + path;
      return {
        code:
          code +
          '\nimport {StaticLocalizedCopy} from ' +
          JSON.stringify(path) +
          ';\n',
        map: null,
      };
    },
  };
}

import * as vscode from 'vscode';
import * as utils from './utils';

const DISPLAY_NAME = 'Native-ASCII Converter';

const COMMENT_PREFIX = '#';

export function activate(context: vscode.ExtensionContext) {

  // テキストエディターを開いてるときときに実行可能なコマンドを登録

  context.subscriptions.push(
    vscode.commands.registerTextEditorCommand(
      'extension.convertNativeToAscii', handle(convertNativeToAscii))
  );

  context.subscriptions.push(
    vscode.commands.registerTextEditorCommand(
      'extension.convertAsciiToNative', handle(convertAsciiToNative))
  );

  registerListeners();
}

export function deactivate() {}

// アクティブドキュメントの内容をUnicodeエンコード変換する
const convertNativeToAscii = () : void => {
  const lowerCase = utils.getConfigParameter('letter-case') === 'Lower case';
  const commentConversion = utils.getConfigParameter('comment-conversion');

  const newText = utils.getFullText()
    .split(/\r?\n/g)
    .map(line => {
      if (!commentConversion && line.startsWith(COMMENT_PREFIX)) {
        return line;
      } else {
        return utils.nativeToAscii(line, lowerCase);
      }
    })
    .join(utils.getEol());

  utils.setFullText(newText);
};

// アクティブドキュメントの内容をUnicodeデコード変換する
const convertAsciiToNative = () : void => {
  const newText = utils.asciiToNative(utils.getFullText());
  utils.setFullText(newText);
};

// 変換処理関数をラップして、エラーハンドリングを行う
const handle = (func : Function) => {
  return () => {
    try {
      func();
    } catch (e) {
      console.error(DISPLAY_NAME, e);
      if (e.message) {
        vscode.window.showErrorMessage(`[${DISPLAY_NAME}] ${e.message}`);
      }
    }
  };
};

// テキストファイルイベントのリスナー登録
const registerListeners = () : void => {

  // 保存時の自動変換
  vscode.workspace.onWillSaveTextDocument(event => {
    const document = event.document;
    const editor = vscode.window.activeTextEditor;
    if (!editor || document !== editor.document
        || !utils.getConfigParameter('auto-conversion-on-save')
        || !utils.isActiveDocumentPropertiesFile()) {
      return;
    }

    // Only edit the characters being escaped so VS Code can track selections.
    const lowerCase = utils.getConfigParameter('letter-case') === 'Lower case';
    const convertComments = utils.getConfigParameter('comment-conversion');
    const edits: vscode.TextEdit[] = [];
    for (let line = 0; line < document.lineCount; line++) {
      const text = document.lineAt(line).text;
      if (!convertComments && text.startsWith(COMMENT_PREFIX)) {
        continue;
      }
      const nonAscii = /[^\x00-\x7f]+/g;
      let match;
      while ((match = nonAscii.exec(text)) !== null) {
        const range = new vscode.Range(line, match.index, line, nonAscii.lastIndex);
        edits.push(vscode.TextEdit.replace(range, utils.nativeToAscii(match[0], lowerCase)));
      }
    }
    if (edits.length) {
      event.waitUntil(Promise.resolve(edits));
    }
  });

  // アクティブ時の自動変換
  vscode.window.onDidChangeActiveTextEditor(textEditor => {

    if (vscode.window.activeTextEditor
        && utils.getConfigParameter('auto-conversion-on-activate')
        && utils.isActiveDocumentPropertiesFile()) {
      handle(convertAsciiToNative)();
    }
  });
};

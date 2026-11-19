// TypeScript を GAS に送る 1 つの JavaScript ファイルにまとめる設定．
// clasp 3.x は TypeScript を変換しないため，ここで dist/ に変換結果と appsscript.json を出力し，
// clasp push は dist/ だけを送る（.clasp.json の rootDir）．
import { readFileSync } from "node:fs";
import esbuild from "rollup-plugin-esbuild";

// GAS は ES Modules の export 文を解釈できない．Rollup は入口で export した関数を
// 名前を変えずにトップレベルの function 宣言として残し，末尾に export 文を 1 つだけ付けるので，
// その export 文を出力から取り除く．
const stripExports = () => ({
  name: "strip-exports",
  renderChunk(code) {
    return { code: code.replace(/^export \{[^}]*\};?[ \t]*$/m, ""), map: null };
  },
});

// GAS のマニフェスト（appsscript.json）を dist/ に複製する
const copyManifest = () => ({
  name: "copy-manifest",
  buildStart() {
    this.addWatchFile("appsscript.json");
  },
  generateBundle() {
    this.emitFile({
      type: "asset",
      fileName: "appsscript.json",
      source: readFileSync("appsscript.json", "utf8"),
    });
  },
});

// スプレッドシートのサイドバーに表示する使い方（src/ui/usage.html）を dist/ に出力する．
// GAS にはプロジェクトのファイルを URL で配る仕組みがなく，HTML から別の CSS ファイルを読み込めない．
// そのため，usage.html の <link rel="stylesheet" href="usage.css" /> を，usage.css の中身を入れた
// <style> に置き換えて1つのファイルにする．
// clasp push は dist/ の .html を GAS の HTML ファイル（usage）として送る．
const USAGE_CSS_LINK = '<link rel="stylesheet" href="usage.css" />';
const copyUsage = () => ({
  name: "copy-usage",
  buildStart() {
    this.addWatchFile("src/ui/usage.html");
    this.addWatchFile("src/ui/usage.css");
  },
  generateBundle() {
    const html = readFileSync("src/ui/usage.html", "utf8");
    if (!html.includes(USAGE_CSS_LINK)) {
      this.error(`src/ui/usage.html に ${USAGE_CSS_LINK} がありません。`);
    }
    const css = readFileSync("src/ui/usage.css", "utf8");
    this.emitFile({
      type: "asset",
      fileName: "usage.html",
      source: html.replace(USAGE_CSS_LINK, () => `<style>\n${css}</style>`),
    });
  },
});

export default {
  input: "src/main.ts",
  output: {
    file: "dist/main.js",
    format: "es",
  },
  plugins: [
    // GAS の V8 ランタイムが解釈できる構文に下げる．日本語の文字列は \u エスケープせずに残す
    esbuild({ target: "es2019", charset: "utf8" }),
    stripExports(),
    copyManifest(),
    copyUsage(),
  ],
};

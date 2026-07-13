# FileBox

ブラウザからファイルをアップロードし、一覧・プレビューできるシンプルなアプリ。

## 機能

- **アップロード**: ドラッグ＆ドロップまたはクリックで選択（複数可、最大 500MB/ファイル）
- **一覧**: ファイル名・サイズ・更新日時を表示
- **タグ・メモ**: 各ファイルにタグ（複数）とメモを付けられる（「編集」ボタン）
- **検索・絞り込み**: ファイル名・タグ・メモを対象にした検索ボックスと、タグチップのクリックによる絞り込み
- **プレビュー**: 画像 / PDF / 動画 / 音声 / テキスト系はブラウザ内で表示。それ以外はダウンロード
- **削除・ダウンロード**

## 起動（Docker）

```sh
mkdir -p data          # 初回のみ（アップロード先。ホスト側に永続化される）
docker compose up -d --build
```

http://localhost:3100 を開く。

## 起動（ローカル）

```sh
npm install
npm start              # http://localhost:3100
```

## 構成

- `server.js` — Express + Multer。アップロード / 一覧 / 配信 / 削除 API
- `public/index.html` — フロントエンド（依存なしの素の HTML/JS）
- 保存先はコンテナ内 `/data`（`DATA_DIR` で変更可）。compose では `./data` にマウント

## API

| メソッド | パス | 説明 |
|---|---|---|
| POST | `/api/upload` | `files` フィールド（multipart）でアップロード |
| GET | `/api/files` | ファイル一覧（JSON） |
| GET | `/files/:name` | ファイル本体（`?download` で強制ダウンロード） |
| PUT | `/api/files/:name/meta` | タグ・メモの更新（`{"tags": [...], "memo": "..."}`） |
| DELETE | `/api/files/:name` | 削除（タグ・メモも削除） |

タグ・メモは `data/.meta.json` に保存され、ファイルと同じボリュームに永続化される。

# FileBox

ブラウザからファイルをアップロードし、一覧・プレビューできるシンプルなアプリ。

## 機能

- **アップロード**: ドラッグ＆ドロップまたはクリックで選択（複数可、最大 500MB/ファイル）
- **一覧**: 「☰ リスト」「▦ グリッド」ボタンで表示を切り替え（選択はブラウザに記憶される）
  - グリッド: 画像をカード幅いっぱいに大きく表示（スマホは1列、PCは2〜3列）
  - リスト: 48pxのサムネイル付きの詰まった表。狭い画面ではサイズ・更新日時をファイル名の下に折り込む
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

## トラブルシューティング

**アップロードで `EACCES: permission denied, open '/data/...'` になる**

ホスト側の `data/` ディレクトリの所有者が root になっている（`mkdir -p data` せずに
`docker compose up` すると、Docker が root 所有で自動作成するため）。コンテナは
UID 1000 の `node` ユーザーで動くので、ホスト側で所有者を合わせれば直る:

```sh
sudo chown -R 1000:1000 data
```

コンテナ再起動は不要。サーバー起動時のログにも書き込み不可の警告が出る。

**`git pull` したのに動作が変わらない**

`docker compose up` は既存イメージを使い回すため、コード反映には再ビルドが必要:

```sh
docker compose up -d --build
```

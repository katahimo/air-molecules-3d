# 分子モデル教材

空気や水の分子を長さ 1 億倍に拡大し、ブラウザー上の 3D モデルで動かして観察する教材。

公開ページ：https://bunshi.katahimo.com/

## 教材一覧

| ページ | 内容 |
|---|---|
| [air_quiz.html](air_quiz.html) | 予想問題。1 辺 10 nm の箱に入る空気の分子の数を予想する |
| [air_molecules.html](air_molecules.html) | 空気分子モデル 3D。窒素 22・酸素 5・水 1 分子。温度・再生速度・分子の大きさを変更でき、速さの分布をマクスウェル・ボルツマン分布と比較する |
| [water_states.html](water_states.html) | 氷・水・水蒸気の分子モデル 3D。氷 Ih（−10 ℃）、液体の水（25 ℃）、水蒸気（100 ℃・1 気圧）の分子の配置と運動を比較する |

[index.html](index.html) は教材一覧のページ。

## 説明文の切り替え

一覧と 2 つの 3D モデルのページの説明文は 2 種類ある。予想問題（air_quiz.html）は小学生向けの 1 種類だけ。

- **くわしい**：中学・高校・一般向け。数値と式を含む
- **やさしい**：小学生向け。ふりがな付き

ページ右上のボタンで切り替える。選択はブラウザーの localStorage（キー `airModelTextMode`）に保存され、全ページで共有される。
URL に `?mode=detail` または `?mode=easy` を付けると、その説明文で開く。

## 動作環境

- WebGL に対応したブラウザー（Chrome、Edge、Firefox、Safari の最新版）
- インターネット接続（three.js と Rapier を CDN から読み込むため）

## ローカルでの実行

ビルドは不要。リポジトリのフォルダーで HTTP サーバーを起動し、ブラウザーで開く。

```sh
python -m http.server 8000
```

http://localhost:8000/ を開く。

## 技術構成

- 描画：[three.js](https://threejs.org/) 0.160.0
- 物理演算
  - air_molecules.html：[Rapier](https://rapier.rs/) 3D（`@dimforge/rapier3d-compat` 0.14.0）の剛体シミュレーション
  - water_states.html：独自の分子動力学計算（Lennard-Jones 力、近傍リスト、時間刻み 0.004 ps）
- 各ページは 1 つの HTML ファイルで完結する。ライブラリは import map で unpkg から読み込む

## 物理モデルの概要

共通

- 長さは実寸の 1×10<sup>8</sup> 倍。時間は表示 1 秒を実時間の 1〜100 ps に引き伸ばす
- 初期速度はマクスウェル・ボルツマン分布から抽出する

air_molecules.html

- 原子は van der Waals 半径（Bondi, 1964）の剛体球。分子は結合距離・結合角を固定した剛体
- 衝突は反発係数 1・摩擦 0 の完全弾性衝突。分子間引力と重力は扱わない

water_states.html

- 水分子間の水素結合を等方的な Lennard-Jones 力（σ = 2.8 Å、ε/k = 600 K）で近似する

詳細は各ページの説明（air_molecules.html は ⓘ アイコンの解説）を参照。

## 教材の追加手順

1. 新しい HTML ファイルをリポジトリの直下に置く
2. [index.html](index.html) の配列 `PAGES` に項目を追加する（リンク先、原子の色、「くわしい」「やさしい」それぞれのタイトル・説明・タグ）
3. この README の教材一覧に行を追加する
4. `main` ブランチに push すると GitHub Pages に反映される

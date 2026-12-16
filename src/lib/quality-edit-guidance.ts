export function qualityCheckEditGuidance(checkId: string) {
  if (checkId.startsWith("title-")) {
    return "修正先: タイトル。テーマ、一次情報、読者の判断軸が伝わる表現にします。";
  }

  if (checkId.startsWith("meta-description-")) {
    return "修正先: メタディスクリプション。検索結果で読む理由が伝わるよう、記事固有の判断軸、一次情報、対象読者を短く入れます。";
  }

  if (checkId.startsWith("image-alt-")) {
    return "修正先: 生成画像。再生成または差し替え時に、記事テーマ、図解内容、読者が見るべき判断軸が伝わるaltにします。";
  }

  if (checkId === "faq-count") {
    return "修正先: FAQ。読者の不安、比較、次の行動に答える質問を追加します。";
  }

  if (checkId === "faq-answer-specificity") {
    return "修正先: FAQ回答。条件、例、注意点、判断基準を足します。";
  }

  if (checkId.startsWith("faq-")) {
    return "修正先: FAQ質問。テーマ、一次情報、競合差分に基づく具体的な問いにします。";
  }

  if (checkId === "article-structure-faq") {
    return "修正先: 本文HTML。記事の中心を質問のH2見出しと回答に組み替え、条件、例外、比較、次の行動まで答えるQ&Aを3組以上そろえます。末尾の補足FAQとは別です。";
  }

  if (checkId === "article-structure-comparison") {
    return "修正先: 本文HTML。表だけでなく記事全体を比較軸と選択基準で構成し、条件ごとの選び方を示します。";
  }

  if (checkId === "article-structure-problem-solution") {
    return "修正先: 本文HTML。問題、原因、対処方法、判断基準、行動を順に示します。";
  }

  if (checkId === "article-structure-case") {
    return "修正先: 本文HTML。具体的な状況、前提条件、選択肢、判断の分かれ目を中心に組み替え、仮想事例は仮定と明示します。";
  }

  if (checkId === "article-structure-textbook") {
    return "修正先: 本文HTML。概念、選択肢、判断基準、条件・例外、注意点を見出しと箇条書きまたは表で体系的に整理します。";
  }

  if (checkId === "audience-fit-btoc") {
    return "修正先: 本文HTML。専門語を一般読者向けに説明し、日常で確認できる変化、選択肢、注意点、相談の目安を示します。";
  }

  if (checkId === "audience-fit-btob") {
    return "修正先: 本文HTML。経営者・担当者が比較できる選択肢、適用条件、費用・期間、リスク、確認事項を示します。";
  }

  if (checkId === "primary-info-digestion") {
    return "修正先: 本文HTML。一次情報の事実と条件を保ちつつ、読者向けの判断材料や注意点へ言い換えます。";
  }

  if (checkId === "reference-info-digestion") {
    return "修正先: 本文HTML。参照元の事実は保ち、定義、条件、注意点として再構成します。機関名や資料名は本文に書かず、参考資料・出典に任せます。";
  }

  if (checkId === "target-reader-reflection") {
    return "修正先: 本文HTML。想定読者の課題、立場、判断基準が分かる表現を冒頭、見出し、具体例、FAQに戻します。";
  }

  if (checkId === "search-intent-reflection") {
    return "修正先: 本文HTML。検索意図に含まれる疑問、比較軸、次の行動を結論、本文、FAQで明確に答えます。";
  }

  if (checkId === "competitor-insight-digestion") {
    return "修正先: 本文HTML。競合文を写さず、比較軸、不足論点、差別化ポイントへ再構成します。";
  }

  if (checkId.includes("reference")) {
    return "修正先: 本文HTML。参照情報の固有語彙を、定義、判断基準、具体例、注意点に戻します。";
  }

  if (checkId.includes("competitor")) {
    return "修正先: 本文HTML。競合情報を比較軸、不足論点、差別化ポイントとして整理します。";
  }

  if (checkId === "target-length-alignment") {
    return "修正先: 本文HTML。指定文字数に合わせて、具体例、判断基準、注意点、不要な重複表現を増減します。";
  }

  if (checkId === "answer-first") {
    return "修正先: 本文HTML。最初の見出しの前に、読者がまず知りたい答えや最初に判断することを2〜3文で書きます。「結論」「つまり」などの決まった語は要りません。";
  }

  if (checkId === "definition") {
    return "修正先: 本文HTML。冒頭付近に「〇〇とは...」型の短い定義文を追加し、AIが引用しやすい一文にします。";
  }

  if (checkId === "editorial-headings") {
    return "修正先: 本文HTML。「重要なポイント」「メリット」「まとめ」型の見出しを、判断軸、失敗例、比較観点が伝わる表現に変えます。";
  }

  if (checkId === "section-specificity") {
    return "修正先: 本文HTML。本文が短いH2/H3に、その見出しで読者が知りたい説明や具体例を書き足します。";
  }

  if (checkId === "concrete-detail") {
    return "修正先: 本文HTML。抽象説明だけで終わらせず、数字、現場例、判断基準、失敗例を少なくとも2種類追加します。";
  }

  if (checkId === "editorial-evidence") {
    return "修正先: 本文HTML。現場例、判断基準、注意点、体制、費用感、参照元の扱いを複数入れ、編集者が確認した記事に近づけます。";
  }

  if (checkId === "structured-elements") {
    return "修正先: 本文HTML。読者が比較・確認しやすいように、箇条書きとFAQの両方を本文内に追加します。";
  }

  if (checkId === "unsupported-claims") {
    return "修正先: 本文HTML。『必ず』『圧倒的』『最適』などの強い断定を、根拠、条件、対象範囲、確認時点つきの表現に直します。";
  }

  if (checkId === "source-awareness") {
    return "修正先: 本文HTML。参照元で確認できる事実と未確認の解釈を分け、確認が必要な点は条件や時点を添えて書きます。出典は記事末尾の参考資料・出典に自動で載ります。";
  }

  if (checkId === "theme-keyword-reflection") {
    return "修正先: 本文HTML。入力テーマ・キーワードの固有語彙を、タイトル、冒頭、見出し、FAQのいずれかに自然に戻します。";
  }

  if (checkId === "primary-info-reflection") {
    return "修正先: 本文HTML。一次情報で確認できる経験、相談傾向、具体的な観察内容、支援時の判断基準を本文に反映します。";
  }

  if (checkId === "primary-info-opening-placement") {
    return "修正先: 本文HTML。一次情報の主要な論点を、冒頭の結論・定義・読者の判断材料にも反映します。";
  }

  if (checkId === "cta-reflection") {
    return "修正先: 本文HTML。入力された結び文章/CTAの意図を、記事末尾の自然な次アクションとして反映します。";
  }

  if (checkId === "generic-opening-frame") {
    return "修正先: 本文HTML。冒頭をテンプレ導入ではなく、結論、定義、入力で確認できる具体的な経験、条件から書き出します。";
  }

  if (checkId === "generic-opening-density") {
    return "修正先: 本文HTML。冒頭400字以内の汎用句を減らし、参照情報、一次情報、現場で見た条件、読者の判断材料から始めます。";
  }

  if (checkId === "generic-ending-frame") {
    return "修正先: 本文HTML。末尾の定型句を削り、記事固有の判断基準、次に確認する情報、問い合わせ前の準備事項に置き換えます。";
  }

  if (checkId === "generic-phrases") {
    return "修正先: 本文HTML。「近年」「一般的に」「わかりやすく解説」などの汎用表現を削り、参照元の事実、一次情報、判断基準、現場例へ置き換えます。";
  }

  if (checkId === "verbose-ai-phrasing") {
    return "修正先: 本文HTML。「することができます」型の冗長な述語を、「〜できます」のように文に合った短い述語に直します。";
  }

  if (checkId === "repeated-expression") {
    return "修正先: 本文HTML。「重要です」「必要があります」など同じ言い回しの繰り返しを減らし、近い文で同じ表現が続かないよう、条件、理由、次の行動を示す言い方に一部を置き換えます。";
  }

  if (checkId === "abstract-noun-ending") {
    return "修正先: 本文HTML。「〜が焦点です」「〜が論点です」のような締め方を、読者が何を確認・判断するかを動詞で書く文に直します。例: 「支払い予定が焦点です。」→「支払いがいつ発生するかを確認する必要があります。」";
  }

  if (checkId === "numeric-claim-support") {
    return "修正先: 本文HTML。数字の近くに、入力で確認できる出典、対象、条件、時点を補います。『約』『目安』だけでは根拠になりません。";
  }

  if (checkId === "source-url-presence") {
    return "修正先: 参考資料・出典。記事末尾の参考資料・出典に出典URLが載っているかを確認し、機関名と資料名を整えます。本文に出典リンクを書き足す必要はありません。";
  }

  if (checkId === "heading-storyline") {
    return "修正先: 本文HTML。まず/次に型の見出しを、判断、失敗、比較、現場差分が伝わる見出しへ変えます。";
  }

  if (checkId === "opening-heading-angle") {
    return "修正先: 本文HTML。冒頭で定義を書いた直後の最初のH2/H3は、同じ定義の言い換えではなく、読者の最初の判断、失敗パターン、比較軸、運用チェックポイントが伝わる見出しに変えます。";
  }

  if (checkId === "sentence-length") {
    return "修正先: 本文HTML。長い一文を、結論、条件、例外、具体例に分けて短くします。";
  }

  if (checkId === "sentence-variety") {
    return "修正先: 本文HTML。同じ語尾が続く段落を分け、断定、条件、例外、問い、短い具体例を混ぜて抑揚を出します。";
  }

  if (checkId === "connector-variety") {
    return "修正先: 本文HTML。「また」「さらに」「そのため」の連続を減らし、接続語なしの短文、現場例、条件文で段落を始めます。";
  }

  if (checkId === "sentence-frame-variety") {
    return "修正先: 本文HTML。「結論として」「具体的には」型の文頭を減らし、入力で確認できる具体例、比較、失敗例、例外から自然に書き出します。";
  }

  if (checkId === "comparison-table") {
    return "修正先: 本文HTML。表に判断基準、比較軸、条件、費用、期間、担当、注意点を入れます。";
  }

  return "修正先: 本文HTML。一般論を減らし、具体例、判断基準、注意点、確認が必要な点の扱いを足します。";
}

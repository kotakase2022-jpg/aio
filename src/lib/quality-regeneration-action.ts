export const UNKNOWN_QUALITY_REGENERATION_ACTION =
  "診断された問題に対して、本文・タイトル・FAQの該当箇所を特定し、参照情報、一次情報、競合差分、具体例、注意点を補って自然に書き直す。";

export function qualityRegenerationAction(checkId: string) {
  if (checkId.startsWith("title-")) {
    return "タイトルを、テーマ・一次情報・読者の判断軸が一目で分かる具体表現に変える。";
  }

  if (checkId.startsWith("meta-description-")) {
    return "メタディスクリプションを50〜160文字程度に整え、汎用句を削り、記事固有の判断軸・一次情報・対象読者にとって読む理由を短く入れる。";
  }

  if (checkId.startsWith("image-alt-")) {
    return "画像altを「画像」「hero image」などの汎用説明にせず、記事テーマ、図解内容、読者が見るべき判断軸が分かる短い説明にする。";
  }

  if (checkId === "article-structure-faq") {
    return "body_htmlの中心を質問H2と回答に組み替え、条件、例外、比較、次の行動まで答えるQ&Aを3組以上そろえる。末尾の補足FAQは指定の有無に従い、本文の質問と重複させない。";
  }

  if (checkId === "article-structure-comparison") {
    return "記事全体を比較軸と選択基準で構成し、複数の選択肢を同じ条件で比べて、条件ごとの選び方を示す。表だけの比較で終わらせない。";
  }

  if (checkId === "article-structure-problem-solution") {
    return "問題、原因、対処方法、判断基準、行動の順に本文を構成し、読者が取る具体的な行動まで示す。";
  }

  if (checkId === "article-structure-case") {
    return "具体的な状況、前提条件、選択肢、判断の分かれ目を中心に組み替え、仮想事例は実績と誤認されないよう仮定と明示する。";
  }

  if (checkId === "article-structure-textbook") {
    return "概念、選択肢、判断基準、条件・例外、注意点を見出しと箇条書きまたは表で体系的に整理する。";
  }

  if (checkId === "audience-fit-btoc") {
    return "専門語を一般読者向けに説明し、日常で確認できる変化、選択肢、注意点、相談の目安を示す。";
  }

  if (checkId === "audience-fit-btob") {
    return "経営者・担当者が比較できる選択肢、適用条件、費用・期間、リスク、確認事項を示す。";
  }

  if (checkId === "answer-first") {
    return "最初の見出しの前に、読者がまず知りたい答えや最初に判断することを2〜3文の導入として書き、背景説明や前置きから始めない。";
  }

  if (checkId === "generic-opening-frame") {
    return "冒頭を背景説明から始めず、結論、定義、入力で確認できる具体的な経験、条件のいずれかで書き出す。In today's fast-paced digital landscape、ever-evolving landscape型の英語定型導入も削る。";
  }

  if (checkId === "generic-opening-density") {
    return "冒頭400字以内の近年、一般的に、本記事では等を削り、参照情報、一次情報、現場で見た条件、読者の判断材料から書き出す。";
  }

  if (checkId === "generic-ending-frame") {
    return "末尾の定型句を削り、記事固有の判断基準、次に確認する情報、問い合わせ前の準備事項へ置き換える。";
  }

  if (checkId === "generic-phrases") {
    return "近年、一般的に、多くの場合、注目されています、わかりやすく解説、効率化につながります、品質向上につながります、today's fast-paced digital landscape、today's rapidly evolving landscape、comprehensive guide、delve into、navigate the complexities、unlock the potential、in conclusion、it is worth noting that、at the end of the day等の汎用句を削り、参照元の事実、一次情報、固有名詞、現場例、判断基準に置き換える。";
  }

  if (checkId === "verbose-ai-phrasing") {
    return "することができます、することが可能です等の冗長な述語を、「〜できます」のように文に合った短い述語に直し、主語と判断を明確にする。";
  }

  if (checkId === "repeated-expression") {
    return "重要です、必要があります等の自然な表現は使ってよいが、同じ言い回しや語尾を近い文で繰り返さず、条件、理由、次の行動を示す別の言い方に一部を言い換える。";
  }

  if (checkId === "abstract-noun-ending") {
    return "〜が焦点です、〜が論点です、〜が鍵です型の抽象名詞で締める文を、読者が確認・判断・行動することを動詞で書く文に直す（例: 支払い予定が焦点です → 支払いがいつ発生するかを確認する必要があります）。主語と述語を明確にし、読み返さずに理解できる日本語にする。";
  }

  if (checkId === "sentence-variety") {
    return "同じ語尾が続く段落を分割し、断定、条件、例外、問いかけを混ぜて抑揚を出す。";
  }

  if (checkId === "connector-variety") {
    return "また、さらに、そのため等の連続を減らし、短い結論文、現場例、条件文で段落を始める。";
  }

  if (checkId === "sentence-frame-variety") {
    return "結論として、具体的には等の定型文頭を減らし、入力で確認できる具体例、比較、失敗例から段落を始める。";
  }

  if (checkId === "numeric-claim-support") {
    return "数字の近くに、入力で確認できる出典、対象、条件、時点を添える。約、目安、条件により等の語だけを足して根拠扱いしない。";
  }

  if (checkId === "unsupported-claims") {
    return "必ず、完全に、誰でも等の強い断定を弱め、根拠、条件、例外、未確認情報の扱いを添える。";
  }

  if (checkId === "heading-storyline") {
    return "まず/次に/最後に型の見出しを、判断、失敗、比較、現場差分が伝わる見出しに置き換える。";
  }

  if (checkId === "editorial-headings") {
    return "重要なポイント、メリット等の見出しを、読者の判断、失敗、比較軸が分かる見出しに変える。";
  }

  if (checkId === "opening-heading-angle") {
    return "冒頭で定義を書いた直後の最初のH2/H3を、定義の言い換えではなく、読者の最初の判断、失敗パターン、比較軸、運用チェックポイントが伝わる見出しへ置き換える。";
  }

  if (checkId === "sentence-length") {
    return "長い一文を、結論、条件、例外、具体例に分けて短くする。";
  }

  if (checkId === "concrete-detail") {
    return "数字、固有名詞、現場例、担当、費用、期間、失敗例を増やして抽象論を減らす。";
  }

  if (checkId === "editorial-evidence") {
    return "入力で確認できる具体的な経験、判断基準、失敗/リスク、体制・費用・期間、条件・注意点を複数種類入れる。";
  }

  if (checkId === "section-specificity") {
    return "本文が短いH2/H3に、その見出しで読者が知りたい説明や具体例を、自然な文で書き足す。";
  }

  if (checkId === "structured-elements") {
    return "本文に箇条書きとFAQを入れ、読者が比較・確認・次の行動を取りやすい構造にする。";
  }

  if (checkId === "definition") {
    return "冒頭近くに、AI検索が引用しやすい「〇〇とは...」型の短い定義文を入れる。";
  }

  if (checkId === "comparison-table") {
    return "表を項目/内容だけで終えず、判断基準、比較軸、条件、費用、期間、担当、注意点を入れる。";
  }

  if (checkId === "target-length-alignment") {
    return "指定文字数に合わせて、参照情報・一次情報・競合差分にもとづく具体例や判断基準を増減する。";
  }

  if (checkId === "primary-info-reflection") {
    return "一次情報で確認できる経験、相談傾向、具体的な観察内容、判断基準を、読者向けの自然な表現で冒頭と関連する見出しに反映する。";
  }

  if (checkId === "primary-info-opening-placement") {
    return "一次情報の主要な論点を、冒頭400字以内の結論、定義、読者の判断材料に反映し、後半だけで触れる一般論を避ける。";
  }

  if (checkId === "primary-info-digestion") {
    return "一次情報を丸写しせず、事実と条件は保って読者向けの判断材料、例外、注意点に言い換える。";
  }

  if (checkId === "reference-info-reflection") {
    return "参照情報の固有語彙を、定義、条件、判断基準、具体例、注意点として本文に戻す。";
  }

  if (checkId === "reference-info-digestion") {
    return "参照情報を丸写しせず、事実関係は保って定義、条件、注意点として再構成する。参照元の機関名や資料名は本文に書かず、sourcesに入れる。";
  }

  if (checkId === "competitor-insight-reflection") {
    return "競合情報を、比較軸、不足論点、差別化ポイントとして本文に戻す。";
  }

  if (checkId === "competitor-insight-digestion") {
    return "競合文を写さず、競合の主張を比較材料と自社記事の差別化論点に言い換える。";
  }

  if (checkId === "cta-reflection") {
    return "結び文章/CTAの固有語彙を、本文末尾の自然な誘導文として必ず戻す。";
  }

  if (checkId === "theme-keyword-reflection") {
    return "テーマ・キーワードの固有語彙を、タイトル、冒頭、見出し、FAQへ自然に戻す。";
  }

  if (checkId === "target-reader-reflection") {
    return "想定読者の課題、立場、判断基準が分かる表現を、冒頭、見出し、具体例、FAQに戻す。";
  }

  if (checkId === "search-intent-reflection") {
    return "検索意図に含まれる知りたいこと、比較軸、次の行動を、結論、本文、FAQで明確に答える。";
  }

  if (checkId === "source-awareness") {
    return "未確認情報を断定せず、照合状況や未確認の扱いを本文に明記する。出典の機関名や資料名は本文に書かず、sourcesに入れる。";
  }

  if (checkId === "source-url-presence") {
    return "記事で使った参照URLをsourcesに入れ、機関名をpublisher、資料名をtitleに分ける。本文には出典リンクや参考資料セクションを書かない。";
  }

  if (checkId.startsWith("faq-")) {
    return "FAQを、読者の不安、条件、比較、次の行動に答える実務的な質問と回答に直す。";
  }

  return UNKNOWN_QUALITY_REGENERATION_ACTION;
}

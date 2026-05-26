import { store } from './store.js';

export function seedIfEmpty() {
  if (store.getEmployees().length > 0) return;

  const employees = [
    { id: 'emp-1', name: '田中 太郎', dept: '開発部', role: 'エンジニア', email: 'tanaka@sho-san.co.jp' },
    { id: 'emp-2', name: '鈴木 花子', dept: 'デザイン部', role: 'UIデザイナー', email: 'suzuki@sho-san.co.jp' },
    { id: 'emp-3', name: '佐藤 次郎', dept: '営業部', role: 'シニアセールス', email: 'sato@sho-san.co.jp' },
    { id: 'emp-4', name: '山本 裕子', dept: 'マーケティング部', role: 'マネージャー', email: 'yamamoto@sho-san.co.jp' },
  ];
  store.saveEmployees(employees);

  const records = [
    // 田中 太郎
    {
      id: 'rec-1', subjectUserId: 'emp-1', recorderName: '山田 部長',
      meetingType: 'manager_1on1', meetingDate: '2026-05-20', source: 'zoom', status: 'published',
      summaryTopics: ['来期のリーダー候補として期待を伝えた', 'Q2目標の進捗確認（120%達成見込み）', '技術スタック刷新プロジェクトへのアサインを提案'],
      summaryCondition: ['やや緊張気味だが前向きな様子', 'チームの負荷について懸念を示していた'],
      summaryGrowth: ['自律的に設計書を書き始めている', 'コードレビューの質が向上している'],
      summaryFollowups: ['来期のリーダーシップ研修について次回確認', '11月のチーム体制について話し合う'],
      tags: ['リーダーシップ', '来期目標', 'Q2進捗', 'チーム体制'], transcript: null, memo: '本人は自信なさげだが実力は十分ある。背中を押すタイミングを見計らっている。',
    },
    {
      id: 'rec-2', subjectUserId: 'emp-1', recorderName: '人事 鈴木',
      meetingType: 'diagonal', meetingDate: '2026-05-12', source: 'notta', status: 'published',
      summaryTopics: ['キャリアパスについての相談（技術スペシャリスト vs マネジメント）', '社外研修（アーキテクチャ設計）の希望を受けた'],
      summaryCondition: ['特記なし'],
      summaryGrowth: ['自分のキャリアについて真剣に考えるようになっている', '技術力に自信を持ち始めている'],
      summaryFollowups: ['社外研修の候補を次回までに人事から提示する', 'Q3の目標設定に反映する'],
      tags: ['キャリア', '社外研修', 'スペシャリスト', 'マネジメント'], transcript: null, memo: null,
    },
    {
      id: 'rec-3', subjectUserId: 'emp-1', recorderName: '山田 部長',
      meetingType: 'manager_1on1', meetingDate: '2026-04-15', source: 'zoom', status: 'published',
      summaryTopics: ['Q1振り返り（目標達成率95%）', 'Q2目標の設定', '新メンバーのオンボーディング支援を依頼'],
      summaryCondition: ['モチベーションは高い', 'ただし連続する残業への疲れが見られた'],
      summaryGrowth: ['Q1のプロジェクト完走で自信がついた様子', 'チームへの貢献意識が出てきた'],
      summaryFollowups: ['残業状況を2週間後に確認する', 'Q2目標のドキュメントを共有してもらう'],
      tags: ['Q1振り返り', 'Q2目標', 'オンボーディング', '残業'], transcript: null, memo: null,
    },
    {
      id: 'rec-4', subjectUserId: 'emp-1', recorderName: '山田 部長',
      meetingType: 'yomoyama', meetingDate: '2026-03-10', source: 'manual', status: 'published',
      summaryTopics: ['マイクロサービス化への興味を話してくれた', '他社のエンジニアリング事例についての意見交換'],
      summaryCondition: ['特記なし'],
      summaryGrowth: ['技術トレンドへのアンテナが高い'],
      summaryFollowups: ['特記なし'],
      tags: ['マイクロサービス', '技術トレンド', 'よもやま'], transcript: null, memo: null,
    },
    // 鈴木 花子
    {
      id: 'rec-5', subjectUserId: 'emp-2', recorderName: '山田 部長',
      meetingType: 'manager_1on1', meetingDate: '2026-05-18', source: 'zoom', status: 'published',
      summaryTopics: ['新プロダクトのデザインシステム構築を担当してもらうことを伝えた', 'ユーザーリサーチへの関心が強い'],
      summaryCondition: ['活気があり前向き', 'デザインシステムに対してやや不安もある様子'],
      summaryGrowth: ['自分でユーザーインタビューを企画・実施した', 'Figmaの活用が格段に上がっている'],
      summaryFollowups: ['デザインシステムのKickoffを来月設定する'],
      tags: ['デザインシステム', 'ユーザーリサーチ', 'Figma', '新プロダクト'], transcript: null, memo: null,
    },
    {
      id: 'rec-6', subjectUserId: 'emp-2', recorderName: '人事 鈴木',
      meetingType: 'diagonal', meetingDate: '2026-04-22', source: 'notta', status: 'published',
      summaryTopics: ['入社2年目の振り返り', '今後のキャリアへの希望（UXリードを目指したい）'],
      summaryCondition: ['やや迷いがある様子', '現職の役割に満足しているが刺激が欲しい'],
      summaryGrowth: ['ポートフォリオの質が明確に上がっている', 'チームへの貢献度が増している'],
      summaryFollowups: ['UXリードへのキャリアパスを人事側で検討して提示する'],
      tags: ['キャリア', 'UXリード', '2年目', '成長'], transcript: null, memo: null,
    },
    // 佐藤 次郎
    {
      id: 'rec-7', subjectUserId: 'emp-3', recorderName: '山田 部長',
      meetingType: 'manager_1on1', meetingDate: '2026-05-15', source: 'google_meet', status: 'published',
      summaryTopics: ['Q2の営業目標達成に向けた課題の整理', '大型案件の受注見込みについて共有を受けた'],
      summaryCondition: ['プレッシャーを感じているが前向き', '1件の失注について落ち込んでいた'],
      summaryGrowth: ['提案資料の質が上がっている', '顧客フォローの頻度が改善された'],
      summaryFollowups: ['失注案件の振り返りを来週実施する', '大型案件の進捗を週次で共有してもらう'],
      tags: ['Q2目標', '大型案件', '失注振り返り', '営業'], transcript: null, memo: null,
    },
  ];

  records.forEach(r => store.upsertRecord({
    ...r, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
  }));

  const drafts = [
    {
      id: 'draft-1', status: 'pending', source: 'zoom',
      hostEmail: 'yamada@sho-san.co.jp',
      participants: ['yamada@sho-san.co.jp', 'tanaka@sho-san.co.jp'],
      meetingDate: '2026-05-25', duration: '45分',
      suggestedSubjectId: 'emp-1',
      transcript: `山田: 今日はQ3の目標と来期に向けた話をしたいと思います。田中さん、最近どうですか？\n\n田中: はい、ありがとうございます。Q2の目標は順調で、技術的な部分では特に設計力が上がってきたと自分でも感じています。ただ、チームのリーダーとして動くのはまだ少し怖い気持ちがあります。\n\n山田: その正直さはいいと思います。でも、ここ最近のアウトプットを見ていると、十分にリーダーとしてやれると思っていますよ。Q3は少しそこにチャレンジしてほしい。\n\n田中: ありがとうございます。具体的にどんな形でリーダーとして動けばいいですか？\n\n山田: まず、次のスプリントから技術的な意思決定をチームに対して説明する役割を担ってみてください。もちろんサポートします。それと、社外研修の件はその後どうなりましたか？\n\n田中: 人事の方から候補をいただいて、来月の設計パターン研修に申し込もうと思っています。\n\n山田: 素晴らしい。それは是非行ってください。来月また振り返りしましょう。`,
    },
    {
      id: 'draft-2', status: 'pending', source: 'notta',
      hostEmail: 'hr-suzuki@sho-san.co.jp',
      participants: ['hr-suzuki@sho-san.co.jp', 'suzuki@sho-san.co.jp'],
      meetingDate: '2026-05-24', duration: '30分',
      suggestedSubjectId: 'emp-2',
      transcript: `人事鈴木: 鈴木さん、今日はUXリードへのキャリアパスについて、人事側で考えてきたことをシェアしたいと思います。\n\n鈴木花子: ありがとうございます。楽しみにしていました。\n\n人事鈴木: まず、現在の評価は非常に良好です。デザインシステムの件が進んでいますが、そこで実績を作ることがUXリードへの最短ルートだと思っています。具体的には来期Q1を目標に、チームを1名でもリードする経験を積んでもらいたい。\n\n鈴木花子: それは嬉しいです。デザインシステムについては既にアイデアがあって、チームへの展開も考えていました。\n\n人事鈵木: 素晴らしい。あと、外部のUXコミュニティへの参加も評価上プラスになるので、何かお勧めのものがあれば積極的に参加してください。会社でもサポートできます。`,
    },
  ];
  drafts.forEach(d => store.addDraft(d));
}

import { useEffect, useState } from 'react';
import { getDb } from '../../lib/database';
import { languagePairKey } from '../../lib/languages';
import { useLanguageStore } from '../../stores/languageStore';

interface Stats {
  totalWords: number;
  newWords: number;
  learningWords: number;
  reviewWords: number;
  quizAccuracy: number;
  totalQuizzes: number;
}

export function Dashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const pair = useLanguageStore((state) => state.pair);
  const pairKey = languagePairKey(pair);

  useEffect(() => {
    async function loadStats() {
      const db = await getDb();

      const pairParams = [pair.learningLanguage, pair.translationLanguage];
      const [totalRow] = await db.select<{ count: number }[]>(
        'SELECT COUNT(*) as count FROM words WHERE learning_language = ? AND translation_language = ?',
        pairParams,
      );
      const [newRow] = await db.select<{ count: number }[]>(
        `SELECT COUNT(*) as count FROM srs_cards sc JOIN words w ON w.id = sc.word_id
         WHERE sc.status = 'new' AND w.learning_language = ? AND w.translation_language = ?`,
        pairParams,
      );
      const [learningRow] = await db.select<{ count: number }[]>(
        `SELECT COUNT(*) as count FROM srs_cards sc JOIN words w ON w.id = sc.word_id
         WHERE sc.status = 'learning' AND w.learning_language = ? AND w.translation_language = ?`,
        pairParams,
      );
      const [reviewRow] = await db.select<{ count: number }[]>(
        `SELECT COUNT(*) as count FROM srs_cards sc JOIN words w ON w.id = sc.word_id
         WHERE sc.status = 'review' AND w.learning_language = ? AND w.translation_language = ?`,
        pairParams,
      );
      const [quizRow] = await db.select<{ total: number; correct: number }[]>(
        `SELECT COUNT(*) as total, COALESCE(SUM(CASE WHEN qr.correct THEN 1 ELSE 0 END), 0) as correct
         FROM quiz_results qr JOIN words w ON w.id = qr.word_id
         WHERE w.learning_language = ? AND w.translation_language = ?`,
        pairParams,
      );

      setStats({
        totalWords: totalRow.count,
        newWords: newRow.count,
        learningWords: learningRow.count,
        reviewWords: reviewRow.count,
        totalQuizzes: quizRow.total,
        quizAccuracy: quizRow.total > 0 ? Math.round((quizRow.correct / quizRow.total) * 100) : 0,
      });
    }

    void loadStats();
  }, [pair.learningLanguage, pair.translationLanguage, pairKey]);

  if (!stats) return <div className="p-8 text-text-dim">Loading stats...</div>;

  const statCards = [
    { label: 'Total Words', value: stats.totalWords, color: 'text-primary-light' },
    { label: 'New', value: stats.newWords, color: 'text-blue-400' },
    { label: 'Learning', value: stats.learningWords, color: 'text-warning' },
    { label: 'Reviewing', value: stats.reviewWords, color: 'text-success' },
  ];

  return (
    <div className="p-8 max-w-3xl mx-auto space-y-8">
      <div>
        <h2 className="text-2xl font-bold mb-1">Statistics</h2>
        <p className="text-text-dim text-sm">Track your vocabulary learning progress.</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {statCards.map((s) => (
          <div key={s.label} className="bg-surface rounded-xl border border-surface-lighter p-6 text-center">
            <div className={`text-3xl font-bold ${s.color}`}>{s.value}</div>
            <div className="text-text-dim text-sm mt-1">{s.label}</div>
          </div>
        ))}
      </div>

      <div className="bg-surface rounded-xl border border-surface-lighter p-6">
        <h3 className="text-lg font-semibold mb-4">Exercise Performance</h3>
        <div className="flex items-center gap-6">
          <div className="text-4xl font-bold text-primary-light">{stats.quizAccuracy}%</div>
          <div className="text-text-muted text-sm">
            accuracy across {stats.totalQuizzes} exercise questions
          </div>
        </div>
        {stats.totalQuizzes > 0 && (
          <div className="h-3 bg-surface-light rounded-full overflow-hidden mt-4">
            <div
              className="h-full bg-primary rounded-full"
              style={{ width: `${stats.quizAccuracy}%` }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
